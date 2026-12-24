import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { ApiError, patch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ErrorBox, Field } from '../components/ui';
import type { Rider, VehicleType } from '../types/models';
import { PICKUP_AREAS } from '../utils/format';
import { VehicleFields, buildVehicle, vehicleDefaults } from './PostRide';

export default function Profile() {
  const { rider, refresh } = useAuth();
  const d = vehicleDefaults(rider?.vehicle ?? null);
  const [home, setHome] = useState(rider?.home_area ?? PICKUP_AREAS[0]);
  const [times, setTimes] = useState((rider?.preferred_times ?? []).join(', '));
  const [phone, setPhone] = useState(rider?.phone ?? '');
  const [hasVehicle, setHasVehicle] = useState(!!rider?.vehicle);
  const [vtype, setVtype] = useState<VehicleType>(d.type);
  const [veh, setVeh] = useState(d.v);
  const [saved, setSaved] = useState(false);
  const m = useMutation({
    mutationFn: () => patch<Rider>('/riders/me', {
      home_area: home,
      preferred_times: times.split(',').map((t) => t.trim()).filter(Boolean),
      phone: phone.trim() || null,
      vehicle: hasVehicle ? buildVehicle(vtype, veh) : null,
    }),
    onSuccess: async () => { await refresh(); setSaved(true); },
  });
  if (!rider) return null;
  const fe = (k: string) => (m.error instanceof ApiError ? m.error.fieldError(k) : undefined);
  const submit = (e: FormEvent) => { e.preventDefault(); setSaved(false); m.mutate(); };

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-5" noValidate>
      <h1 className="text-2xl font-bold">Profile</h1>
      <div className="card text-sm text-slate-600">
        <p className="font-semibold text-slate-900">{rider.full_name} · {rider.student_id}</p>
        <p>{rider.university_email}</p>
        <p className="mt-1">Driven {rider.stats.trips_driven} · Ridden {rider.stats.trips_ridden} · Rating {rider.stats.rating_count ? `${rider.stats.avg_rating} ★ (${rider.stats.rating_count})` : 'no ratings yet'}</p>
      </div>
      <div className="card grid gap-3 sm:grid-cols-2">
        <Field label="Home area" id="home" error={fe('home_area')}><select id="home" className="input" value={home} onChange={(e) => setHome(e.target.value)}>{PICKUP_AREAS.map((a) => <option key={a}>{a}</option>)}</select></Field>
        <Field label="Preferred times (HH:MM, comma separated)" id="times" error={fe('preferred_times')}><input id="times" className="input" placeholder="08:00, 17:00" value={times} onChange={(e) => setTimes(e.target.value)} /></Field>
        <div className="sm:col-span-2"><Field label="Phone" id="phone" error={fe('phone')}><input id="phone" className="input" placeholder="+923001234567" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          <p className="mt-1 text-xs text-slate-500">Your phone is only shown to the driver/passenger after a request is approved.</p></div>
      </div>
      <div className="card space-y-3">
        <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={hasVehicle} onChange={(e) => setHasVehicle(e.target.checked)} /> I have a vehicle and can drive</label>
        {hasVehicle && <VehicleFields type={vtype} setType={setVtype} v={veh} setV={setVeh} />}
      </div>
      <ErrorBox error={m.error} />
      {saved && <p role="status" className="text-sm text-emerald-700">Profile saved.</p>}
      <button className="btn btn-primary w-full" disabled={m.isPending}>{m.isPending ? 'Saving…' : 'Save profile'}</button>
    </form>
  );
}
