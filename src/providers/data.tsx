import * as Location from 'expo-location';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { groupsToSearch, isRealActivity, normalizeActivity } from '@/lib/activities';
import {
  fetchFavorites,
  fetchProfile,
  fetchTagSummary,
  fetchVisits,
  historyKind,
  rollUpHistory,
  searchActivities,
  searchEvents,
  searchRestaurants,
  type Profile,
} from '@/lib/api';
import { PLUS } from '@/lib/config';
import { applyFilters, applyFunFilters } from '@/lib/filters';
import { remember } from '@/lib/place-cache';
import {
  DEFAULT_FILTERS,
  DEFAULT_FUN_FILTERS,
  type Filters,
  type FunFilters,
  type Kind,
  type Party,
  type PlaceHistory,
  type Restaurant,
  type TagSummary,
  type Visit,
} from '@/lib/types';
import { useAuth } from './auth';
import { usePlus } from './plus';

// In-session result cache. Google's terms don't allow storing Places results on the device or server,
// so this lives in memory only and is thrown away after 30 minutes or when the app closes.
const RESULT_TTL = 30 * 60_000;
const resultCache = new Map<string, { at: number; list: Restaurant[] }>();
function cached(key: string): Restaurant[] | null {
  const hit = resultCache.get(key);
  if (!hit || Date.now() - hit.at > RESULT_TTL) return null;
  return hit.list;
}

export type Origin = { lat: number; lng: number } | null;

type SearchOpts = { useGps?: boolean; filters?: Filters; funFilters?: FunFilters };

type DataState = {
  // where
  origin: Origin;
  area: string; // typed area like "Fruita, CO"; empty = use GPS
  radiusMiles: number;
  setArea: (a: string) => void;
  setRadiusMiles: (m: number) => void;
  /** identifies the place + range the current settings point at */
  locationKey: string;
  // who / how much (shared by food, fun and the planner)
  party: Party;
  setParty: (p: Party) => void;
  // food
  results: Restaurant[];
  filtered: Restaurant[];
  tags: TagSummary;
  filters: Filters;
  setFilters: (f: Filters) => void;
  // fun
  funResults: Restaurant[];
  funFiltered: Restaurant[];
  funFilters: FunFilters;
  setFunFilters: (f: FunFilters) => void;
  // searching
  searching: Record<Kind, boolean>;
  searchError: Record<Kind, string | null>;
  /** locationKey each result set was searched with */
  searchedKey: Record<Kind, string | null>;
  runSearch: (opts?: SearchOpts) => Promise<void>;
  runFunSearch: (opts?: SearchOpts) => Promise<void>;
  refreshTags: () => Promise<void>;
  // history
  visits: Visit[];
  history: PlaceHistory[];
  historyFor: (kind: Kind) => PlaceHistory[];
  favorites: Set<string>;
  refreshHistory: () => Promise<void>;
  // profile + taste quiz
  profile: Profile | null;
  profileLoaded: boolean;
  setProfile: (p: Profile) => void;
  /** taste-quiz answers to seed "New, but my style" */
  tasteSeed: (kind: Kind) => string[];
};

const DataContext = createContext<DataState | null>(null);

