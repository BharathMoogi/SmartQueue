import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { cancelTicketApi, getQueueDetailsApi, getTicketDetailsApi } from '../api/queues';
import { useQueueSocket } from '../hooks/useQueueSocket';
import { useAuth } from '../context/AuthContext';
import { clearCancelToken, getCancelToken } from '../utils/cancelTokenStore';

const TICKET_STATUS_STYLES = {
  waiting: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  serving: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  completed: 'bg-slate-100 text-slate-600 border-slate-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
  no_show: 'bg-amber-50 text-amber-700 border-amber-200',
};

function formatWaitTime(seconds) {
  if (!seconds || seconds <= 0) return 'Up next';
  const mins = Math.ceil(seconds / 60);
  return mins === 1 ? '~1 min' : `~${mins} mins`;
}

export default function TicketTrackingPage() {
  const { ticketId } = useParams();
  const { isAuthenticated } = useAuth();

  const [ticket, setTicket] = useState(null);
  const [queue, setQueue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const loadTicket = useCallback(async () => {
    try {
      const ticketData = await getTicketDetailsApi(ticketId);
      setTicket(ticketData);
      const queueData = await getQueueDetailsApi(ticketData.queueId);
      setQueue(queueData);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load ticket details.');
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    loadTicket();
  }, [loadTicket]);

  const handleQueueUpdate = useCallback(() => {
    loadTicket();
  }, [loadTicket]);

  useQueueSocket(ticket?.queueId, handleQueueUpdate);

  const guestToken = getCancelToken(ticketId);
  const canAttemptCancel = ticket?.status === 'waiting' && (Boolean(guestToken) || isAuthenticated);

  const handleCancel = async () => {
    setActionError('');
    setCancelling(true);
    try {
      const updated = await cancelTicketApi(ticketId, guestToken);
      clearCancelToken(ticketId);
      setTicket((prev) => (prev ? { ...prev, ...updated } : updated));
    } catch (err) {
      setActionError(err.response?.data?.message || 'Unable to cancel ticket.');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading your ticket…
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
        <p className="text-sm font-medium text-rose-800">{error || 'Ticket not found.'}</p>
        <Link to="/queues" className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:underline">
          ← Browse queues
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <Link to="/queues" className="inline-flex items-center text-sm font-medium text-indigo-600 hover:text-indigo-500">
        ← Back to queues
      </Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {queue?.name || 'Service Queue'}
        </p>

        <div className="mt-3 inline-flex rounded-full border px-3 py-1 text-xs font-semibold capitalize tracking-wide text-slate-700">
          Queue: {queue?.status || 'open'}
        </div>

        <div className="mt-6">
          <p className="text-sm text-slate-500">Your Ticket Number</p>
          <p className="mt-1 text-5xl font-bold tracking-tight text-indigo-600">{ticket.ticketNumber}</p>
        </div>

        <div className="mt-4">
          <span
            className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold capitalize ${
              TICKET_STATUS_STYLES[ticket.status] || TICKET_STATUS_STYLES.waiting
            }`}
          >
            {ticket.status.replace('_', ' ')}
          </span>
        </div>

        {ticket.status === 'serving' && (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            It&apos;s your turn! Please proceed to the counter.
          </div>
        )}

        {ticket.status === 'waiting' && (
          <dl className="mt-6 grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4">
            <div>
              <dt className="text-xs font-medium text-slate-500">Position in line</dt>
              <dd className="mt-1 text-2xl font-bold text-slate-900">#{ticket.position ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-slate-500">Estimated wait</dt>
              <dd className="mt-1 text-2xl font-bold text-slate-900">
                {formatWaitTime(ticket.estimatedWaitSec)}
              </dd>
            </div>
          </dl>
        )}

        {actionError && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {actionError}
          </div>
        )}

        {ticket.status === 'waiting' && canAttemptCancel && (
          <button
            type="button"
            onClick={handleCancel}
            disabled={cancelling}
            className="mt-6 w-full rounded-lg border border-rose-300 bg-white px-4 py-2.5 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {cancelling ? 'Cancelling…' : 'Cancel Ticket'}
          </button>
        )}

        {ticket.status === 'waiting' && !canAttemptCancel && (
          <p className="mt-5 text-xs text-slate-500">
            Guest cancellation is only available in the same browser session where you joined.
          </p>
        )}

        <p className="mt-6 text-xs text-slate-400">
          Live updates are active — this page refreshes automatically when the queue moves.
        </p>
      </div>
    </div>
  );
}
