export interface CountryHeatmapPulse {
  countryIndex: number;
  startedAtMs: number;
  durationMs: number;
  intensity: number;
  /** Slight thermal tint shift across orange / amber / warm gold */
  variant: 'orange' | 'amber' | 'ember';
}

export interface HeatmapPulseSchedulerState {
  pulses: CountryHeatmapPulse[];
  nextSpawnAtMs: number;
}

export interface HeatmapPulseConfig {
  minDurationMs: number;
  maxDurationMs: number;
  minSpawnIntervalMs: number;
  maxSpawnIntervalMs: number;
  maxConcurrent: number;
}

export const DEFAULT_HEATMAP_PULSE_CONFIG: HeatmapPulseConfig = {
  minDurationMs: 480,
  maxDurationMs: 980,
  minSpawnIntervalMs: 240,
  maxSpawnIntervalMs: 580,
  maxConcurrent: 4,
};

const VARIANTS: ReadonlyArray<CountryHeatmapPulse['variant']> = ['orange', 'amber', 'ember'];

export function createHeatmapPulseState(initialNowMs = 0): HeatmapPulseSchedulerState {
  return {
    pulses: [],
    nextSpawnAtMs: initialNowMs + 160,
  };
}

/**
 * Computes a smooth asymmetric heatmap flash alpha in [0, 1]:
 * fast thermal ignition (0 -> 0.22), warm peak plateau (0.22 -> 0.44),
 * and smooth exponential-like fade-out (0.44 -> 1.0).
 */
export function computeHeatmapPulseAlpha(
  pulse: CountryHeatmapPulse,
  nowMs: number
): number {
  const elapsed = nowMs - pulse.startedAtMs;
  if (elapsed <= 0 || elapsed >= pulse.durationMs) return 0;
  const t = elapsed / pulse.durationMs;

  let envelope: number;
  if (t < 0.22) {
    const p = t / 0.22;
    envelope = 1 - (1 - p) * (1 - p);
  } else if (t < 0.44) {
    envelope = 1;
  } else {
    const p = (t - 0.44) / 0.56;
    envelope = (1 - p) * (1 - p) * (1 + 0.35 * p);
  }

  return Math.max(0, Math.min(1, envelope * pulse.intensity));
}

/**
 * Pure scheduler step that expires finished country heatmap flashes and periodically
 * ignites random eligible countries across the globe without repeating currently active ones.
 */
export function stepHeatmapPulses(
  state: HeatmapPulseSchedulerState,
  nowMs: number,
  eligibleCountryIndices: readonly number[],
  rng: () => number = Math.random,
  config: HeatmapPulseConfig = DEFAULT_HEATMAP_PULSE_CONFIG
): { state: HeatmapPulseSchedulerState; changed: boolean } {
  if (eligibleCountryIndices.length === 0) {
    return { state, changed: false };
  }

  let changed = false;
  const activePulses = state.pulses.filter((p) => nowMs - p.startedAtMs < p.durationMs);
  if (activePulses.length !== state.pulses.length) {
    changed = true;
  }

  let nextSpawnAtMs = state.nextSpawnAtMs;

  if (nowMs >= nextSpawnAtMs) {
    if (activePulses.length < config.maxConcurrent) {
      const activeSet = new Set(activePulses.map((p) => p.countryIndex));
      let chosenIndex: number | null = null;

      // Fast random probe first
      for (let attempt = 0; attempt < 8; attempt++) {
        const candidate =
          eligibleCountryIndices[Math.floor(rng() * eligibleCountryIndices.length)];
        if (!activeSet.has(candidate)) {
          chosenIndex = candidate;
          break;
        }
      }

      // Deterministic fallback if almost all eligible indices are active
      if (chosenIndex === null) {
        const remaining = eligibleCountryIndices.filter((idx) => !activeSet.has(idx));
        if (remaining.length > 0) {
          chosenIndex = remaining[Math.floor(rng() * remaining.length)];
        }
      }

      if (chosenIndex !== null) {
        const durationMs = Math.round(
          config.minDurationMs + rng() * (config.maxDurationMs - config.minDurationMs)
        );
        const intensity = 0.78 + rng() * 0.22;
        const variant = VARIANTS[Math.floor(rng() * VARIANTS.length)] ?? 'orange';
        activePulses.push({
          countryIndex: chosenIndex,
          startedAtMs: nowMs,
          durationMs,
          intensity,
          variant,
        });
        changed = true;
      }
    }

    const intervalMs = Math.round(
      config.minSpawnIntervalMs + rng() * (config.maxSpawnIntervalMs - config.minSpawnIntervalMs)
    );
    nextSpawnAtMs = nowMs + intervalMs;
  }

  return {
    state: {
      pulses: activePulses,
      nextSpawnAtMs,
    },
    changed: changed || activePulses.length > 0,
  };
}

export interface HeatmapPulseColors {
  fill: string;
  outerBorder: string;
  innerBorder: string;
}

/**
 * Returns crisp thermal orange/amber fill + glowing border colors tuned for Dark, Light & Satellite globes.
 * In Satellite view (`isSatellite = true`), keeps the interior wash lighter so natural Blue Marble terrain
 * remains vivid while the flashing country borders glow crisply in and out of view.
 */
export function getHeatmapPulseColors(
  variant: CountryHeatmapPulse['variant'],
  alpha: number,
  isLightTheme: boolean,
  isSatellite = false
): HeatmapPulseColors {
  const clamped = Math.max(0, Math.min(1, alpha));
  const fillAlpha = (isSatellite ? 0.24 : isLightTheme ? 0.48 : 0.56) * clamped;
  const outerAlpha = (isSatellite ? 0.94 : isLightTheme ? 0.78 : 0.88) * clamped;
  const innerAlpha = Math.min(1, (isSatellite ? 1.0 : isLightTheme ? 0.96 : 1) * clamped);

  if (variant === 'amber') {
    return {
      fill: `rgba(245, 158, 11, ${fillAlpha.toFixed(3)})`,
      outerBorder: `rgba(249, 115, 22, ${outerAlpha.toFixed(3)})`,
      innerBorder: `rgba(253, 224, 71, ${innerAlpha.toFixed(3)})`,
    };
  }
  if (variant === 'ember') {
    return {
      fill: `rgba(234, 88, 12, ${fillAlpha.toFixed(3)})`,
      outerBorder: `rgba(249, 115, 22, ${outerAlpha.toFixed(3)})`,
      innerBorder: `rgba(254, 215, 170, ${innerAlpha.toFixed(3)})`,
    };
  }
  return {
    fill: `rgba(249, 115, 22, ${fillAlpha.toFixed(3)})`,
    outerBorder: `rgba(249, 115, 22, ${outerAlpha.toFixed(3)})`,
    innerBorder: `rgba(255, 237, 213, ${innerAlpha.toFixed(3)})`,
  };
}