const err = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function DataProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  const { isPlus } = usePlus();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [origin, setOrigin] = useState<Origin>(null);
  const [area, setArea] = useState('');
  const [radiusMiles, setRadiusMiles] = useState(5);
  const [party, setParty] = useState<Party>({ people: 2, budget: null });

  const [results, setResults] = useState<Restaurant[]>([]);
  const [tags, setTags] = useState<TagSummary>({});
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);

  const [funResults, setFunResults] = useState<Restaurant[]>([]);
  const [funFilters, setFunFilters] = useState<FunFilters>(DEFAULT_FUN_FILTERS);

  const [searching, setSearching] = useState<Record<Kind, boolean>>({ food: false, fun: false });
  const [searchError, setSearchError] = useState<Record<Kind, string | null>>({ food: null, fun: null });
  const [searchedKey, setSearchedKey] = useState<Record<Kind, string | null>>({ food: null, fun: null });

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
        .then((p) => {
          setProfile(p);
          if (p?.dietary?.length) setFilters((f) => ({ ...f, dietary: p.dietary as Filters['dietary'] }));
        })
        .catch(() => {})
        .finally(() => setProfileLoaded(true));
    } else {
      setVisits([]);
      setFavorites(new Set());
      setProfile(null);
      setProfileLoaded(false);
      resultCache.clear();
    }
  }, [userId, refreshHistory]);

  const refreshTags = useCallback(async () => {
    setTags(await fetchTagSummary(results.map((r) => r.id)));
  }, [results]);

  const keyFor = (typed: string, here: Origin) =>
    typed ? `area:${typed.toLowerCase()}|${radiusMiles}` : here ? `gps:${here.lat.toFixed(2)},${here.lng.toFixed(2)}|${radiusMiles}` : 'none';
  const locationKey = keyFor(area.trim(), origin);

  // one GPS lookup shared by both searches when they run back to back
  const gpsPromise = useRef<Promise<NonNullable<Origin>> | null>(null);
  const resolveWhere = useCallback(
    async (useGps?: boolean): Promise<{ here: Origin; typed: string; key: string }> => {
      const typed = useGps ? '' : area.trim();
      if (useGps) setArea('');
      let here = origin;
      if (!typed && (!here || useGps)) {
        gpsPromise.current ??= (async () => {
          const perm = await Location.requestForegroundPermissionsAsync();
          if (perm.status !== 'granted') throw new Error('Location permission denied. Type an area instead.');
          const pos =
            (await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 })) ??
            (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
          return { lat: pos.coords.latitude, lng: pos.coords.longitude };
        })().finally(() => setTimeout(() => (gpsPromise.current = null), 2000));
        here = await gpsPromise.current;
        setOrigin(here);
      }
      return { here, typed, key: keyFor(typed, here) };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [area, origin, radiusMiles],
  );

  const runSearch = useCallback(
    async (opts?: SearchOpts) => {
      setSearching((s) => ({ ...s, food: true }));
      setSearchError((s) => ({ ...s, food: null }));
      try {
        const { here, typed, key } = await resolveWhere(opts?.useGps);
        // a single cuisine can be searched server-side; otherwise fetch broad and filter locally
        const cuisines = (opts?.filters ?? filters).cuisines;
        const cuisineType = cuisines.length === 1 ? cuisines[0] : undefined;
        const cacheKey = `food|${key}|${cuisineType ?? ''}`;
        const hit = cached(cacheKey);
        const list =
          hit ??
          (await searchRestaurants({
            lat: here?.lat,
            lng: here?.lng,
            radiusMeters: Math.round(radiusMiles * 1609.34),
            area: typed || undefined,
            cuisineType,
          }));
        if (!hit) resultCache.set(cacheKey, { at: Date.now(), list });
        remember(...list);
        setResults(list);
        setSearchedKey((s) => ({ ...s, food: key }));
        setTags(await fetchTagSummary(list.map((r) => r.id)).catch(() => ({})));
      } catch (e) {
        setSearchError((s) => ({ ...s, food: err(e) }));
      } finally {
        setSearching((s) => ({ ...s, food: false }));
      }
    },
    [resolveWhere, radiusMiles, filters],
  );

  const runFunSearch = useCallback(
    async (opts?: SearchOpts) => {
      setSearching((s) => ({ ...s, fun: true }));
      setSearchError((s) => ({ ...s, fun: null }));
      try {
        const { here, typed, key } = await resolveWhere(opts?.useGps);
        const ff = opts?.funFilters ?? funFilters;
        const groups = groupsToSearch(ff);
        const wantEvents = !ff.categories.length || ff.categories.includes('events');
        const cacheKey = `fun|${key}|${groups.map((g) => g.id).join(',')}|${wantEvents ? (isPlus ? 'ev30' : 'ev7') : ''}`;
        const where = { lat: here?.lat, lng: here?.lng, radiusMeters: Math.round(radiusMiles * 1609.34), area: typed || undefined };
        let real = cached(cacheKey);
        if (!real) {
          const [res, events] = await Promise.all([
            groups.length ? searchActivities({ ...where, groups }) : Promise.resolve({ activities: [], center: null, warnings: [] as string[] }),
            wantEvents ? searchEvents({ ...where, days: isPlus ? PLUS.plusEventDays : PLUS.freeEventDays }) : Promise.resolve([]),
          ]);
          real = [...res.activities.map(normalizeActivity).filter(isRealActivity), ...events];
          if (__DEV__ && res.warnings?.length) console.warn('activity search warnings', res.warnings);
          resultCache.set(cacheKey, { at: Date.now(), list: real });
        }
        remember(...real);
        setFunResults(real);
        setSearchedKey((s) => ({ ...s, fun: key }));
      } catch (e) {
        setSearchError((s) => ({ ...s, fun: err(e) }));
      } finally {
        setSearching((s) => ({ ...s, fun: false }));
      }
    },
    [resolveWhere, radiusMiles, funFilters, isPlus],
  );

  const filtered = useMemo(() => applyFilters(results, filters, tags, party), [results, filters, tags, party]);
  const funFiltered = useMemo(() => applyFunFilters(funResults, funFilters, party), [funResults, funFilters, party]);
  const history = useMemo(() => rollUpHistory(visits, favorites), [visits, favorites]);
  const byKind = useMemo(
    () => ({ food: history.filter((h) => historyKind(h) === 'food'), fun: history.filter((h) => historyKind(h) === 'fun') }),
    [history],
  );
  const historyFor = useCallback((k: Kind) => byKind[k], [byKind]);
  const tasteSeed = useCallback(
    (k: Kind) => (k === 'food' ? profile?.liked_cuisines : profile?.liked_activities) ?? [],
    [profile],
  );

  const value: DataState = {
    origin,
    area,
    radiusMiles,
    setArea,
    setRadiusMiles,
    locationKey,
    party,
    setParty,
    results,
    filtered,
    tags,
    filters,
    setFilters,
    funResults,
    funFiltered,
    funFilters,
    setFunFilters,
    searching,
    searchError,
    searchedKey,
    runSearch,
    runFunSearch,
    refreshTags,
    visits,
    history,
    historyFor,
    favorites,
    refreshHistory,
    profile,
    profileLoaded,
    setProfile,
    tasteSeed,
  };

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData outside DataProvider');
  return ctx;
}

/** The pieces of state for one kind. */
export function useKind(kind: Kind) {
  const d = useData();
  return kind === 'food'
    ? { results: d.results, filtered: d.filtered, run: d.runSearch, searching: d.searching.food, error: d.searchError.food }
    : { results: d.funResults, filtered: d.funFiltered, run: d.runFunSearch, searching: d.searching.fun, error: d.searchError.fun };
}
