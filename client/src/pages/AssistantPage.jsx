import { useState } from 'react';
import { Bot, Send, CheckCircle2, Sparkles } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';

const SUGGESTED_QUESTIONS = [
  'How much did I spend this month?',
  'What is my biggest expense category?',
  'Compare this month with last month.',
  'How much did I save?',
  'Where can I reduce spending?',
  'Am I exceeding my monthly budget?',
];

export default function AssistantPage({ onDataMutated }) {
  const { toast } = useToast();
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: 'Hello! I am your FinLedger AI Assistant. Every figure I share comes directly from your real database records. Ask me about your spending, savings, budgets, or month-over-month trends.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const sendQuestion = async (questionText) => {
    const q = (questionText || input).trim();
    if (!q) return;

    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    if (!questionText) setInput('');
    setLoading(true);

    try {
      const { data } = await api.post('/ai/chat', { message: q });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: data.answer,
          proposedAction: data.proposedAction || null,
          actionConfirmed: false,
        },
      ]);
    } catch (err) {
      toast(err.response?.data?.message || 'Assistant temporarily unavailable', 'error');
    } finally {
      setLoading(false);
    }
  };

  const confirmProposedAction = async (msgIndex, action) => {
    try {
      await api.post('/ai/confirm-action', {
        confirmed: true,
        actionType: action.type,
        payload: action.payload,
      });
      setMessages((prev) =>
        prev.map((m, idx) => (idx === msgIndex ? { ...m, actionConfirmed: true } : m))
      );
      toast('Expense saved after your confirmation.');
      onDataMutated?.();
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to apply action', 'error');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Bot className="w-5 h-5 text-[#1E3A5F] dark:text-blue-400" />
          AI Financial Assistant
        </h2>
        <p className="text-xs text-slate-500">
          Grounded strictly in your authenticated database records. Actions require your explicit confirmation.
        </p>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            onClick={() => sendQuestion(q)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#1E3A5F] text-slate-700 dark:text-slate-200 transition"
          >
            <Sparkles className="w-3 h-3 text-[#1E3A5F]" />
            {q}
          </button>
        ))}
      </div>

      {/* Chat Container */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs flex flex-col h-[520px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[82%] rounded-xl px-4 py-3 text-sm whitespace-pre-line ${
                  m.role === 'user'
                    ? 'bg-[#1E3A5F] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                }`}
              >
                {m.text}
                {m.proposedAction && (
                  <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                    {m.actionConfirmed ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                        <CheckCircle2 className="w-4 h-4" />
                        Confirmed & Saved
                      </span>
                    ) : (
                      <button
                        onClick={() => confirmProposedAction(idx, m.proposedAction)}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                      >
                        Confirm & Save ₹{m.proposedAction.payload?.amountRupees} Expense
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="text-xs text-slate-400">Querying your financial records...</div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion();
          }}
          className="p-3 border-t border-slate-100 dark:border-slate-800 flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question about your finances..."
            className="flex-1 px-3.5 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-[#1E3A5F] text-white hover:bg-[#162d4a] disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}
