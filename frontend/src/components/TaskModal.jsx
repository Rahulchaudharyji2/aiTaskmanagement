import { useEffect, useState } from 'react';
import TaskForm from './TaskForm.jsx';
import ErrorBanner from './ErrorBanner.jsx';
import { isAssistantCreated } from './TaskCard.jsx';

function formatTimestamp(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function TaskModal({
  isOpen,
  task = null,
  mode = 'view',
  submitting = false,
  error = null,
  onClose,
  onSave,
  onDelete,
  onClearError,
}) {
  const [currentMode, setCurrentMode] = useState(mode);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    setCurrentMode(mode);
    setConfirmingDelete(false);
  }, [isOpen, mode, task?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const isCreate = !task;
  const heading = isCreate
    ? 'Create New Task'
    : currentMode === 'edit'
      ? 'Edit Task'
      : 'Task Details';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      onClick={() => !submitting && onClose?.()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-heading"
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <h2 id="task-modal-heading" className="text-base font-semibold text-slate-900">
              {heading}
            </h2>
            {task && isAssistantCreated(task.createdBy) && (
              <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700">
                AI Assistant
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          {error && <ErrorBanner message={error} onDismiss={onClearError} />}

          {isCreate || currentMode === 'edit' ? (
            <TaskForm
              initialTask={task}
              submitting={submitting}
              submitLabel={isCreate ? 'Create Task' : 'Save Changes'}
              onSubmit={onSave}
              onCancel={() => {
                if (isCreate) {
                  onClose?.();
                } else {
                  setCurrentMode('view');
                  onClearError?.();
                }
              }}
            />
          ) : (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">{task.title}</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                  {task.description}
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs">
                <div>
                  <dt className="font-medium text-slate-500">Status</dt>
                  <dd className="mt-0.5 capitalize font-semibold text-slate-800">
                    {task.status.replace('_', ' ')}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Priority</dt>
                  <dd className="mt-0.5 capitalize font-semibold text-slate-800">{task.priority}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Due Date</dt>
                  <dd className="mt-0.5 font-medium text-slate-800">
                    {task.dueDate ? formatTimestamp(task.dueDate) : 'Not set'}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Created By</dt>
                  <dd className="mt-0.5 font-medium text-slate-800">{task.createdBy || 'user'}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Created</dt>
                  <dd className="mt-0.5 text-slate-700">{formatTimestamp(task.createdAt)}</dd>
                </div>
                <div>
                  <dt className="font-medium text-slate-500">Updated</dt>
                  <dd className="mt-0.5 text-slate-700">{formatTimestamp(task.updatedAt)}</dd>
                </div>
              </dl>

              {confirmingDelete ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5">
                  <p className="text-xs font-medium text-rose-800">
                    Delete this task permanently? This action cannot be undone.
                  </p>
                  <div className="mt-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(false)}
                      disabled={submitting}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete?.(task.id)}
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                    >
                      {submitting ? 'Deleting...' : 'Confirm Delete'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    className="rounded-lg px-3 py-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50"
                  >
                    Delete Task
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentMode('edit')}
                      className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700"
                    >
                      Edit Task
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
