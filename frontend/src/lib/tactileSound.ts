// Synthesized tactile instrument micro-audio cues using the browser Web Audio API.
// Zero external sound files; silently degrades when audio context is unavailable or muted.

const SOUND_KEY = "fastzip.soundEnabled.v1";

let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_KEY);
    return raw === null ? true : raw === "1";
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, enabled ? "1" : "0");
  } catch {
    // ignore storage failures
  }
}

function playTone(
  freq: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = "triangle",
  delaySec = 0,
  endFreq?: number,
) {
  if (!isSoundEnabled()) return;
  const ctx = getContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  } catch {
    // ignore audio playback failures
  }
}

/** Crisp hardware detent tick for dials, pills, and navigation steps. */
export function playTick(): void {
  playTone(980, 0.016, 0.032, "triangle", 0, 620);
}

/** Soft harmonic blip when drilling down in X-Ray Sunburst lens. */
export function playLensDrill(): void {
  playTone(540, 0.038, 0.028, "sine", 0, 760);
}

/** Warm tactile drop cue when staging an item onto the Collect Shelf. */
export function playShelfDrop(): void {
  playTone(440, 0.04, 0.03, "sine", 0);
  playTone(660, 0.048, 0.026, "sine", 0.028);
}

/** Gentle fifth chime when compression, extraction, or benchmark finishes. */
export function playCompleteChime(): void {
  playTone(523.25, 0.09, 0.028, "sine", 0);
  playTone(783.99, 0.14, 0.025, "sine", 0.06);
}
