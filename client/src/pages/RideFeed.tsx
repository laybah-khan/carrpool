import { useEffect, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { api, qs } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { EMPTY_FILTERS, FilterBar, type Filters } from '../components/FilterBar';
import { RideCard } from '../components/RideCard';
import { Empty, ErrorBox, SkeletonList } from '../components/ui';
import type { RidePost } from '../types/models';

function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export default function RideFeed() {
  const { rider } = useAuth();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const f = useDebounced(filters);
  const query = useInfiniteQuery({
    queryKey: ['rides', f],
    initialPageParam: '' as string,
    queryFn: ({ pageParam }) =>
      api<RidePost[]>('GET', `/rides${qs({ ...f, women_only: f.women_only || undefined, limit: 10, cursor: pageParam })}`),
    getNextPageParam: (last) => last.pagination?.nextCursor ?? undefined,
  });
  const rides = query.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Find a ride</h1>
      <FilterBar value={filters} onChange={setFilters} showWomenOnly={rider?.gender === 'female'} />
      <ErrorBox error={query.error} />
      {query.isLoading ? <SkeletonList n={4} /> : rides.length === 0 ? (
        <Empty title="No rides match your filters" hint="Try widening the area or time, or post your own ride." />
      ) : (
        <div className="space-y-3">{rides.map((r) => <RideCard key={r._id} ride={r} />)}</div>
      )}
      {query.hasNextPage && (
        <button className="btn btn-secondary w-full" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
          {query.isFetchingNextPage ? 'Loading…' : 'Load more'}
        </button>
      )}
    </div>
  );
}
