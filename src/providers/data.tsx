import * as Location from 'expo-location';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { fetchFavorites, fetchProfile, fetchTagSummary, fetchVisits, rollUpHistory, searchRestaurants } from '@/lib/api';
import { applyFilters } from '@/lib/filters';
import { DEFAULT_FILTERS, type Filters, type PlaceHistory, type Restaurant, type TagSummary, type Visit } from '@/lib/types';
import { useAuth } from './auth';

export type Origin = { lat: number; lng: number } | null;

type DataState = {
  // search
  origin: Origin;
  area: string; // typed area like "Fruita, CO"; empty = use GPS
  radiusMiles: number;
  results: Restaurant[];
  filtered: Restaurant[];
  tags: TagSummary;
  filters: Filters;
  searching: boolean;
  searchError: string | null;
  setArea: (a: string) => void;
  setRadiusMiles: (m: number) => void;
  setFilters: (f: Filters) => void;
  runSearch: (opts?: { useGps?: boolean; filters?: Filters }) => Promise<void>;
  refreshTags: () => Promise<void>;
  // history
  visits: Visit[];
  history: PlaceHistory[];
  favorites: Set<string>;
  refreshHistory: () => Promise<void>;
};

const DataContext = createContext<DataState | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const [origin, setOrigin] = useState<Origin>(null);
  const [area, setArea] = useState('');
  const [radiusMiles, setRadiusMiles] = useState(5);
  const [results, setResults] = useState<Restaurant[]>([]);
  const [tags, setTags] = useState<TagSummary>({});
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());

  const refreshHistory = useCallback(async () => {
    if (!userId) return;
    const [v, f] = await Promise.all([fetchVisits(), fetchFavorites()]);
    setVisits(v);
    setFavorites(f);
  }, [userId]);

  useEffect(() => {
    if (userId) {
      refreshHistory().catch(() => {});
      // start each session with the user's default dietary filters
      fetchProfile()
        .then((p) => p?.dietary?.length && setFilters((f) => ({ ...f, dietary: p.dietary as Filters['dietary'] })))
        .catch(() => {});
    }
    else {
      setVisits([]);
      setFavorites(new Set());
    }
  }, [userId, refreshHistory]);

  const refreshTags = useCallback(async () => {
    setTags(await fetchTagSummary(results.map((r) => r.id)));
  }, [results]);

  const runSearch = useCallback(
    async (opts?: { useGps?: boolean; filters?: Filters }) => {
      setSearching(true);
      setSearchError(null);
      try {
        let here = origin;
        const typed = opts?.useGps ? '' : area.trim();
        if (opts?.useGps) setArea('');
        if (!typed && (!here || opts?.useGps)) {
          const perm = await Location.requestForegroundPermissionsAsync();
          if (perm.status !== 'granted') throw new Error('Location permission denied. Type an area instead.');
          const pos =
            (await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 })) ??
            (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
          here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setOrigin(here);
        }
        // a single cuisine can be searched server-side; otherwise fetch broad and filter locally
        const cuisines = (opts?.filters ?? filters).cuisines;
        const cuisineType = cuisines.length === 1 ? cuisines[0] : undefined;
        const list = await searchRestaurants({
          lat: here?.lat,
          lng: here?.lng,
          radiusMeters: Math.round(radiusMiles * 1609.34),
          area: typed || undefined,
          cuisineType,
        });
        setResults(list);
        setTags(await fetchTagSummary(list.map((r) => r.id)).catch(() => ({})));
      } catch (e) {
        setSearchError(e instanceof Error ? e.message : String(e));
      } finally {
        setSearching(false);
      }
    },
    [origin, area, radiusMiles, filters.cuisines],
  );

  const filtered = useMemo(() => applyFilters(results, filters, tags), [results, filters, tags]);
  const history = useMemo(() => rollUpHistory(visits, favorites), [visits, favorites]);

  const value: DataState = {
    origin,
    area,
    radiusMiles,
    results,
    filtered,
    tags,
    filters,
    searching,
    searchError,
    setArea,
    setRadiusMiles,
    setFilters,
    runSearch,
    refreshTags,
    visits,
    history,
    favorites,
    refreshHistory,
  };

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData outside DataProvider');
  return ctx;
}

/** Look up a restaurant by id across search results and group candidates passed in. */
export function useRestaurant(id: string | undefined): Restaurant | undefined {
  const { results } = useData();
  return results.find((r) => r.id === id);
}
