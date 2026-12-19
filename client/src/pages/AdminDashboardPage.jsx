import { useCallback, useEffect, useState } from 'react';
import {
  closeQueueApi,
  createQueueApi,
  getOperationalMetricsApi,
  listQueuesApi,
  pauseQueueApi,
  resumeQueueApi,
} from '../api/queues';

const STATUS_BADGE = {
  open: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  paused: 'bg-amber-50 text-amber-700 border-amber-200',
  closed: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function AdminDashboardPage() {
  const [queues, setQueues] = useState([]);
  const [metrics, setMetrics] = useState({ waiting: 0, serving: 0, completed: 0, no_show: 0 });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Create queue form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [prefix, setPrefix] = useState('');
  const [avgServiceTimeMin, setAvgServiceTimeMin] = useState('5');
  const [creating, setCreating] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [queueList, metricData] = await Promise.all([
        listQueuesApi(),
        getOperationalMetricsApi(),
      ]);
      setQueues(queueList);
      setMetrics(metricData);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load admin dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateQueue = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setCreating(true);

    try {
      const avgServiceTimeSec = Math.max(30, Math.round(Number(avgServiceTimeMin) * 60));
      await createQueueApi({
        name: name.trim(),
        description: description.trim(),
        prefix: prefix.trim().toUpperCase(),
        avgServiceTimeSec,
      });
      setName('');
      setDescription('');
      setPrefix('');
      setAvgServiceTimeMin('5');
      setSuccess('Queue created successfully.');
      await loadData();
    } catch (err) {
      const firstDetail = err.response?.data?.details?.[0]?.message;
      setError(firstDetail || err.response?.data?.message || 'Unable to create queue.');
    } finally {
      setCreating(false);
    }
  };

  const handleStatusAction = async (queue, action) => {
    if (action === 'close') {
      const confirmed = window.confirm(
        `Close "${queue.name}" permanently? Closed queues cannot be reopened.`,
      );
      if (!confirmed) return;
    }

    setError('');
    setSuccess('');
    setBusyId(`${queue.id}:${action}`);

    try {
      if (action === 'pause') await pauseQueueApi(queue.id);
      if (action === 'resume') await resumeQueueApi(queue.id);
      if (action === 'close') await closeQueueApi(queue.id);
      setSuccess(`Queue "${queue.name}" updated (${action}).`);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || `Unable to ${action} queue.`);
    } finally {
      setBusyId('');
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading admin console…
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Admin Console</h1>
          <p className="mt-1 text-sm text-slate-600">
            Create queues, manage availability, and monitor operational metrics.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          Refresh
        </button>
      </div>

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: 'Total Waiting', value: metrics.waiting, tone: 'text-indigo-600' },
          { label: 'Currently Serving', value: metrics.serving, tone: 'text-emerald-600' },
          { label: 'Completed', value: metrics.completed, tone: 'text-slate-900' },
          { label: 'No-show', value: metrics.no_show, tone: 'text-amber-600' },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-medium text-slate-500">{card.label}</p>
            <p className={`mt-1 text-3xl font-bold ${card.tone}`}>{card.value}</p>
          </div>
        ))}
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

      {/* Create Queue Form */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Create New Queue</h2>
        <form onSubmit={handleCreateQueue} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="q-name" className="block text-sm font-medium text-slate-700">
              Queue name <span className="text-rose-500">*</span>
            </label>
            <input
              id="q-name"
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. General OPD"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="q-prefix" className="block text-sm font-medium text-slate-700">
                Prefix <span className="text-rose-500">*</span>
              </label>
              <input
                id="q-prefix"
                type="text"
                required
                minLength={1}
                maxLength={6}
                pattern="[A-Za-z0-9]+"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value.toUpperCase())}
                placeholder="A"
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label htmlFor="q-avg" className="block text-sm font-medium text-slate-700">
                Avg. min/person
              </label>
              <input
                id="q-avg"
                type="number"
                required
                min={1}
                max={240}
                value={avgServiceTimeMin}
                onChange={(e) => setAvgServiceTimeMin(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="q-desc" className="block text-sm font-medium text-slate-700">
              Description <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="q-desc"
              type="text"
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description for visitors"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {creating ? 'Creating…' : 'Create Queue'}
            </button>
          </div>
        </form>
      </section>

      {/* Queue List & Controls */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">All Queues</h2>
        {queues.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            No queues created yet. Use the form above to create your first queue.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Queue</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Waiting</th>
                  <th className="px-4 py-3">Serving</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {queues.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900">{q.name}</span>
                      <span className="ml-2 rounded bg-indigo-50 px-1.5 py-0.5 text-xs font-medium text-indigo-700">
                        {q.prefix}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
                          STATUS_BADGE[q.status] || STATUS_BADGE.closed
                        }`}
                      >
                        {q.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700">{q.waitingCount ?? 0}</td>
                    <td className="px-4 py-3 font-medium text-indigo-700">
                      {q.currentlyServing?.ticketNumber || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        {q.status === 'open' && (
                          <button
                            type="button"
                            disabled={Boolean(busyId)}
                            onClick={() => handleStatusAction(q, 'pause')}
                            className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                          >
                            Pause
                          </button>
                        )}
                        {q.status === 'paused' && (
                          <button
                            type="button"
                            disabled={Boolean(busyId)}
                            onClick={() => handleStatusAction(q, 'resume')}
                            className="rounded-md border border-indigo-300 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                          >
                            Resume
                          </button>
                        )}
                        {q.status !== 'closed' && (
                          <button
                            type="button"
                            disabled={Boolean(busyId)}
                            onClick={() => handleStatusAction(q, 'close')}
                            className="rounded-md border border-rose-300 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                          >
                            Close
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
