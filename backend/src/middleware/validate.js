import { VALID_STATUSES, VALID_PRIORITIES } from '../data/tasksStore.js';

function isValidDateString(value) {
  if (typeof value !== 'string') {
    return false;
  }
  const timestamp = Date.parse(value);
  return !Number.isNaN(timestamp);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function validateTaskQuery(req, res, next) {
  const { status, priority, q } = req.query;
  const errors = [];

  if (status !== undefined && status !== '' && !VALID_STATUSES.includes(status)) {
    errors.push(`status must be one of: ${VALID_STATUSES.join(', ')}`);
  }

  if (priority !== undefined && priority !== '' && !VALID_PRIORITIES.includes(priority)) {
    errors.push(`priority must be one of: ${VALID_PRIORITIES.join(', ')}`);
  }

  if (q !== undefined && typeof q !== 'string') {
    errors.push('q must be a string');
  }

  if (errors.length > 0) {
    res.status(400).json({ error: 'Invalid query parameters', details: errors });
    return;
  }

  next();
}

export function validateCreateTask(req, res, next) {
  if (!isPlainObject(req.body)) {
    res.status(400).json({ error: 'Request body must be a JSON object' });
    return;
  }

  const { title, description, status, priority, dueDate, createdBy } = req.body;
  const errors = [];

  if (typeof title !== 'string' || title.trim() === '') {
    errors.push('title is required and must be a non-empty string');
  }

  if (typeof description !== 'string' || description.trim() === '') {
    errors.push('description is required and must be a non-empty string');
  }

  if (status !== undefined && !VALID_STATUSES.includes(status)) {
    errors.push(`status must be one of: ${VALID_STATUSES.join(', ')}`);
  }

  if (priority !== undefined && !VALID_PRIORITIES.includes(priority)) {
    errors.push(`priority must be one of: ${VALID_PRIORITIES.join(', ')}`);
  }

  if (dueDate !== undefined && dueDate !== null && dueDate !== '' && !isValidDateString(dueDate)) {
    errors.push('dueDate must be a valid date string or null');
  }

  if (createdBy !== undefined && typeof createdBy !== 'string') {
    errors.push('createdBy must be a string');
  }

  if (errors.length > 0) {
    res.status(400).json({ error: 'Validation failed', details: errors });
    return;
  }

  next();
}

export function validateUpdateTask(req, res, next) {
  if (!isPlainObject(req.body)) {
    res.status(400).json({ error: 'Request body must be a JSON object' });
    return;
  }

  const { title, description, status, priority, dueDate, createdBy } = req.body;
  const errors = [];

  if (title !== undefined && (typeof title !== 'string' || title.trim() === '')) {
    errors.push('title must be a non-empty string');
  }

  if (
    description !== undefined &&
    (typeof description !== 'string' || description.trim() === '')
  ) {
    errors.push('description must be a non-empty string');
  }

  if (status !== undefined && !VALID_STATUSES.includes(status)) {
    errors.push(`status must be one of: ${VALID_STATUSES.join(', ')}`);
  }

  if (priority !== undefined && !VALID_PRIORITIES.includes(priority)) {
    errors.push(`priority must be one of: ${VALID_PRIORITIES.join(', ')}`);
  }

  if (dueDate !== undefined && dueDate !== null && dueDate !== '' && !isValidDateString(dueDate)) {
    errors.push('dueDate must be a valid date string or null');
  }

  if (createdBy !== undefined && typeof createdBy !== 'string') {
    errors.push('createdBy must be a string');
  }

  if (errors.length > 0) {
    res.status(400).json({ error: 'Validation failed', details: errors });
    return;
  }

  next();
}
