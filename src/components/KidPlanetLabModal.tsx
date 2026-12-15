import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudRain,
  Compass,
  Droplets,
  FlaskConical,
  Globe2,
  GraduationCap,
  HeartHandshake,
  Layers,
  Microscope,
  Moon,
  Mountain,
  Navigation,
  PanelRightClose,
  PanelRightOpen,
  Plane,
  Ruler,
  Smile,
  Sun,
  Sunrise,
  Sunset,
  Waves,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { CountryMetadata } from '../types/atlas';
import {
  EARTH_AXIAL_TILT_DEG,
  EARTH_CONTINENTS,
  EARTH_LAND_PERCENT,
  EARTH_LAYERS,
  EARTH_OCEAN_PERCENT,
  EARTH_OCEANS,
  EARTH_PROTECTOR_ACTIONS,
  PLANETARY_BOUNDARY_METRICS,
  TECTONIC_BOUNDARIES,
  TECTONIC_LANDMARKS,
  WATER_CYCLE_STAGES,
  WORLD_TIME_HUBS,
  computeGreatCircleJourney,
  computeLocalSolarClock,
  evaluateAtmosphereAltitude,
  evaluateClimateZoneByLatitude,
  evaluateDayNightHour,
  evaluateEarthSeason,
  type EarthFeatureDestination,
  type EarthLayerSpec,
  type LearningDepth,
  type PlanetLabTab,
  type TectonicBoundaryId,
  type WaterCycleStage,
} from '../utils/kidPlanetLab';
import { modalBackdropVariants, modalZoomVariants } from '../utils/motionPresets';
import {
  AnnualDaylightChart,
  AtmosphereTempChart,
  GreatCircleProfileChart,
  InteriorProfileChart,
  computeSolarEphemeris,
} from './PlanetLabCharts';
import { PlanetLabSlider } from './PlanetLabSlider';
import {
  PlanetLabThreeStage,
  type DayClimateViewMode,
  type StageTelemetryItem,
} from './PlanetLabThreeStage';

export type { PlanetLabTab };

type MobileSheetDetent = 'peek' | 'controls' | 'full';

interface KidPlanetLabModalProps {
  open: boolean;
  initialTab?: PlanetLabTab;
  learningDepth: LearningDepth;
  onChangeLearningDepth: (depth: LearningDepth) => void;
  countries?: CountryMetadata[];
  pledges: string[];
  onTogglePledge: (pledgeId: string) => void;
  onFlyToDestination: (dest: EarthFeatureDestination) => void;
  onClose: () => void;
}

const DEPTH_OPTIONS: ReadonlyArray<{
  id: LearningDepth;
  label: string;
  shortLabel: string;
  Icon: typeof Smile;
}> = [
  { id: 'young', label: 'Young Explorer', shortLabel: 'Explorer', Icon: Smile },
  { id: 'student', label: 'Student', shortLabel: 'Student', Icon: GraduationCap },
  { id: 'researcher', label: 'Researcher', shortLabel: 'Research', Icon: Microscope },
];

const LAB_TABS: ReadonlyArray<{
  id: PlanetLabTab;
  label: string;
  shortLabel: string;
  Icon: typeof Layers;
}> = [
  { id: 'inside', label: 'Inside Earth', shortLabel: 'Inside', Icon: Layers },
  { id: 'day-climate', label: 'Day & Seasons', shortLabel: 'Seasons', Icon: Sun },
  { id: 'tectonics', label: 'Tectonics', shortLabel: 'Plates', Icon: Mountain },
  { id: 'atmosphere', label: 'Sky & Water', shortLabel: 'Sky', Icon: CloudRain },
  { id: 'oceans', label: 'Oceans & Land', shortLabel: 'Oceans', Icon: Waves },
  { id: 'distance-time', label: 'Distance & Time', shortLabel: 'Distance', Icon: Ruler },
  { id: 'protect', label: 'Protect Earth', shortLabel: 'Protect', Icon: HeartHandshake },
];

const FALLBACK_WAYPOINTS: ReadonlyArray<{
  code: string;
  name: string;
  lat: number;
  lon: number;
}> = [
  { code: 'ZAF', name: 'South Africa', lat: -28.5, lon: 24.7 },
  { code: 'JPN', name: 'Japan', lat: 36.2, lon: 138.2 },
  { code: 'BRA', name: 'Brazil', lat: -14.2, lon: -51.9 },
  { code: 'GBR', name: 'United Kingdom', lat: 55.4, lon: -3.4 },
  { code: 'USA', name: 'United States', lat: 39.8, lon: -98.6 },
  { code: 'KEN', name: 'Kenya', lat: -0.02, lon: 37.9 },
  { code: 'AUS', name: 'Australia', lat: -25.3, lon: 133.8 },
  { code: 'IND', name: 'India', lat: 20.6, lon: 78.9 },
  { code: 'EGY', name: 'Egypt', lat: 26.8, lon: 30.8 },
  { code: 'NOR', name: 'Norway', lat: 60.5, lon: 8.5 },
];

const MOBILE_SHEET_HEIGHT: Record<MobileSheetDetent, string> = {
  peek: 'h-[76px]',
  controls: 'h-[47dvh]',
  full: 'h-[69dvh]',
};

