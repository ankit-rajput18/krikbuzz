import { useState } from 'react';
import { Pause, Play, Shield, Zap } from 'lucide-react';
import { api, ApiError } from '../api';

interface AdminControlsProps {
  matchId: string;
  token: string;
  paused: boolean;
  onPausedChange: (paused: boolean) => void;
}

const OUTCOMES = ['DOT', 'SINGLE', 'FOUR', 'SIX', 'WIDE', 'WICKET'] as const;

export function AdminControls({
  matchId,
  token,
  paused,
  onPausedChange,
}: AdminControlsProps) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const run = async (payload: { action?: 'ball' | 'pause' | 'resume'; outcome?: string }) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await api.simulate(matchId, payload, token);
      if (payload.action === 'pause') {
        onPausedChange(true);
        setMsg('Auto-simulator paused');
      } else if (payload.action === 'resume') {
        onPausedChange(false);
        setMsg('Auto-simulator resumed');
      } else if (res.ball) {
        setMsg(`Bowled seq #${res.ball.seq}`);
      }
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : 'Admin action failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/5 px-4 py-2.5 text-xs">
      <span className="mr-1 inline-flex items-center gap-1 font-bold text-amber-300">
        <Shield className="h-3.5 w-3.5" /> Admin Simulator
      </span>

      <button
        type="button"
        disabled={busy}
        onClick={() => void run({ action: 'ball' })}
        className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 font-semibold text-stadium-950 hover:bg-amber-300 disabled:opacity-50"
      >
        <Zap className="h-3 w-3" /> Next ball
      </button>

      {OUTCOMES.map((o) => (
        <button
          key={o}
          type="button"
          disabled={busy}
          onClick={() => void run({ action: 'ball', outcome: o })}
          className="rounded-lg border border-stadium-600 bg-stadium-850 px-2 py-1 font-semibold text-slate-200 hover:border-amber-400/50 hover:text-white disabled:opacity-50"
        >
          {o === 'SINGLE' ? '1' : o === 'DOT' ? '0' : o === 'FOUR' ? '4' : o === 'SIX' ? '6' : o === 'WIDE' ? 'Wd' : 'W'}
        </button>
      ))}

      <button
        type="button"
        disabled={busy}
        onClick={() => void run({ action: paused ? 'resume' : 'pause' })}
        className="inline-flex items-center gap-1 rounded-lg border border-stadium-600 bg-stadium-850 px-2.5 py-1 font-semibold text-slate-200 hover:text-white disabled:opacity-50"
      >
        {paused ? <Play className="h-3 w-3 text-turf-400" /> : <Pause className="h-3 w-3 text-amber-400" />}
        {paused ? 'Resume' : 'Pause'}
      </button>

      {msg && <span className="ml-auto text-[11px] text-amber-200/80">{msg}</span>}
    </div>
  );
}
