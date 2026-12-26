import { Router } from 'express';
import {
  listTasks,
  getTask,
  createTask,
  updateTask,
  deleteTask,
} from '../controllers/taskController.js';
import {
  validateTaskQuery,
  validateCreateTask,
  validateUpdateTask,
} from '../middleware/validate.js';

const router = Router();

router.get('/', validateTaskQuery, listTasks);
router.get('/:id', getTask);
router.post('/', validateCreateTask, createTask);
router.put('/:id', validateUpdateTask, updateTask);
router.delete('/:id', deleteTask);

export default router;
