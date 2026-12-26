import { Type } from '@google/genai';
import * as taskService from './taskService.js';

const VALID_STATUSES = ['pending', 'in_progress', 'completed'];
const VALID_PRIORITIES = ['low', 'medium', 'high'];

function checkSimulatedFailure() {
  if (process.env.FORCE_TOOL_FAILURE === 'true') {
    return { error: 'Simulated tool failure' };
  }
  return null;
}

function isValidDateString(value) {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

export function list_tasks({ status, priority, q } = {}) {
  const failure = checkSimulatedFailure();
  if (failure) return failure;

  if (status !== undefined && status !== '' && !VALID_STATUSES.includes(status)) {
    return { error: `Invalid status "${status}". Must be one of: ${VALID_STATUSES.join(', ')}` };
  }
  if (priority !== undefined && priority !== '' && !VALID_PRIORITIES.includes(priority)) {
    return {
      error: `Invalid priority "${priority}". Must be one of: ${VALID_PRIORITIES.join(', ')}`,
    };
  }

  return { tasks: taskService.getAllTasks({ status, priority, q }) };
}

export function get_task({ id } = {}) {
  const failure = checkSimulatedFailure();
  if (failure) return failure;

  if (typeof id !== 'string' || id.trim() === '') {
    return { error: 'Task id is required' };
  }

  const task = taskService.getTaskById(id.trim());
  if (!task) {
    return { error: `Task with id "${id}" not found` };
  }

  return { task };
}

export function create_task({
  title,
  description,
  status = 'pending',
  priority = 'medium',
  dueDate = null,
  createdBy = 'ai-assistant',
} = {}) {
  const failure = checkSimulatedFailure();
  if (failure) return failure;

  if (typeof title !== 'string' || title.trim() === '') {
    return { error: 'title is required and must be a non-empty string' };
  }
  if (typeof description !== 'string' || description.trim() === '') {
    return { error: 'description is required and must be a non-empty string' };
  }
  if (!VALID_STATUSES.includes(status)) {
    return { error: `Invalid status "${status}". Must be one of: ${VALID_STATUSES.join(', ')}` };
  }
  if (!VALID_PRIORITIES.includes(priority)) {
    return {
      error: `Invalid priority "${priority}". Must be one of: ${VALID_PRIORITIES.join(', ')}`,
    };
  }
  if (dueDate !== null && dueDate !== '' && !isValidDateString(dueDate)) {
    return { error: 'dueDate must be a valid ISO date string or null' };
  }

  const task = taskService.createTask({
    title,
    description,
    status,
    priority,
    dueDate: dueDate === '' ? null : dueDate,
    createdBy: createdBy && createdBy.trim() ? createdBy : 'ai-assistant',
  });

  return { task };
}

export function update_task({ id, title, description, status, priority, dueDate, createdBy } = {}) {
  const failure = checkSimulatedFailure();
  if (failure) return failure;

  if (typeof id !== 'string' || id.trim() === '') {
    return { error: 'Task id is required' };
  }
  if (title !== undefined && (typeof title !== 'string' || title.trim() === '')) {
    return { error: 'title must be a non-empty string' };
  }
  if (description !== undefined && (typeof description !== 'string' || description.trim() === '')) {
    return { error: 'description must be a non-empty string' };
  }
  if (status !== undefined && !VALID_STATUSES.includes(status)) {
    return { error: `Invalid status "${status}". Must be one of: ${VALID_STATUSES.join(', ')}` };
  }
  if (priority !== undefined && !VALID_PRIORITIES.includes(priority)) {
    return {
      error: `Invalid priority "${priority}". Must be one of: ${VALID_PRIORITIES.join(', ')}`,
    };
  }
  if (dueDate !== undefined && dueDate !== null && dueDate !== '' && !isValidDateString(dueDate)) {
    return { error: 'dueDate must be a valid ISO date string or null' };
  }

  const updates = {};
  if (title !== undefined) updates.title = title;
  if (description !== undefined) updates.description = description;
  if (status !== undefined) updates.status = status;
  if (priority !== undefined) updates.priority = priority;
  if (dueDate !== undefined) updates.dueDate = dueDate;
  if (createdBy !== undefined) updates.createdBy = createdBy;

  const task = taskService.updateTask(id.trim(), updates);
  if (!task) {
    return { error: `Task with id "${id}" not found` };
  }

  return { task };
}

export function delete_task({ id } = {}) {
  const failure = checkSimulatedFailure();
  if (failure) return failure;

  if (typeof id !== 'string' || id.trim() === '') {
    return { error: 'Task id is required' };
  }

  const deleted = taskService.deleteTask(id.trim());
  if (!deleted) {
    return { error: `Task with id "${id}" not found` };
  }

  return { message: 'Task deleted successfully', task: deleted };
}

export const toolHandlers = {
  list_tasks,
  get_task,
  create_task,
  update_task,
  delete_task,
};

export const toolDeclarations = [
  {
    name: 'list_tasks',
    description: 'List tasks from the task store with optional filters for status, priority, and search query q.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        status: {
          type: Type.STRING,
          enum: VALID_STATUSES,
          description: 'Filter tasks by status.',
        },
        priority: {
          type: Type.STRING,
          enum: VALID_PRIORITIES,
          description: 'Filter tasks by priority.',
        },
        q: {
          type: Type.STRING,
          description: 'Case-insensitive keyword search across title, description, and createdBy.',
        },
      },
    },
  },
  {
    name: 'get_task',
    description: 'Retrieve a single task by its id.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: {
          type: Type.STRING,
          description: 'The unique ID of the task.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'create_task',
    description: 'Create a new task. Requires title and description.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: {
          type: Type.STRING,
          description: 'Concise action-oriented title for the task.',
        },
        description: {
          type: Type.STRING,
          description: 'Detailed description of the task.',
        },
        status: {
          type: Type.STRING,
          enum: VALID_STATUSES,
          description: 'Initial status (defaults to pending).',
        },
        priority: {
          type: Type.STRING,
          enum: VALID_PRIORITIES,
          description: 'Task priority (defaults to medium).',
        },
        dueDate: {
          type: Type.STRING,
          description: 'Optional ISO 8601 due date string.',
        },
        createdBy: {
          type: Type.STRING,
          description: 'Creator identifier (defaults to ai-assistant).',
        },
      },
      required: ['title', 'description'],
    },
  },
  {
    name: 'update_task',
    description: 'Update one or more fields of an existing task by id.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: {
          type: Type.STRING,
          description: 'The unique ID of the task to update.',
        },
        title: {
          type: Type.STRING,
          description: 'Updated title.',
        },
        description: {
          type: Type.STRING,
          description: 'Updated description.',
        },
        status: {
          type: Type.STRING,
          enum: VALID_STATUSES,
          description: 'Updated status.',
        },
        priority: {
          type: Type.STRING,
          enum: VALID_PRIORITIES,
          description: 'Updated priority.',
        },
        dueDate: {
          type: Type.STRING,
          description: 'Updated ISO 8601 due date string.',
        },
        createdBy: {
          type: Type.STRING,
          description: 'Updated creator identifier.',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'delete_task',
    description: 'Request deletion of a task by id. Deletion requires explicit user confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        id: {
          type: Type.STRING,
          description: 'The unique ID of the task to delete.',
        },
      },
      required: ['id'],
    },
  },
];

export function executeTool(name, args = {}) {
  const failure = checkSimulatedFailure();
  if (failure) return failure;

  const handler = toolHandlers[name];
  if (!handler) {
    return { error: `Unknown tool "${name}"` };
  }

  try {
    return handler(args);
  } catch (err) {
    return { error: err?.message || `Tool "${name}" failed` };
  }
}
