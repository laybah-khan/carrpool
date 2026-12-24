import { Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Car, ShieldCheck, Timer, Wallet } from 'lucide-react';
import { get } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { PublicStats } from '../types/models';
import { pkr } from '../utils/format';

export default function Landing() {
  const { rider } = useAuth();
  const stats = useQuery({ queryKey: ['public-stats'], queryFn: () => get<PublicStats>('/analytics/public'), retry: false });
  if (rider) return <Navigate to="/feed" replace />;
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 text-center">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-100 text-brand-700"><Car className="h-8 w-8" /></div>
      <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Share the ride. Split the cost.</h1>
      <p className="mx-auto mt-4 max-w-xl text-lg text-slate-600">Carrpool matches university students on the same commute corridor, with live seat counts, women-only rides and zero double-booking.</p>
      <div className="mt-8 flex justify-center gap-3">
        <Link to="/auth" className="btn btn-primary px-6 py-3">Get started</Link>
      </div>
      <div className="mt-12 grid gap-4 sm:grid-cols-3" aria-live="polite">
        <Stat icon={<Wallet />} label="Saved by commuters" value={stats.data ? pkr(stats.data.total_saved_pkr) : '—'} />
        <Stat icon={<Car />} label="Trips completed" value={stats.data ? String(stats.data.trips_completed) : '—'} />
        <Stat icon={<Timer />} label="Open rides right now" value={stats.data ? String(stats.data.open_rides) : '—'} />
      </div>
      <p className="mt-10 flex items-center justify-center gap-2 text-sm text-slate-500"><ShieldCheck className="h-4 w-4" /> University email required · phone numbers stay hidden until a driver approves you</p>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="card flex flex-col items-center gap-1">
      <span className="text-brand-600">{icon}</span>
      <span className="text-2xl font-bold">{value}</span>
      <span className="text-sm text-slate-500">{label}</span>
    </div>
  );
}
