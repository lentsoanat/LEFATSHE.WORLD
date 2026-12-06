import { CHOROPLETH_METRICS } from '../data/africaConstants';
import { getRegionLabel } from '../data/continents';
import type {
  AtlasBookmark,
  AtlasBookmarkLayers,
  AtlasCameraState,
  MapParticleLayers,
  ViewVisibilityConfig,
} from '../types/atlas';

export const BOOKMARKS_STORAGE_KEY = 'lefatshe_atlas_bookmarks_v1';
export const MAX_SAVED_BOOKMARKS = 16;

const DEFAULT_PARTICLE_LAYERS: MapParticleLayers = {
  shippingLanes: false,
  airRoutes: false,
  railCorridors: false,
  internetCables: false,
};

const DEFAULT_VISIBILITY: ViewVisibilityConfig = {
  oceanContours: true,
  hazards: true,
  heatmap: true,
  countryBorders: true,
  graticule: true,
  smallNationPins: true,
  atmosphereClouds: true,
  layersPanel: true,
  rightControls: true,
  bottomDock: true,
  countryLiveFeed: true,
  tradeInspector: true,
  mapHints: true,
};

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

export function sanitizeBookmarkRecord(raw: unknown): AtlasBookmark | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 80) : '';
  if (!id || !name) return null;

  const cam = (obj.camera ?? {}) as Record<string, unknown>;
  const layers = (obj.layers ?? {}) as Record<string, unknown>;
  const panRaw = (cam.pan2dNorm ?? {}) as Record<string, unknown>;
  const rotRaw = Array.isArray(cam.rotation3d) ? cam.rotation3d : [-19, -2, 0];

  const projectionMode = cam.projectionMode === '3d' ? '3d' : '2d';
  const regionFocus =
    typeof cam.regionFocus === 'string' && cam.regionFocus.trim()
      ? (cam.regionFocus as AtlasCameraState['regionFocus'])
      : 'africa';
  const subregion =
    typeof cam.subregion === 'string' && cam.subregion.trim()
      ? (cam.subregion as AtlasCameraState['subregion'])
      : 'All';

  const camera: AtlasCameraState = {
    projectionMode,
    regionFocus,
    subregion,
    pan2dNorm: {
      x: isFiniteNum(panRaw.x) ? Math.max(-5, Math.min(5, panRaw.x)) : 0,
      y: isFiniteNum(panRaw.y) ? Math.max(-5, Math.min(5, panRaw.y)) : 0,
    },
    zoom2d: isFiniteNum(cam.zoom2d) ? Math.max(0.6, Math.min(7, cam.zoom2d)) : 1,
    rotation3d: [
      isFiniteNum(rotRaw[0]) ? rotRaw[0] : -19,
      isFiniteNum(rotRaw[1]) ? Math.max(-85, Math.min(85, rotRaw[1])) : -2,
      isFiniteNum(rotRaw[2]) ? rotRaw[2] : 0,
    ],
    zoom3d: isFiniteNum(cam.zoom3d) ? Math.max(0.65, Math.min(4.5, cam.zoom3d)) : 1,
    globeAutoSpin: Boolean(cam.globeAutoSpin),
  };

  const visualTheme =
    layers.visualTheme === 'light' || layers.visualTheme === 'photoreal'
      ? layers.visualTheme
      : 'dark';
  const validMetrics = new Set(CHOROPLETH_METRICS.map((m) => m.key));
  const activeMetric =
    typeof layers.activeMetric === 'string' &&
    validMetrics.has(layers.activeMetric as AtlasBookmarkLayers['activeMetric'])
      ? (layers.activeMetric as AtlasBookmarkLayers['activeMetric'])
      : 'gdp';

  const rawParticles = (layers.particleLayers ?? {}) as Partial<MapParticleLayers>;
  const rawVis = (layers.viewVisibility ?? {}) as Partial<ViewVisibilityConfig>;

  const normalizedLayers: AtlasBookmarkLayers = {
    visualTheme,
    photorealOverlayOpacity: isFiniteNum(layers.photorealOverlayOpacity)
      ? Math.max(0, Math.min(0.65, layers.photorealOverlayOpacity))
      : 0.28,
    activeMetric,
    particleLayers: {
      shippingLanes: Boolean(rawParticles.shippingLanes ?? DEFAULT_PARTICLE_LAYERS.shippingLanes),
      airRoutes: Boolean(rawParticles.airRoutes ?? DEFAULT_PARTICLE_LAYERS.airRoutes),
      railCorridors: Boolean(rawParticles.railCorridors ?? DEFAULT_PARTICLE_LAYERS.railCorridors),
      internetCables: Boolean(rawParticles.internetCables ?? DEFAULT_PARTICLE_LAYERS.internetCables),
    },
    viewVisibility: {
      ...DEFAULT_VISIBILITY,
      ...(typeof rawVis === 'object' && rawVis !== null ? rawVis : {}),
    },
  };

  const screenshotRaw = obj.screenshotDataUrl;
  const screenshotDataUrl =
    typeof screenshotRaw === 'string' && screenshotRaw.startsWith('data:image/')
      ? screenshotRaw
      : null;

  const createdAt =
    typeof obj.createdAt === 'string' && Number.isFinite(Date.parse(obj.createdAt))
      ? obj.createdAt
      : new Date().toISOString();

  const selectedIso3 =
    typeof obj.selectedIso3 === 'string' && /^[A-Z]{2,3}$/.test(obj.selectedIso3)
      ? obj.selectedIso3
      : null;

  return {
    id,
    name,
    createdAt,
    screenshotDataUrl,
    camera,
    layers: normalizedLayers,
    selectedIso3,
  };
}

