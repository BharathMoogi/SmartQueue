import apiClient from './client';

export async function listQueuesApi() {
  const { data } = await apiClient.get('/queues');
  return data.queues;
}

export async function getQueueDetailsApi(queueId) {
  const { data } = await apiClient.get(`/queues/${queueId}`);
  return data.queue;
}

export async function joinQueueApi(queueId, { customerName, customerMobile }) {
  const payload = { customerName };
  if (customerMobile?.trim()) {
    payload.customerMobile = customerMobile.trim();
  }
  const { data } = await apiClient.post(`/queues/${queueId}/join`, payload);
  return data.ticket;
}

export async function getTicketDetailsApi(ticketId) {
  const { data } = await apiClient.get(`/tickets/${ticketId}`);
  return data.ticket;
}

export async function getTicketPositionApi(ticketId) {
  const { data } = await apiClient.get(`/tickets/${ticketId}/position`);
  return data;
}

export async function cancelTicketApi(ticketId, cancelToken) {
  const headers = cancelToken ? { 'x-cancel-token': cancelToken } : {};
  const { data } = await apiClient.patch(`/tickets/${ticketId}/cancel`, {}, { headers });
  return data.ticket;
}

// Staff & Admin APIs
export async function createQueueApi(payload) {
  const { data } = await apiClient.post('/queues', payload);
  return data.queue;
}

export async function pauseQueueApi(queueId) {
  const { data } = await apiClient.patch(`/queues/${queueId}/pause`);
  return data.queue;
}

export async function resumeQueueApi(queueId) {
  const { data } = await apiClient.patch(`/queues/${queueId}/resume`);
  return data.queue;
}

export async function closeQueueApi(queueId) {
  const { data } = await apiClient.patch(`/queues/${queueId}/close`);
  return data.queue;
}

export async function callNextTicketApi(queueId) {
  const { data } = await apiClient.post(`/queues/${queueId}/call-next`);
  return data.ticket;
}

export async function completeTicketApi(ticketId) {
  const { data } = await apiClient.patch(`/tickets/${ticketId}/complete`);
  return data.ticket;
}

export async function markNoShowApi(ticketId) {
  const { data } = await apiClient.patch(`/tickets/${ticketId}/no-show`);
  return data.ticket;
}

export async function getOperationalMetricsApi() {
  const { data } = await apiClient.get('/queues/metrics');
  return data.metrics;
}
