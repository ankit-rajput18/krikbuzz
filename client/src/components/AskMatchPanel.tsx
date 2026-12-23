import { useRef, useState } from 'react';
import { Bot, CheckCircle2, HelpCircle, Mic, MicOff, Send, ShieldQuestion, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { api, ApiError } from '../api';

interface QAItem {
  id: string;
  question: string;
  answer: string;
  grounded: boolean;
  refused: boolean;
  source: 'gemini' | 'deterministic';
}

interface AskMatchPanelProps {
  matchId: string;
  token: string | null;
}

const SUGGESTIONS = [
  'Who is the top scorer?',
  'Who has the most wickets?',
  'What is the current run rate?',
  'How many sixes have been hit?',
  'What is the weather forecast?',
];

export function AskMatchPanel({ matchId, token }: AskMatchPanelProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<QAItem[]>([]);
  const [listening, setListening] = useState(false);
  const [speakAnswers, setSpeakAnswers] = useState(true);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? (window as unknown as {
          SpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            maxAlternatives: number;
            onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
            onerror: (() => void) | null;
            onend: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
          webkitSpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            maxAlternatives: number;
            onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
            onerror: (() => void) | null;
            onend: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
        }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: never }).webkitSpeechRecognition
      : undefined;

  const submitQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.askMatch(matchId, trimmed, token);
      setHistory((prev) => [
        {
          id: `${Date.now()}-${Math.random()}`,
          question: trimmed,
          answer: res.answer,
          grounded: res.grounded,
          refused: res.refused,
          source: res.source,
        },
        ...prev,
      ]);
      setQuestion('');
      if (speakAnswers && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(res.answer);
        utter.rate = 1.05;
        window.speechSynthesis.speak(utter);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to ask the match');
    } finally {
      setLoading(false);
    }
  };

  const toggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    if (!SpeechRecognitionCtor) {
      setError('Voice input is not supported in this browser.');
      return;
    }
    setError(null);
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setQuestion(transcript);
        void submitQuestion(transcript);
      }
    };
    recognition.onerror = () => {
      setListening(false);
      setError('Could not capture voice input. Please try again.');
    };
    recognition.onend = () => {
      setListening(false);
    };
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  return (
    <div className="flex h-[500px] flex-col rounded-2xl border border-stadium-700/80 bg-stadium-900/90 lg:h-[580px]">
      <div className="flex items-center justify-between border-b border-stadium-800 px-4 py-3">
        <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
          <Bot className="h-4 w-4 text-turf-400" aria-hidden="true" />
          Ask the Match
        </h2>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSpeakAnswers((s) => !s)}
            title={speakAnswers ? 'Mute voice answers' : 'Read answers aloud'}
            aria-label={speakAnswers ? 'Mute voice answers' : 'Read answers aloud'}
            className="rounded-lg p-1 text-slate-400 hover:bg-stadium-800 hover:text-white"
          >
            {speakAnswers ? <Volume2 className="h-3.5 w-3.5 text-turf-400" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
          <span className="inline-flex items-center gap-1 rounded-full bg-turf-500/10 px-2 py-0.5 text-[10px] font-semibold text-turf-400">
            <CheckCircle2 className="h-3 w-3" /> Grounded only
          </span>
        </div>
      </div>

      {/* Prompt chips */}
      <div className="flex gap-1.5 overflow-x-auto border-b border-stadium-800/70 px-3 py-2.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            disabled={loading}
            onClick={() => void submitQuestion(s)}
            className="shrink-0 rounded-full border border-stadium-700 bg-stadium-850 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-turf-400/50 hover:text-white focus:outline-none focus:ring-2 focus:ring-turf-400 disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      {/* Answers */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3.5" aria-live="polite">
        {loading && (
          <div className="flex items-center gap-2 rounded-xl border border-stadium-700 bg-stadium-850 px-3 py-2.5 text-xs text-slate-300">
            <Sparkles className="h-4 w-4 animate-pulse text-turf-400" />
            Checking stored ball-by-ball facts…
          </div>
        )}

        {history.length === 0 && !loading ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center text-xs text-slate-500">
            <HelpCircle className="mb-2 h-7 w-7 opacity-40" />
            <p className="font-medium text-slate-300">Fact-checked match Q&amp;A</p>
            <p className="mt-1">
              Ask about top scorers, wickets, run rate, target, or boundaries. Anything not in the stored ball data is refused honestly.
            </p>
          </div>
        ) : (
          history.map((item) => (
            <div
              key={item.id}
              className="space-y-2 rounded-xl border border-stadium-700/80 bg-stadium-850/90 p-3 text-xs animate-slide-in"
            >
              <p className="font-semibold text-white">{item.question}</p>
              <p className="leading-relaxed text-slate-200">{item.answer}</p>
              <div className="flex items-center gap-2 pt-0.5 text-[10px]">
                {item.refused ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-300">
                    <ShieldQuestion className="h-3 w-3" /> Not in match data
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-turf-500/15 px-2 py-0.5 font-medium text-turf-400">
                    <CheckCircle2 className="h-3 w-3" /> Verified from stored balls
                  </span>
                )}
                <span className="text-slate-500">via {item.source}</span>
              </div>
            </div>
          ))
        )}
      </div>

      {error && (
        <p role="alert" className="mx-3 mb-2 text-xs text-rose-400">
          {error}
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitQuestion(question);
        }}
        className="flex items-center gap-2 border-t border-stadium-800 p-3"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={300}
          placeholder="Ask about this match…"
          aria-label="Ask a question about the match"
          className="flex-1 rounded-xl border border-stadium-700 bg-stadium-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-turf-400 focus:outline-none focus:ring-1 focus:ring-turf-400"
        />
        <button
          type="button"
          onClick={toggleVoiceInput}
          disabled={loading}
          title={listening ? 'Stop listening' : 'Ask by voice'}
          aria-label={listening ? 'Stop listening' : 'Ask by voice'}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition focus:outline-none focus:ring-2 focus:ring-turf-400 disabled:opacity-40 ${
            listening
              ? 'border-rose-400 bg-rose-500/20 text-rose-300 animate-pulse'
              : 'border-stadium-700 bg-stadium-850 text-slate-300 hover:border-turf-400/50 hover:text-white'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <button
          type="submit"
          disabled={loading || !question.trim()}
          aria-label="Submit question"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-turf-500 text-stadium-950 transition hover:bg-turf-400 focus:outline-none focus:ring-2 focus:ring-turf-400 disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
