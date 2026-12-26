import apiClient from './client.js';

export async function sendAssistantMessage({
  message,
  confirm,
  pendingActionId,
  idempotencyKey,
} = {}) {
  const payload = {};
  if (message !== undefined && message !== '') payload.message = message;
  if (typeof confirm === 'boolean') payload.confirm = confirm;
  if (pendingActionId) payload.pendingActionId = pendingActionId;
  if (idempotencyKey) payload.idempotencyKey = idempotencyKey;

  const { data } = await apiClient.post('/api/assistant/chat', payload);
  return data;
}
