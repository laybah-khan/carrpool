import type { ReactNode } from 'react';

export type VehicleType = 'car' | 'bike' | 'van';
export type RideDirection = 'to_campus' | 'from_campus';
export type RideStatus = 'draft' | 'open' | 'full' | 'completed' | 'cancelled' | 'expired';
export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn';

export type VehicleInfo =
  | { type: 'car'; model: string; plate_masked: string; seats_capacity: number; has_ac: boolean; luggage_space: 'none' | 'small' | 'large' }
  | { type: 'bike'; model: string; plate_masked: string; seats_capacity: 1; spare_helmet: boolean }
  | { type: 'van'; model: string; plate_masked: string; seats_capacity: number; has_ac: boolean };

export interface Rider {
  _id: string;
  university_email: string;
  full_name: string;
  student_id: string;
  gender: 'male' | 'female';
  phone?: string;
  home_area: string;
  preferred_times: string[];
  role: 'student' | 'admin';
  vehicle: VehicleInfo | null;
  stats: { trips_driven: number; trips_ridden: number; avg_rating: number; rating_count: number };
}

export interface RideRequest {
  request_id: string;
  passenger_id: string;
  passenger_name: string;
  pickup_stop: string;
  message: string;
  status: RequestStatus;
  requested_at: string;
  responded_at: string | null;
  passenger_phone?: string | null;
}

export interface RidePost {
  _id: string;
  driver_id: string;
  driver_name: string;
  direction: RideDirection;
  pickup_area: string;
  dropoff_point: string;
  stops: string[];
  departure_time: string;
  vehicle_snapshot: { type: VehicleType; model: string; has_ac?: boolean; spare_helmet?: boolean };
  seats_total: number;
  seats_available: number;
  fare_per_seat_pkr: number;
  women_only: boolean;
  notes: string;
  status: RideStatus;
  requests?: RideRequest[];
  driver_phone?: string | null;
  driver_plate_masked?: string | null;
}

export interface Ping {
  _id: string;
  rider_id: string;
  rider_name: string;
  kind: 'offering' | 'seeking';
  pickup_area: string;
  direction: RideDirection;
  message: string;
  created_at: string;
  expires_at: string;
}

export interface Pagination {
  nextCursor: string | null;
  limit: number;
  hasNext: boolean;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  pagination?: Pagination;
}

export interface ApiErrorBody {
  success: false;
  error: { code: string; message: string; details?: Array<{ field: string; issue: string }> };
}

export interface DashboardData {
  range: { days: number };
  summary: { total_trips: number; total_seats_shared: number; total_saved_pkr: number };
  fare_brackets: { bucket: string; count: number }[];
  daily_trend: { date: string; trips: number }[];
}
export interface StopStat { stop_label: string; ride_count: number; avg_fare_pkr: number }
export interface LeaderRow { rider_id: string; full_name: string; home_area: string; trips_joined: number; total_saved_pkr: number; badge: string }
export interface PublicStats { trips_completed: number; seats_shared: number; total_saved_pkr: number; open_rides: number }
export interface TripHistoryItem { _id: string; ride_id: string; pickup_area: string; direction: RideDirection; completed_at: string; fare_per_seat_pkr: number; participants: { passenger_id: string; driver_rating: number | null }[] }

export type Children = { children: ReactNode };
