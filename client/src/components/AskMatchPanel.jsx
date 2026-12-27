import { useState, useRef, useEffect } from 'react';
import { Sparkles, Mic, MicOff } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { createVoiceSessionController } from '../utils/voiceRecognition';

const SAMPLE_QUESTIONS = [
  'What is the current score and run rate?',
  'Who has taken wickets so far?',
  'Who is the top scorer?',
  'Who won the 2011 World Cup?',
];

export default function AskMatchPanel({ matchId = 'demo' }) {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState([
    {
      role: 'assistant',
      text: `Hi! I'm Krikbuzz AI. Type or use the mic to ask anything grounded in live Match ID "${matchId}" data.`,
    },
  ]);
  const [asking, setAsking] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [speechSupported] = useState(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  });

  const bottomRef = useRef(null);
  const recognitionRef = useRef(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [history.length, asking]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  async function submitQuestion(qText) {
    const trimmed = qText.trim();
    if (!trimmed || submittingRef.current) return;

    submittingRef.current = true;
    setAsking(true);
    setHistory((prev) => [...prev, { role: 'user', text: trimmed }]);
    setQuestion('');

    try {
      const res = await apiRequest(`/api/matches/${matchId}/ask`, {
        method: 'POST',
        body: { question: trimmed },
      });
      setHistory((prev) => [...prev, { role: 'assistant', text: res.answer }]);
    } catch (err) {
      setHistory((prev) => [
        ...prev,
        { role: 'assistant', text: err.message || 'Could not query Ask the Match' },
      ]);
    } finally {
      submittingRef.current = false;
      setAsking(false);
    }
  }

  function handleToggleVoice() {
    if (submittingRef.current || asking) return;
    setVoiceNotice('');

    if (!speechSupported) {
      setVoiceNotice(
        'Voice input is not supported in this browser. Please type your question below.'
      );
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRec();
    recognition.lang = 'en-US';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    const controller = createVoiceSessionController({
      onTranscriptChange: setQuestion,
      onListeningChange: setListening,
      onNotice: setVoiceNotice,
      onSubmitFinal: submitQuestion,
      isSubmitting: () => submittingRef.current,
    });

    recognition.onstart = controller.handleStart;
    recognition.onresult = controller.handleResult;
    recognition.onerror = controller.handleError;
    recognition.onend = () => {
      controller.handleEnd();
      recognitionRef.current = null;
    };

    try {
      recognition.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
      setVoiceNotice('Could not start voice recognition. Please type your question.');
    }
  }

  return (
    <section
      aria-label="Ask the Match AI"
      className="rounded-2xl glass-card flex flex-col h-[500px] overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-400" aria-hidden="true" />
          <h2 className="text-sm font-bold text-white">Ask the Match (Grounded AI)</h2>
        </div>
        <span className="text-[10px] text-emerald-400">
          {listening ? 'Listening...' : asking ? 'Submitting...' : 'Voice & Text · Live DB'}
        </span>
      </div>

      {/* Quick Prompt Chips */}
      <div className="px-4 py-2 border-b border-slate-800/60 flex items-center gap-2 overflow-x-auto">
        {SAMPLE_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={asking}
            onClick={() => submitQuestion(q)}
            className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] text-slate-300 whitespace-nowrap disabled:opacity-50 transition"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3" aria-live="polite">
        {history.map((item, idx) => (
          <div
            key={idx}
            className={`flex ${item.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`rounded-2xl px-3.5 py-2.5 text-sm max-w-[85%] leading-relaxed ${
                item.role === 'user'
                  ? 'bg-emerald-500 text-slate-950 font-medium'
                  : 'bg-slate-900 border border-slate-800 text-slate-200'
              }`}
            >
              {item.text}
            </div>
          </div>
        ))}
        {asking && (
          <div className="flex justify-start" aria-busy="true">
            <div className="rounded-2xl px-3.5 py-2.5 text-xs bg-slate-900 border border-slate-800 text-emerald-400 animate-pulse">
              Checking live stored match data...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {voiceNotice && (
        <div
          role="status"
          className="mx-4 mb-2 px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs"
        >
          {voiceNotice}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion(question);
        }}
        className="p-3 border-t border-slate-800 flex gap-2"
      >
        <label htmlFor="ask-match-input" className="sr-only">
          Ask a factual question about the current match
        </label>
        <input
          id="ask-match-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={asking}
          placeholder={listening ? 'Listening... speak your question' : 'Ask a question about this match...'}
          className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 disabled:opacity-60"
        />
        <button
          type="button"
          disabled={asking}
          onClick={handleToggleVoice}
          aria-label={listening ? 'Stop voice input' : 'Ask by voice'}
          aria-pressed={listening}
          title={
            !speechSupported
              ? 'Voice input unsupported in this browser'
              : asking
              ? 'Submitting question...'
              : listening
              ? 'Stop listening'
              : 'Speak your question'
          }
          className={`px-3 py-2.5 rounded-xl border text-sm font-semibold inline-flex items-center justify-center disabled:opacity-50 transition ${
            listening
              ? 'bg-rose-500/20 border-rose-500 text-rose-300 animate-pulse'
              : speechSupported
              ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
              : 'bg-slate-900 border-slate-800 text-slate-500'
          }`}
        >
          {listening ? (
            <MicOff className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Mic className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
        <button
          type="submit"
          disabled={asking}
          aria-label="Ask"
          className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm inline-flex items-center gap-1.5 transition"
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Ask</span>
        </button>
      </form>
    </section>
  );
}
