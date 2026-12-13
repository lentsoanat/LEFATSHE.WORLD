import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  BookOpen,
  Compass,
  ExternalLink,
  GraduationCap,
  Landmark,
  Loader2,
  MapPin,
  Navigation,
  Plane,
  RefreshCw,
  Search,
  Trees,
  Utensils,
} from 'lucide-react';
import type {
  CountryMetadata,
  CountryPublicPlacesPayload,
  PublicPlaceItem,
  VisualTheme,
} from '../types/atlas';
import { fetchCountryPublicPlaces } from '../services/dataService';

export type PlaceTopicId = 'landmarks' | 'airports' | 'nature' | 'culture' | 'universities';

interface PlaceTopicOption {
  id: PlaceTopicId;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const PLACE_TOPICS: PlaceTopicOption[] = [
  { id: 'landmarks', label: 'Top Landmarks', Icon: Landmark },
  { id: 'airports', label: 'Airports & Transit', Icon: Plane },
  { id: 'nature', label: 'Nature & Parks', Icon: Trees },
  { id: 'culture', label: 'Culture & Heritage', Icon: Utensils },
  { id: 'universities', label: 'Universities', Icon: GraduationCap },
];

type OpenTileStyle = 'street' | 'clean' | 'terrain';

interface TileSpec {
  url: string;
  attribution: string;
  maxZoom: number;
  subdomains?: string;
}

function getTileSpec(style: OpenTileStyle, isDark: boolean): TileSpec {
  if (style === 'terrain') {
    return {
      url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
      attribution:
        'Map data: &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors, SRTM | Style: &copy; <a href="https://opentopomap.org" target="_blank" rel="noopener noreferrer">OpenTopoMap</a>',
      maxZoom: 17,
      subdomains: 'abc',
    };
  }
  if (style === 'clean') {
    const themePath = isDark ? 'dark_all' : 'rastertiles/voyager';
    return {
      url: `https://{s}.basemaps.cartocdn.com/${themePath}/{z}/{x}/{y}{r}.png`,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>',
      maxZoom: 19,
      subdomains: 'abcd',
    };
  }
  return {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    maxZoom: 19,
  };
}

function createPinMarkerIcon(label: string, selected: boolean): L.DivIcon {
  const safeLabel = label.replace(/[^0-9A-Za-z]/g, '').slice(0, 2) || '•';
  const size = selected ? 30 : 24;
  const bg = selected ? '#06b6d4' : '#0f172a';
  const border = selected ? '#ffffff' : '#38bdf8';
  const ring = selected ? '0 0 0 4px rgba(6,182,212,0.32), 0 4px 12px rgba(2,6,23,0.45)' : '0 2px 8px rgba(2,6,23,0.35)';

  return L.divIcon({
    className: 'lefatshe-open-pin-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2px solid ${border};color:#ffffff;font-size:${selected ? 12 : 11}px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:${ring};transition:transform 160ms ease;font-family:system-ui,-apple-system,sans-serif;">${safeLabel}</div>`,
  });
}

function buildSafePopupElement(place: PublicPlaceItem): HTMLElement {
  const wrap = document.createElement('div');
  wrap.style.maxWidth = '230px';
  wrap.style.fontFamily = 'system-ui, -apple-system, sans-serif';

  const title = document.createElement('div');
  title.textContent = place.name;
  title.style.fontWeight = '700';
  title.style.fontSize = '13px';
  title.style.color = '#0f172a';
  title.style.lineHeight = '1.3';
  wrap.appendChild(title);

  const cat = document.createElement('div');
  cat.textContent = place.category;
  cat.style.fontSize = '11px';
  cat.style.fontWeight = '600';
  cat.style.color = '#0284c7';
  cat.style.marginTop = '2px';
  wrap.appendChild(cat);

  if (place.summary) {
    const summary = document.createElement('p');
    summary.textContent =
      place.summary.length > 140 ? `${place.summary.slice(0, 137)}...` : place.summary;
    summary.style.fontSize = '11px';
    summary.style.color = '#334155';
    summary.style.lineHeight = '1.45';
    summary.style.margin = '6px 0 0 0';
    wrap.appendChild(summary);
  } else if (place.address) {
    const addr = document.createElement('div');
    addr.textContent = place.address;
    addr.style.fontSize = '11px';
    addr.style.color = '#475569';
    addr.style.marginTop = '4px';
    wrap.appendChild(addr);
  }

  const linkRow = document.createElement('div');
  linkRow.style.display = 'flex';
  linkRow.style.gap = '10px';
  linkRow.style.marginTop = '8px';
  linkRow.style.fontSize = '11px';
  linkRow.style.fontWeight = '600';

  const osmLink = document.createElement('a');
  osmLink.href = place.osmUrl;
  osmLink.target = '_blank';
  osmLink.rel = 'noopener noreferrer';
  osmLink.textContent = 'OpenStreetMap ↗';
  osmLink.style.color = '#0284c7';
  linkRow.appendChild(osmLink);

  if (place.wikipediaUrl) {
    const wikiLink = document.createElement('a');
    wikiLink.href = place.wikipediaUrl;
    wikiLink.target = '_blank';
    wikiLink.rel = 'noopener noreferrer';
    wikiLink.textContent = 'Wikipedia ↗';
    wikiLink.style.color = '#0f766e';
    linkRow.appendChild(wikiLink);
  }

  wrap.appendChild(linkRow);
  return wrap;
}

interface CountryOpenMapTabProps {
  country: CountryMetadata;
  visualTheme: VisualTheme;
}

export function CountryOpenMapTab({ country, visualTheme }: CountryOpenMapTabProps) {
  const hasCoords =
    Array.isArray(country.latlng) &&
    country.latlng.length === 2 &&
    Number.isFinite(country.latlng[0]) &&
    Number.isFinite(country.latlng[1]);

  const defaultLat = hasCoords ? country.latlng![0] : 0;
  const defaultLng = hasCoords ? country.latlng![1] : 20;
  const areaKm2 = country.areaKm2 ?? 250_000;
  const defaultZoom = areaKm2 > 1_500_000 ? 5 : areaKm2 > 200_000 ? 6 : 8;
  const isDarkTheme = visualTheme === 'dark' || visualTheme === 'photoreal';

  const [activeTopic, setActiveTopic] = useState<PlaceTopicId>('landmarks');
  const [searchInput, setSearchInput] = useState('');
  const [submittedCustomQuery, setSubmittedCustomQuery] = useState('');
  const [tileStyle, setTileStyle] = useState<OpenTileStyle>('street');

  const [payload, setPayload] = useState<CountryPublicPlacesPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const markerByIdRef = useRef<Record<string, L.Marker>>({});

  // Reset search state cleanly when switching countries
  useEffect(() => {
    setActiveTopic('landmarks');
    setSearchInput('');
    setSubmittedCustomQuery('');
    setSelectedPlaceId(null);
    setPayload(null);
    setError(null);
  }, [country.cca3]);

  // Initialize Leaflet map once
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [defaultLat, defaultLng],
      zoom: defaultZoom,
      zoomControl: true,
      scrollWheelZoom: true,
      preferCanvas: true,
    });
    mapRef.current = map;
    markersLayerRef.current = L.layerGroup().addTo(map);

    // Ensure crisp layout after CountryDrawer slide animation settles
    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    ro.observe(el);
    const settleTimer = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 320);

    return () => {
      window.clearTimeout(settleTimer);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markersLayerRef.current = null;
      markerByIdRef.current = {};
    };
    // Intentionally mounted once per tab mount; camera updates happen in dedicated effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-center map smoothly when switching countries
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setView([defaultLat, defaultLng], defaultZoom, { animate: true });
  }, [country.cca3, defaultLat, defaultLng, defaultZoom]);

  // Swap open-data tile layer cleanly when style or theme changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
      tileLayerRef.current = null;
    }
    const spec = getTileSpec(tileStyle, isDarkTheme);
    const layer = L.tileLayer(spec.url, {
      attribution: spec.attribution,
      maxZoom: spec.maxZoom,
      ...(spec.subdomains ? { subdomains: spec.subdomains } : {}),
    });
    layer.addTo(map);
    tileLayerRef.current = layer;
  }, [tileStyle, isDarkTheme]);

  // Fetch free OpenStreetMap Nominatim + Wikipedia GeoSearch places
  const loadPlaces = useCallback(
    async (topic: PlaceTopicId, customQ: string, signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchCountryPublicPlaces({
          countryName: country.name,
          capital: country.capital !== 'N/A' ? country.capital : '',
          iso2: country.cca2,
          topic,
          customQuery: customQ,
          latitude: defaultLat,
          longitude: defaultLng,
          signal,
        });
        if (signal?.aborted) return;
        setPayload(res);
        setSelectedPlaceId(null);
      } catch (err) {
        if (signal?.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load public OpenStreetMap & Wikipedia places right now.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [country.name, country.capital, country.cca2, defaultLat, defaultLng]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadPlaces(activeTopic, submittedCustomQuery, controller.signal);
    return () => controller.abort();
  }, [activeTopic, submittedCustomQuery, loadPlaces]);

  const places = useMemo(() => payload?.places ?? [], [payload]);

  // Sync interactive Leaflet markers whenever places or selectedPlaceId changes
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    markerByIdRef.current = {};

    // Capital anchor marker
    const anchorMarker = L.circleMarker([defaultLat, defaultLng], {
      radius: 7,
      color: '#ffffff',
      weight: 2,
      fillColor: '#0284c7',
      fillOpacity: 0.9,
    });
    anchorMarker.bindTooltip(
      country.capital !== 'N/A' ? `${country.capital} (Capital)` : country.name,
      { direction: 'top', offset: [0, -6] }
    );
    anchorMarker.addTo(layer);

    places.forEach((place, idx) => {
      const isSelected = selectedPlaceId === place.id;
      const marker = L.marker([place.lat, place.lng], {
        icon: createPinMarkerIcon(String(idx + 1), isSelected),
        zIndexOffset: isSelected ? 600 : 100,
      });
      marker.bindPopup(buildSafePopupElement(place), {
        maxWidth: 260,
        closeButton: true,
      });
      marker.on('click', () => {
        setSelectedPlaceId(place.id);
      });
      marker.addTo(layer);
      markerByIdRef.current[place.id] = marker;
    });
  }, [places, selectedPlaceId, defaultLat, defaultLng, country.capital, country.name]);

  // Fit bounds gracefully whenever a fresh batch of places arrives
  useEffect(() => {
    const map = mapRef.current;
    if (!map || places.length === 0) return;
    const coords: Array<[number, number]> = places
      .slice(0, 8)
      .map((p) => [p.lat, p.lng]);
    if (coords.length === 1) {
      map.flyTo(coords[0], 13, { duration: 0.7 });
      return;
    }
    const bounds = L.latLngBounds(coords);
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13, animate: true });
  }, [places]);

  const handleSelectPlace = useCallback((place: PublicPlaceItem) => {
    setSelectedPlaceId(place.id);
    const map = mapRef.current;
    if (map) {
      map.flyTo([place.lat, place.lng], Math.max(map.getZoom(), 13), { duration: 0.65 });
      window.setTimeout(() => {
        markerByIdRef.current[place.id]?.openPopup();
      }, 280);
    }
  }, []);

  const handleRecenter = useCallback(() => {
    setSelectedPlaceId(null);
    mapRef.current?.flyTo([defaultLat, defaultLng], defaultZoom, { duration: 0.65 });
  }, [defaultLat, defaultLng, defaultZoom]);

  const handleSearchSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const cleaned = searchInput.trim();
      setSubmittedCustomQuery(cleaned);
    },
    [searchInput]
  );

  const handlePickTopic = useCallback((topicId: PlaceTopicId) => {
    setActiveTopic(topicId);
    setSubmittedCustomQuery('');
    setSearchInput('');
  }, []);

  const anchorPlace = country.capital !== 'N/A' ? country.capital : country.name;
  const openInOsmUrl = `https://www.openstreetmap.org/#map=${defaultZoom}/${defaultLat.toFixed(4)}/${defaultLng.toFixed(4)}`;

  return (
    <div className="space-y-4 pb-6" data-testid="country-open-map-tab">
      {/* Beginner-friendly header + search */}
      <div className="liquid-glass-card rounded-2xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white flex items-center gap-1.5">
              <Compass className="h-4 w-4 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <span>Explore {anchorPlace} on OpenStreetMap</span>
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
              Free public street map &amp; place finder powered by OpenStreetMap and Wikipedia — no paid APIs.
            </p>
          </div>
          <a
            href={openInOsmUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="glass-interactive inline-flex items-center gap-1 rounded-lg border border-slate-900/12 dark:border-white/12 bg-white/75 dark:bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 hover:border-cyan-500/45 transition-colors"
          >
            <span>OpenStreetMap</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>

        {/* Plain-language search bar */}
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={`Search a place in ${country.name} (e.g. airport, museum, national park)...`}
              aria-label={`Search places in ${country.name}`}
              className="w-full rounded-xl border border-slate-900/12 dark:border-white/12 bg-white/85 dark:bg-slate-900/75 py-2 pl-8 pr-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="glass-interactive rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500 transition-colors shrink-0"
          >
            Find
          </button>
        </form>

        {/* Simple one-tap category chips */}
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Place categories">
          {PLACE_TOPICS.map(({ id, label, Icon }) => {
            const active = activeTopic === id && !submittedCustomQuery;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handlePickTopic(id)}
                className={`glass-interactive inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-cyan-500/60 bg-cyan-600 text-white shadow-sm'
                    : 'border-slate-900/10 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:border-cyan-500/40'
                }`}
              >
                <Icon className="h-3 w-3" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Leaflet + OpenStreetMap Viewport */}
      <div className="liquid-glass-card rounded-2xl overflow-hidden border border-slate-900/10 dark:border-white/12">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/10 dark:border-white/10 px-3 py-2 bg-white/50 dark:bg-white/[0.02]">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'street' as const, label: 'Street Map' },
                { id: 'clean' as const, label: 'Clean Atlas' },
                { id: 'terrain' as const, label: 'Terrain' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTileStyle(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  tileStyle === opt.id
                    ? 'bg-slate-900 text-white dark:bg-cyan-500/25 dark:text-cyan-200 border border-cyan-500/40'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/[0.06]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleRecenter}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/75 dark:bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500/40"
          >
            <Navigation className="h-3 w-3 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
            <span>Recenter</span>
          </button>
        </div>

        <div className="relative h-[340px] sm:h-[380px] w-full bg-slate-200 dark:bg-slate-900">
          <div
            ref={mapContainerRef}
            className="h-full w-full z-0"
            aria-label={`Interactive street map of ${country.name}`}
          />

          {loading && (
            <div className="pointer-events-none absolute top-3 left-1/2 z-[400] -translate-x-1/2 inline-flex items-center gap-1.5 rounded-full bg-slate-950/85 px-3 py-1.5 text-[11px] font-medium text-white shadow-lg">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" aria-hidden="true" />
              <span>Finding places in {country.name}…</span>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Place List with Wikipedia Descriptions & OpenStreetMap Links */}
      <section
        aria-label={`Public places found in ${country.name}`}
        className="liquid-glass-card rounded-2xl p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="font-display text-xs font-bold text-slate-950 dark:text-white flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
              <span>
                {payload?.query
                  ? `${payload.query} (${places.length})`
                  : `Notable Places in ${anchorPlace}`}
              </span>
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Click any place to fly the map directly there, or open its public Wikipedia / OpenStreetMap page.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadPlaces(activeTopic, submittedCustomQuery)}
            disabled={loading}
            aria-label="Refresh public places"
            className="glass-interactive inline-flex items-center gap-1 rounded-lg border border-slate-900/10 dark:border-white/10 bg-white/75 dark:bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-500/40 disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-200">
            {error}
          </div>
        )}

        {!loading && !error && places.length === 0 && (
          <div className="rounded-xl border border-slate-900/10 dark:border-white/10 bg-white/50 dark:bg-white/[0.03] px-3.5 py-4 text-center text-xs text-slate-600 dark:text-slate-400">
            No exact matches found for that search in {country.name}. Try another category above or a broader place name.
          </div>
        )}

        {places.length > 0 && (
          <div className="space-y-2">
            {places.map((place, idx) => {
              const isSelected = selectedPlaceId === place.id;
              return (
                <div
                  key={place.id}
                  className={`rounded-xl border p-3 transition-colors ${
                    isSelected
                      ? 'border-cyan-500/60 bg-cyan-500/10'
                      : 'border-slate-900/10 dark:border-white/10 bg-white/65 dark:bg-white/[0.03] hover:border-cyan-500/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectPlace(place)}
                      className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                          isSelected
                            ? 'bg-cyan-600 text-white'
                            : 'bg-slate-900/10 dark:bg-white/12 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-950 dark:text-white leading-snug">
                          {place.name}
                        </div>
                        <div className="mt-0.5 text-[10.5px] font-medium text-cyan-700 dark:text-cyan-300">
                          {place.category}
                          <span className="text-slate-400 dark:text-slate-500 font-normal">
                            {' '}
                            · {place.lat.toFixed(3)}, {place.lng.toFixed(3)}
                          </span>
                        </div>
                        {place.summary && (
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                            {place.summary}
                          </p>
                        )}
                        {!place.summary && place.address && (
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                            {place.address}
                          </p>
                        )}
                      </div>
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 pl-7">
                    <button
                      type="button"
                      onClick={() => handleSelectPlace(place)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-900/10 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] px-2 py-0.5 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-500/45"
                    >
                      <MapPin className="h-3 w-3 text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
                      <span>Zoom on Map</span>
                    </button>
                    <a
                      href={place.osmUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-cyan-700 dark:text-cyan-300 hover:underline"
                    >
                      <span>OpenStreetMap</span>
                      <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                    </a>
                    {place.wikipediaUrl && (
                      <a
                        href={place.wikipediaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 hover:underline"
                      >
                        <BookOpen className="h-2.5 w-2.5" aria-hidden="true" />
                        <span>Wikipedia</span>
                        <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="pt-1 border-t border-slate-900/8 dark:border-white/8 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
          <span>
            Public Data Sources: {(payload?.sourcesUsed ?? ['OpenStreetMap', 'Wikipedia']).join(' · ')}
          </span>
          <span>100% Free &amp; Open Data</span>
        </div>
      </section>
    </div>
  );
}
