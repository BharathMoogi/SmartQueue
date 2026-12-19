import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listQueuesApi } from '../api/queues';

const STATUS_BADGE = {
  open: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  paused: 'bg-amber-50 text-amber-700 border-amber-200',
  closed: 'bg-slate-100 text-slate-600 border-slate-200',
};

function formatAvgTime(seconds) {
  const mins = Math.max(1, Math.round((seconds || 300) / 60));
  return `${mins} min/person`;
}

export default function QueuesPage() {
  const [queues, setQueues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    listQueuesApi()
      .then((data) => {
        if (active) setQueues(data);
      })
      .catch((err) => {
        if (active) {
          setError(err.response?.data?.message || 'Unable to load queues. Please try again.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Available Queues</h1>
          <p className="mt-1 text-sm text-slate-600">
            Select a queue to view live status and join as a guest.
          </p>
        </div>
      </div>

      {loading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading queues…
        </div>
      )}

      {!loading && error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {!loading && !error && queues.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-base font-medium text-slate-900">No queues available yet</p>
          <p className="mt-1 text-sm text-slate-500">
            Check back once an administrator creates a service queue.
          </p>
        </div>
      )}

      {!loading && !error && queues.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {queues.map((queue) => (
            <div
              key={queue.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-block rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                      {queue.prefix}
                    </span>
                    <h2 className="mt-2 text-lg font-semibold text-slate-900">{queue.name}</h2>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
                      STATUS_BADGE[queue.status] || STATUS_BADGE.closed
                    }`}
                  >
                    {queue.status}
                  </span>
                </div>

                {queue.description && (
                  <p className="mt-2 text-sm text-slate-600 line-clamp-2">{queue.description}</p>
                )}

                <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Waiting</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">{queue.waitingCount ?? 0}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Now Serving</dt>
                    <dd className="mt-0.5 font-semibold text-indigo-700">
                      {queue.currentlyServing?.ticketNumber || '—'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                <span className="text-xs text-slate-500">{formatAvgTime(queue.avgServiceTimeSec)}</span>
                <Link
                  to={`/queues/${queue.id}`}
                  className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
                >
                  {queue.status === 'open' ? 'View & Join' : 'View Details'}
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
