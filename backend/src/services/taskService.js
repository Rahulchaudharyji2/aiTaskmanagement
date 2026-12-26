import { randomUUID } from 'node:crypto';
import { tasks } from '../data/tasksStore.js';

export function getAllTasks({ status, priority, q } = {}) {
  let result = tasks;

  if (status) {
    result = result.filter((task) => task.status === status);
  }

  if (priority) {
    result = result.filter((task) => task.priority === priority);
  }

  if (q && q.trim() !== '') {
    const query = q.trim().toLowerCase();
    result = result.filter(
      (task) =>
        task.title.toLowerCase().includes(query) ||
        task.description.toLowerCase().includes(query) ||
        (task.createdBy && task.createdBy.toLowerCase().includes(query))
    );
  }

  return result;
}

export function getTaskById(id) {
  return tasks.find((task) => task.id === id) || null;
}

export function createTask({
  title,
  description,
  status = 'pending',
  priority = 'medium',
  dueDate = null,
  createdBy = 'user',
}) {
  const now = new Date().toISOString();
  const newTask = {
    id: randomUUID(),
    title: title.trim(),
    description: description.trim(),
    status,
    priority,
    dueDate: dueDate === '' ? null : dueDate,
    createdAt: now,
    updatedAt: now,
    createdBy: createdBy ? createdBy.trim() : 'user',
  };

  tasks.push(newTask);
  return newTask;
}

export function updateTask(id, updates) {
  const index = tasks.findIndex((task) => task.id === id);
  if (index === -1) {
    return null;
  }

  const existing = tasks[index];
  const updatedTask = {
    ...existing,
    ...(updates.title !== undefined && { title: updates.title.trim() }),
    ...(updates.description !== undefined && {
      description: updates.description.trim(),
    }),
    ...(updates.status !== undefined && { status: updates.status }),
    ...(updates.priority !== undefined && { priority: updates.priority }),
    ...(updates.dueDate !== undefined && {
      dueDate: updates.dueDate === '' ? null : updates.dueDate,
    }),
    ...(updates.createdBy !== undefined && {
      createdBy: updates.createdBy.trim(),
    }),
    updatedAt: new Date().toISOString(),
  };

  tasks[index] = updatedTask;
  return updatedTask;
}

export function deleteTask(id) {
  const index = tasks.findIndex((task) => task.id === id);
  if (index === -1) {
    return null;
  }

  const [deleted] = tasks.splice(index, 1);
  return deleted;
}
