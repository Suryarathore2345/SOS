const PREFIX = 'sos.cache.';

export function cacheSet(key: string, data: unknown): void {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(data)); } catch { /* quota */ }
}

export function cacheGet<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch { return null; }
}

export async function fetchWithCache<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  // When offline, skip the network request entirely — it would hang for 30-60s
  if (!navigator.onLine) {
    const cached = cacheGet<T>(key);
    if (cached !== null) return cached;
  }
  try {
    const data = await fetcher();
    cacheSet(key, data);
    return data;
  } catch (err) {
    const cached = cacheGet<T>(key);
    if (cached !== null) return cached;
    throw err;
  }
}
