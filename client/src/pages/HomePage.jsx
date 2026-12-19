import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listQueuesApi } from '../api/queues';

const FEATURES = [
  {
    title: 'Digital Tickets',
    description:
      'Guests join any open queue with just their name and receive a unique sequential ticket number—no account required.',
  },
  {
    title: 'Real-Time Updates',
    description:
      'Live Socket.IO room sync updates your queue position and estimated waiting time automatically as lines move.',
  },
  {
    title: 'Staff Queue Management',
    description:
      'Dedicated staff console to call the next customer, mark tickets completed or no-show, and pause or resume queues.',
  },
  {
    title: 'Admin Analytics',
    description:
      'Create and configure service queues while monitoring waiting, serving, completed, and no-show counts.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Browse a queue',
    description: 'View available service queues, live waiting counts, and current queue status.',
  },
  {
    step: '02',
    title: 'Join and receive your digital ticket',
    description: 'Enter your name (and optional mobile number) to get an instant sequential ticket.',
  },
  {
    step: '03',
    title: 'Track your turn in real time',
    description: 'Watch your position and estimated wait time update live until you are called.',
  },
];

export default function HomePage() {
  const [queues, setQueues] = useState([]);
  const [loadingQueues, setLoadingQueues] = useState(true);

  useEffect(() => {
    let active = true;
    listQueuesApi()
      .then((data) => {
        if (active) setQueues(data);
      })
      .catch(() => {
        if (active) setQueues([]);
      })
      .finally(() => {
        if (active) setLoadingQueues(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const primaryQueue = queues[0] || null;
  const totalWaiting = queues.reduce((sum, q) => sum + (q.waitingCount ?? 0), 0);

  return (
    <div className="space-y-20 py-4 sm:py-8">
      {/* Hero + Visual Product Showcase */}
      <section className="grid items-center gap-12 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-[#0F766E]">
            <span className="h-2 w-2 rounded-full bg-[#10B981]" />
            Real-Time Virtual Queue Management
          </span>

          <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl lg:text-[3.25rem] lg:leading-[1.12]">
            Skip the wait. Stay in control.
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
            A smarter way to manage queues. Get digital tickets, track your position and stay updated in real time.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              to="/queues"
              className="rounded-xl bg-[#0F766E] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-800"
            >
              Explore Queues
            </Link>
            <a
              href="#how-it-works"
              className="rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100"
            >
              How It Works
            </a>
          </div>
        </div>

        {/* Visual Product Showcase */}
        <div className="lg:col-span-6">
          <div className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-br from-slate-100 via-white to-teal-50/60 p-6 shadow-sm sm:p-8">
            {/* Subtle waiting-room architectural grid backdrop */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-40"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 1px 1px, rgb(148 163 184 / 0.28) 1px, transparent 0)',
                backgroundSize: '20px 20px',
              }}
            />

            <div className="relative space-y-4">
              {/* Floating Live Queue Status Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-md">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Live Queue Status
                    </span>
                  </div>
                  <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-[#0F766E]">
                    {loadingQueues ? 'Syncing…' : `${queues.length} Active`}
                  </span>
                </div>

                {loadingQueues ? (
                  <p className="mt-4 text-sm text-slate-500">Connecting to live queue data…</p>
                ) : primaryQueue ? (
                  <div className="mt-4 flex items-center justify-between">
                    <div>
                      <p className="text-base font-bold text-slate-900">{primaryQueue.name}</p>
                      <p className="text-xs text-slate-500 capitalize">Status: {primaryQueue.status}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500">Waiting</p>
                      <p className="text-2xl font-bold text-slate-900">{primaryQueue.waitingCount ?? 0}</p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-slate-500">
                    No queues created yet. Sign in as Admin to create your first queue.
                  </p>
                )}
              </div>

              {/* Currently Serving + Queue Activity Cards */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Currently Serving
                  </p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-[#0F766E]">
                    {primaryQueue?.currentlyServing?.ticketNumber || '—'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {primaryQueue?.currentlyServing ? 'Proceed to counter' : 'No ticket called yet'}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Queue Activity
                  </p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                    {loadingQueues ? '—' : totalWaiting}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Total visitors waiting</p>
                </div>
              </div>

              {/* Small workflow indicators */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/90 px-4 py-2.5 text-xs font-medium text-slate-600">
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                  Guest Join
                </span>
                <span className="text-slate-300">→</span>
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E]" />
                  Live Position
                </span>
                <span className="text-slate-300">→</span>
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-900" />
                  Called to Counter
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="space-y-8 scroll-mt-24">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">Features</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Built for effortless waiting and smooth operations
          </h2>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-sm font-bold text-[#0F766E]">
                ✓
              </div>
              <h3 className="mt-4 text-base font-semibold text-slate-900">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10 scroll-mt-24">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">How It Works</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Three simple steps from arrival to service
          </h2>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {STEPS.map((item) => (
            <div key={item.step} className="rounded-2xl bg-slate-50 p-6">
              <span className="inline-block rounded-md bg-teal-100/80 px-2.5 py-1 text-xs font-bold text-[#0F766E]">
                Step {item.step}
              </span>
              <h3 className="mt-3 text-base font-semibold text-slate-900">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
