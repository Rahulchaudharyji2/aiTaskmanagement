const STATUS_STYLES = {
  pending: { label: 'Pending', classes: 'bg-slate-100 text-slate-700 border-slate-200' },
  in_progress: { label: 'In Progress', classes: 'bg-sky-50 text-sky-700 border-sky-200' },
  completed: { label: 'Completed', classes: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

const PRIORITY_STYLES = {
  low: { label: 'Low', classes: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  medium: { label: 'Medium', classes: 'bg-amber-50 text-amber-700 border-amber-200' },
  high: { label: 'High', classes: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export function isAssistantCreated(createdBy) {
  if (!createdBy) return false;
  const normalized = createdBy.toLowerCase();
  return normalized.includes('assistant') || normalized === 'ai';
}

function formatDueDate(dueDate) {
  if (!dueDate) return null;
  const date = new Date(dueDate);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function isOverdue(task) {
  if (!task.dueDate || task.status === 'completed') return false;
  return new Date(task.dueDate).getTime() < Date.now();
}

export default function TaskCard({ task, onSelect, onQuickStatusChange }) {
  const statusMeta = STATUS_STYLES[task.status] || STATUS_STYLES.pending;
  const priorityMeta = PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.medium;
  const createdByAssistant = isAssistantCreated(task.createdBy);
  const dueLabel = formatDueDate(task.dueDate);
  const overdue = isOverdue(task);

  const handleToggleDone = (e) => {
    e.stopPropagation();
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    onQuickStatusChange?.(task, nextStatus);
  };

  return (
    <article
      onClick={() => onSelect?.(task)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect?.(task);
        }
      }}
      className="group cursor-pointer rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:border-indigo-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
    >
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={handleToggleDone}
          aria-label={task.status === 'completed' ? 'Mark task as pending' : 'Mark task as completed'}
          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
            task.status === 'completed'
              ? 'border-emerald-500 bg-emerald-500 text-white'
              : 'border-slate-300 bg-white text-transparent hover:border-indigo-500'
          }`}
        >
          <svg className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
            <path
              fillRule="evenodd"
              d="M16.704 5.29a1 1 0 0 1 .006 1.414l-7.25 7.3a1 1 0 0 1-1.42 0l-3.25-3.27a1 1 0 1 1 1.42-1.41l2.54 2.556 6.54-6.584a1 1 0 0 1 1.414-.006Z"
              clipRule="evenodd"
            />
          </svg>
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              className={`text-sm font-semibold leading-snug ${
                task.status === 'completed' ? 'text-slate-400 line-through' : 'text-slate-900'
              }`}
            >
              {task.title}
            </h3>
            {createdByAssistant && (
              <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700">
                <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2l2.09 6.26L20.5 10l-6.41 1.74L12 18l-2.09-6.26L3.5 10l6.41-1.74L12 2zm7 12l1.04 3.13L23 18l-2.96.87L19 22l-1.04-3.13L15 18l2.96-.87L19 14z" />
                </svg>
                AI Assistant
              </span>
            )}
          </div>

          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
            {task.description}
          </p>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusMeta.classes}`}
              >
                {statusMeta.label}
              </span>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${priorityMeta.classes}`}
              >
                {priorityMeta.label}
              </span>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              {dueLabel && (
                <span
                  className={`inline-flex items-center gap-1 ${
                    overdue ? 'font-medium text-rose-600' : ''
                  }`}
                >
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <path d="M16 2v4M8 2v4M3 10h18" />
                  </svg>
                  {overdue ? `Overdue · ${dueLabel}` : dueLabel}
                </span>
              )}
              {task.createdBy && !createdByAssistant && (
                <span className="hidden truncate sm:inline" title={`Created by ${task.createdBy}`}>
                  @{task.createdBy}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
