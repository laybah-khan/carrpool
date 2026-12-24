import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Phone, Lock } from 'lucide-react';
import { del, get, patch, post } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { StopChips } from '../components/RideCard';
import { ErrorBox, Modal, SkeletonList, StatusBadge } from '../components/ui';
import type { RidePost, RideRequest } from '../types/models';
import { departureLabel, directionLabel, pkr } from '../utils/format';

export default function RideDetail() {
  const { id = '' } = useParams();
  const { rider } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['ride', id], queryFn: () => get<RidePost>(`/rides/${id}`) });
  const [reqOpen, setReqOpen] = useState(false);
  const [stop, setStop] = useState('');
  const [message, setMessage] = useState('');
  const [newStop, setNewStop] = useState('');

  const refresh = () => { void qc.invalidateQueries({ queryKey: ['ride', id] }); void qc.invalidateQueries({ queryKey: ['rides'] }); void qc.invalidateQueries({ queryKey: ['mine'] }); };
  const act = useMutation({ mutationFn: (fn: () => Promise<unknown>) => fn(), onSuccess: refresh });

  if (q.isLoading) return <SkeletonList />;
  if (q.error || !q.data) return <ErrorBox error={q.error ?? new Error('Ride not found')} />;
  const ride = q.data;
  const isDriver = ride.driver_id === rider?._id;
  const myReq = !isDriver ? ride.requests?.find((r) => r.status === 'pending' || r.status === 'approved') : undefined;
  const canRequest = !isDriver && ride.status === 'open' && ride.seats_available > 0 && !myReq;
  const respond = (r: RideRequest, action: 'approved' | 'rejected' | 'withdrawn') => act.mutate(() => patch(`/rides/${id}/requests/${r.request_id}`, { action }));
  const editable = isDriver && ['draft', 'open', 'full'].includes(ride.status);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="card space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{ride.pickup_area} → {ride.dropoff_point}</h1>
            <p className="text-sm text-slate-500">{directionLabel(ride.direction)} · {departureLabel(ride.departure_time)} · driver {ride.driver_name}</p>
          </div>
          <StatusBadge status={ride.status} />
        </div>
        <StopChips stops={ride.stops} />
        <dl className="grid grid-cols-3 gap-3 text-center text-sm">
          <div className="rounded-lg bg-slate-50 p-2"><dt className="text-slate-500">Fare</dt><dd className="font-bold">{pkr(ride.fare_per_seat_pkr)}</dd></div>
          <div className="rounded-lg bg-slate-50 p-2"><dt className="text-slate-500">Seats left</dt><dd className="font-bold">{ride.seats_available}/{ride.seats_total}</dd></div>
          <div className="rounded-lg bg-slate-50 p-2"><dt className="text-slate-500">Vehicle</dt><dd className="font-bold capitalize">{ride.vehicle_snapshot.type}</dd></div>
        </dl>
        <p className="text-sm text-slate-600">{ride.vehicle_snapshot.model}{ride.notes && ` — ${ride.notes}`}</p>
        {ride.women_only && <p className="rounded-lg bg-pink-50 p-2 text-sm text-pink-800">Women-only ride</p>}
        {(isDriver || ride.driver_phone) ? (
          <p className="flex items-center gap-2 rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800"><Phone className="h-4 w-4" />Driver contact: {ride.driver_phone ?? 'not provided'}{ride.driver_plate_masked && ` · plate ${ride.driver_plate_masked}`}</p>
        ) : (
          <p className="flex items-center gap-2 rounded-lg bg-slate-50 p-2 text-sm text-slate-500"><Lock className="h-4 w-4" />Contact details are revealed once the driver approves your request.</p>
        )}
        <ErrorBox error={act.error} />

        {canRequest && <button className="btn btn-primary w-full" onClick={() => { setStop(ride.stops[0] ?? ''); setReqOpen(true); }}>Request a seat</button>}
        {myReq && (
          <div className="flex items-center justify-between rounded-lg border p-3 text-sm">
            <span>Your request: <StatusBadge status={myReq.status} /> at {myReq.pickup_stop}</span>
            <button className="btn btn-secondary" disabled={act.isPending} onClick={() => respond(myReq, 'withdrawn')}>Withdraw</button>
          </div>
        )}
        {ride.status === 'completed' && !isDriver && ride.requests?.some((r) => r.status === 'approved') && <RateBox rideId={id} onDone={refresh} />}
      </div>

      {isDriver && (
        <div className="card space-y-3">
          <h2 className="font-semibold">Seat requests</h2>
          {!ride.requests?.length && <p className="text-sm text-slate-500">No requests yet.</p>}
          {ride.requests?.map((r) => (
            <div key={r.request_id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
              <div>
                <div className="font-medium">{r.passenger_name} <StatusBadge status={r.status} /></div>
                <div className="text-slate-500">Pickup: {r.pickup_stop}{r.message && ` · "${r.message}"`}</div>
                {r.status === 'approved' && <div className="text-emerald-700">Phone: {r.passenger_phone ?? 'not provided'}</div>}
              </div>
              {r.status === 'pending' && ride.status === 'open' && (
                <div className="flex gap-2">
                  <button className="btn btn-primary" disabled={act.isPending} onClick={() => respond(r, 'approved')}>Approve</button>
                  <button className="btn btn-secondary" disabled={act.isPending} onClick={() => respond(r, 'rejected')}>Reject</button>
                </div>
              )}
            </div>
          ))}
          {editable && (
            <div className="space-y-3 border-t pt-3">
              <div className="flex gap-2">
                <input aria-label="New stop" className="input" placeholder="Add a stop" value={newStop} onChange={(e) => setNewStop(e.target.value)} />
                <button className="btn btn-secondary" disabled={!newStop.trim() || act.isPending} onClick={() => { act.mutate(() => patch(`/rides/${id}`, { add_stops: [newStop.trim()] })); setNewStop(''); }}>Add</button>
              </div>
              <div className="flex flex-wrap gap-1">
                {ride.stops.length > 1 && ride.stops.map((s) => (
                  <button key={s} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs hover:bg-red-100" aria-label={`Remove stop ${s}`} onClick={() => act.mutate(() => patch(`/rides/${id}`, { remove_stops: [s] }))}>✕ {s}</button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {ride.status === 'draft' && <button className="btn btn-primary" onClick={() => act.mutate(() => patch(`/rides/${id}`, { publish: true }))}>Publish</button>}
                {ride.status !== 'draft' && <button className="btn btn-primary" onClick={() => act.mutate(() => post(`/rides/${id}/complete`))}>Mark completed</button>}
                <button className="btn btn-danger" onClick={() => { if (confirm(ride.status === 'draft' ? 'Delete this draft?' : 'Cancel this ride?')) act.mutate(async () => { await del(`/rides/${id}${ride.status === 'draft' ? '?hard=true' : ''}`); nav('/my-rides'); }); }}>{ride.status === 'draft' ? 'Delete draft' : 'Cancel ride'}</button>
              </div>
            </div>
          )}
        </div>
      )}

      {reqOpen && (
        <Modal title="Request a seat" onClose={() => setReqOpen(false)}>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); act.mutate(() => post(`/rides/${id}/requests`, { pickup_stop: stop, message }), { onSuccess: () => setReqOpen(false) }); }}>
            <div><label htmlFor="rs" className="label">Pickup stop</label><select id="rs" className="input" value={stop} onChange={(e) => setStop(e.target.value)}>{ride.stops.map((s) => <option key={s}>{s}</option>)}</select></div>
            <div><label htmlFor="rm" className="label">Message (optional)</label><input id="rm" className="input" maxLength={200} value={message} onChange={(e) => setMessage(e.target.value)} /></div>
            <button className="btn btn-primary w-full" disabled={act.isPending}>Send request</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function RateBox({ rideId, onDone }: { rideId: string; onDone: () => void }) {
  const [rating, setRating] = useState(5);
  const m = useMutation({ mutationFn: () => post(`/rides/${rideId}/rate`, { rating }), onSuccess: onDone });
  if (m.isSuccess) return <p className="text-sm text-emerald-700">Thanks for rating!</p>;
  return (
    <div className="flex items-center gap-2 text-sm">
      <label htmlFor="rate">Rate driver</label>
      <select id="rate" className="input w-24" value={rating} onChange={(e) => setRating(Number(e.target.value))}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}</select>
      <button className="btn btn-secondary" disabled={m.isPending} onClick={() => m.mutate()}>Submit</button>
      <ErrorBox error={m.error} />
    </div>
  );
}
