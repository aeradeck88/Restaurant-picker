import type { Restaurant } from './types';

// Simple in-memory registry so detail screens can open any restaurant we've shown,
// whether it came from search, history or a group session.
const cache = new Map<string, Restaurant>();

export function remember(...list: Restaurant[]) {
  for (const r of list) {
    const prev = cache.get(r.id);
    // never overwrite rich search data with a thin history record
    if (!prev || r.rating != null || prev.rating == null) cache.set(r.id, r);
  }
}

export function recall(id: string): Restaurant | undefined {
  return cache.get(id);
}
