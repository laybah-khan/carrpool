import { PICKUP_AREAS } from '../utils/format';

export interface Filters {
  q: string;
  pickup_area: string;
  direction: string;
  vehicle_type: string;
  stop: string;
  max_fare: string;
  women_only: boolean;
}

export const EMPTY_FILTERS: Filters = { q: '', pickup_area: '', direction: '', vehicle_type: '', stop: '', max_fare: '', women_only: false };

export function FilterBar({ value, onChange, showWomenOnly }: { value: Filters; onChange: (f: Filters) => void; showWomenOnly: boolean }) {
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => onChange({ ...value, [k]: v });
  return (
    <form className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(e) => e.preventDefault()} aria-label="Ride filters">
      <div className="sm:col-span-2">
        <label htmlFor="f-q" className="label">Search</label>
        <input id="f-q" className="input" placeholder="Area, stop or note…" value={value.q} onChange={(e) => set('q', e.target.value)} />
      </div>
      <div>
        <label htmlFor="f-area" className="label">Pickup area</label>
        <select id="f-area" className="input" value={value.pickup_area} onChange={(e) => set('pickup_area', e.target.value)}>
          <option value="">Any</option>
          {PICKUP_AREAS.map((a) => <option key={a}>{a}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="f-dir" className="label">Direction</label>
        <select id="f-dir" className="input" value={value.direction} onChange={(e) => set('direction', e.target.value)}>
          <option value="">Any</option><option value="to_campus">To campus</option><option value="from_campus">From campus</option>
        </select>
      </div>
      <div>
        <label htmlFor="f-veh" className="label">Vehicle</label>
        <select id="f-veh" className="input" value={value.vehicle_type} onChange={(e) => set('vehicle_type', e.target.value)}>
          <option value="">Any</option><option value="car">Car</option><option value="bike">Bike</option><option value="van">Van</option>
        </select>
      </div>
      <div>
        <label htmlFor="f-stop" className="label">Stop</label>
        <input id="f-stop" className="input" placeholder="e.g. Nipa" value={value.stop} onChange={(e) => set('stop', e.target.value)} />
      </div>
      <div>
        <label htmlFor="f-fare" className="label">Max fare (PKR)</label>
        <input id="f-fare" type="number" min={0} className="input" value={value.max_fare} onChange={(e) => set('max_fare', e.target.value)} />
      </div>
      <div className="flex items-end justify-between gap-3">
        {showWomenOnly && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.women_only} onChange={(e) => set('women_only', e.target.checked)} /> Women only</label>
        )}
        <button type="button" className="btn btn-secondary" onClick={() => onChange(EMPTY_FILTERS)}>Reset</button>
      </div>
    </form>
  );
}
