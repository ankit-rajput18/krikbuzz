import { useState } from 'react';
import { X } from 'lucide-react';
import { ApiError } from '../api';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onLogin: (email: string, password: string) => Promise<unknown>;
  onSignup: (email: string, password: string, name: string) => Promise<unknown>;
}

export function AuthModal({ open, onClose, onLogin, onSignup }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === 'login') {
        await onLogin(email, password);
      } else {
        await onSignup(email, password, name);
      }
      onClose();
      setName('');
      setPassword('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-sm rounded-2xl border border-stadium-700 bg-stadium-900 p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute right-4 top-4 rounded-lg p-1 text-slate-400 hover:bg-stadium-800 hover:text-white focus:outline-none focus:ring-2 focus:ring-turf-400"
        >
          <X className="h-4 w-4" />
        </button>

        <h2 id="auth-modal-title" className="font-display text-lg font-bold text-white">
          {mode === 'login' ? 'Welcome back' : 'Join Krikbuzz Live'}
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Predict overs, climb the leaderboard, and join moderated fan chat.
        </p>

        <div className="mt-4 grid grid-cols-2 rounded-xl bg-stadium-950 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
              mode === 'login' ? 'bg-stadium-700 text-white' : 'text-slate-400'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
              mode === 'signup' ? 'bg-stadium-700 text-white' : 'text-slate-400'
            }`}
          >
            Sign up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {mode === 'signup' && (
            <div>
              <label htmlFor="auth-name" className="block text-[11px] font-medium text-slate-300">
                Display name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Rohit Fan"
                className="mt-1 w-full rounded-xl border border-stadium-700 bg-stadium-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-turf-400 focus:outline-none focus:ring-1 focus:ring-turf-400"
              />
            </div>
          )}

          <div>
            <label htmlFor="auth-email" className="block text-[11px] font-medium text-slate-300">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="fan@krikbuzz.local"
              className="mt-1 w-full rounded-xl border border-stadium-700 bg-stadium-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-turf-400 focus:outline-none focus:ring-1 focus:ring-turf-400"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-[11px] font-medium text-slate-300">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-xl border border-stadium-700 bg-stadium-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-turf-400 focus:outline-none focus:ring-1 focus:ring-turf-400"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-rose-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-turf-500 py-2.5 text-sm font-bold text-stadium-950 transition hover:bg-turf-400 focus:outline-none focus:ring-2 focus:ring-turf-400 disabled:opacity-50"
          >
            {submitting
              ? 'Please wait…'
              : mode === 'login'
                ? 'Sign in'
                : 'Create fan account'}
          </button>
        </form>
      </div>
    </div>
  );
}
