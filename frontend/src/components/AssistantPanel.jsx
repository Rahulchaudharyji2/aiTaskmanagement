import { useState, useRef, useEffect } from 'react';
import { sendAssistantMessage } from '../api/assistantApi.js';
import { extractApiError } from '../api/client.js';
import ErrorBanner from './ErrorBanner.jsx';

const MUTATING_TOOLS = new Set(['create_task', 'update_task', 'delete_task']);

const ROUTE_BADGES = {
  kb: { label: 'KB', classes: 'bg-sky-50 text-sky-700 border-sky-200' },
  tool: { label: 'Tool', classes: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  both: { label: 'KB + Tool', classes: 'bg-violet-50 text-violet-700 border-violet-200' },
  none: { label: 'Unverified / None', classes: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const STARTER_PROMPTS = [
  'What is our deletion policy?',
  'List all high priority tasks',
  'How should I define task priorities?',
];

function didMutateTasks(toolCalls) {
  if (!Array.isArray(toolCalls)) return false;
  return toolCalls.some(
    (call) =>
      MUTATING_TOOLS.has(call?.name) &&
      !call?.result?.error &&
      !call?.result?.needsConfirmation
  );
}

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function AssistantPanel({ onTasksMutated }) {
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      answer:
        'Hi! I can answer questions from your team policy knowledge base and help you list, create, update, or delete tasks (with confirmation).',
      route: null,
      evidence: [],
      toolCalls: [],
      needsConfirmation: false,
      pendingActionId: null,
      confirmationResolved: false,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmingId, setConfirmingId] = useState(null);
  const [error, setError] = useState(null);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const appendAssistantResponse = (data) => {
    setMessages((prev) => [
      ...prev,
      {
        id: makeId(),
        role: 'assistant',
        answer: data.answer,
        route: data.route,
        evidence: Array.isArray(data.evidence) ? data.evidence : [],
        toolCalls: Array.isArray(data.toolCalls) ? data.toolCalls : [],
        needsConfirmation: Boolean(data.needsConfirmation),
        pendingActionId: data.pendingActionId || null,
        confirmationResolved: false,
      },
    ]);

    if (didMutateTasks(data.toolCalls)) {
      onTasksMutated?.();
    }
  };

  const handleSend = async (textOverride) => {
    const messageText = (textOverride ?? input).trim();
    if (!messageText || loading) return;

    setError(null);
    if (textOverride === undefined) {
      setInput('');
    }

    setMessages((prev) => [
      ...prev,
      {
        id: makeId(),
        role: 'user',
        text: messageText,
      },
    ]);

    setLoading(true);
    try {
      const data = await sendAssistantMessage({
        message: messageText,
        idempotencyKey: makeId(),
      });
      appendAssistantResponse(data);
    } catch (err) {
      setError(extractApiError(err, 'Failed to reach the assistant.'));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmation = async (msgId, pendingActionId, confirm) => {
    if (!pendingActionId || confirmingId) return;

    setError(null);
    setConfirmingId(pendingActionId);
    try {
      const data = await sendAssistantMessage({
        confirm,
        pendingActionId,
        idempotencyKey: makeId(),
      });
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, confirmationResolved: true } : m))
      );
      appendAssistantResponse(data);
    } catch (err) {
      setError(extractApiError(err, 'Failed to process confirmation.'));
    } finally {
      setConfirmingId(null);
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    handleSend();
  };

  return (
    <aside className="flex h-full flex-col border-t border-slate-200 bg-white lg:border-l lg:border-t-0">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-xs">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2l2.09 6.26L20.5 10l-6.41 1.74L12 18l-2.09-6.26L3.5 10l6.41-1.74L12 2zm7 12l1.04 3.13L23 18l-2.96.87L19 22l-1.04-3.13L15 18l2.96-.87L19 14z" />
            </svg>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">AI Assistant</h2>
            <p className="text-[11px] text-slate-500">Grounded in KB policies &amp; task tools</p>
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {messages.map((msg) => {
          if (msg.role === 'user') {
            return (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-indigo-600 px-3.5 py-2.5 text-xs leading-relaxed text-white shadow-xs">
                  {msg.text}
                </div>
              </div>
            );
          }

          const routeBadge = msg.route ? ROUTE_BADGES[msg.route] : null;
          const showConfirmButtons =
            msg.needsConfirmation && msg.pendingActionId && !msg.confirmationResolved;
          const isThisConfirming = confirmingId === msg.pendingActionId;

          return (
            <div key={msg.id} className="flex flex-col items-start gap-2">
              <div className="max-w-[92%] space-y-2.5 rounded-2xl rounded-tl-sm border border-slate-200/80 bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-800">
                <p className="whitespace-pre-wrap">{msg.answer}</p>

                {(routeBadge || msg.toolCalls.length > 0) && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {routeBadge && (
                      <span
                        className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${routeBadge.classes}`}
                      >
                        {routeBadge.label}
                      </span>
                    )}
                    {msg.toolCalls.map((call, idx) => {
                      const hasError = Boolean(call?.result?.error);
                      const isPending = Boolean(call?.result?.needsConfirmation);
                      return (
                        <span
                          key={`${msg.id}-tool-${idx}`}
                          title={hasError ? call.result.error : undefined}
                          className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                            hasError
                              ? 'border-rose-200 bg-rose-50 text-rose-700'
                              : isPending
                                ? 'border-amber-200 bg-amber-50 text-amber-700'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          {call.name}
                          {hasError ? ' (error)' : isPending ? ' (pending)' : ''}
                        </span>
                      );
                    })}
                  </div>
                )}

                {msg.evidence.length > 0 && (
                  <div className="space-y-1 border-t border-slate-200/70 pt-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      Evidence
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.evidence.map((doc) => (
                        <span
                          key={`${msg.id}-${doc.docId}`}
                          title={doc.snippet}
                          className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-white px-2.5 py-0.5 text-[11px] text-slate-700"
                        >
                          <span className="font-medium">{doc.title}</span>
                          <span className="rounded bg-sky-50 px-1 py-px text-[10px] font-semibold text-sky-700">
                            {Number(doc.score).toFixed(2)}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {showConfirmButtons && (
                  <div className="flex items-center gap-2 border-t border-amber-200/80 pt-2.5">
                    <button
                      type="button"
                      disabled={Boolean(confirmingId)}
                      onClick={() => handleConfirmation(msg.id, msg.pendingActionId, true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
                    >
                      {isThisConfirming ? 'Processing...' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(confirmingId)}
                      onClick={() => handleConfirmation(msg.id, msg.pendingActionId, false)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {msg.needsConfirmation && msg.confirmationResolved && (
                  <p className="border-t border-slate-200/70 pt-2 text-[10px] italic text-slate-500">
                    Confirmation response recorded.
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {loading && (
          <div className="flex items-start">
            <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
              Thinking...
            </div>
          </div>
        )}

        {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

        <div ref={endRef} />
      </div>

      <div className="border-t border-slate-100 p-3.5">
        {messages.length <= 1 && (
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={loading}
                onClick={() => handleSend(prompt)}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about policies or manage tasks..."
            disabled={loading}
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label="Send message"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-50"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z" />
            </svg>
          </button>
        </form>
      </div>
    </aside>
  );
}
