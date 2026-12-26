import { useState, useEffect, useCallback, useMemo } from 'react';
import { getTasks, createTask, updateTask, deleteTask } from './api/taskApi.js';
import { extractApiError } from './api/client.js';
import TaskCard from './components/TaskCard.jsx';
import TaskModal from './components/TaskModal.jsx';
import EmptyState from './components/EmptyState.jsx';
import ErrorBanner from './components/ErrorBanner.jsx';
import AssistantPanel from './components/AssistantPanel.jsx';

export default function App() {
  const [tasks, setTasks] = useState([]);
  const [allTasksForStats, setAllTasksForStats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('view');
  const [selectedTask, setSelectedTask] = useState(null);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState(null);

  const [mobileTab, setMobileTab] = useState('dashboard');

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [filtered, unfiltered] = await Promise.all([
        getTasks({ status: statusFilter, priority: priorityFilter, q: searchQuery }),
        getTasks(),
      ]);
      setTasks(Array.isArray(filtered) ? filtered : []);
      setAllTasksForStats(Array.isArray(unfiltered) ? unfiltered : []);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load tasks. Ensure the backend server is running.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, priorityFilter, searchQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchTasks();
    }, 150);
    return () => clearTimeout(timer);
  }, [fetchTasks]);

  const stats = useMemo(() => {
    return allTasksForStats.reduce(
      (acc, task) => {
        acc.total += 1;
        if (task.status === 'pending') acc.pending += 1;
        else if (task.status === 'in_progress') acc.inProgress += 1;
        else if (task.status === 'completed') acc.completed += 1;
        return acc;
      },
      { total: 0, pending: 0, inProgress: 0, completed: 0 }
    );
  }, [allTasksForStats]);

  const hasActiveFilters =
    statusFilter !== 'all' || priorityFilter !== 'all' || searchQuery.trim() !== '';

  const openCreateModal = () => {
    setSelectedTask(null);
    setModalMode('create');
    setModalError(null);
    setModalOpen(true);
  };

  const openTaskModal = (task) => {
    setSelectedTask(task);
    setModalMode('view');
    setModalError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setModalError(null);
  };

  const handleSaveTask = async (payload) => {
    setModalSubmitting(true);
    setModalError(null);
    try {
      if (selectedTask) {
        await updateTask(selectedTask.id, payload);
      } else {
        await createTask(payload);
      }
      await fetchTasks();
      setModalOpen(false);
    } catch (err) {
      setModalError(extractApiError(err, 'Failed to save task.'));
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleDeleteTask = async (taskId) => {
    setModalSubmitting(true);
    setModalError(null);
    try {
      await deleteTask(taskId);
      await fetchTasks();
      setModalOpen(false);
      setSelectedTask(null);
    } catch (err) {
      setModalError(extractApiError(err, 'Failed to delete task.'));
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleQuickStatusChange = async (task, nextStatus) => {
    try {
      await updateTask(task.id, { status: nextStatus });
      await fetchTasks();
    } catch (err) {
      setError(extractApiError(err, 'Failed to update task status.'));
    }
  };

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setPriorityFilter('all');
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      {/* Mobile view switcher */}
      <div className="sticky top-0 z-20 flex border-b border-slate-200 bg-white lg:hidden">
        <button
          type="button"
          onClick={() => setMobileTab('dashboard')}
          className={`flex-1 py-3 text-xs font-semibold transition ${
            mobileTab === 'dashboard'
              ? 'border-b-2 border-indigo-600 text-indigo-600'
              : 'text-slate-500'
          }`}
        >
          Dashboard ({stats.total})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('assistant')}
          className={`flex-1 py-3 text-xs font-semibold transition ${
            mobileTab === 'assistant'
              ? 'border-b-2 border-indigo-600 text-indigo-600'
              : 'text-slate-500'
          }`}
        >
          AI Assistant
        </button>
      </div>

      {/* Left: Task Dashboard */}
      <main
        className={`flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 ${
          mobileTab === 'assistant' ? 'hidden lg:block' : 'block'
        }`}
      >
        <div className="mx-auto max-w-4xl space-y-6">
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                TaskFlow AI
              </h1>
              <p className="mt-0.5 text-xs text-slate-500">
                Manage team tasks with grounded policy guidance and AI tool execution.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path strokeLinecap="round" d="M12 5v14M5 12h14" />
              </svg>
              New Task
            </button>
          </header>

          {/* Summary stats */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Total Tasks', value: stats.total, color: 'text-slate-900' },
              { label: 'Pending', value: stats.pending, color: 'text-amber-600' },
              { label: 'In Progress', value: stats.inProgress, color: 'text-sky-600' },
              { label: 'Completed', value: stats.completed, color: 'text-emerald-600' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs"
              >
                <p className="text-[11px] font-medium text-slate-500">{item.label}</p>
                <p className={`mt-1 text-2xl font-bold tabular-nums ${item.color}`}>{item.value}</p>
              </div>
            ))}
          </section>

          {/* Search & Filters */}
          <section className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <svg
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="8" />
                <path strokeLinecap="round" d="m21 21-4.35-4.35" />
              </svg>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, description, or owner..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>

              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                aria-label="Filter by priority"
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none"
              >
                <option value="all">All Priorities</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded-lg px-2.5 py-2 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                >
                  Reset
                </button>
              )}
            </div>
          </section>

          {error && <ErrorBanner message={error} onRetry={fetchTasks} onDismiss={() => setError(null)} />}

          {/* Task List */}
          <section className="space-y-3">
            {loading && tasks.length === 0 ? (
              <div className="space-y-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-24 animate-pulse rounded-xl border border-slate-200/80 bg-white p-4"
                  >
                    <div className="h-4 w-2/3 rounded bg-slate-200" />
                    <div className="mt-2 h-3 w-full rounded bg-slate-100" />
                    <div className="mt-4 flex gap-2">
                      <div className="h-5 w-16 rounded bg-slate-100" />
                      <div className="h-5 w-14 rounded bg-slate-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : tasks.length === 0 ? (
              <EmptyState
                title={hasActiveFilters ? 'No matching tasks' : 'No tasks yet'}
                description={
                  hasActiveFilters
                    ? 'No tasks match your current search or filter settings.'
                    : 'Create your first task or ask the AI Assistant to add one.'
                }
                actionLabel={hasActiveFilters ? 'Clear Filters' : 'Create Task'}
                onAction={hasActiveFilters ? clearFilters : openCreateModal}
              />
            ) : (
              tasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onSelect={openTaskModal}
                  onQuickStatusChange={handleQuickStatusChange}
                />
              ))
            )}
          </section>
        </div>
      </main>

      {/* Right: AI Assistant Panel */}
      <div
        className={`h-[calc(100vh-45px)] w-full shrink-0 lg:sticky lg:top-0 lg:h-screen lg:w-[390px] xl:w-[430px] ${
          mobileTab === 'dashboard' ? 'hidden lg:block' : 'block'
        }`}
      >
        <AssistantPanel onTasksMutated={fetchTasks} />
      </div>

      <TaskModal
        isOpen={modalOpen}
        task={selectedTask}
        mode={modalMode}
        submitting={modalSubmitting}
        error={modalError}
        onClose={closeModal}
        onSave={handleSaveTask}
        onDelete={handleDeleteTask}
        onClearError={() => setModalError(null)}
      />
    </div>
  );
}