export function loadBookmarksFromStorage(storage?: Pick<Storage, 'getItem'>): AtlasBookmark[] {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return [];
    const raw = store.getItem(BOOKMARKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitizeBookmarkRecord)
      .filter((item): item is AtlasBookmark => item !== null)
      .slice(0, MAX_SAVED_BOOKMARKS);
  } catch {
    return [];
  }
}

export function saveBookmarksToStorage(
  bookmarks: AtlasBookmark[],
  storage?: Pick<Storage, 'setItem'>
): { ok: boolean; trimmedThumbnails: boolean } {
  const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!store) return { ok: false, trimmedThumbnails: false };

  const capped = bookmarks.slice(0, MAX_SAVED_BOOKMARKS);
  try {
    store.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(capped));
    return { ok: true, trimmedThumbnails: false };
  } catch {
    // Handle QuotaExceededError cleanly by dropping oldest screenshot thumbnails first
    const trimmed = capped.map((b) => ({ ...b }));
    for (let i = trimmed.length - 1; i >= 0; i--) {
      if (!trimmed[i].screenshotDataUrl) continue;
      trimmed[i].screenshotDataUrl = null;
      try {
        store.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(trimmed));
        return { ok: true, trimmedThumbnails: true };
      } catch {
        // Keep trimming oldest thumbnail until it fits
      }
    }
    return { ok: false, trimmedThumbnails: true };
  }
}

export function buildDefaultBookmarkName(params: {
  projectionMode: AtlasCameraState['projectionMode'];
  regionFocus: AtlasCameraState['regionFocus'];
  subregion: AtlasCameraState['subregion'];
  activeMetric: AtlasBookmarkLayers['activeMetric'];
  selectedCountryName?: string | null;
}): string {
  const modeLabel = params.projectionMode === '3d' ? '3D Globe' : '2D Atlas';
  const metricLabel =
    CHOROPLETH_METRICS.find((m) => m.key === params.activeMetric)?.shortLabel ?? 'GDP';

  if (params.selectedCountryName) {
    return `${params.selectedCountryName} · ${modeLabel}`;
  }
  const regionLabel =
    params.regionFocus !== 'global' && params.subregion !== 'All'
      ? params.subregion
      : getRegionLabel(params.regionFocus);
  return `${regionLabel} · ${modeLabel} · ${metricLabel}`;
}

export function summarizeBookmarkMeta(bookmark: AtlasBookmark): string[] {
  const parts: string[] = [];
  parts.push(bookmark.camera.projectionMode === '3d' ? '3D Globe' : '2D Atlas');

  const themeLabel =
    bookmark.layers.visualTheme === 'photoreal'
      ? 'Satellite'
      : bookmark.layers.visualTheme === 'light'
        ? 'Light'
        : 'Dark';
  parts.push(themeLabel);

  const metricLabel =
    CHOROPLETH_METRICS.find((m) => m.key === bookmark.layers.activeMetric)?.shortLabel ?? 'GDP';
  if (bookmark.layers.viewVisibility.heatmap) {
    parts.push(metricLabel);
  }

  const activeFlowCount = Object.values(bookmark.layers.particleLayers).filter(Boolean).length;
  if (activeFlowCount > 0) {
    parts.push(`${activeFlowCount} flow${activeFlowCount === 1 ? '' : 's'}`);
  }

  if (bookmark.layers.viewVisibility.hazards) {
    parts.push('Hazards');
  }

  return parts;
}

export function formatBookmarkTimestamp(iso: string, nowMs = Date.now()): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Saved';
  const diffMin = Math.max(0, Math.round((nowMs - ts) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const d = new Date(ts);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function slugifyBookmarkFilename(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${cleaned || 'atlas-viewpoint'}.jpg`;
}
