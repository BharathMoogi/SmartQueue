import { useCallback, useEffect, useState } from 'react';
import {
  callNextTicketApi,
  completeTicketApi,
  listQueuesApi,
  markNoShowApi,
  pauseQueueApi,
  resumeQueueApi,
} from '../api/queues';
import { useQueueSocket } from '../hooks/useQueueSocket';

const STATUS_BADGE = {
  open: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  paused: 'bg-amber-50 text-amber-700 border-amber-200',
  closed: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function StaffDashboardPage() {
  const [queues, setQueues] = useState([]);
  const [selectedQueueId, setSelectedQueueId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadQueues = useCallback(async () => {
    try {
      const data = await listQueuesApi();
      setQueues(data);
      setSelectedQueueId((prev) => prev || data[0]?.id || '');
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load queues.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueues();
  }, [loadQueues]);

  const handleQueueUpdate = useCallback((payload) => {
    if (!payload?.queue) return;
    setQueues((prev) =>
      prev.map((q) => (q.id === payload.queue.id ? { ...q, ...payload.queue } : q)),
    );
  }, []);

  useQueueSocket(selectedQueueId, handleQueueUpdate);

  const selectedQueue = queues.find((q) => q.id === selectedQueueId) || null;

  const runAction = async (label, fn, successMessage) => {
    setError('');
    setSuccess('');
    setBusyAction(label);
    try {
      await fn();
      await loadQueues();
      setSuccess(successMessage);
    } catch (err) {
      setError(err.response?.data?.message || `Action failed: ${label}`);
    } finally {
      setBusyAction('');
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading staff console…
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Staff Console</h1>
          <p className="mt-1 text-sm text-slate-600">
            Call the next waiting customer, complete tickets, mark no-shows, or pause queues in real time.
          </p>
        </div>
        <button
          type="button"
          onClick={loadQueues}
          disabled={Boolean(busyAction)}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60"
        >
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      {queues.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-base font-medium text-slate-900">No queues available</p>
          <p className="mt-1 text-sm text-slate-500">Ask an administrator to create a queue first.</p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Queue selector list */}
          <div className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Queues</h2>
            {queues.map((q) => {
              const active = q.id === selectedQueueId;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setSelectedQueueId(q.id);
                    setError('');
                    setSuccess('');
                  }}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    active
                      ? 'border-indigo-500 bg-indigo-50/70 shadow-sm'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{q.name}</span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-xs font-medium capitalize ${
                        STATUS_BADGE[q.status] || STATUS_BADGE.closed
                      }`}
                    >
                      {q.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Waiting: <span className="font-semibold text-slate-700">{q.waitingCount ?? 0}</span> · Serving:{' '}
                    <span className="font-semibold text-indigo-700">
                      {q.currentlyServing?.ticketNumber || '—'}
                    </span>
                  </p>
                </button>
              );
            })}
          </div>

          {/* Active queue controls */}
          {selectedQueue && (
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <span className="inline-block rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                    Prefix: {selectedQueue.prefix}
                  </span>
                  <h2 className="mt-1 text-xl font-bold text-slate-900">{selectedQueue.name}</h2>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${
                    STATUS_BADGE[selectedQueue.status] || STATUS_BADGE.closed
                  }`}
                >
                  {selectedQueue.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 text-center">
                <div>
                  <p className="text-xs font-medium text-slate-500">Waiting in Line</p>
                  <p className="mt-1 text-3xl font-bold text-slate-900">{selectedQueue.waitingCount ?? 0}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Currently Serving</p>
                  <p className="mt-1 text-3xl font-bold text-indigo-600">
                    {selectedQueue.currentlyServing?.ticketNumber || '—'}
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={
                    Boolean(busyAction) ||
                    selectedQueue.status === 'closed' ||
                    Boolean(selectedQueue.currentlyServing) ||
                    (selectedQueue.waitingCount ?? 0) === 0
                  }
                  onClick={() =>
                    runAction(
                      'call-next',
                      () => callNextTicketApi(selectedQueue.id),
                      'Next customer called.',
                    )
                  }
                  className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-2"
                >
                  {busyAction === 'call-next' ? 'Calling next…' : 'Call Next'}
                </button>

                <button
                  type="button"
                  disabled={Boolean(busyAction) || !selectedQueue.currentlyServing}
                  onClick={() =>
                    runAction(
                      'complete',
                      () => completeTicketApi(selectedQueue.currentlyServing.id),
                      `Ticket ${selectedQueue.currentlyServing.ticketNumber} marked as completed.`,
                    )
                  }
                  className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busyAction === 'complete' ? 'Completing…' : 'Mark Completed'}
                </button>

                <button
                  type="button"
                  disabled={Boolean(busyAction) || !selectedQueue.currentlyServing}
                  onClick={() =>
                    runAction(
                      'no-show',
                      () => markNoShowApi(selectedQueue.currentlyServing.id),
                      `Ticket ${selectedQueue.currentlyServing.ticketNumber} marked as no-show.`,
                    )
                  }
                  className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-800 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busyAction === 'no-show' ? 'Updating…' : 'Mark No-show'}
                </button>

                {selectedQueue.status === 'open' && (
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      runAction(
                        'pause',
                        () => pauseQueueApi(selectedQueue.id),
                        'Queue paused.',
                      )
                    }
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-2"
                  >
                    {busyAction === 'pause' ? 'Pausing…' : 'Pause Queue'}
                  </button>
                )}

                {selectedQueue.status === 'paused' && (
                  <button
                    type="button"
                    disabled={Boolean(busyAction)}
                    onClick={() =>
                      runAction(
                        'resume',
                        () => resumeQueueApi(selectedQueue.id),
                        'Queue resumed.',
                      )
                    }
                    className="rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2.5 text-sm font-medium text-indigo-700 transition-colors hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-2"
                  >
                    {busyAction === 'resume' ? 'Resuming…' : 'Resume Queue'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
