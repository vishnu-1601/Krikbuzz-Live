import { useRef, useEffect, useState } from 'react';
import { MessageSquare, Send, AlertTriangle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export default function FanChat({ matchId = 'demo', messages, onOpenAuth }) {
  const { user, token } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function handleSend(e) {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;

    setSending(true);
    setError('');
    try {
      await apiRequest(`/api/matches/${matchId}/chat`, {
        method: 'POST',
        token,
        body: { text: trimmed },
      });
      setText('');
    } catch (err) {
      if (err.status === 422) {
        setError(
          `HTTP 422 — Message blocked by AI Moderation: ${
            err.data?.reason || 'Abusive or inappropriate content is not allowed.'
          }`
        );
      } else {
        setError(err.message || 'Failed to send message');
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      aria-label="Realtime fan chat"
      className="rounded-2xl glass-card flex flex-col h-[500px] overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          <h2 className="text-sm font-bold text-white">Fan Chat · Match {matchId}</h2>
        </div>
        <span className="text-[10px] text-slate-400">Rate limit: 5 msg / 10s · AI Mod On</span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3" aria-live="polite">
        {messages.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-400">
            No messages yet. Start the stadium chatter!
          </div>
        ) : (
          messages.map((msg) => (
            <div key={msg.id} className="flex flex-col gap-0.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-white">@{msg.username}</span>
                {msg.created_at && (
                  <span className="text-[10px] text-slate-500">
                    {new Date(msg.created_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-300 bg-slate-900/70 border border-slate-800 rounded-xl rounded-tl-none px-3 py-2 w-fit max-w-[90%] break-words">
                {msg.message}
              </p>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div
          role="alert"
          className="mx-4 mb-2 flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSend} className="p-3 border-t border-slate-800 flex gap-2">
        <label htmlFor="fan-chat-input" className="sr-only">
          Send a chat message
        </label>
        <input
          id="fan-chat-input"
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={user ? 'Say something about the match...' : 'Sign in to join fan chat'}
          maxLength={300}
          className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
        />
        <button
          type="submit"
          disabled={sending}
          aria-label="Send message"
          className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm inline-flex items-center gap-1.5 transition"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">{sending ? 'Checking...' : 'Send'}</span>
        </button>
      </form>
    </section>
  );
}
