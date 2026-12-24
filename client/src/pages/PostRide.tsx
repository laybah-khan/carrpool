import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, post } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ErrorBox, Field } from '../components/ui';
import type { RidePost, VehicleInfo, VehicleType } from '../types/models';
import { PICKUP_AREAS, toLocalInput } from '../utils/format';

export function buildVehicle(type: VehicleType, v: { model: string; plate: string; seats: number; ac: boolean; helmet: boolean; luggage: 'none' | 'small' | 'large' }): VehicleInfo {
  if (type === 'bike') return { type, model: v.model, plate_masked: v.plate, seats_capacity: 1, spare_helmet: v.helmet };
  if (type === 'van') return { type, model: v.model, plate_masked: v.plate, seats_capacity: v.seats, has_ac: v.ac };
  return { type, model: v.model, plate_masked: v.plate, seats_capacity: v.seats, has_ac: v.ac, luggage_space: v.luggage };
}

export function VehicleFields({ type, setType, v, setV }: { type: VehicleType; setType: (t: VehicleType) => void; v: Parameters<typeof buildVehicle>[1]; setV: (v: Parameters<typeof buildVehicle>[1]) => void }) {
  return (
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="mb-2 text-sm font-semibold">Vehicle</legend>
      <Field label="Type" id="vtype"><select id="vtype" className="input" value={type} onChange={(e) => setType(e.target.value as VehicleType)}><option value="car">Car</option><option value="bike">Bike</option><option value="van">Van</option></select></Field>
      <Field label="Model" id="vmodel"><input id="vmodel" className="input" required value={v.model} onChange={(e) => setV({ ...v, model: e.target.value })} /></Field>
      <Field label="Plate (masked)" id="vplate"><input id="vplate" className="input" placeholder="K**-482" value={v.plate} onChange={(e) => setV({ ...v, plate: e.target.value })} /></Field>
      {type !== 'bike' && <Field label="Seat capacity" id="vseats"><input id="vseats" type="number" min={1} max={type === 'van' ? 14 : 6} className="input" value={v.seats} onChange={(e) => setV({ ...v, seats: Number(e.target.value) })} /></Field>}
      {type !== 'bike' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.ac} onChange={(e) => setV({ ...v, ac: e.target.checked })} /> Air conditioning</label>}
      {type === 'car' && <Field label="Luggage space" id="vlug"><select id="vlug" className="input" value={v.luggage} onChange={(e) => setV({ ...v, luggage: e.target.value as 'none' | 'small' | 'large' })}><option value="none">None</option><option value="small">Small</option><option value="large">Large</option></select></Field>}
      {type === 'bike' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.helmet} onChange={(e) => setV({ ...v, helmet: e.target.checked })} /> Spare helmet</label>}
    </fieldset>
  );
}

export const vehicleDefaults = (veh: VehicleInfo | null) => ({
  type: (veh?.type ?? 'car') as VehicleType,
  v: {
    model: veh?.model ?? '', plate: veh?.plate_masked ?? '', seats: veh?.seats_capacity ?? 3,
    ac: veh && veh.type !== 'bike' ? veh.has_ac : true, helmet: veh?.type === 'bike' ? veh.spare_helmet : true,
    luggage: (veh?.type === 'car' ? veh.luggage_space : 'small') as 'none' | 'small' | 'large',
  },
});

export default function PostRide() {
  const { rider } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const d = vehicleDefaults(rider?.vehicle ?? null);
  const [vtype, setVtype] = useState<VehicleType>(d.type);
  const [veh, setVeh] = useState(d.v);
  const [f, setF] = useState({
    direction: 'to_campus', pickup_area: rider?.home_area ?? PICKUP_AREAS[0], dropoff_point: 'University Main Gate',
    stops: '', departure_time: toLocalInput(new Date(Date.now() + 86400000)), seats_total: 2, fare_per_seat_pkr: 200, women_only: false, notes: '',
  });
  const [publish, setPublish] = useState(true);
  const m = useMutation({
    mutationFn: () => post<RidePost>('/rides', {
      ...f,
      stops: f.stops.split(',').map((s) => s.trim()).filter(Boolean),
      departure_time: new Date(f.departure_time).toISOString(),
      seats_total: Number(f.seats_total), fare_per_seat_pkr: Number(f.fare_per_seat_pkr),
      vehicle: buildVehicle(vtype, veh), publish,
    }),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ['rides'] }); nav(`/rides/${r._id}`); },
  });
  const fe = (k: string) => (m.error instanceof ApiError ? m.error.fieldError(k) : undefined);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF({ ...f, [k]: v });
  const submit = (e: FormEvent) => { e.preventDefault(); m.mutate(); };

  return (
    <form onSubmit={submit} className="mx-auto max-w-2xl space-y-5" noValidate>
      <h1 className="text-2xl font-bold">Post a ride</h1>
      <div className="card grid gap-3 sm:grid-cols-2">
        <Field label="Direction" id="dir"><select id="dir" className="input" value={f.direction} onChange={(e) => set('direction', e.target.value)}><option value="to_campus">To campus</option><option value="from_campus">From campus</option></select></Field>
        <Field label="Pickup area" id="area" error={fe('pickup_area')}><select id="area" className="input" value={f.pickup_area} onChange={(e) => set('pickup_area', e.target.value)}>{PICKUP_AREAS.map((a) => <option key={a}>{a}</option>)}</select></Field>
        <Field label="Drop-off point" id="drop" error={fe('dropoff_point')}><input id="drop" className="input" value={f.dropoff_point} onChange={(e) => set('dropoff_point', e.target.value)} /></Field>
        <Field label="Departure" id="dep" error={fe('departure_time')}><input id="dep" type="datetime-local" className="input" value={f.departure_time} onChange={(e) => set('departure_time', e.target.value)} /></Field>
        <div className="sm:col-span-2"><Field label="Stops in order (comma separated, max 8)" id="stops" error={fe('stops')}><input id="stops" className="input" placeholder="Nipa Chowrangi, Disco Bakery, University Road" value={f.stops} onChange={(e) => set('stops', e.target.value)} /></Field></div>
        <Field label="Seats offered" id="seats" error={fe('seats_total')}><input id="seats" type="number" min={1} className="input" value={f.seats_total} onChange={(e) => set('seats_total', Number(e.target.value))} /></Field>
        <Field label="Fare per seat (PKR)" id="fare" error={fe('fare_per_seat_pkr')}><input id="fare" type="number" min={0} className="input" value={f.fare_per_seat_pkr} onChange={(e) => set('fare_per_seat_pkr', Number(e.target.value))} /></Field>
        <div className="sm:col-span-2"><Field label="Notes" id="notes"><textarea id="notes" className="input" rows={2} maxLength={300} value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field></div>
        {rider?.gender === 'female' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.women_only} onChange={(e) => set('women_only', e.target.checked)} /> Women only</label>}
      </div>
      <div className="card"><VehicleFields type={vtype} setType={setVtype} v={veh} setV={setVeh} /></div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} /> Publish immediately (uncheck to save as draft)</label>
      <ErrorBox error={m.error} />
      <button className="btn btn-primary w-full" disabled={m.isPending}>{m.isPending ? 'Posting…' : publish ? 'Publish ride' : 'Save draft'}</button>
    </form>
  );
}
