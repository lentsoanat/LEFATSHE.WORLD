const RADIO_FAVORITES_STORAGE_KEY = 'lefatshe:radio-favorite-stations:v1';
const RADIO_FAVORITES_EVENT = 'atlas-radio-favorites-changed';
const MAX_FAVORITE_STATIONS = 60;

export function loadRadioFavoriteIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RADIO_FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.length > 0);
  } catch {
    return [];
  }
}

export function saveRadioFavoriteIds(ids: string[]): string[] {
  const unique = Array.from(new Set(ids)).slice(0, MAX_FAVORITE_STATIONS);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RADIO_FAVORITES_STORAGE_KEY, JSON.stringify(unique));
    } catch {
      // Ignore private-browsing quota errors
    }
    window.dispatchEvent(new CustomEvent<string[]>(RADIO_FAVORITES_EVENT, { detail: unique }));
  }
  return unique;
}

export function toggleRadioFavoriteId(stationId: string): string[] {
  const current = loadRadioFavoriteIds();
  const next = current.includes(stationId)
    ? current.filter((id) => id !== stationId)
    : [stationId, ...current];
  return saveRadioFavoriteIds(next);
}

export function subscribeRadioFavorites(listener: (ids: string[]) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onCustom = (event: Event) => {
    const customEvent = event as CustomEvent<string[]>;
    listener(Array.isArray(customEvent.detail) ? customEvent.detail : loadRadioFavoriteIds());
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === RADIO_FAVORITES_STORAGE_KEY) {
      listener(loadRadioFavoriteIds());
    }
  };
  window.addEventListener(RADIO_FAVORITES_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(RADIO_FAVORITES_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}
