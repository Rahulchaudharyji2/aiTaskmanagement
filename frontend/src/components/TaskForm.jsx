import { useState, useEffect } from 'react';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];

const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

const VALID_STATUSES = STATUS_OPTIONS.map((o) => o.value);
const VALID_PRIORITIES = PRIORITY_OPTIONS.map((o) => o.value);

function toDateInputValue(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

function validateForm(values) {
  const errors = {};
  if (!values.title.trim()) {
    errors.title = 'Title is required.';
  } else if (values.title.trim().length < 3) {
    errors.title = 'Title must be at least 3 characters.';
  }

  if (!values.description.trim()) {
    errors.description = 'Description is required.';
  }

  if (!VALID_STATUSES.includes(values.status)) {
    errors.status = 'Select a valid status.';
  }

  if (!VALID_PRIORITIES.includes(values.priority)) {
    errors.priority = 'Select a valid priority.';
  }

  if (values.dueDate && Number.isNaN(Date.parse(values.dueDate))) {
    errors.dueDate = 'Enter a valid due date.';
  }

  return errors;
}

export default function TaskForm({
  initialTask = null,
  onSubmit,
  onCancel,
  submitting = false,
  submitLabel,
}) {
  const [values, setValues] = useState({
    title: initialTask?.title || '',
    description: initialTask?.description || '',
    status: initialTask?.status || 'pending',
    priority: initialTask?.priority || 'medium',
    dueDate: toDateInputValue(initialTask?.dueDate),
    createdBy: initialTask?.createdBy || 'user',
  });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  useEffect(() => {
    setValues({
      title: initialTask?.title || '',
      description: initialTask?.description || '',
      status: initialTask?.status || 'pending',
      priority: initialTask?.priority || 'medium',
      dueDate: toDateInputValue(initialTask?.dueDate),
      createdBy: initialTask?.createdBy || 'user',
    });
    setErrors({});
    setTouched({});
  }, [initialTask]);

  const handleChange = (field) => (e) => {
    const next = { ...values, [field]: e.target.value };
    setValues(next);
    if (touched[field]) {
      setErrors(validateForm(next));
    }
  };

  const handleBlur = (field) => () => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setErrors(validateForm(values));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateForm(values);
    setErrors(validationErrors);
    setTouched({
      title: true,
      description: true,
      status: true,
      priority: true,
      dueDate: true,
    });

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    const payload = {
      title: values.title.trim(),
      description: values.description.trim(),
      status: values.status,
      priority: values.priority,
      dueDate: values.dueDate ? new Date(`${values.dueDate}T17:00:00.000Z`).toISOString() : null,
      createdBy: values.createdBy.trim() || 'user',
    };

    await onSubmit?.(payload);
  };

  const inputBase =
    'mt-1 block w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 shadow-xs transition placeholder:text-slate-400 focus:outline-none focus:ring-2';

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor="task-title" className="block text-xs font-medium text-slate-700">
          Title <span className="text-rose-500">*</span>
        </label>
        <input
          id="task-title"
          type="text"
          value={values.title}
          onChange={handleChange('title')}
          onBlur={handleBlur('title')}
          placeholder="e.g., Implement task search filter"
          disabled={submitting}
          className={`${inputBase} ${
            errors.title
              ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20'
          }`}
        />
        {errors.title && <p className="mt-1 text-xs text-rose-600">{errors.title}</p>}
      </div>

      <div>
        <label htmlFor="task-description" className="block text-xs font-medium text-slate-700">
          Description <span className="text-rose-500">*</span>
        </label>
        <textarea
          id="task-description"
          rows={3}
          value={values.description}
          onChange={handleChange('description')}
          onBlur={handleBlur('description')}
          placeholder="Describe scope, acceptance criteria, or context..."
          disabled={submitting}
          className={`${inputBase} resize-y ${
            errors.description
              ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20'
          }`}
        />
        {errors.description && <p className="mt-1 text-xs text-rose-600">{errors.description}</p>}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="task-status" className="block text-xs font-medium text-slate-700">
            Status
          </label>
          <select
            id="task-status"
            value={values.status}
            onChange={handleChange('status')}
            disabled={submitting}
            className={`${inputBase} border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20`}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {errors.status && <p className="mt-1 text-xs text-rose-600">{errors.status}</p>}
        </div>

        <div>
          <label htmlFor="task-priority" className="block text-xs font-medium text-slate-700">
            Priority
          </label>
          <select
            id="task-priority"
            value={values.priority}
            onChange={handleChange('priority')}
            disabled={submitting}
            className={`${inputBase} border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20`}
          >
            {PRIORITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {errors.priority && <p className="mt-1 text-xs text-rose-600">{errors.priority}</p>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="task-due-date" className="block text-xs font-medium text-slate-700">
            Due Date
          </label>
          <input
            id="task-due-date"
            type="date"
            value={values.dueDate}
            onChange={handleChange('dueDate')}
            onBlur={handleBlur('dueDate')}
            disabled={submitting}
            className={`${inputBase} border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20`}
          />
          {errors.dueDate && <p className="mt-1 text-xs text-rose-600">{errors.dueDate}</p>}
        </div>

        <div>
          <label htmlFor="task-created-by" className="block text-xs font-medium text-slate-700">
            Owner / Created By
          </label>
          <input
            id="task-created-by"
            type="text"
            value={values.createdBy}
            onChange={handleChange('createdBy')}
            disabled={submitting}
            placeholder="e.g., alex.morgan"
            className={`${inputBase} border-slate-300 focus:border-indigo-500 focus:ring-indigo-500/20`}
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:opacity-60"
        >
          {submitting && (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          )}
          {submitLabel || (initialTask ? 'Save Changes' : 'Create Task')}
        </button>
      </div>
    </form>
  );
}
