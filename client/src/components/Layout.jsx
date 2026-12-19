import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const navLinkClass = ({ isActive }) =>
  `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
    isActive
      ? 'bg-teal-50 text-teal-800'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;

export default function Layout() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F766E] text-sm font-bold text-white shadow-sm">
              SQ
            </span>
            <span>SmartQueue</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            <NavLink to="/queues" className={navLinkClass}>
              Browse Queues
            </NavLink>
            <a
              href="/#features"
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              Features
            </a>
            <a
              href="/#how-it-works"
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              How It Works
            </a>
            {isAuthenticated && (user.role === 'staff' || user.role === 'admin') && (
              <NavLink to="/staff" className={navLinkClass}>
                Staff
              </NavLink>
            )}
            {isAuthenticated && user.role === 'admin' && (
              <NavLink to="/admin" className={navLinkClass}>
                Admin
              </NavLink>
            )}
          </nav>

          <div className="flex items-center gap-2">
            <NavLink to="/queues" className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 md:hidden">
              Queues
            </NavLink>

            {isAuthenticated ? (
              <>
                <span className="hidden rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800 sm:inline-flex">
                  {user.name} · {user.role}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
                >
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100"
                >
                  Login
                </Link>
                <Link
                  to="/queues"
                  className="rounded-lg bg-[#0F766E] px-3.5 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-teal-800"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2 font-semibold text-slate-900">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#0F766E] text-xs font-bold text-white">
              SQ
            </span>
            <span>SmartQueue</span>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Link to="/queues" className="hover:text-slate-900">
              Browse Queues
            </Link>
            <a href="/#features" className="hover:text-slate-900">
              Features
            </a>
            <a href="/#how-it-works" className="hover:text-slate-900">
              How It Works
            </a>
            <Link to="/login" className="hover:text-slate-900">
              Staff / Admin Login
            </Link>
          </div>
          <p className="text-xs text-slate-400">Real-Time Virtual Queue Management</p>
        </div>
      </footer>
    </div>
  );
}
