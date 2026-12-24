import { Link, NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { BarChart3, Bell, Car, LogOut, PlusCircle, Search, User, Route } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SkeletonList } from './ui';

const NAV = [
  { to: '/feed', label: 'Find rides', icon: Search },
  { to: '/rides/new', label: 'Post ride', icon: PlusCircle },
  { to: '/my-rides', label: 'My rides', icon: Route },
  { to: '/pings', label: 'Pings', icon: Bell },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/profile', label: 'Profile', icon: User },
];

export function ProtectedLayout() {
  const { rider, loading, logout } = useAuth();
  const nav = useNavigate();
  if (loading) return <div className="mx-auto max-w-3xl p-6"><SkeletonList /></div>;
  if (!rider) return <Navigate to="/auth" replace />;
  const link = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'}`;
  return (
    <div className="min-h-screen pb-20 md:pb-0">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/feed" className="flex items-center gap-2 text-lg font-bold text-brand-700"><Car className="h-5 w-5" /> Carrpool</Link>
          <nav className="hidden gap-1 md:flex" aria-label="Main">
            {NAV.map((n) => <NavLink key={n.to} to={n.to} className={link}><n.icon className="h-4 w-4" />{n.label}</NavLink>)}
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-500 sm:inline">{rider.full_name}</span>
            <button className="btn btn-secondary px-2 py-1.5" aria-label="Log out" onClick={() => { logout(); nav('/'); }}><LogOut className="h-4 w-4" /></button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6"><Outlet /></main>
      <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-slate-200 bg-white py-1 md:hidden" aria-label="Mobile">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} className={({ isActive }) => `flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] ${isActive ? 'text-brand-700' : 'text-slate-500'}`}>
            <n.icon className="h-5 w-5" />{n.label.split(' ')[0]}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
