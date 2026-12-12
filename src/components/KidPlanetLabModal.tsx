import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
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
  Mountain,
  Navigation,
  Plane,
  Ruler,
  Smile,
  Sun,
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
  PlanetLabThreeStage,
  type DayClimateViewMode,
} from './PlanetLabThreeStage';

export type { PlanetLabTab };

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
  Icon: typeof Smile;
}> = [
  { id: 'young', label: 'Young Explorer', Icon: Smile },
  { id: 'student', label: 'Student', Icon: GraduationCap },
  { id: 'researcher', label: 'Researcher', Icon: Microscope },
];

const LAB_TABS: ReadonlyArray<{
  id: PlanetLabTab;
  label: string;
  Icon: typeof Layers;
}> = [
  { id: 'inside', label: 'Inside Earth', Icon: Layers },
  { id: 'day-climate', label: 'Day & Seasons', Icon: Sun },
  { id: 'tectonics', label: 'Tectonics', Icon: Mountain },
  { id: 'atmosphere', label: 'Sky & Water', Icon: CloudRain },
  { id: 'oceans', label: 'Oceans & Land', Icon: Waves },
  { id: 'distance-time', label: 'Distance & Time', Icon: Ruler },
  { id: 'protect', label: 'Protect Earth', Icon: HeartHandshake },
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

  // 3D Playback, speed & layout state
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [simSpeed, setSimSpeed] = useState<number>(1);
  const [isStageExpanded, setIsStageExpanded] = useState<boolean>(false);
  const [cameraResetSignal, setCameraResetSignal] = useState<number>(0);
  const [activeExperimentId, setActiveExperimentId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    setActiveExperimentId(null);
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
      if (tag === 'input' || tag === 'select' || tag === 'textarea') return;

      if (event.code === 'Space' && tag !== 'button') {
        event.preventDefault();
        setIsPlaying((p) => !p);
      } else if (event.key === 'r' || event.key === 'R') {
        setCameraResetSignal((s) => s + 1);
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

  // Live telemetry strip items tailored to each active simulator
  const liveTelemetry = useMemo((): ReadonlyArray<{
    label: string;
    value: string;
  }> => {
    switch (activeTab) {
      case 'inside':
        return [
          { label: 'Active Layer', value: activeLayer.name },
          { label: 'Thickness', value: activeLayer.thicknessLabel },
          { label: 'Temperature', value: activeLayer.tempLabel },
          { label: 'Pressure', value: activeLayer.pressureLabel },
        ];
      case 'day-climate':
        return [
          { label: 'Local Solar Time', value: dayLesson.formattedHour },
          { label: 'Latitude', value: `${Math.abs(simLat)}°${simLat >= 0 ? 'N' : 'S'}` },
          { label: 'Solar Declination', value: `${seasonInfo.solarDeclinationDeg > 0 ? '+' : ''}${seasonInfo.solarDeclinationDeg}°` },
          { label: 'Daylight Duration', value: `${seasonInfo.daylightHoursAtLat} hrs` },
        ];
      case 'tectonics':
        return [
          { label: 'Boundary Regime', value: activeTectonic.name.split(' ')[0] },
          { label: 'Typical Rate', value: `${activeTectonic.typicalSpeedCmYr} cm/yr` },
          { label: 'Reference Site', value: featuredLandmark.name.split('(')[0].trim() },
          { label: 'Motion', value: activeTectonic.motionLabel },
        ];
      case 'atmosphere':
        return [
          { label: 'Probe Altitude', value: `${altitudeInfo.altitudeKm} km` },
          { label: 'Atmospheric Band', value: altitudeInfo.layerName },
          { label: 'Ambient Temp', value: `${altitudeInfo.approxTempC}°C` },
          { label: 'Sea-Level Pressure', value: `${altitudeInfo.pressurePctOfSeaLevel}%` },
        ];
      case 'oceans':
        return [
          { label: 'Focused Region', value: focusedDestination.name },
          { label: 'Ocean / Land Split', value: `${EARTH_OCEAN_PERCENT}% / ${EARTH_LAND_PERCENT}%` },
          {
            label: 'Coordinates',
            value: `${Math.abs(focusedDestination.lonLat[1]).toFixed(0)}°${focusedDestination.lonLat[1] >= 0 ? 'N' : 'S'}, ${Math.abs(focusedDestination.lonLat[0]).toFixed(0)}°${focusedDestination.lonLat[0] >= 0 ? 'E' : 'W'}`,
          },
          { label: 'Scale', value: focusedDestination.sizeNote },
        ];
      case 'distance-time':
        return [
          { label: 'Great-Circle Arc', value: `${journey.distanceKm.toLocaleString()} km` },
          { label: 'Est. Flight Time', value: `~${journey.estimatedFlightHours} hrs` },
          { label: 'Earth Circumference', value: `${journey.earthCircumferencePct}%` },
          { label: 'Solar Clock', value: `${solarClock.formattedTime} (${solarClock.utcOffsetLabel})` },
        ];
      case 'protect':
        return [
          { label: 'Active Pledges', value: `${pledges.length} / ${EARTH_PROTECTOR_ACTIONS.length}` },
          { label: 'Axial Obliquity', value: `${EARTH_AXIAL_TILT_DEG}°` },
          { label: 'Freshwater Share', value: '~1% accessible' },
          { label: 'Biosphere Status', value: pledges.length >= 4 ? 'Thriving' : pledges.length >= 2 ? 'Improving' : 'Ready' },
        ];
    }
  }, [
    activeTab,
    activeLayer,
    dayLesson.formattedHour,
    simLat,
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

  // Curated interactive guided experiments per simulator to invite discovery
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
            label: 'Ozone Shield (25 km)',
            run: () => {
              setSimAltitudeKm(25);
            },
          },
          {
            id: 'meteor-zone',
            label: 'Meteor Shield (75 km)',
            run: () => {
              setSimAltitudeKm(75);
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

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          variants={modalBackdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={onClose}
          className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-950/75 p-2.5 sm:p-4"
          data-testid="kid-planet-lab-modal"
        >
          <motion.div
            variants={modalZoomVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[94vh] w-full max-w-[1220px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-slate-800 dark:bg-[#09111f] dark:text-slate-100"
          >
            {/* Studio Top Header */}
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-6 dark:border-slate-800">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:bg-sky-400/15 dark:text-sky-400">
                  <Globe2 className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg dark:text-white">
                    Planet Lab · 3D Earth Science Studio
                  </h2>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    Real-time interactive Three.js planetary simulators calibrated for learners, students &amp; researchers
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                {/* 3-Audience Depth Lens Segmented Control */}
                <div
                  className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100/90 p-0.5 dark:border-slate-800 dark:bg-slate-900"
                  role="group"
                  aria-label="Choose explanation depth"
                  data-testid="planet-lab-depth-switcher"
                >
                  {DEPTH_OPTIONS.map(({ id, label, Icon }) => {
                    const active = learningDepth === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onChangeLearningDepth(id)}
                        data-testid={`planet-lab-depth-${id}`}
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-white text-slate-950 shadow-sm dark:bg-sky-500 dark:text-slate-950'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="hidden sm:inline">{label}</span>
                      </button>
                    );
                  })}
                </div>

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

            {/* Clean Single-Line Simulator Navigation Strip */}
            <nav
              aria-label="Planet Lab simulators"
              className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50/80 px-4 py-2 sm:px-6 dark:border-slate-800 dark:bg-slate-950/60"
            >
              {LAB_TABS.map(({ id, label, Icon }) => {
                const isActive = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    data-testid={`planet-lab-tab-${id}`}
                    className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
                        : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Main Studio Workspace: Dominant 3D Viewport + Tactile Controls & Brief */}
            <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12 lg:overflow-hidden">
              {/* LEFT COLUMN: Unified Three.js 3D Stage + Live Telemetry Strip */}
              <div
                className={`flex flex-col gap-3 p-3.5 sm:p-5 lg:min-h-0 lg:border-r lg:border-slate-200 dark:lg:border-slate-800 ${
                  isStageExpanded ? 'lg:col-span-8' : 'lg:col-span-7'
                }`}
              >
                <div className="flex-1 lg:min-h-0">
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
                    selectedTectonic={selectedTectonic}
                    simAltitudeKm={simAltitudeKm}
                    activeWaterStage={activeWaterStage}
                    focusedDestinationId={focusedDestinationId}
                    onSelectDestination={(dest) => setFocusedDestinationId(dest.id)}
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
                    onAnimateHour={setSimHour}
                    onAnimateMonth={setSimMonth}
                  />
                </div>

                {/* Live Numeric Telemetry Bar (hairline grid, zero static pills) */}
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
                  {liveTelemetry.map((item) => (
                    <div
                      key={item.label}
                      className="flex flex-col justify-between bg-white px-3 py-2.5 dark:bg-slate-900/95"
                    >
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {item.label}
                      </span>
                      <span className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-slate-900 sm:text-sm dark:text-slate-100">
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* RIGHT COLUMN: Scrollable Parameter Console & Scientific Briefing */}
              <div
                className={`flex flex-col gap-4 p-4 sm:p-5 lg:min-h-0 lg:overflow-y-auto ${
                  isStageExpanded ? 'lg:col-span-4' : 'lg:col-span-5'
                }`}
              >
                {/* Guided Interactive Experiments Bar */}
                {guidedExperiments.length > 0 && (
                  <div className="rounded-xl border border-sky-500/20 bg-sky-50/50 p-3 dark:border-sky-400/20 dark:bg-sky-950/25">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                        <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Try an Experiment</span>
                      </span>
                      <span className="hidden text-[10px] font-medium text-slate-500 sm:inline dark:text-slate-400">
                        Space · Play/Pause · R · Reset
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
                            className={`min-h-[32px] whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all ${
                              isActiveExp
                                ? 'border-sky-500 bg-sky-500 text-slate-950 shadow-sm'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-sky-400 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-900/90 dark:text-slate-200 dark:hover:border-sky-400/70 dark:hover:text-sky-300'
                            }`}
                          >
                            {exp.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ==================== 1. INSIDE EARTH ==================== */}
                {activeTab === 'inside' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Planetary Interior Layers
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Click any shell directly on the 3D globe or choose below
                        </p>
                      </div>
                    </div>

                    {/* Exploded Cutaway Separation Scrubber */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          3D Exploded Layer Separation
                        </span>
                        <span className="font-mono font-bold tabular-nums text-sky-600 dark:text-sky-400">
                          {Math.round(explodeFactor * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(explodeFactor * 100)}
                        onChange={(e) => setExplodeFactor(Number(e.target.value) / 100)}
                        aria-label="Exploded cutaway layer separation"
                        data-testid="planet-lab-explode-slider"
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-sky-500 dark:bg-slate-700"
                      />
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setExplodeFactor(0)}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                            explodeFactor < 0.1
                              ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
                              : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                          }`}
                        >
                          Assembled Cutaway
                        </button>
                        <button
                          type="button"
                          onClick={() => setExplodeFactor(0.75)}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                            explodeFactor >= 0.5
                              ? 'bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950'
                              : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                          }`}
                        >
                          Exploded Specimen
                        </button>
                      </div>
                    </div>

                    {/* Planetary Radius Depth & Thermal Scale Bar */}
                    <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                      <div className="mb-2 flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          Surface to Center Depth (0 → 6,371 km)
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-300">
                          {activeLayer.tempLabel}
                        </span>
                      </div>
                      <div className="flex h-3 w-full overflow-hidden rounded-md bg-slate-200 dark:bg-slate-800">
                        {(
                          [
                            { id: 'crust', pct: 6, color: '#0ea5e9' },
                            { id: 'mantle', pct: 44, color: '#ea580c' },
                            { id: 'outer-core', pct: 32, color: '#f59e0b' },
                            { id: 'inner-core', pct: 18, color: '#fde047' },
                          ] as const
                        ).map((seg) => {
                          const active = selectedLayerId === seg.id;
                          return (
                            <button
                              key={seg.id}
                              type="button"
                              onClick={() => setSelectedLayerId(seg.id)}
                              aria-label={`Select ${seg.id.replace('-', ' ')}`}
                              style={{ width: `${seg.pct}%`, backgroundColor: seg.color }}
                              className={`h-full transition-opacity ${
                                active ? 'opacity-100 ring-2 ring-inset ring-white' : 'opacity-45 hover:opacity-80'
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>

                    {/* 4 Layer Selector Cards */}
                    <div className="grid grid-cols-2 gap-2">
                      {EARTH_LAYERS.map((layer) => {
                        const selected = layer.id === selectedLayerId;
                        return (
                          <button
                            key={layer.id}
                            type="button"
                            onClick={() => setSelectedLayerId(layer.id)}
                            data-testid={`earth-layer-btn-${layer.id}`}
                            className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                              selected
                                ? 'border-sky-500 bg-sky-50/70 shadow-sm dark:border-sky-400 dark:bg-sky-500/12'
                                : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700'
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
                            <span className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              {layer.thicknessLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Active Layer Scientific Brief */}
                    <div
                      className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70"
                      data-testid="earth-layer-detail"
                    >
                      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                        <div>
                          <h4 className="text-base font-bold text-slate-900 dark:text-white">
                            {activeLayer.name}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {activeLayer.tagline}
                          </p>
                        </div>
                        <span
                          className="mt-1 h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: activeLayer.fillHex }}
                        />
                      </div>

                      <div className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                        {learningDepth === 'young' && (
                          <>
                            <p className="font-semibold text-sky-700 dark:text-sky-300">
                              {activeLayer.analogy}
                            </p>
                            <p className="mt-2">{activeLayer.fact}</p>
                          </>
                        )}
                        {learningDepth === 'student' && (
                          <p>{activeLayer.studentNote}</p>
                        )}
                        {learningDepth === 'researcher' && (
                          <p>{activeLayer.researchNote}</p>
                        )}
                      </div>

                      <div className="border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          Composition:{' '}
                        </span>
                        {activeLayer.composition}
                      </div>
                    </div>
                  </div>
                )}

                {/* ==================== 2. DAY & SEASONS ==================== */}
                {activeTab === 'day-climate' && (
                  <div className="space-y-4">
                    {/* 24-Hour Earth Spin Control */}
                    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          24-Hour Solar Rotation
                        </h3>
                        <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                          {dayLesson.formattedHour} · {dayLesson.phase}
                        </span>
                      </div>

                      <input
                        type="range"
                        min={0}
                        max={23}
                        value={simHour}
                        onChange={(e) => {
                          setDayClimateView('planet');
                          setSimHour(Number(e.target.value));
                        }}
                        aria-label="Time of day solar hour"
                        data-testid="planet-lab-hour-slider"
                        className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-amber-500 dark:bg-slate-700"
                      />

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {[
                          { label: 'Sunrise', h: 6 },
                          { label: 'Noon', h: 12 },
                          { label: 'Sunset', h: 18 },
                          { label: 'Midnight', h: 0 },
                        ].map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => {
                              setDayClimateView('planet');
                              setSimHour(p.h);
                            }}
                            className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                              simHour === p.h
                                ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:text-slate-400 dark:hover:text-white'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>

                      <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {learningDepth === 'young'
                          ? dayLesson.explanation
                          : learningDepth === 'student'
                            ? dayLesson.studentNote
                            : dayLesson.researchNote}
                      </p>
                    </div>

                    {/* Latitude & Climate Belt Control */}
                    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Latitude &amp; Climate Belt
                        </h3>
                        <span className="font-mono text-sm font-bold tabular-nums text-rose-600 dark:text-rose-400">
                          {Math.abs(simLat)}°{simLat >= 0 ? 'N' : 'S'} · {climateInfo.shortLabel}
                        </span>
                      </div>

                      <input
                        type="range"
                        min={-85}
                        max={85}
                        value={simLat}
                        onChange={(e) => {
                          setDayClimateView('planet');
                          setSimLat(Number(e.target.value));
                        }}
                        aria-label="Explorer latitude degrees"
                        data-testid="planet-lab-lat-slider"
                        className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-rose-500 dark:bg-slate-700"
                      />

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {[
                          { label: 'Arctic 75°N', lat: 75 },
                          { label: 'Equator 0°', lat: 0 },
                          { label: 'South Africa 26°S', lat: -26 },
                          { label: 'Antarctica 78°S', lat: -78 },
                        ].map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => {
                              setDayClimateView('planet');
                              setSimLat(p.lat);
                            }}
                            className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                              simLat === p.lat
                                ? 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:text-slate-400 dark:hover:text-white'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>

                      <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {learningDepth === 'young'
                          ? `${climateInfo.equatorRelationText}. ${climateInfo.sunlightNote}`
                          : learningDepth === 'student'
                            ? `${climateInfo.label} · ${climateInfo.circulationCell}. ${climateInfo.weatherSummary}`
                            : `${climateInfo.koppenHint} · ${climateInfo.circulationCell}. Distance from Equator: ${climateInfo.distanceFromEquatorKm.toLocaleString()} km.`}
                      </p>
                    </div>

                    {/* Annual Orbital Seasons Control */}
                    <div
                      className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70"
                      data-testid="planet-lab-seasons-sim"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Annual Orbit ({EARTH_AXIAL_TILT_DEG}° Axial Tilt)
                        </h3>
                        <span className="font-mono text-sm font-bold tabular-nums text-sky-600 dark:text-sky-400">
                          {seasonInfo.monthName}
                        </span>
                      </div>

                      <input
                        type="range"
                        min={0}
                        max={11}
                        value={simMonth}
                        onChange={(e) => {
                          setDayClimateView('orbit');
                          setSimMonth(Number(e.target.value));
                        }}
                        aria-label="Month of Earth orbit around the Sun"
                        data-testid="planet-lab-month-slider"
                        className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-sky-500 dark:bg-slate-700"
                      />

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {[
                          { label: 'Mar Equinox', m: 2 },
                          { label: 'Jun Solstice', m: 5 },
                          { label: 'Sep Equinox', m: 8 },
                          { label: 'Dec Solstice', m: 11 },
                        ].map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => {
                              setDayClimateView('orbit');
                              setSimMonth(p.m);
                            }}
                            className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                              simMonth === p.m
                                ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:text-slate-400 dark:hover:text-white'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>

                      {/* Visual 24-Hour Daylight vs Night Photoperiod Bar */}
                      <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                        <div className="mb-1.5 flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-slate-600 dark:text-slate-300">
                            Daylight at {Math.abs(simLat)}°{simLat >= 0 ? 'N' : 'S'}
                          </span>
                          <span className="font-mono font-bold tabular-nums text-amber-600 dark:text-amber-300">
                            {seasonInfo.daylightHoursAtLat}h day · {(24 - seasonInfo.daylightHoursAtLat).toFixed(1)}h night
                          </span>
                        </div>
                        <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full bg-gradient-to-r from-amber-400 to-sky-400 transition-[width] duration-300"
                            style={{ width: `${Math.min(100, Math.max(0, (seasonInfo.daylightHoursAtLat / 24) * 100))}%` }}
                          />
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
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

                      <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {learningDepth === 'young'
                          ? seasonInfo.youngSummary
                          : learningDepth === 'student'
                            ? seasonInfo.studentSummary
                            : seasonInfo.researchSummary}
                      </p>
                    </div>
                  </div>
                )}

                {/* ==================== 3. PLATE TECTONICS ==================== */}
                {activeTab === 'tectonics' && (
                  <div className="space-y-4" data-testid="planet-lab-tectonics-panel">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Select Plate Boundary Regime
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Watch the 3D lithospheric slabs morph and animate live
                      </p>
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
                            className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                              active
                                ? 'border-orange-500 bg-orange-50/70 shadow-sm dark:border-orange-400 dark:bg-orange-500/12'
                                : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700'
                            }`}
                          >
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {boundary.name}
                            </span>
                            <span className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                              ~{boundary.typicalSpeedCmYr} cm / yr
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                      <h4 className="text-base font-bold text-slate-900 dark:text-white">
                        {activeTectonic.name}
                      </h4>
                      <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                        {learningDepth === 'young'
                          ? activeTectonic.youngAnalogy
                          : learningDepth === 'student'
                            ? activeTectonic.studentExplanation
                            : activeTectonic.researchExplanation}
                      </p>
                      <div className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            Signature Landforms:{' '}
                          </span>
                          <span className="text-slate-600 dark:text-slate-300">
                            {activeTectonic.landforms}
                          </span>
                        </div>
                        <div>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            Geohazard Profile:{' '}
                          </span>
                          <span className="text-slate-600 dark:text-slate-300">
                            {activeTectonic.hazardProfile}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Featured Real-World Tectonic Landmark + Fly Action */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-4 dark:border-slate-800 dark:bg-slate-900/90">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                            Real-World Tectonic Reference
                          </p>
                          <h4 className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                            {featuredLandmark.name}
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {featuredLandmark.subtitle} · {featuredLandmark.sizeNote}
                          </p>
                        </div>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {featuredLandmark.fact}
                      </p>
                      <button
                        type="button"
                        onClick={() => onFlyToDestination(featuredLandmark)}
                        data-testid={`fly-dest-${featuredLandmark.id}`}
                        className="mt-3 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-600 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
                      >
                        <Navigation className="h-3.5 w-3.5 shrink-0" />
                        <span>Inspect on Main 3D Atlas</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* ==================== 4. SKY & WATER ==================== */}
                {activeTab === 'atmosphere' && (
                  <div className="space-y-4" data-testid="planet-lab-atmosphere-panel">
                    {/* Vertical Atmosphere Altitude Probe */}
                    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Atmospheric Altitude Probe
                        </h3>
                        <span className="font-mono text-sm font-bold tabular-nums text-sky-600 dark:text-sky-400">
                          {altitudeInfo.altitudeKm} km · {altitudeInfo.layerName}
                        </span>
                      </div>

                      <input
                        type="range"
                        min={0}
                        max={600}
                        value={simAltitudeKm}
                        onChange={(e) => setSimAltitudeKm(Number(e.target.value))}
                        aria-label="Atmosphere probe altitude in kilometers"
                        data-testid="planet-lab-alt-slider"
                        className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-sky-500 dark:bg-slate-700"
                      />

                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {[
                          { label: 'Sea 0 km', km: 0 },
                          { label: 'Jet 11 km', km: 11 },
                          { label: 'Ozone 28 km', km: 28 },
                          { label: 'Meteors 70 km', km: 70 },
                          { label: 'Kármán 100 km', km: 100 },
                          { label: 'ISS 408 km', km: 408 },
                        ].map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => setSimAltitudeKm(p.km)}
                            className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                              Math.abs(simAltitudeKm - p.km) <= 2
                                ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:text-slate-400 dark:hover:text-white'
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>

                      <div className="mt-3 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          Observed here: {altitudeInfo.whatYouSee}
                        </p>
                        <p className="mt-1.5 leading-relaxed text-slate-600 dark:text-slate-300">
                          {learningDepth === 'young'
                            ? altitudeInfo.youngNote
                            : learningDepth === 'student'
                              ? altitudeInfo.studentNote
                              : altitudeInfo.researchNote}
                        </p>
                      </div>
                    </div>

                    {/* Interactive Hydrologic Water Cycle Stage Inspector */}
                    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <Droplets className="h-3.5 w-3.5 text-sky-500" />
                          <span>Hydrologic Water Cycle</span>
                        </h3>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Highlights live in 3D
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {WATER_CYCLE_STAGES.map((stage) => {
                          const selected = stage.id === activeWaterStage;
                          return (
                            <button
                              key={stage.id}
                              type="button"
                              onClick={() => setActiveWaterStage(stage.id)}
                              data-testid={`water-stage-${stage.id}`}
                              className={`whitespace-nowrap rounded-lg border px-2 py-2 text-center text-xs font-semibold transition-colors ${
                                selected
                                  ? 'border-sky-500 bg-sky-500 text-slate-950'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
                              }`}
                            >
                              {stage.shortLabel}
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 dark:text-white">
                            {activeWaterInfo.name}
                          </span>
                        </div>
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
                    </div>
                  </div>
                )}

                {/* ==================== 5. OCEANS & LAND ==================== */}
                {activeTab === 'oceans' && (
                  <div className="space-y-4">
                    {/* Surface Balance Bar */}
                    <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                      <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                        <span className="text-sky-600 dark:text-sky-400">
                          Oceans {EARTH_OCEAN_PERCENT}%
                        </span>
                        <span className="text-emerald-600 dark:text-emerald-400">
                          Continents {EARTH_LAND_PERCENT}%
                        </span>
                      </div>
                      <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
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

                    {/* Active Focused Ocean/Continent Brief */}
                    <div className="rounded-xl border border-sky-500/40 bg-sky-50/50 p-3.5 dark:border-sky-400/30 dark:bg-sky-500/10">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                            {focusedDestination.name}
                          </h4>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {focusedDestination.subtitle} · {focusedDestination.sizeNote}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onFlyToDestination(focusedDestination)}
                          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-600 dark:bg-sky-500 dark:text-slate-950"
                        >
                          <Navigation className="h-3 w-3 shrink-0" />
                          <span>Fly</span>
                        </button>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                        {focusedDestination.fact}
                      </p>
                    </div>

                    {/* 5 Great Oceans */}
                    <div>
                      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Earth’s 5 Great Oceans
                      </h3>
                      <div className="space-y-1.5">
                        {EARTH_OCEANS.map((ocean) => {
                          const isFocused = focusedDestinationId === ocean.id;
                          return (
                            <div
                              key={ocean.id}
                              onClick={() => setFocusedDestinationId(ocean.id)}
                              className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                                isFocused
                                  ? 'border-sky-500 bg-sky-50/70 dark:border-sky-400 dark:bg-sky-500/12'
                                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50'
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
                                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-500 hover:text-sky-600 dark:border-slate-700 dark:text-slate-200 dark:hover:border-sky-400 dark:hover:text-sky-300"
                              >
                                <Compass className="h-3 w-3 shrink-0" />
                                <span>Atlas</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 7 Continents */}
                    <div>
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
                              className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                                isFocused
                                  ? 'border-emerald-500 bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-500/12'
                                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50'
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
                                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-emerald-500 hover:text-emerald-600 dark:border-slate-700 dark:text-slate-200"
                              >
                                <Navigation className="h-3 w-3 shrink-0" />
                                <span>Fly</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* ==================== 6. DISTANCE & TIME ==================== */}
                {activeTab === 'distance-time' && (
                  <div className="space-y-4" data-testid="planet-lab-distance-panel">
                    {/* Great-Circle Route Lab */}
                    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <Plane className="h-3.5 w-3.5 text-sky-500" />
                          <span>Great-Circle 3D Flight Arc</span>
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setFromCode(toCode);
                            setToCode(fromCode);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:border-sky-500 hover:text-sky-600 dark:border-slate-700 dark:text-slate-300"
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
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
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
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                          >
                            {waypoints.map((w) => (
                              <option key={w.code} value={w.code}>
                                {w.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="mt-3.5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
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
                            {journey.crossesEquator ? 'Crosses Equator' : 'Same Hemisphere'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Longitude & Live Solar Clock Lab */}
                    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <Clock className="h-3.5 w-3.5 text-amber-500" />
                          <span>Solar Meridian Clock (15° = 1 hr)</span>
                        </h3>
                        <span className="font-mono text-xs font-bold tabular-nums text-amber-600 dark:text-amber-400">
                          {Math.abs(simLon)}°{simLon >= 0 ? 'E' : 'W'} · {solarClock.utcOffsetLabel}
                        </span>
                      </div>

                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={15}
                        value={simLon}
                        onChange={(e) => setSimLon(Number(e.target.value))}
                        aria-label="Longitude meridian degrees"
                        data-testid="planet-lab-lon-slider"
                        className="mt-3 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-amber-500 dark:bg-slate-700"
                      />

                      <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                        {WORLD_TIME_HUBS.map((hub) => {
                          const clock = computeLocalSolarClock(hub.lon);
                          return (
                            <button
                              key={hub.id}
                              type="button"
                              onClick={() => setSimLon(Math.round(hub.lon / 15) * 15)}
                              className="rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-left transition-colors hover:border-amber-400 dark:border-slate-800 dark:bg-slate-950/70"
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
                    </div>
                  </div>
                )}

                {/* ==================== 7. PROTECT EARTH ==================== */}
                {activeTab === 'protect' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Earth Stewardship Pledges
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Each active pledge lights an orbital stewardship ring on the 3D biosphere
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
                            className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                              checked
                                ? 'border-emerald-500 bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-500/12'
                                : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/50'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                                checked
                                  ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                                  : 'border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {checked ? <Check className="h-3.5 w-3.5" /> : null}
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

                    {/* Planetary Reference Metrics */}
                    <div className="grid grid-cols-2 gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                      {PLANETARY_BOUNDARY_METRICS.map((m) => (
                        <div
                          key={m.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/60"
                        >
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            {m.label}
                          </span>
                          <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                            {m.value}
                          </p>
                          <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                            {m.context}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
