import { useCallback, useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { fetchCountryRadioStations } from '../services/dataService';
import type {
  CountryMetadata,
  CountryRadioPayload,
  RadioPlaybackStatus,
  RadioStation,
} from '../types/atlas';
import { isHlsStreamUrl, resolvePlaybackUrl } from '../utils/radioStations';

const VOLUME_STORAGE_KEY = 'lefatshe_radio_volume_v1';

function readStoredVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_STORAGE_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return 0.78;
}

export interface RadioPlayerController {
  // Currently tuned / active broadcast state (persists across drawer close & country navigation)
  activeCountry: CountryMetadata | null;
  activeStations: RadioStation[];
  currentStation: RadioStation | null;
  status: RadioPlaybackStatus;
  error: string | null;
  volume: number;
  muted: boolean;
  usingProxy: boolean;
  tunerVisible: boolean;
  tunerExpanded: boolean;

  // Per-country station directory cache (supports browsing Country B's Top 10 while listening to Country A)
  directoryByIso3: Record<string, CountryRadioPayload>;
  loadingIso3: Record<string, boolean>;
  errorByIso3: Record<string, string | null>;

  // Actions
  loadStationsForCountry: (
    country: CountryMetadata,
    forceRefresh?: boolean
  ) => Promise<CountryRadioPayload | null>;
  playStation: (
    station: RadioStation,
    country: CountryMetadata,
    stationList?: RadioStation[]
  ) => void;
  tuneCountry: (country: CountryMetadata, autoplay?: boolean) => Promise<void>;
  togglePlayPause: () => void;
  playNextStation: () => void;
  playPrevStation: () => void;
  stop: () => void;
  dismissTuner: () => void;
  setTunerExpanded: (expanded: boolean) => void;
  setVolume: (nextVolume: number) => void;
  toggleMute: () => void;
}

