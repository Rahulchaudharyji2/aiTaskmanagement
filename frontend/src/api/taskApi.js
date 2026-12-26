import apiClient from './client.js';

export async function getTasks({ status, priority, q } = {}) {
  const params = {};
  if (status && status !== 'all') params.status = status;
  if (priority && priority !== 'all') params.priority = priority;
  if (q && q.trim() !== '') params.q = q.trim();

  const { data } = await apiClient.get('/api/tasks', { params });
  return data;
}

export async function getTaskById(id) {
  const { data } = await apiClient.get(`/api/tasks/${encodeURIComponent(id)}`);
  return data;
}

export async function createTask(payload) {
  const { data } = await apiClient.post('/api/tasks', payload);
  return data;
}

export async function updateTask(id, payload) {
  const { data } = await apiClient.put(`/api/tasks/${encodeURIComponent(id)}`, payload);
  return data;
}

export async function deleteTask(id) {
  const { data } = await apiClient.delete(`/api/tasks/${encodeURIComponent(id)}`);
  return data;
}
