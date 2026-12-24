import { Link } from 'react-router-dom';
import { Clock, MapPin, Snowflake, Users, HardHat, Venus } from 'lucide-react';
import type { RidePost } from '../types/models';
import { departureLabel, directionLabel, pkr } from '../utils/format';
import { StatusBadge } from './ui';

export function StopChips({ stops }: { stops: string[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Stops">
      {stops.map((s, i) => (
        <li key={s} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700">{i + 1}. {s}</li>
      ))}
    </ul>
  );
}

export function RideCard({ ride }: { ride: RidePost }) {
  const v = ride.vehicle_snapshot;
  return (
    <Link to={`/rides/${ride._id}`} className="card block transition hover:border-brand-500 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-base font-semibold"><MapPin className="h-4 w-4 text-brand-600" />{ride.pickup_area}<span className="text-sm font-normal text-slate-500">· {directionLabel(ride.direction)}</span></div>
          <div className="mt-1 flex items-center gap-1.5 text-sm text-slate-600"><Clock className="h-4 w-4" />{departureLabel(ride.departure_time)}<span className="text-slate-400">· {ride.driver_name}</span></div>
        </div>
        <div className="text-right">
          <div className="text-lg font-bold text-brand-700">{pkr(ride.fare_per_seat_pkr)}</div>
          <div className="text-xs text-slate-500">per seat</div>
        </div>
      </div>
      <div className="mt-3"><StopChips stops={ride.stops} /></div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-600">
        <StatusBadge status={ride.status} />
        <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{ride.seats_available}/{ride.seats_total} seats</span>
        <span className="capitalize">{v.type} · {v.model}</span>
        {v.has_ac && <span className="flex items-center gap-1"><Snowflake className="h-3.5 w-3.5" />AC</span>}
        {v.spare_helmet && <span className="flex items-center gap-1"><HardHat className="h-3.5 w-3.5" />Helmet</span>}
        {ride.women_only && <span className="flex items-center gap-1 rounded-full bg-pink-100 px-2 py-0.5 font-semibold text-pink-800"><Venus className="h-3.5 w-3.5" />Women only</span>}
      </div>
    </Link>
  );
}