export function useRadioPlayer(isOnline: boolean): RadioPlayerController {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const playTokenRef = useRef(0);
  const stallTimerRef = useRef<number | null>(null);

  const [activeCountry, setActiveCountry] = useState<CountryMetadata | null>(null);
  const [activeStations, setActiveStations] = useState<RadioStation[]>([]);
  const [currentStation, setCurrentStation] = useState<RadioStation | null>(null);
  const [status, setStatus] = useState<RadioPlaybackStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [volume, setVolumeState] = useState<number>(readStoredVolume);
  const [muted, setMuted] = useState<boolean>(false);
  const [usingProxy, setUsingProxy] = useState<boolean>(false);
  const [tunerVisible, setTunerVisible] = useState<boolean>(false);
  const [tunerExpanded, setTunerExpanded] = useState<boolean>(false);

  const [directoryByIso3, setDirectoryByIso3] = useState<Record<string, CountryRadioPayload>>({});
  const [loadingIso3, setLoadingIso3] = useState<Record<string, boolean>>({});
  const [errorByIso3, setErrorByIso3] = useState<Record<string, string | null>>({});

  // Keep refs synced for event handlers without stale closures
  const currentStationRef = useRef<RadioStation | null>(null);
  const activeCountryRef = useRef<CountryMetadata | null>(null);
  const activeStationsRef = useRef<RadioStation[]>([]);
  const usingProxyRef = useRef<boolean>(false);
  const isOnlineRef = useRef<boolean>(isOnline);

  currentStationRef.current = currentStation;
  activeCountryRef.current = activeCountry;
  activeStationsRef.current = activeStations;
  usingProxyRef.current = usingProxy;
  isOnlineRef.current = isOnline;

  const clearStallTimer = useCallback(() => {
    if (stallTimerRef.current !== null) {
      window.clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
  }, []);

  const destroyHls = useCallback(() => {
    if (hlsRef.current) {
      try {
        hlsRef.current.destroy();
      } catch {
        // Ignore teardown error
      }
      hlsRef.current = null;
    }
  }, []);

  const ensureAudioElement = useCallback((): HTMLAudioElement => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.preload = 'none';
      audio.crossOrigin = 'anonymous';
      audio.volume = muted ? 0 : volume;
      audioRef.current = audio;
    }
    return audioRef.current;
  }, [muted, volume]);

  const startStream = useCallback(
    (station: RadioStation, forceProxy: boolean, attemptToken: number) => {
      clearStallTimer();
      destroyHls();
      const audio = ensureAudioElement();

      if (!isOnlineRef.current) {
        setStatus('error');
        setError('Offline — live radio broadcasts require an internet connection.');
        return;
      }

      const isHls = isHlsStreamUrl(station.streamUrl);
      const playbackUrl = isHls ? station.streamUrl : resolvePlaybackUrl(station, forceProxy);
      const viaProxy =
        !isHls && (forceProxy || station.needsProxy || station.streamUrl.startsWith('http://'));
      setUsingProxy(viaProxy);
      usingProxyRef.current = viaProxy;
      setStatus('connecting');
      setError(null);

      const attemptPlay = () => {
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch((err: unknown) => {
            if (playTokenRef.current !== attemptToken) return;
            const name = err instanceof Error ? err.name : '';
            if (name === 'AbortError') return;
            if (name === 'NotAllowedError') {
              clearStallTimer();
              setStatus('paused');
              setError('Click Play to start live audio playback.');
              return;
            }
            if (!isHls && !usingProxyRef.current && station.streamUrl.startsWith('https://')) {
              startStream(station, true, attemptToken);
              return;
            }
            clearStallTimer();
            setStatus('error');
            setError('Broadcast stream unavailable right now. Try the next station.');
          });
        }
      };

      stallTimerRef.current = window.setTimeout(() => {
        if (playTokenRef.current !== attemptToken) return;
        const active = currentStationRef.current;
        if (!active || active.id !== station.id) return;
        if (!isHls && !usingProxyRef.current && active.streamUrl.startsWith('https://')) {
          startStream(active, true, attemptToken);
          return;
        }
        setStatus('error');
        setError('Stream timed out. Try the next station in the lineup.');
      }, 14_000);

      if (isHls) {
        try {
          audio.pause();
          audio.crossOrigin = 'anonymous';
        } catch {
          // Ignore reset error
        }
        const canPlayNativeHls =
          typeof audio.canPlayType === 'function' &&
          audio.canPlayType('application/vnd.apple.mpegurl') !== '';
        if (canPlayNativeHls) {
          audio.src = playbackUrl;
          audio.load();
          attemptPlay();
          return;
        }
        if (Hls.isSupported()) {
          const hls = new Hls({
            enableWorker: true,
            lowLatencyMode: true,
          });
          hlsRef.current = hls;
          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            if (playTokenRef.current !== attemptToken) return;
            attemptPlay();
          });
          hls.on(Hls.Events.ERROR, (_evt, data) => {
            if (!data.fatal || playTokenRef.current !== attemptToken) return;
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              hls.startLoad();
              return;
            }
            if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              hls.recoverMediaError();
              return;
            }
            clearStallTimer();
            destroyHls();
            setStatus('error');
            setError('Could not connect to this HLS broadcast right now. Try another station.');
          });
          hls.loadSource(playbackUrl);
          hls.attachMedia(audio);
          return;
        }
      }

      try {
        audio.pause();
        // Direct HTTPS streams work best without forcing CORS headers when upstream lacks Access-Control-Allow-Origin
        audio.crossOrigin = viaProxy ? 'anonymous' : null;
        audio.src = playbackUrl;
        audio.load();
      } catch {
        // Ignore load reset error
      }

      attemptPlay();
    },
    [clearStallTimer, destroyHls, ensureAudioElement]
  );

  // Wire persistent audio element lifecycle events once
  useEffect(() => {
    const audio = ensureAudioElement();

    const onPlaying = () => {
      clearStallTimer();
      setStatus('playing');
      setError(null);
    };

    const onWaiting = () => {
      if (currentStationRef.current && !audio.paused) {
        setStatus('buffering');
      }
    };

    const onPause = () => {
      clearStallTimer();
      if (currentStationRef.current && status !== 'error') {
        setStatus('paused');
      }
    };

    const onError = () => {
      const station = currentStationRef.current;
      if (!station) return;
      clearStallTimer();
      if (!isOnlineRef.current) {
        setStatus('error');
        setError('Offline — live radio broadcasts require an internet connection.');
        return;
      }
      if (!usingProxyRef.current && station.streamUrl.startsWith('https://')) {
        startStream(station, true, playTokenRef.current);
        return;
      }
      setStatus('error');
      setError('Could not connect to this station. Try another station in the Top 10.');
    };

    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
    };
  }, [clearStallTimer, ensureAudioElement, startStream, status]);

  // Clean up audio element on full app unmount
  useEffect(() => {
    return () => {
      clearStallTimer();
      destroyHls();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
        audioRef.current.load();
      }
    };
  }, [clearStallTimer, destroyHls]);

  // Reflect offline state cleanly if connection drops mid-stream
  useEffect(() => {
    if (!isOnline && (status === 'playing' || status === 'connecting' || status === 'buffering')) {
      clearStallTimer();
      audioRef.current?.pause();
      setStatus('error');
      setError('Connection lost — live radio will resume when you reconnect.');
    }
  }, [clearStallTimer, isOnline, status]);

  // Sync volume & mute to audio element
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
    }
  }, [muted, volume]);

  const loadStationsForCountry = useCallback(
    async (country: CountryMetadata, forceRefresh = false): Promise<CountryRadioPayload | null> => {
      const iso3 = country.cca3.toUpperCase();
      if (!forceRefresh && directoryByIso3[iso3]?.stations) {
        return directoryByIso3[iso3];
      }

      setLoadingIso3((prev) => ({ ...prev, [iso3]: true }));
      setErrorByIso3((prev) => ({ ...prev, [iso3]: null }));

      try {
        const payload = await fetchCountryRadioStations(country, forceRefresh);
        setDirectoryByIso3((prev) => ({ ...prev, [iso3]: payload }));
        if (activeCountryRef.current?.cca3.toUpperCase() === iso3) {
          setActiveStations(payload.stations);
        }
        return payload;
      } catch (err) {
        const message =
          !isOnlineRef.current
            ? 'Offline — station directory is unavailable until you reconnect.'
            : err instanceof Error
              ? err.message
              : 'Unable to load radio stations for this country.';
        setErrorByIso3((prev) => ({ ...prev, [iso3]: message }));
        return null;
      } finally {
        setLoadingIso3((prev) => ({ ...prev, [iso3]: false }));
      }
    },
    [directoryByIso3]
  );

  const playStation = useCallback(
    (station: RadioStation, country: CountryMetadata, stationList?: RadioStation[]) => {
      const iso3 = country.cca3.toUpperCase();
      const resolvedList =
        stationList && stationList.length > 0
          ? stationList
          : directoryByIso3[iso3]?.stations ?? [station];

      const isSameStation =
        currentStationRef.current?.id === station.id &&
        activeCountryRef.current?.cca3 === country.cca3;

      if (isSameStation && status === 'playing') {
        audioRef.current?.pause();
        setStatus('paused');
        return;
      }

      playTokenRef.current += 1;
      const token = playTokenRef.current;

      setActiveCountry(country);
      setActiveStations(resolvedList);
      setCurrentStation(station);
      setTunerVisible(true);

      startStream(station, station.needsProxy, token);
    },
    [directoryByIso3, startStream, status]
  );

  const tuneCountry = useCallback(
    async (country: CountryMetadata, autoplay = true) => {
      setActiveCountry(country);
      setTunerVisible(true);
      setError(null);

      const payload = await loadStationsForCountry(country, false);
      const list = payload?.stations ?? [];
      setActiveStations(list);

      if (list.length === 0) {
        setCurrentStation(null);
        setStatus('idle');
        setError(
          isOnlineRef.current
            ? `No live radio streams found for ${country.name} right now.`
            : 'Offline — live radio broadcasts require an internet connection.'
        );
        return;
      }

      if (autoplay) {
        playTokenRef.current += 1;
        setCurrentStation(list[0]);
        startStream(list[0], list[0].needsProxy, playTokenRef.current);
      } else {
        setCurrentStation((prev) => prev ?? list[0]);
      }
    },
    [loadStationsForCountry, startStream]
  );

  const togglePlayPause = useCallback(() => {
    const station = currentStationRef.current;
    const country = activeCountryRef.current;
    if (!station || !country) return;

    if (status === 'playing' || status === 'connecting' || status === 'buffering') {
      playTokenRef.current += 1;
      clearStallTimer();
      audioRef.current?.pause();
      setStatus('paused');
      return;
    }

    playTokenRef.current += 1;
    startStream(station, station.needsProxy, playTokenRef.current);
  }, [clearStallTimer, startStream, status]);

  const cycleStation = useCallback(
    (delta: 1 | -1) => {
      const list = activeStationsRef.current;
      const country = activeCountryRef.current;
      if (!country || list.length === 0) return;

      const idx = currentStationRef.current
        ? list.findIndex((s) => s.id === currentStationRef.current?.id)
        : -1;
      const nextIdx = idx === -1 ? 0 : (idx + delta + list.length) % list.length;
      const nextStation = list[nextIdx];
      if (!nextStation) return;

      playTokenRef.current += 1;
      setCurrentStation(nextStation);
      setTunerVisible(true);
      startStream(nextStation, nextStation.needsProxy, playTokenRef.current);
    },
    [startStream]
  );

  const playNextStation = useCallback(() => cycleStation(1), [cycleStation]);
  const playPrevStation = useCallback(() => cycleStation(-1), [cycleStation]);

  const stop = useCallback(() => {
    playTokenRef.current += 1;
    clearStallTimer();
    destroyHls();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    setStatus('idle');
    setError(null);
  }, [clearStallTimer, destroyHls]);

  const dismissTuner = useCallback(() => {
    stop();
    setTunerVisible(false);
    setTunerExpanded(false);
    setCurrentStation(null);
  }, [stop]);

  const setVolume = useCallback((nextVolume: number) => {
    const clamped = Math.max(0, Math.min(1, nextVolume));
    setVolumeState(clamped);
    if (clamped > 0) setMuted(false);
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => !prev);
  }, []);

  // Native OS / browser Media Session integration for hardware play/pause/skip keys
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (!currentStation || !activeCountry) return;

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentStation.name,
        artist: `${activeCountry.name} · Top 10 Live Radio`,
        album: 'LEFATSHE.WORLD',
      });
      navigator.mediaSession.playbackState = status === 'playing' ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => togglePlayPause());
      navigator.mediaSession.setActionHandler('pause', () => togglePlayPause());
      navigator.mediaSession.setActionHandler('nexttrack', () => playNextStation());
      navigator.mediaSession.setActionHandler('previoustrack', () => playPrevStation());
    } catch {
      // Some browsers restrict partial mediaSession handlers
    }
  }, [activeCountry, currentStation, playNextStation, playPrevStation, status, togglePlayPause]);

  return {
    activeCountry,
    activeStations,
    currentStation,
    status,
    error,
    volume,
    muted,
    usingProxy,
    tunerVisible,
    tunerExpanded,
    directoryByIso3,
    loadingIso3,
    errorByIso3,
    loadStationsForCountry,
    playStation,
    tuneCountry,
    togglePlayPause,
    playNextStation,
    playPrevStation,
    stop,
    dismissTuner,
    setTunerExpanded,
    setVolume,
    toggleMute,
  };
}
