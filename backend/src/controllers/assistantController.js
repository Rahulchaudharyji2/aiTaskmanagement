import { handleChat } from '../services/assistantService.js';

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export async function chatWithAssistant(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      res.status(400).json({ error: 'Request body must be a JSON object' });
      return;
    }

    const { message, confirm, pendingActionId, idempotencyKey } = req.body;
    const errors = [];

    if (confirm !== undefined && typeof confirm !== 'boolean') {
      errors.push('confirm must be a boolean');
    }

    if (pendingActionId !== undefined && pendingActionId !== null && typeof pendingActionId !== 'string') {
      errors.push('pendingActionId must be a string or null');
    }

    if (idempotencyKey !== undefined && idempotencyKey !== null && typeof idempotencyKey !== 'string') {
      errors.push('idempotencyKey must be a string or null');
    }

    const hasPendingAction = typeof pendingActionId === 'string' && pendingActionId.trim() !== '';
    const hasMessage = typeof message === 'string' && message.trim() !== '';

    if (!hasPendingAction && !hasMessage) {
      errors.push('message is required and must be a non-empty string');
    }

    if (errors.length > 0) {
      res.status(400).json({ error: 'Validation failed', details: errors });
      return;
    }

    const result = await handleChat({
      message: hasMessage ? message.trim() : '',
      confirm,
      pendingActionId: hasPendingAction ? pendingActionId.trim() : null,
      idempotencyKey:
        typeof idempotencyKey === 'string' && idempotencyKey.trim() !== ''
          ? idempotencyKey.trim()
          : null,
    });

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}
