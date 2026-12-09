/**
 * Lightweight Web Audio synthesizer for gentle arcade & Kid Mode sound effects.
 * Zero external asset dependencies; silently no-ops when muted or unavailable.
 */

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  volume: number,
  type: OscillatorType = 'triangle'
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playCorrectChime(streak: number, enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const semitoneBoost = Math.min(streak, 6);
    const root = 523.25 * Math.pow(2, semitoneBoost / 12); // C5 stepping up smoothly
    playTone(ctx, root, 0, 0.14, 0.11, 'triangle');
    playTone(ctx, root * 1.25, 0.07, 0.18, 0.12, 'triangle');
  } catch {
    // Ignore Web Audio restrictions
  }
}

export function playWrongTone(enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 260, 0, 0.14, 0.09, 'sine');
    playTone(ctx, 210, 0.09, 0.18, 0.08, 'sine');
  } catch {
    // Ignore Web Audio restrictions
  }
}

export function playStampChime(enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 587.33, 0, 0.12, 0.1, 'triangle');
    playTone(ctx, 783.99, 0.07, 0.14, 0.1, 'triangle');
    playTone(ctx, 1046.5, 0.14, 0.24, 0.11, 'sine');
  } catch {
    // Ignore Web Audio restrictions
  }
}

export function playVictoryFanfare(enabled: boolean): void {
  if (!enabled) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      playTone(ctx, n, idx * 0.085, 0.26, 0.1, 'triangle');
    });
  } catch {
    // Ignore Web Audio restrictions
  }
}
