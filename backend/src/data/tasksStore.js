export const VALID_STATUSES = ['pending', 'in_progress', 'completed'];
export const VALID_PRIORITIES = ['low', 'medium', 'high'];

export const idempotencyStore = new Map();
export const pendingActions = new Map();

export const tasks = [
  {
    id: 'task-1',
    title: 'Design REST API contract for task management',
    description:
      'Define endpoint paths, request/response schemas, query filters, and HTTP status codes for the task manager service.',
    status: 'completed',
    priority: 'high',
    dueDate: '2026-12-28T17:00:00.000Z',
    createdAt: '2026-12-20T09:00:00.000Z',
    updatedAt: '2026-12-22T14:30:00.000Z',
    createdBy: 'alex.morgan',
  },
  {
    id: 'task-2',
    title: 'Implement task filtering and search bar in UI',
    description:
      'Connect status dropdown, priority selector, and debounced search input to GET /api/tasks query parameters.',
    status: 'in_progress',
    priority: 'high',
    dueDate: '2027-01-03T18:00:00.000Z',
    createdAt: '2026-12-21T11:15:00.000Z',
    updatedAt: '2026-12-25T16:45:00.000Z',
    createdBy: 'priya.patel',
  },
  {
    id: 'task-3',
    title: 'Add inline validation feedback on task form',
    description:
      'Display clear error messages for missing title or description and highlight invalid priority or status selections.',
    status: 'pending',
    priority: 'medium',
    dueDate: '2027-01-06T12:00:00.000Z',
    createdAt: '2026-12-23T08:20:00.000Z',
    updatedAt: '2026-12-23T08:20:00.000Z',
    createdBy: 'daniel.kim',
  },
  {
    id: 'task-4',
    title: 'Document local setup and environment variables',
    description:
      'Write quickstart instructions covering PORT, CORS_ORIGIN, FORCE_TOOL_FAILURE, and example curl requests for all endpoints.',
    status: 'pending',
    priority: 'low',
    dueDate: '2027-01-10T17:00:00.000Z',
    createdAt: '2026-12-24T13:10:00.000Z',
    updatedAt: '2026-12-24T13:10:00.000Z',
    createdBy: 'maya.lin',
  },
];
