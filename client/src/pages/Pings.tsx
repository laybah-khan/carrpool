import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Timer } from 'lucide-react';
import { del, get, post } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Empty, ErrorBox, Field, SkeletonList } from '../components/ui';
import type { Ping } from '../types/models';
import { directionLabel, minutesLeft, PICKUP_AREAS } from '../utils/format';

export default function Pings() {
  const { rider } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['pings'], queryFn: () => get<Ping[]>('/pings'), refetchInterval: 30_000 });
  const [f, setF] = useState({ kind: 'offering', pickup_area: rider?.home_area ?? PICKUP_AREAS[0], direction: 'from_campus', message: '', ttl_minutes: 30 });
  const create = useMutation({
    mutationFn: () => post('/pings', { ...f, ttl_minutes: Number(f.ttl_minutes) }),
    onSuccess: () => { setF({ ...f, message: '' }); void qc.invalidateQueries({ queryKey: ['pings'] }); },
  });
  const remove = useMutation({ mutationFn: (id: string) => del(`/pings/${id}`), onSuccess: () => void qc.invalidateQueries({ queryKey: ['pings'] }) });
  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(); };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Leaving soon</h1>
      <form onSubmit={submit} className="card grid gap-3 sm:grid-cols-2" aria-label="New ping">
        <Field label="Type" id="pk"><select id="pk" className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="offering">Offering seats</option><option value="seeking">Looking for a ride</option></select></Field>
        <Field label="Area" id="pa"><select id="pa" className="input" value={f.pickup_area} onChange={(e) => setF({ ...f, pickup_area: e.target.value })}>{PICKUP_AREAS.map((a) => <option key={a}>{a}</option>)}</select></Field>
        <Field label="Direction" id="pd"><select id="pd" className="input" value={f.direction} onChange={(e) => setF({ ...f, direction: e.target.value })}><option value="to_campus">To campus</option><option value="from_campus">From campus</option></select></Field>
        <Field label="Expires after" id="pt"><select id="pt" className="input" value={f.ttl_minutes} onChange={(e) => setF({ ...f, ttl_minutes: Number(e.target.value) })}>{[15, 30, 45, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></Field>
        <div className="sm:col-span-2"><Field label="Message" id="pm"><input id="pm" className="input" required minLength={2} maxLength={140} placeholder="Leaving Block A parking in 15 mins — 2 seats" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></Field></div>
        <div className="sm:col-span-2"><ErrorBox error={create.error} /></div>
        <button className="btn btn-primary sm:col-span-2" disabled={create.isPending}>Post ping</button>
      </form>
      <ErrorBox error={q.error} />
      {q.isLoading ? <SkeletonList /> : !q.data?.length ? <Empty title="No live pings" hint="Pings disappear automatically when they expire." /> : (
        <ul className="space-y-3">
          {q.data.map((p) => (
            <li key={p._id} className="card flex items-center justify-between gap-3">
              <div>
                <p className="font-medium">{p.message}</p>
                <p className="text-sm text-slate-500">{p.rider_name} · {p.pickup_area} · {directionLabel(p.direction)} · <span className="capitalize">{p.kind}</span></p>
              </div>
              <div className="flex items-center gap-2 text-sm text-amber-700"><Timer className="h-4 w-4" />{minutesLeft(p.expires_at)}m
                {p.rider_id === rider?._id && <button className="btn btn-secondary px-2 py-1" onClick={() => remove.mutate(p._id)}>Remove</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
