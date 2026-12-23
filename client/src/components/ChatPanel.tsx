import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, MessageSquare, Send, Shield, ShieldAlert } from 'lucide-react';
import { ApiError } from '../api';
import type { ChatMessageRecord, User } from '../types';

interface ChatPanelProps {
  messages: ChatMessageRecord[];
  user: User | null;
  onSend: (text: string) => Promise<void>;
  onOpenAuth: () => void;
}

export function ChatPanel({ messages, user, onSend, onOpenAuth }: ChatPanelProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<{ kind: 'mod' | 'rate' | 'err'; text: string } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;

    setSending(true);
    setError(null);
    try {
      await onSend(trimmed);
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 422) {
          setError({ kind: 'mod', text: `Blocked by AI moderation: ${err.message}` });
        } else if (err.status === 429) {
          setError({ kind: 'rate', text: err.message });
        } else {
          setError({ kind: 'err', text: err.message });
        }
      } else {
        setError({ kind: 'err', text: 'Failed to send message' });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[500px] flex-col rounded-2xl border border-stadium-700/80 bg-stadium-900/90 lg:h-[580px]">
      <div className="flex items-center justify-between border-b border-stadium-800 px-4 py-3">
        <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
          <MessageSquare className="h-4 w-4 text-turf-400" aria-hidden="true" />
          Fan Chat
        </h2>
        <span className="text-[10px] font-medium text-slate-400">
          AI moderated · 5 msg / 10s
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-500">
            <MessageSquare className="mb-2 h-6 w-6 opacity-40" />
            <p>The stands are quiet. Start the match chat!</p>
          </div>
        ) : (
          messages.map((m) => {
            const isMe = user?.id === m.userId;
            return (
              <div
                key={m.id}
                className={`rounded-xl px-3 py-2 text-xs ${
                  isMe
                    ? 'ml-6 bg-turf-500/15 ring-1 ring-turf-500/30'
                    : 'mr-6 bg-stadium-850'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 font-semibold text-white">
                    {m.userRole === 'admin' && (
                      <Shield className="h-3 w-3 text-amber-400" aria-label="Admin" />
                    )}
                    {m.userName}
                  </span>
                  <span className="text-[10px] text-slate-500 tabular-nums">
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-1 break-words text-slate-200">{m.text}</p>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Error feedback (moderation 422 / rate limit 429) */}
      {error && (
        <div
          role="alert"
          className={`mx-3 mb-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
            error.kind === 'mod'
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
          }`}
        >
          {error.kind === 'mod' ? (
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          )}
          <span>{error.text}</span>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-stadium-800 p-3"
      >
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={400}
          placeholder={user ? 'Cheer your team…' : 'Sign in to join fan chat'}
          aria-label="Chat message"
          className="flex-1 rounded-xl border border-stadium-700 bg-stadium-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-turf-400 focus:outline-none focus:ring-1 focus:ring-turf-400"
        />
        <button
          type="submit"
          disabled={sending || (Boolean(user) && !text.trim())}
          aria-label="Send message"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-turf-500 text-stadium-950 transition hover:bg-turf-400 focus:outline-none focus:ring-2 focus:ring-turf-400 disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
