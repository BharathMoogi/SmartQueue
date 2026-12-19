import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getQueueDetailsApi, joinQueueApi } from '../api/queues';
import { useQueueSocket } from '../hooks/useQueueSocket';
import { setCancelToken } from '../utils/cancelTokenStore';

const STATUS_BADGE = {
  open: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  paused: 'bg-amber-50 text-amber-700 border-amber-200',
  closed: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function QueueDetailPage() {
  const { queueId } = useParams();
  const navigate = useNavigate();

  const [queue, setQueue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    getQueueDetailsApi(queueId)
      .then((data) => {
        if (active) setQueue(data);
      })
      .catch((err) => {
        if (active) {
          setLoadError(err.response?.data?.message || 'Queue not found or unable to load.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [queueId]);

  const handleQueueUpdate = useCallback((payload) => {
    if (payload?.queue) {
      setQueue((prev) => (prev ? { ...prev, ...payload.queue } : payload.queue));
    }
  }, []);

  useQueueSocket(queueId, handleQueueUpdate);

  const handleJoin = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);

    try {
      const ticket = await joinQueueApi(queueId, { customerName, customerMobile });
      if (ticket.cancelToken) {
        setCancelToken(ticket.id, ticket.cancelToken);
      }
      navigate(`/tickets/${ticket.id}`);
    } catch (err) {
      const firstDetail = err.response?.data?.details?.[0]?.message;
      setFormError(firstDetail || err.response?.data?.message || 'Unable to join queue. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading queue details…
      </div>
    );
  }

  if (loadError || !queue) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
        <p className="text-sm font-medium text-rose-800">{loadError || 'Queue not found.'}</p>
        <Link to="/queues" className="mt-4 inline-block text-sm font-medium text-indigo-600 hover:underline">
          ← Back to queues
        </Link>
      </div>
    );
  }

  const isOpen = queue.status === 'open';

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link to="/queues" className="inline-flex items-center text-sm font-medium text-indigo-600 hover:text-indigo-500">
        ← Back to all queues
      </Link>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-block rounded-md bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
              Prefix: {queue.prefix}
            </span>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{queue.name}</h1>
            {queue.description && <p className="mt-1 text-sm text-slate-600">{queue.description}</p>}
          </div>
          <span
            className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${
              STATUS_BADGE[queue.status] || STATUS_BADGE.closed
            }`}
          >
            {queue.status}
          </span>
        </div>

        <dl className="mt-6 grid grid-cols-3 gap-4 rounded-xl bg-slate-50 p-4 text-center">
          <div>
            <dt className="text-xs font-medium text-slate-500">Waiting</dt>
            <dd className="mt-1 text-xl font-bold text-slate-900">{queue.waitingCount ?? 0}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Now Serving</dt>
            <dd className="mt-1 text-xl font-bold text-indigo-700">
              {queue.currentlyServing?.ticketNumber || '—'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Avg. Service</dt>
            <dd className="mt-1 text-xl font-bold text-slate-900">
              {Math.max(1, Math.round((queue.avgServiceTimeSec || 300) / 60))}m
            </dd>
          </div>
        </dl>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h2 className="text-lg font-semibold text-slate-900">Join this queue</h2>
        <p className="mt-1 text-sm text-slate-600">
          No account required. Enter your name to receive a digital ticket number.
        </p>

        {!isOpen && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            This queue is currently <span className="font-semibold capitalize">{queue.status}</span> and not accepting new tickets.
          </div>
        )}

        {formError && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {formError}
          </div>
        )}

        <form onSubmit={handleJoin} className="mt-5 space-y-4">
          <div>
            <label htmlFor="customerName" className="block text-sm font-medium text-slate-700">
              Your name <span className="text-rose-500">*</span>
            </label>
            <input
              id="customerName"
              type="text"
              required
              minLength={2}
              maxLength={80}
              disabled={!isOpen || submitting}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Rahul Sharma"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100"
            />
          </div>

          <div>
            <label htmlFor="customerMobile" className="block text-sm font-medium text-slate-700">
              Mobile number <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="customerMobile"
              type="tel"
              disabled={!isOpen || submitting}
              value={customerMobile}
              onChange={(e) => setCustomerMobile(e.target.value)}
              placeholder="e.g. 9876543210"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={!isOpen || submitting}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Joining queue…' : 'Join Queue'}
          </button>
        </form>
      </div>
    </div>
  );
}
