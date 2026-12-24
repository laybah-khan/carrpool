import { type ReactNode } from 'react';
import { AlertCircle, Inbox } from 'lucide-react';
import { ApiError } from '../api/client';

const STATUS_STYLE: Record<string, string> = {
  open: 'bg-emerald-100 text-emerald-800',
  full: 'bg-amber-100 text-amber-800',
  completed: 'bg-sky-100 text-sky-800',
  cancelled: 'bg-slate-200 text-slate-700',
  expired: 'bg-slate-200 text-slate-700',
  draft: 'bg-violet-100 text-violet-800',
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
  withdrawn: 'bg-slate-200 text-slate-700',
};

export const StatusBadge = ({ status }: { status: string }) => (
  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLE[status] ?? 'bg-slate-100'}`}>{status}</span>
);

export const Skeleton = ({ className = 'h-24' }: { className?: string }) => (
  <div className={`animate-pulse rounded-xl bg-slate-200 ${className}`} aria-hidden="true" />
);

export const SkeletonList = ({ n = 3 }: { n?: number }) => (
  <div className="space-y-3" role="status" aria-label="Loading">
    {Array.from({ length: n }, (_, i) => <Skeleton key={i} />)}
  </div>
);

export const ErrorBox = ({ error }: { error: unknown }) => {
  if (!error) return null;
  const msg = error instanceof ApiError ? error.message : error instanceof Error ? error.message : 'Something went wrong';
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{msg}</span>
    </div>
  );
};

export const Empty = ({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) => (
  <div className="card flex flex-col items-center gap-2 py-10 text-center text-slate-500">
    <Inbox className="h-8 w-8" />
    <p className="font-medium text-slate-700">{title}</p>
    {hint && <p className="text-sm">{hint}</p>}
    {action}
  </div>
);

export function Field({ label, id, error, children }: { label: string; id: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      {children}
      {error && <p className="mt-1 text-xs text-red-600" role="alert">{error}</p>}
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="card w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="btn btn-secondary px-2 py-1" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}
