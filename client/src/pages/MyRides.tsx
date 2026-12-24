import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { get } from '../api/client';
import { RideCard } from '../components/RideCard';
import { Empty, ErrorBox, SkeletonList, StatusBadge } from '../components/ui';
import type { RidePost, TripHistoryItem } from '../types/models';
import { departureLabel, directionLabel, pkr } from '../utils/format';

type Tab = 'driven' | 'requested' | 'history';

export default function MyRides() {
  const [tab, setTab] = useState<Tab>('driven');
  const rides = useQuery({ queryKey: ['mine'], queryFn: () => get<{ driven: RidePost[]; requested: RidePost[] }>('/rides/mine') });
  const history = useQuery({ queryKey: ['history'], queryFn: () => get<TripHistoryItem[]>('/riders/me/history'), enabled: tab === 'history' });
  const tabs: [Tab, string][] = [['driven', 'Driven'], ['requested', 'Requested'], ['history', 'Completed history']];
  const loading = tab === 'history' ? history.isLoading : rides.isLoading;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">My rides</h1>
      <div role="tablist" className="flex gap-1 border-b">
        {tabs.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-4 py-2 text-sm font-medium ${tab === k ? 'border-b-2 border-brand-600 text-brand-700' : 'text-slate-500'}`}>{label}</button>
        ))}
      </div>
      <ErrorBox error={rides.error ?? history.error} />
      {loading ? <SkeletonList /> : tab === 'driven' ? (
        rides.data?.driven.length ? (
          <div className="space-y-3">{rides.data.driven.map((r) => (
            <div key={r._id}><RideCard ride={r} />{(r.requests?.filter((x) => x.status === 'pending').length ?? 0) > 0 && <p className="mt-1 text-sm font-medium text-amber-700">{r.requests?.filter((x) => x.status === 'pending').length} pending request(s)</p>}</div>
          ))}</div>
        ) : <Empty title="You haven't posted any rides" action={<Link to="/rides/new" className="btn btn-primary">Post a ride</Link>} />
      ) : tab === 'requested' ? (
        rides.data?.requested.length ? (
          <div className="space-y-3">{rides.data.requested.map((r) => (
            <div key={r._id}><RideCard ride={r} /><p className="mt-1 flex items-center gap-2 text-sm text-slate-600">My request: {r.requests?.map((x) => <StatusBadge key={x.request_id} status={x.status} />)}</p></div>
          ))}</div>
        ) : <Empty title="No seat requests yet" action={<Link to="/feed" className="btn btn-primary">Find a ride</Link>} />
      ) : history.data?.length ? (
        <div className="space-y-2">{history.data.map((t) => (
          <Link key={t._id} to={`/rides/${t.ride_id}`} className="card flex items-center justify-between text-sm hover:border-brand-500">
            <span>{t.pickup_area} · {directionLabel(t.direction)}<br /><span className="text-slate-500">{departureLabel(t.completed_at)}</span></span>
            <span className="text-right font-semibold">{pkr(t.fare_per_seat_pkr)}<br /><span className="text-xs font-normal text-slate-500">{t.participants.length} passenger(s)</span></span>
          </Link>
        ))}</div>
      ) : <Empty title="No completed trips yet" />}
    </div>
  );
}
