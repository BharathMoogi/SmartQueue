/**
 * In-memory store for guest cancellation tokens.
 * Tokens are intentionally never persisted to localStorage, sessionStorage, URLs, or logs.
 */
const cancelTokens = new Map();

export function setCancelToken(ticketId, token) {
  if (ticketId && token) {
    cancelTokens.set(ticketId, token);
  }
}

export function getCancelToken(ticketId) {
  return cancelTokens.get(ticketId) || null;
}

export function clearCancelToken(ticketId) {
  cancelTokens.delete(ticketId);
}
