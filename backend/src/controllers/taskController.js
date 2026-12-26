import * as taskService from '../services/taskService.js';

export function listTasks(req, res, next) {
  try {
    const { status, priority, q } = req.query;
    const tasks = taskService.getAllTasks({ status, priority, q });
    res.status(200).json(tasks);
  } catch (err) {
    next(err);
  }
}

export function getTask(req, res, next) {
  try {
    const task = taskService.getTaskById(req.params.id);
    if (!task) {
      res.status(404).json({ error: `Task with id "${req.params.id}" not found` });
      return;
    }
    res.status(200).json(task);
  } catch (err) {
    next(err);
  }
}

export function createTask(req, res, next) {
  try {
    const task = taskService.createTask(req.body);
    res.status(201).json(task);
  } catch (err) {
    next(err);
  }
}

export function updateTask(req, res, next) {
  try {
    const updated = taskService.updateTask(req.params.id, req.body);
    if (!updated) {
      res.status(404).json({ error: `Task with id "${req.params.id}" not found` });
      return;
    }
    res.status(200).json(updated);
  } catch (err) {
    next(err);
  }
}

export function deleteTask(req, res, next) {
  try {
    const deleted = taskService.deleteTask(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: `Task with id "${req.params.id}" not found` });
      return;
    }
    res.status(200).json({ message: 'Task deleted successfully', task: deleted });
  } catch (err) {
    next(err);
  }
}