export function KidPlanetLabModal({
  open,
  initialTab = 'inside',
  learningDepth,
  onChangeLearningDepth,
  countries = [],
  pledges,
  onTogglePledge,
  onFlyToDestination,
  onClose,
}: KidPlanetLabModalProps) {
  const [activeTab, setActiveTab] = useState<PlanetLabTab>(initialTab);
  const [selectedLayerId, setSelectedLayerId] =
    useState<EarthLayerSpec['id']>('crust');
  const [explodeFactor, setExplodeFactor] = useState<number>(0);

  // Day, Climate & Seasons state
  const [dayClimateView, setDayClimateView] =
    useState<DayClimateViewMode>('planet');
  const [simHour, setSimHour] = useState<number>(12);
  const [simLat, setSimLat] = useState<number>(-26);
  const [simMonth, setSimMonth] = useState<number>(5);

  // Tectonics state
  const [selectedTectonic, setSelectedTectonic] =
    useState<TectonicBoundaryId>('subduction');

  // Atmosphere & Water Cycle state
  const [simAltitudeKm, setSimAltitudeKm] = useState<number>(12);
  const [activeWaterStage, setActiveWaterStage] =
    useState<WaterCycleStage['id']>('evaporation');

  // Oceans & Land focused 3D destination
  const [focusedDestinationId, setFocusedDestinationId] =
    useState<string>('pacific');

  // Distance & Solar Clock state
  const [fromCode, setFromCode] = useState<string>('ZAF');
  const [toCode, setToCode] = useState<string>('JPN');
  const [simLon, setSimLon] = useState<number>(28);

  // 3D Playback, speed, desktop Cinema mode & mobile bottom sheet detents
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [simSpeed, setSimSpeed] = useState<number>(1);
  const [isStageExpanded, setIsStageExpanded] = useState<boolean>(false);
  const [mobileSheetDetent, setMobileSheetDetent] =
    useState<MobileSheetDetent>('controls');
  const [cameraResetSignal, setCameraResetSignal] = useState<number>(0);
  const [activeExperimentId, setActiveExperimentId] = useState<string | null>(
    null
  );

  // Touch drag tracking for smooth mobile sheet swipe between detents
  const touchStartYRef = useRef<number | null>(null);
  const inspectorScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    setActiveExperimentId(null);
    if (inspectorScrollRef.current) {
      inspectorScrollRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'select' ||
        tag === 'textarea' ||
        target?.getAttribute('role') === 'slider'
      ) {
        return;
      }

      if (event.code === 'Space' && tag !== 'button') {
        event.preventDefault();
        setIsPlaying((p) => !p);
      } else if (event.key === 'r' || event.key === 'R') {
        setCameraResetSignal((s) => s + 1);
      } else if (event.key === 'h' || event.key === 'H') {
        setIsStageExpanded((v) => !v);
      } else if (event.key >= '1' && event.key <= '7') {
        const idx = Number(event.key) - 1;
        const tab = LAB_TABS[idx];
        if (tab) setActiveTab(tab.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const activeLayer = useMemo(
    () => EARTH_LAYERS.find((l) => l.id === selectedLayerId) ?? EARTH_LAYERS[0],
    [selectedLayerId]
  );

  const dayLesson = useMemo(() => evaluateDayNightHour(simHour), [simHour]);
  const climateInfo = useMemo(
    () => evaluateClimateZoneByLatitude(simLat),
    [simLat]
  );
  const seasonInfo = useMemo(
    () => evaluateEarthSeason(simMonth, simLat),
    [simMonth, simLat]
  );

  // Real astronomical ephemeris via SunCalc
  const solarEphemeris = useMemo(
    () => computeSolarEphemeris(simLat, simLon, simMonth, simHour),
    [simLat, simLon, simMonth, simHour]
  );

  const activeTectonic = useMemo(
    () =>
      TECTONIC_BOUNDARIES.find((b) => b.id === selectedTectonic) ??
      TECTONIC_BOUNDARIES[0],
    [selectedTectonic]
  );

  const featuredLandmark = useMemo(
    () =>
      TECTONIC_LANDMARKS.find(
        (l) => l.id === activeTectonic.featuredLandmarkId
      ) ?? TECTONIC_LANDMARKS[0],
    [activeTectonic.featuredLandmarkId]
  );

  const altitudeInfo = useMemo(
    () => evaluateAtmosphereAltitude(simAltitudeKm),
    [simAltitudeKm]
  );

  const activeWaterInfo = useMemo(
    () =>
      WATER_CYCLE_STAGES.find((s) => s.id === activeWaterStage) ??
      WATER_CYCLE_STAGES[0],
    [activeWaterStage]
  );

  const focusedDestination = useMemo(() => {
    return (
      [...EARTH_OCEANS, ...EARTH_CONTINENTS].find(
        (d) => d.id === focusedDestinationId
      ) ?? EARTH_OCEANS[0]
    );
  }, [focusedDestinationId]);

  const waypoints = useMemo(() => {
    if (countries.length === 0) return FALLBACK_WAYPOINTS;
    const mapped = countries
      .filter(
        (c): c is CountryMetadata & { latlng: [number, number] } =>
          Array.isArray(c.latlng) &&
          Number.isFinite(c.latlng[0]) &&
          Number.isFinite(c.latlng[1])
      )
      .map((c) => ({
        code: c.cca3,
        name: c.name,
        lat: c.latlng[0],
        lon: c.latlng[1],
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return mapped.length >= 2 ? mapped : FALLBACK_WAYPOINTS;
  }, [countries]);

  const fromPoint = useMemo(
    () => waypoints.find((w) => w.code === fromCode) ?? waypoints[0],
    [waypoints, fromCode]
  );
  const toPoint = useMemo(
    () =>
      waypoints.find((w) => w.code === toCode) ??
      waypoints[Math.min(1, waypoints.length - 1)],
    [waypoints, toCode]
  );

  const journey = useMemo(
    () => computeGreatCircleJourney(fromPoint, toPoint),
    [fromPoint, toPoint]
  );

  const solarClock = useMemo(() => computeLocalSolarClock(simLon), [simLon]);

  // Live telemetry items displayed on desktop HUD ribbon & mobile peek strip
  const liveTelemetry = useMemo((): readonly StageTelemetryItem[] => {
    switch (activeTab) {
      case 'inside':
        return [
          { label: 'Active Layer', value: activeLayer.name },
          { label: 'Thickness', value: activeLayer.thicknessLabel },
          {
            label: 'Temperature',
            value:
              activeLayer.id === 'crust'
                ? '~15°C surface'
                : activeLayer.id === 'inner-core'
                  ? '~5,500°C'
                  : activeLayer.tempLabel,
          },
          {
            label: 'Pressure',
            value: activeLayer.pressureLabel.split('(')[0].trim(),
          },
        ];
      case 'day-climate':
        return [
          { label: 'Solar Time', value: dayLesson.formattedHour },
          {
            label: 'Sun Elevation',
            value: `${solarEphemeris.solarAltitudeDeg >= 0 ? '+' : ''}${solarEphemeris.solarAltitudeDeg}° ${solarEphemeris.compassBearing}`,
          },
          {
            label: 'Declination',
            value: `${seasonInfo.solarDeclinationDeg > 0 ? '+' : ''}${seasonInfo.solarDeclinationDeg}°`,
          },
          { label: 'Daylight', value: `${seasonInfo.daylightHoursAtLat} hrs` },
        ];
      case 'tectonics':
        return [
          { label: 'Regime', value: activeTectonic.name.split(' ')[0] },
          { label: 'Plate Speed', value: `${activeTectonic.typicalSpeedCmYr} cm/yr` },
          {
            label: 'Reference',
            value: featuredLandmark.name
              .split('(')[0]
              .trim()
              .replace(/^Pacific Ring of Fire$/, 'Ring of Fire'),
          },
          {
            label: 'Boundary',
            value:
              activeTectonic.id === 'divergent'
                ? 'Pulling apart'
                : activeTectonic.id === 'subduction'
                  ? 'Slab diving'
                  : activeTectonic.id === 'collision'
                    ? 'Crustal uplift'
                    : 'Lateral shear',
          },
        ];
      case 'atmosphere':
        return [
          { label: 'Altitude', value: `${altitudeInfo.altitudeKm} km` },
          { label: 'Layer', value: altitudeInfo.layerName },
          { label: 'Ambient Temp', value: `${altitudeInfo.approxTempC}°C` },
          {
            label: 'Air Pressure',
            value: `${altitudeInfo.pressurePctOfSeaLevel}%`,
          },
        ];
      case 'oceans':
        return [
          { label: 'Region', value: focusedDestination.name },
          {
            label: 'Ocean / Land',
            value: `${EARTH_OCEAN_PERCENT}% / ${EARTH_LAND_PERCENT}%`,
          },
          {
            label: 'Coordinates',
            value: `${Math.abs(focusedDestination.lonLat[1]).toFixed(0)}°${focusedDestination.lonLat[1] >= 0 ? 'N' : 'S'}, ${Math.abs(focusedDestination.lonLat[0]).toFixed(0)}°${focusedDestination.lonLat[0] >= 0 ? 'E' : 'W'}`,
          },
          {
            label: 'Area',
            value:
              focusedDestination.sizeNote.match(/~[\d.,]+M\s*km²/)?.[0] ??
              focusedDestination.sizeNote,
          },
        ];
      case 'distance-time':
        return [
          {
            label: 'Great-Circle',
            value: `${journey.distanceKm.toLocaleString()} km`,
          },
          { label: 'Flight Time', value: `~${journey.estimatedFlightHours} hrs` },
          { label: 'Earth Arc', value: `${journey.earthCircumferencePct}%` },
          {
            label: 'Solar Clock',
            value: `${solarClock.formattedTime} (${solarClock.utcOffsetLabel})`,
          },
        ];
      case 'protect':
        return [
          {
            label: 'Pledges',
            value: `${pledges.length} / ${EARTH_PROTECTOR_ACTIONS.length}`,
          },
          { label: 'Axial Tilt', value: `${EARTH_AXIAL_TILT_DEG}°` },
          { label: 'Freshwater', value: '~1% accessible' },
          {
            label: 'Biosphere',
            value:
              pledges.length >= 4
                ? 'Thriving'
                : pledges.length >= 2
                  ? 'Improving'
                  : 'Ready',
          },
        ];
    }
  }, [
    activeTab,
    activeLayer,
    dayLesson.formattedHour,
    solarEphemeris.solarAltitudeDeg,
    solarEphemeris.compassBearing,
    seasonInfo.solarDeclinationDeg,
    seasonInfo.daylightHoursAtLat,
    activeTectonic,
    featuredLandmark.name,
    altitudeInfo,
    focusedDestination,
    journey,
    solarClock,
    pledges.length,
  ]);

  // Curated interactive guided experiments per simulator
  const guidedExperiments = useMemo((): ReadonlyArray<{
    id: string;
    label: string;
    run: () => void;
  }> => {
    switch (activeTab) {
      case 'inside':
        return [
          {
            id: 'core-probe',
            label: 'Inspect Inner Core',
            run: () => {
              setSelectedLayerId('inner-core');
              setExplodeFactor(0.75);
              setIsPlaying(true);
            },
          },
          {
            id: 'geodynamo',
            label: 'Liquid Geodynamo',
            run: () => {
              setSelectedLayerId('outer-core');
              setExplodeFactor(0.42);
              setIsPlaying(true);
            },
          },
          {
            id: 'sealed-crust',
            label: 'Assembled Earth',
            run: () => {
              setSelectedLayerId('crust');
              setExplodeFactor(0);
            },
          },
        ];
      case 'day-climate':
        return [
          {
            id: 'midnight-sun',
            label: 'Arctic Midnight Sun',
            run: () => {
              setDayClimateView('planet');
              setSimLat(75);
              setSimMonth(5);
              setSimHour(0);
              setIsPlaying(false);
            },
          },
          {
            id: 'equinox-noon',
            label: 'Equatorial Noon',
            run: () => {
              setDayClimateView('planet');
              setSimLat(0);
              setSimMonth(2);
              setSimHour(12);
              setIsPlaying(false);
            },
          },
          {
            id: 'dec-orbit',
            label: 'Southern Summer Orbit',
            run: () => {
              setDayClimateView('orbit');
              setSimMonth(11);
              setSimLat(-34);
              setIsPlaying(true);
            },
          },
        ];
      case 'tectonics':
        return [
          {
            id: 'ring-of-fire',
            label: 'Ring of Fire Volcanoes',
            run: () => {
              setSelectedTectonic('subduction');
              setIsPlaying(true);
            },
          },
          {
            id: 'himalayas',
            label: 'Uplift Himalayas',
            run: () => {
              setSelectedTectonic('collision');
              setIsPlaying(true);
            },
          },
          {
            id: 'africa-rift',
            label: 'Split a Continent',
            run: () => {
              setSelectedTectonic('divergent');
              setIsPlaying(true);
            },
          },
        ];
      case 'atmosphere':
        return [
          {
            id: 'iss-orbit',
            label: 'Climb to ISS (408 km)',
            run: () => {
              setSimAltitudeKm(408);
              setIsPlaying(true);
            },
          },
          {
            id: 'ozone-shield',
            label: 'Ozone Shield (28 km)',
            run: () => {
              setSimAltitudeKm(28);
            },
          },
          {
            id: 'meteor-zone',
            label: 'Meteor Shield (70 km)',
            run: () => {
              setSimAltitudeKm(70);
              setIsPlaying(true);
            },
          },
        ];
      case 'oceans':
        return [
          {
            id: 'pacific-trench',
            label: 'Mariana Trench Basin',
            run: () => setFocusedDestinationId('pacific'),
          },
          {
            id: 'southern-current',
            label: 'Antarctic Current',
            run: () => setFocusedDestinationId('southern'),
          },
          {
            id: 'africa-cross',
            label: 'Equator & Prime Meridian',
            run: () => setFocusedDestinationId('africa'),
          },
        ];
      case 'distance-time':
        return [
          {
            id: 'zaf-jpn',
            label: 'South Africa → Japan',
            run: () => {
              setFromCode('ZAF');
              setToCode('JPN');
              setSimLon(139);
              setIsPlaying(true);
            },
          },
          {
            id: 'gbr-usa',
            label: 'Transatlantic Arc',
            run: () => {
              setFromCode('GBR');
              setToCode('USA');
              setSimLon(-74);
              setIsPlaying(true);
            },
          },
          {
            id: 'bra-aus',
            label: 'Southern Hemisphere Hop',
            run: () => {
              setFromCode('BRA');
              setToCode('AUS');
              setSimLon(151);
              setIsPlaying(true);
            },
          },
        ];
      case 'protect':
        return [];
    }
  }, [activeTab]);

  const cycleMobileSheet = () => {
    setMobileSheetDetent((prev) =>
      prev === 'peek' ? 'controls' : prev === 'controls' ? 'full' : 'peek'
    );
  };

  const handleSheetTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleSheetTouchEnd = (e: React.TouchEvent) => {
    const startY = touchStartYRef.current;
    const endY = e.changedTouches[0]?.clientY;
    touchStartYRef.current = null;
    if (startY === null || typeof endY !== 'number') return;
    const deltaY = endY - startY;
    if (Math.abs(deltaY) < 28) return;
    if (deltaY < 0) {
      // Swiped up -> expand sheet
      setMobileSheetDetent((prev) =>
        prev === 'peek' ? 'controls' : 'full'
      );
    } else {
      // Swiped down -> collapse sheet
      setMobileSheetDetent((prev) =>
        prev === 'full' ? 'controls' : 'peek'
      );
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={onClose}
          className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/80 sm:p-2.5 lg:p-4"
          data-testid="kid-planet-lab-modal"
        >
          <motion.div
            variants={modalZoomVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-white text-slate-900 shadow-2xl sm:h-[96dvh] sm:max-w-[1680px] sm:rounded-2xl sm:border sm:border-slate-200 dark:bg-[#08101d] dark:text-slate-100 sm:dark:border-slate-800"
          >
            {/* ==================== OBSERVATORY HEADER ==================== */}
            <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 sm:px-5 sm:py-2.5 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/12 text-sky-600 sm:h-9 sm:w-9 sm:rounded-xl dark:bg-sky-400/15 dark:text-sky-400">
                  <Globe2 className="h-4 w-4 sm:h-5 sm:w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold tracking-tight text-slate-900 sm:text-base dark:text-white">
                    Planet Lab
                    <span className="hidden font-normal text-slate-400 md:inline dark:text-slate-500">
                      {' '}
                      · 3D Earth Science Observatory
                    </span>
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                {/* 3-Audience Depth Lens Switcher */}
                <div
                  className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/90 p-0.5 sm:rounded-xl dark:border-slate-800 dark:bg-slate-900"
                  role="group"
                  aria-label="Choose explanation depth"
                  data-testid="planet-lab-depth-switcher"
                >
                  {DEPTH_OPTIONS.map(({ id, label, shortLabel, Icon }) => {
                    const active = learningDepth === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onChangeLearningDepth(id)}
                        data-testid={`planet-lab-depth-${id}`}
                        title={label}
                        className={`inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold transition-colors sm:rounded-lg sm:px-2.5 ${
                          active
                            ? 'bg-white text-slate-950 shadow-sm dark:bg-sky-500 dark:text-slate-950'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="hidden md:inline">{label}</span>
                        {active && (
                          <span className="inline md:hidden">{shortLabel}</span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Desktop Inspector Collapse / Cinema Mode Toggle */}
                <button
                  type="button"
                  onClick={() => setIsStageExpanded((v) => !v)}
                  data-testid="planet-lab-stage-expand"
                  title={
                    isStageExpanded
                      ? 'Show parameter console (H)'
                      : 'Cinema mode — hide console (H)'
                  }
                  aria-label={
                    isStageExpanded
                      ? 'Show parameter console'
                      : 'Hide parameter console'
                  }
                  className="hidden h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 lg:inline-flex dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  {isStageExpanded ? (
                    <>
                      <PanelRightOpen className="h-4 w-4 shrink-0" />
                      <span>Console</span>
                    </>
                  ) : (
                    <>
                      <PanelRightClose className="h-4 w-4 shrink-0" />
                      <span>Cinema</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close Planet Lab"
                  data-testid="kid-planet-lab-close"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* ==================== 7-MODULE SIMULATOR RAIL ==================== */}
            <nav
              aria-label="Planet Lab simulators"
              className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50/90 px-2.5 py-1.5 sm:px-5 dark:border-slate-800 dark:bg-slate-950/70"
            >
              {LAB_TABS.map(({ id, label, shortLabel, Icon }) => {
                const isActive = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    data-testid={`planet-lab-tab-${id}`}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors sm:px-3 ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-sm dark:bg-sky-500 dark:text-slate-950'
                        : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">{label}</span>
                    <span className="sm:hidden">{shortLabel}</span>
                  </button>
                );
              })}
            </nav>

            {/* ==================== MAIN OBSERVATORY WORKSPACE ==================== */}
            {/* Mobile: pinned 3D stage on top + 3-detent bottom sheet. Desktop: dominant 3D stage + collapsible right inspector. */}
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
              {/* 3D VIEWPORT CONTAINER (Pinned on mobile, dominant on desktop) */}
              <div className="relative flex min-h-[190px] flex-1 flex-col bg-[#040916] lg:min-h-0 lg:p-3">
                <div className="relative h-full w-full flex-1">
                  <PlanetLabThreeStage
                    activeTab={activeTab}
                    selectedLayerId={selectedLayerId}
                    onSelectLayer={setSelectedLayerId}
                    explodeFactor={explodeFactor}
                    dayClimateView={dayClimateView}
                    onChangeDayClimateView={setDayClimateView}
                    simHour={simHour}
                    simLat={simLat}
                    simMonth={simMonth}
                    solarDeclinationDeg={seasonInfo.solarDeclinationDeg}
                    onSelectOrbitMonth={(m) => {
                      setDayClimateView('orbit');
                      setSimMonth(m);
                    }}
                    selectedTectonic={selectedTectonic}
                    simAltitudeKm={simAltitudeKm}
                    onSelectAltitudeKm={setSimAltitudeKm}
                    activeWaterStage={activeWaterStage}
                    focusedDestinationId={focusedDestinationId}
                    onSelectDestination={(dest) =>
                      setFocusedDestinationId(dest.id)
                    }
                    fromPoint={fromPoint}
                    toPoint={toPoint}
                    simLon={simLon}
                    pledgesCount={pledges.length}
                    totalPledges={EARTH_PROTECTOR_ACTIONS.length}
                    isPlaying={isPlaying}
                    onTogglePlaying={() => setIsPlaying((p) => !p)}
                    simSpeed={simSpeed}
                    onChangeSimSpeed={setSimSpeed}
                    isStageExpanded={isStageExpanded}
                    onToggleStageExpanded={() => setIsStageExpanded((v) => !v)}
                    cameraResetSignal={cameraResetSignal}
                    telemetryOverlay={liveTelemetry}
                    onAnimateHour={setSimHour}
                    onAnimateMonth={setSimMonth}
                  />
                </div>
              </div>

              {/* PARAMETER CONSOLE & SCIENTIFIC BRIEFING (Bottom sheet on mobile, right console on desktop) */}
              <aside
                aria-label="Simulation controls and scientific briefing"
                className={`flex shrink-0 flex-col border-t border-slate-200 bg-white transition-[height] duration-200 ease-out dark:border-slate-800 dark:bg-[#08101d] lg:h-auto lg:border-l lg:border-t-0 ${
                  MOBILE_SHEET_HEIGHT[mobileSheetDetent]
                } ${
                  isStageExpanded
                    ? 'lg:hidden'
                    : 'lg:w-[400px] xl:w-[440px]'
                }`}
              >
                {/* Mobile Sheet Drag Handle & Quick Detent Bar (hidden on lg+) */}
                <div
                  onTouchStart={handleSheetTouchStart}
                  onTouchEnd={handleSheetTouchEnd}
                  className="flex shrink-0 flex-col border-b border-slate-200 bg-slate-50/90 px-3 pb-2 pt-1.5 dark:border-slate-800 dark:bg-slate-950/70 lg:hidden"
                >
                  <button
                    type="button"
                    onClick={cycleMobileSheet}
                    aria-label="Resize mobile controls drawer"
                    data-testid="planet-lab-mobile-sheet-toggle"
                    className="mx-auto mb-1 flex h-4 w-16 items-center justify-center"
                  >
                    <span className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
                  </button>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2 overflow-hidden">
                      {liveTelemetry.slice(0, 2).map((item, idx) => (
                        <div
                          key={item.label}
                          className={`min-w-0 ${
                            idx === 1
                              ? 'border-l border-slate-200 pl-2 dark:border-slate-800'
                              : ''
                          }`}
                        >
                          <p className="truncate text-[9px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            {item.label}
                          </p>
                          <p className="truncate font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                            {item.value}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setMobileSheetDetent(
                            mobileSheetDetent === 'peek' ? 'controls' : 'peek'
                          )
                        }
                        className="inline-flex min-h-[34px] items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        {mobileSheetDetent === 'peek' ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            <span>Controls</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            <span>More 3D</span>
                          </>
                        )}
                      </button>

                      {mobileSheetDetent !== 'peek' && (
                        <button
                          type="button"
                          onClick={() =>
                            setMobileSheetDetent(
                              mobileSheetDetent === 'full' ? 'controls' : 'full'
                            )
                          }
                          className="inline-flex min-h-[34px] items-center whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          {mobileSheetDetent === 'full' ? 'Split' : 'Expand'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Scrollable Console Body (Hairline-divided sections, zero nested card clutter) */}
                <div
                  ref={inspectorScrollRef}
                  className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3.5 sm:px-5 sm:py-4 ${
                    mobileSheetDetent === 'peek' ? 'hidden lg:block' : 'block'
                  }`}
                >
                  {/* Guided Interactive Experiments Bar */}
                  {guidedExperiments.length > 0 && (
                    <section className="border-b border-slate-200 pb-3.5 dark:border-slate-800">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                          <FlaskConical
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>Quick Experiments</span>
                        </span>
                        <span className="hidden text-[10px] font-medium text-slate-400 xl:inline dark:text-slate-500">
                          Space · R · H · 1–7
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {guidedExperiments.map((exp) => {
                          const isActiveExp = activeExperimentId === exp.id;
                          return (
                            <button
                              key={exp.id}
                              type="button"
                              onClick={() => {
                                setActiveExperimentId(exp.id);
                                exp.run();
                              }}
                              className={`min-h-[34px] whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                                isActiveExp
                                  ? 'border-sky-500 bg-sky-500 text-slate-950'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-sky-400 hover:text-sky-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-sky-400/70 dark:hover:text-sky-300'
                              }`}
                            >
                              {exp.label}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {/* ==================== 1. INSIDE EARTH ==================== */}
                  {activeTab === 'inside' && (
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {/* Exploded Cutaway Control */}
                      <section className="py-3.5">
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-100">
                            Exploded Cutaway Separation
                          </span>
                          <span className="font-mono font-bold tabular-nums text-sky-600 dark:text-sky-400">
                            {Math.round(explodeFactor * 100)}%
                          </span>
                        </div>
                        <PlanetLabSlider
                          value={Math.round(explodeFactor * 100)}
                          min={0}
                          max={100}
                          defaultValue={0}
                          onChange={(val) => setExplodeFactor(val / 100)}
                          ariaLabel="Exploded cutaway layer separation"
                          accent="sky"
                          testId="planet-lab-explode-slider"
                          marks={[
                            { label: 'Assembled', value: 0 },
                            { label: 'Half', value: 45 },
                            { label: 'Exploded', value: 85 },
                          ]}
                        />
                      </section>

                      {/* 4 Layer Selector Grid */}
                      <section className="py-3.5">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Planetary Shells
                          </h3>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Or tap 3D cutaway
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          {EARTH_LAYERS.map((layer) => {
                            const selected = layer.id === selectedLayerId;
                            return (
                              <button
                                key={layer.id}
                                type="button"
                                onClick={() => setSelectedLayerId(layer.id)}
                                data-testid={`earth-layer-btn-${layer.id}`}
                                className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                                  selected
                                    ? 'border-sky-500 bg-sky-50/70 dark:border-sky-400 dark:bg-sky-500/12'
                                    : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700'
                                }`}
                              >
                                <div className="flex w-full items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                                    {layer.name}
                                  </span>
                                  <span
                                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: layer.fillHex }}
                                  />
                                </div>
                                <span className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                  {layer.thicknessLabel}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      {/* Active Layer Scientific Brief */}
                      <section
                        className="space-y-2.5 py-3.5"
                        data-testid="earth-layer-detail"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                              {activeLayer.name}
                            </h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {activeLayer.tagline}
                            </p>
                          </div>
                          <span className="font-mono text-xs font-semibold tabular-nums text-amber-600 dark:text-amber-300">
                            {activeLayer.pressureLabel}
                          </span>
                        </div>

                        <div className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                          {learningDepth === 'young' && (
                            <>
                              <p className="font-semibold text-sky-700 dark:text-sky-300">
                                {activeLayer.analogy}
                              </p>
                              <p className="mt-1.5">{activeLayer.fact}</p>
                            </>
                          )}
                          {learningDepth === 'student' && (
                            <p>{activeLayer.studentNote}</p>
                          )}
                          {learningDepth === 'researcher' && (
                            <p>{activeLayer.researchNote}</p>
                          )}
                        </div>

                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            Composition:{' '}
                          </span>
                          {activeLayer.composition}
                        </p>
                      </section>

                      {/* Recharts Geothermal Gradient Chart */}
                      <section className="py-3.5">
                        <InteriorProfileChart selectedLayerId={selectedLayerId} />
                      </section>
                    </div>
                  )}

                  {/* ==================== 2. DAY & SEASONS ==================== */}
                  {activeTab === 'day-climate' && (
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {/* 24-Hour Earth Spin Control */}
                      <section className="py-3.5">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            24-Hour Solar Rotation
                          </h3>
                          <span className="font-mono text-xs font-bold tabular-nums text-amber-600 dark:text-amber-300">
                            {dayLesson.formattedHour} · {dayLesson.phase}
                          </span>
                        </div>

                        <PlanetLabSlider
                          value={simHour}
                          min={0}
                          max={23}
                          defaultValue={12}
                          onChange={(val) => {
                            setDayClimateView('planet');
                            setSimHour(val);
                          }}
                          ariaLabel="Time of day solar hour"
                          accent="amber"
                          testId="planet-lab-hour-slider"
                          marks={[
                            { label: '0h', value: 0 },
                            { label: 'Sunrise 6h', value: 6 },
                            { label: 'Noon 12h', value: 12 },
                            { label: 'Sunset 18h', value: 18 },
                            { label: '23h', value: 23 },
                          ]}
                        />

                        {/* Real SunCalc Ephemeris Readout Strip */}
                        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 text-[11px] dark:border-slate-800/70">
                          <div className="flex items-center gap-1.5">
                            <Sunrise className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                            <div className="min-w-0">
                              <p className="text-[10px] text-slate-400">Sunrise</p>
                              <p className="truncate font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                                {solarEphemeris.sunriseLabel}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Sunset className="h-3.5 w-3.5 shrink-0 text-orange-500" />
                            <div className="min-w-0">
                              <p className="text-[10px] text-slate-400">Sunset</p>
                              <p className="truncate font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                                {solarEphemeris.sunsetLabel}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Moon className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                            <div className="min-w-0">
                              <p className="text-[10px] text-slate-400">Moon</p>
                              <p className="truncate font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                                {solarEphemeris.moonIlluminationPct}% lit
                              </p>
                            </div>
                          </div>
                        </div>

                        <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {learningDepth === 'young'
                            ? dayLesson.explanation
                            : learningDepth === 'student'
                              ? dayLesson.studentNote
                              : dayLesson.researchNote}
                        </p>
                      </section>

                      {/* Latitude & Climate Belt Control */}
                      <section className="py-3.5">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Observer Latitude
                          </h3>
                          <span className="font-mono text-xs font-bold tabular-nums text-rose-600 dark:text-rose-400">
                            {Math.abs(simLat)}°{simLat >= 0 ? 'N' : 'S'} ·{' '}
                            {climateInfo.shortLabel}
                          </span>
                        </div>

                        <PlanetLabSlider
                          value={simLat}
                          min={-85}
                          max={85}
                          defaultValue={-26}
                          onChange={(val) => {
                            setDayClimateView('planet');
                            setSimLat(val);
                          }}
                          ariaLabel="Explorer latitude degrees"
                          accent="rose"
                          testId="planet-lab-lat-slider"
                          marks={[
                            { label: '78°S', value: -78 },
                            { label: '26°S', value: -26 },
                            { label: 'Equator', value: 0 },
                            { label: '45°N', value: 45 },
                            { label: '75°N', value: 75 },
                          ]}
                        />

                        <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {learningDepth === 'young'
                            ? `${climateInfo.equatorRelationText}. ${climateInfo.sunlightNote}`
                            : learningDepth === 'student'
                              ? `${climateInfo.label} · ${climateInfo.circulationCell}. ${climateInfo.weatherSummary}`
                              : `${climateInfo.koppenHint} · ${climateInfo.circulationCell}. Distance from Equator: ${climateInfo.distanceFromEquatorKm.toLocaleString()} km.`}
                        </p>
                      </section>

                      {/* Annual Orbital Seasons + Interactive Recharts Photoperiod Curve */}
                      <section
                        className="space-y-3 py-3.5"
                        data-testid="planet-lab-seasons-sim"
                      >
                        <div>
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Annual Orbit ({EARTH_AXIAL_TILT_DEG}° Tilt)
                            </h3>
                            <span className="font-mono text-xs font-bold tabular-nums text-sky-600 dark:text-sky-400">
                              {seasonInfo.monthName}
                            </span>
                          </div>

                          <PlanetLabSlider
                            value={simMonth}
                            min={0}
                            max={11}
                            defaultValue={5}
                            onChange={(val) => {
                              setDayClimateView('orbit');
                              setSimMonth(val);
                            }}
                            ariaLabel="Month of Earth orbit around the Sun"
                            accent="sky"
                            testId="planet-lab-month-slider"
                            marks={[
                              { label: 'Jan', value: 0 },
                              { label: 'Mar Eq', value: 2 },
                              { label: 'Jun Sol', value: 5 },
                              { label: 'Sep Eq', value: 8 },
                              { label: 'Dec Sol', value: 11 },
                            ]}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              North Hemisphere
                            </span>
                            <p className="font-bold text-slate-900 dark:text-white">
                              {seasonInfo.northSeason}
                            </p>
                          </div>
                          <div>
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              South Hemisphere
                            </span>
                            <p className="font-bold text-slate-900 dark:text-white">
                              {seasonInfo.southSeason}
                            </p>
                          </div>
                        </div>

                        <AnnualDaylightChart
                          simLat={simLat}
                          simMonth={simMonth}
                          onSelectMonth={(m) => {
                            setDayClimateView('orbit');
                            setSimMonth(m);
                          }}
                        />

                        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {learningDepth === 'young'
                            ? seasonInfo.youngSummary
                            : learningDepth === 'student'
                              ? seasonInfo.studentSummary
                              : seasonInfo.researchSummary}
                        </p>
                      </section>
                    </div>
                  )}

                  {/* ==================== 3. PLATE TECTONICS ==================== */}
                  {activeTab === 'tectonics' && (
                    <div
                      className="divide-y divide-slate-200 dark:divide-slate-800"
                      data-testid="planet-lab-tectonics-panel"
                    >
                      <section className="py-3.5">
                        <div className="mb-2.5 flex items-center justify-between gap-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Plate Boundary Regime
                          </h3>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            3D slabs morph live
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          {TECTONIC_BOUNDARIES.map((boundary) => {
                            const active = boundary.id === selectedTectonic;
                            return (
                              <button
                                key={boundary.id}
                                type="button"
                                onClick={() => setSelectedTectonic(boundary.id)}
                                data-testid={`tectonic-btn-${boundary.id}`}
                                className={`flex min-h-[56px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                                  active
                                    ? 'border-orange-500 bg-orange-50/70 dark:border-orange-400 dark:bg-orange-500/12'
                                    : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700'
                                }`}
                              >
                                <span className="text-xs font-bold text-slate-900 dark:text-white">
                                  {boundary.name}
                                </span>
                                <span className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                  ~{boundary.typicalSpeedCmYr} cm / yr
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      <section className="space-y-2.5 py-3.5">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          {activeTectonic.name}
                        </h4>
                        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                          {learningDepth === 'young'
                            ? activeTectonic.youngAnalogy
                            : learningDepth === 'student'
                              ? activeTectonic.studentExplanation
                              : activeTectonic.researchExplanation}
                        </p>
                        <div className="grid grid-cols-1 gap-1.5 pt-1 text-xs">
                          <p>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              Signature Landforms:{' '}
                            </span>
                            <span className="text-slate-600 dark:text-slate-300">
                              {activeTectonic.landforms}
                            </span>
                          </p>
                          <p>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              Geohazard Profile:{' '}
                            </span>
                            <span className="text-slate-600 dark:text-slate-300">
                              {activeTectonic.hazardProfile}
                            </span>
                          </p>
                        </div>
                      </section>

                      {/* Featured Real-World Tectonic Landmark + Fly Action */}
                      <section className="py-3.5">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                          Real-World Reference Site
                        </p>
                        <h4 className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                          {featuredLandmark.name}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {featuredLandmark.subtitle} · {featuredLandmark.sizeNote}
                        </p>
                        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {featuredLandmark.fact}
                        </p>
                        <button
                          type="button"
                          onClick={() => onFlyToDestination(featuredLandmark)}
                          data-testid={`fly-dest-${featuredLandmark.id}`}
                          className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-600 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                        >
                          <Navigation className="h-3.5 w-3.5 shrink-0" />
                          <span>Inspect on Main 3D Atlas</span>
                        </button>
                      </section>
                    </div>
                  )}

                  {/* ==================== 4. SKY & WATER ==================== */}
                  {activeTab === 'atmosphere' && (
                    <div
                      className="divide-y divide-slate-200 dark:divide-slate-800"
                      data-testid="planet-lab-atmosphere-panel"
                    >
                      {/* Vertical Atmosphere Altitude Probe */}
                      <section className="space-y-2.5 py-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Altitude Probe (Tap 3D Objects)
                          </h3>
                          <span className="font-mono text-xs font-bold tabular-nums text-sky-600 dark:text-sky-400">
                            {altitudeInfo.altitudeKm} km · {altitudeInfo.layerName}
                          </span>
                        </div>

                        <PlanetLabSlider
                          value={simAltitudeKm}
                          min={0}
                          max={600}
                          defaultValue={12}
                          onChange={setSimAltitudeKm}
                          ariaLabel="Atmosphere probe altitude in kilometers"
                          accent="sky"
                          testId="planet-lab-alt-slider"
                          marks={[
                            { label: 'Sea', value: 0 },
                            { label: 'Jet', value: 11 },
                            { label: 'Ozone', value: 28 },
                            { label: 'Kármán', value: 100 },
                            { label: 'ISS', value: 408 },
                            { label: 'Sat', value: 560 },
                          ]}
                        />

                        <div className="text-xs">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            Observed here: {altitudeInfo.whatYouSee}
                          </p>
                          <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                            {learningDepth === 'young'
                              ? altitudeInfo.youngNote
                              : learningDepth === 'student'
                                ? altitudeInfo.studentNote
                                : altitudeInfo.researchNote}
                          </p>
                        </div>
                      </section>

                      {/* Recharts Atmospheric Thermal Profile */}
                      <section className="py-3.5">
                        <AtmosphereTempChart
                          simAltitudeKm={simAltitudeKm}
                          onSelectAltitudeKm={setSimAltitudeKm}
                        />
                      </section>

                      {/* Interactive Hydrologic Water Cycle Stage Inspector */}
                      <section className="space-y-2.5 py-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <Droplets className="h-3.5 w-3.5 text-sky-500" />
                            <span>Hydrologic Water Cycle</span>
                          </h3>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Live 3D loop
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                          {WATER_CYCLE_STAGES.map((stage) => {
                            const selected = stage.id === activeWaterStage;
                            return (
                              <button
                                key={stage.id}
                                type="button"
                                onClick={() => setActiveWaterStage(stage.id)}
                                data-testid={`water-stage-${stage.id}`}
                                className={`min-h-[38px] whitespace-nowrap rounded-lg border px-2 py-1.5 text-center text-xs font-semibold transition-colors ${
                                  selected
                                    ? 'border-sky-500 bg-sky-500 text-slate-950'
                                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                                }`}
                              >
                                {stage.shortLabel}
                              </button>
                            );
                          })}
                        </div>

                        <div className="space-y-1 text-xs">
                          <p className="font-bold text-slate-900 dark:text-white">
                            {activeWaterInfo.name}
                          </p>
                          <p className="text-[11px] font-medium text-sky-700 dark:text-sky-300">
                            Driver: {activeWaterInfo.energyDriver}
                          </p>
                          <p className="leading-relaxed text-slate-600 dark:text-slate-300">
                            {learningDepth === 'young'
                              ? activeWaterInfo.youngNote
                              : learningDepth === 'student'
                                ? activeWaterInfo.studentNote
                                : activeWaterInfo.researchNote}
                          </p>
                        </div>
                      </section>
                    </div>
                  )}

                  {/* ==================== 5. OCEANS & LAND ==================== */}
                  {activeTab === 'oceans' && (
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {/* Surface Balance + Focused Region Brief */}
                      <section className="space-y-3 py-3.5">
                        <div>
                          <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                            <span className="text-sky-600 dark:text-sky-400">
                              Oceans {EARTH_OCEAN_PERCENT}%
                            </span>
                            <span className="text-emerald-600 dark:text-emerald-400">
                              Continents {EARTH_LAND_PERCENT}%
                            </span>
                          </div>
                          <div className="flex h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                            <div
                              className="bg-sky-500"
                              style={{ width: `${EARTH_OCEAN_PERCENT}%` }}
                            />
                            <div
                              className="bg-emerald-500"
                              style={{ width: `${EARTH_LAND_PERCENT}%` }}
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                                {focusedDestination.name}
                              </h4>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {focusedDestination.subtitle} ·{' '}
                                {focusedDestination.sizeNote}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onFlyToDestination(focusedDestination)
                              }
                              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white hover:bg-sky-600 dark:bg-sky-500 dark:text-slate-950"
                            >
                              <Navigation className="h-3 w-3 shrink-0" />
                              <span>Atlas</span>
                            </button>
                          </div>
                          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                            {focusedDestination.fact}
                          </p>
                        </div>
                      </section>

                      {/* 5 Great Oceans */}
                      <section className="py-3.5">
                        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Earth’s 5 Great Oceans
                        </h3>
                        <div className="space-y-1.5">
                          {EARTH_OCEANS.map((ocean) => {
                            const isFocused = focusedDestinationId === ocean.id;
                            return (
                              <div
                                key={ocean.id}
                                onClick={() =>
                                  setFocusedDestinationId(ocean.id)
                                }
                                className={`flex min-h-[46px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                                  isFocused
                                    ? 'border-sky-500 bg-sky-50/70 dark:border-sky-400 dark:bg-sky-500/12'
                                    : 'border-slate-200 bg-slate-50/40 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/40'
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                                    {ocean.name}
                                  </p>
                                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                    {ocean.subtitle}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onFlyToDestination(ocean);
                                  }}
                                  data-testid={`fly-dest-${ocean.id}`}
                                  className="inline-flex min-h-[32px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-500 hover:text-sky-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-sky-400 dark:hover:text-sky-300"
                                >
                                  <Compass className="h-3 w-3 shrink-0" />
                                  <span>Atlas</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </section>

                      {/* 7 Continents */}
                      <section className="py-3.5">
                        <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Earth’s 7 Continents
                        </h3>
                        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {EARTH_CONTINENTS.map((cont) => {
                            const isFocused = focusedDestinationId === cont.id;
                            return (
                              <div
                                key={cont.id}
                                onClick={() => setFocusedDestinationId(cont.id)}
                                className={`flex min-h-[46px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                                  isFocused
                                    ? 'border-emerald-500 bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-500/12'
                                    : 'border-slate-200 bg-slate-50/40 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/40'
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                                    {cont.name}
                                  </p>
                                  <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                                    {cont.sizeNote}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onFlyToDestination(cont);
                                  }}
                                  data-testid={`fly-dest-${cont.id}`}
                                  className="inline-flex min-h-[32px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-emerald-500 hover:text-emerald-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                                >
                                  <Navigation className="h-3 w-3 shrink-0" />
                                  <span>Fly</span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    </div>
                  )}

                  {/* ==================== 6. DISTANCE & TIME ==================== */}
                  {activeTab === 'distance-time' && (
                    <div
                      className="divide-y divide-slate-200 dark:divide-slate-800"
                      data-testid="planet-lab-distance-panel"
                    >
                      {/* Great-Circle Route Lab */}
                      <section className="space-y-3 py-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <Plane className="h-3.5 w-3.5 text-sky-500" />
                            <span>Great-Circle Flight Arc</span>
                          </h3>
                          <button
                            type="button"
                            onClick={() => {
                              setFromCode(toCode);
                              setToCode(fromCode);
                            }}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-sky-500 hover:text-sky-600 dark:border-slate-700 dark:text-slate-300"
                          >
                            <ArrowLeftRight className="h-3 w-3" />
                            <span>Swap</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <label className="block">
                            <span className="mb-1 block text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              Origin
                            </span>
                            <select
                              value={fromPoint.code}
                              onChange={(e) => setFromCode(e.target.value)}
                              data-testid="planet-lab-from-select"
                              className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            >
                              {waypoints.map((w) => (
                                <option key={w.code} value={w.code}>
                                  {w.name}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="block">
                            <span className="mb-1 block text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                              Destination
                            </span>
                            <select
                              value={toPoint.code}
                              onChange={(e) => setToCode(e.target.value)}
                              data-testid="planet-lab-to-select"
                              className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            >
                              {waypoints.map((w) => (
                                <option key={w.code} value={w.code}>
                                  {w.name}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-1">
                          <div>
                            <span className="text-[10px] font-semibold uppercase text-slate-400">
                              Distance
                            </span>
                            <p
                              className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white"
                              data-testid="planet-lab-distance-km"
                            >
                              {journey.distanceKm.toLocaleString()} km
                            </p>
                            <span className="font-mono text-[10px] tabular-nums text-slate-500">
                              {journey.distanceMiles.toLocaleString()} mi
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-semibold uppercase text-slate-400">
                              Jet Flight
                            </span>
                            <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                              ~{journey.estimatedFlightHours} h
                            </p>
                            <span className="text-[10px] text-slate-500">
                              {journey.bearingLabel}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-semibold uppercase text-slate-400">
                              Solar Shift
                            </span>
                            <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                              {journey.timeZoneDiffHours} hrs
                            </p>
                            <span className="text-[10px] text-slate-500">
                              {journey.crossesEquator
                                ? 'Crosses Equator'
                                : 'Same Hemisphere'}
                            </span>
                          </div>
                        </div>

                        <GreatCircleProfileChart
                          fromPoint={fromPoint}
                          toPoint={toPoint}
                          distanceKm={journey.distanceKm}
                        />
                      </section>

                      {/* Longitude & Live Solar Clock Lab */}
                      <section className="space-y-2.5 py-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <Clock className="h-3.5 w-3.5 text-amber-500" />
                            <span>Solar Meridian (15° = 1 hr)</span>
                          </h3>
                          <span className="font-mono text-xs font-bold tabular-nums text-amber-600 dark:text-amber-400">
                            {Math.abs(simLon)}°{simLon >= 0 ? 'E' : 'W'} ·{' '}
                            {solarClock.utcOffsetLabel}
                          </span>
                        </div>

                        <PlanetLabSlider
                          value={simLon}
                          min={-180}
                          max={180}
                          step={15}
                          defaultValue={28}
                          onChange={setSimLon}
                          ariaLabel="Longitude meridian degrees"
                          accent="amber"
                          testId="planet-lab-lon-slider"
                          marks={[
                            { label: '180°W', value: -180 },
                            { label: '90°W', value: -90 },
                            { label: '0° UTC', value: 0 },
                            { label: '90°E', value: 90 },
                            { label: '180°E', value: 180 },
                          ]}
                        />

                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                          {WORLD_TIME_HUBS.map((hub) => {
                            const clock = computeLocalSolarClock(hub.lon);
                            return (
                              <button
                                key={hub.id}
                                type="button"
                                onClick={() =>
                                  setSimLon(Math.round(hub.lon / 15) * 15)
                                }
                                className="min-h-[46px] rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-left transition-colors hover:border-amber-400 dark:border-slate-800 dark:bg-slate-900/70"
                              >
                                <p className="truncate text-[11px] font-bold text-slate-900 dark:text-white">
                                  {hub.city}
                                </p>
                                <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                                  {clock.formattedTime}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    </div>
                  )}

                  {/* ==================== 7. PROTECT EARTH ==================== */}
                  {activeTab === 'protect' && (
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      <section className="space-y-3 py-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                              Earth Stewardship Pledges
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Each pledge lights an orbital ring on the 3D biosphere
                            </p>
                          </div>
                          <span className="font-mono text-sm font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {pledges.length}/{EARTH_PROTECTOR_ACTIONS.length}
                          </span>
                        </div>

                        <div className="space-y-2">
                          {EARTH_PROTECTOR_ACTIONS.map((action) => {
                            const checked = pledges.includes(action.id);
                            return (
                              <button
                                key={action.id}
                                type="button"
                                onClick={() => onTogglePledge(action.id)}
                                data-testid={`earth-pledge-${action.id}`}
                                className={`flex min-h-[54px] w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                                  checked
                                    ? 'border-emerald-500 bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-500/12'
                                    : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50'
                                }`}
                              >
                                <span
                                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                    checked
                                      ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                                      : 'border-slate-300 dark:border-slate-700'
                                  }`}
                                >
                                  {checked ? (
                                    <Check className="h-3.5 w-3.5" />
                                  ) : null}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                                    {action.title}
                                  </p>
                                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                                    {learningDepth === 'researcher'
                                      ? action.researchMetric
                                      : action.description}
                                  </p>
                                  {checked && (
                                    <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                                      <span>{action.impactNote}</span>
                                    </p>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      {/* Planetary Reference Metrics */}
                      <section className="grid grid-cols-2 gap-3 py-3.5">
                        {PLANETARY_BOUNDARY_METRICS.map((m) => (
                          <div key={m.id}>
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              {m.label}
                            </span>
                            <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                              {m.value}
                            </p>
                            <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                              {m.context}
                            </p>
                          </div>
                        ))}
                      </section>
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
