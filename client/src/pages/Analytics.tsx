import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { get } from '../api/client';
import { Empty, ErrorBox, SkeletonList } from '../components/ui';
import type { DashboardData, LeaderRow, StopStat } from '../types/models';
import { pkr } from '../utils/format';

const Kpi = ({ label, value }: { label: string; value: string }) => (
  <div className="card text-center"><div className="text-2xl font-bold text-brand-700">{value}</div><div className="text-sm text-slate-500">{label}</div></div>
);

export default function Analytics() {
  const dash = useQuery({ queryKey: ['dash'], queryFn: () => get<DashboardData>('/analytics/dashboard?days=90') });
  const stops = useQuery({ queryKey: ['stops'], queryFn: () => get<StopStat[]>('/analytics/stops') });
  const board = useQuery({ queryKey: ['board'], queryFn: () => get<LeaderRow[]>('/analytics/leaderboard') });
  if (dash.isLoading) return <SkeletonList n={4} />;
  const d = dash.data;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Commute analytics <span className="text-base font-normal text-slate-500">(last 90 days)</span></h1>
      <ErrorBox error={dash.error ?? stops.error ?? board.error} />
      {d && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Kpi label="Trips completed" value={String(d.summary.total_trips)} />
            <Kpi label="Seats shared" value={String(d.summary.total_seats_shared)} />
            <Kpi label="Total saved" value={pkr(d.summary.total_saved_pkr)} />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <section className="card" aria-label="Fare brackets"><h2 className="mb-2 font-semibold">Fare brackets (PKR)</h2>
              {d.fare_brackets.length ? <ResponsiveContainer width="100%" height={220}><BarChart data={d.fare_brackets}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="bucket" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="count" fill="#059669" /></BarChart></ResponsiveContainer> : <Empty title="No data" />}
            </section>
            <section className="card" aria-label="Daily trend"><h2 className="mb-2 font-semibold">Trips per day</h2>
              {d.daily_trend.length ? <ResponsiveContainer width="100%" height={220}><LineChart data={d.daily_trend}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} /><YAxis allowDecimals={false} /><Tooltip /><Line dataKey="trips" stroke="#059669" /></LineChart></ResponsiveContainer> : <Empty title="No data" />}
            </section>
          </div>
        </>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card"><h2 className="mb-2 font-semibold">Busiest pickup stops</h2>
          <ol className="space-y-1 text-sm">{stops.data?.map((s, i) => <li key={s.stop_label} className="flex justify-between"><span>{i + 1}. {s.stop_label}</span><span className="text-slate-500">{s.ride_count} rides · avg {pkr(s.avg_fare_pkr)}</span></li>)}</ol>
        </section>
        <section className="card"><h2 className="mb-2 font-semibold">Savings leaderboard</h2>
          <ol className="space-y-1 text-sm">{board.data?.map((r, i) => <li key={r.rider_id} className="flex justify-between"><span>{i + 1}. {r.full_name} <span className="rounded-full bg-brand-50 px-2 text-xs text-brand-700">{r.badge}</span></span><span className="font-medium">{pkr(r.total_saved_pkr)}</span></li>)}</ol>
        </section>
      </div>
    </div>
  );
}
