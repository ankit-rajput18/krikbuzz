import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { config } from '../config.js';
import { getPool } from '../db/pool.js';
import { mapUserRow } from '../db/mappers.js';
import type { AuthPayload, SafeUser } from '../types.js';

export class HttpError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function issueToken(user: SafeUser): string {
  const payload: AuthPayload = {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as SignOptions['expiresIn'],
  });
}

export function verifyToken(token: string): AuthPayload {
  try {
    const decoded = jwt.verify(token, config.jwtSecret) as AuthPayload;
    if (!decoded || !decoded.userId || !decoded.role) {
      throw new HttpError(401, 'Invalid authentication token', 'INVALID_TOKEN');
    }
    return decoded;
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(401, 'Invalid or expired authentication token', 'INVALID_TOKEN');
  }
}

export async function signup(input: {
  email: string;
  password: string;
  name: string;
}): Promise<{ token: string; user: SafeUser }> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const pool = getPool();

  const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.rowCount && existing.rowCount > 0) {
    throw new HttpError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const id = crypto.randomUUID();

  // Security invariant: public signup ALWAYS assigns the 'fan' role regardless of input.
  const result = await pool.query(
    `INSERT INTO users (id, email, password_hash, name, role)
     VALUES ($1, $2, $3, $4, 'fan')
     RETURNING id, email, name, role, created_at`,
    [id, email, passwordHash, name],
  );

  const user = mapUserRow(result.rows[0]);
  const token = issueToken(user);
  return { token, user };
}

export async function login(input: {
  email: string;
  password: string;
}): Promise<{ token: string; user: SafeUser }> {
  const email = input.email.trim().toLowerCase();
  const pool = getPool();

  const result = await pool.query(
    `SELECT id, email, password_hash, name, role, created_at
     FROM users
     WHERE email = $1`,
    [email],
  );

  if (!result.rowCount || result.rowCount === 0) {
    throw new HttpError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const row = result.rows[0];
  const valid = await bcrypt.compare(input.password, String(row.password_hash));
  if (!valid) {
    throw new HttpError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const user = mapUserRow(row);
  const token = issueToken(user);
  return { token, user };
}

export async function getUserById(userId: string): Promise<SafeUser | null> {
  const result = await getPool().query(
    'SELECT id, email, name, role, created_at FROM users WHERE id = $1',
    [userId],
  );
  if (!result.rowCount || result.rowCount === 0) return null;
  return mapUserRow(result.rows[0]);
}
