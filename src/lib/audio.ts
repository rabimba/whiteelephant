/**
 * Tiny Web Audio chime synthesizer — works reliably on iOS Safari (unlike navigator.vibrate).
 * Unlocks automatically after the user's first tap.
 */
let audioCtx: AudioContext | null = null;
let muted = false;
let unlockBound = false;

export function setAudioMuted(next: boolean): void {
  muted = next;
}

/**
 * Unlocks Web Audio on the first real user gesture so iOS Safari allows
 * turn/steal/freeze chimes triggered later by remote WebRTC updates.
 */
export function initAudioUnlock(): void {
  if (unlockBound || typeof window === 'undefined') return;
  unlockBound = true;
  const unlock = () => {
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      if (!audioCtx) audioCtx = new Ctor();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      // Play a silent 1-sample buffer to satisfy iOS Safari gesture requirement
      const buf = audioCtx.createBuffer(1, 1, 22050);
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      src.connect(audioCtx.destination);
      src.start(0);
    } catch {
      // ignore
    }
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('touchstart', unlock);
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
}

function getCtx(): AudioContext | null {
  if (muted) return null;
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, duration: number, startOffset = 0, type: OscillatorType = 'sine', gain = 0.08): void {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  vol.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
  vol.gain.exponentialRampToValueAtTime(gain, ctx.currentTime + startOffset + 0.015);
  vol.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);
  osc.connect(vol);
  vol.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

export function playChime(kind: 'open' | 'steal' | 'freeze' | 'turn' | 'win' | 'draw'): void {
  try {
    switch (kind) {
      case 'draw':
        playTone(523.25, 0.12, 0, 'triangle', 0.07);
        playTone(659.25, 0.16, 0.07, 'triangle', 0.08);
        break;
      case 'open':
        playTone(523.25, 0.14, 0, 'triangle', 0.08);
        playTone(659.25, 0.14, 0.09, 'triangle', 0.08);
        playTone(783.99, 0.24, 0.18, 'triangle', 0.09);
        break;
      case 'steal':
        playTone(440, 0.12, 0, 'sine', 0.08);
        playTone(349.23, 0.18, 0.09, 'sine', 0.09);
        break;
      case 'freeze':
        playTone(1046.5, 0.18, 0, 'sine', 0.07);
        playTone(1318.5, 0.22, 0.08, 'sine', 0.06);
        playTone(1567.98, 0.35, 0.16, 'sine', 0.05);
        break;
      case 'turn':
        playTone(587.33, 0.14, 0, 'sine', 0.08);
        playTone(880, 0.22, 0.1, 'sine', 0.07);
        break;
      case 'win':
        playTone(523.25, 0.16, 0, 'triangle', 0.08);
        playTone(659.25, 0.16, 0.1, 'triangle', 0.08);
        playTone(783.99, 0.16, 0.2, 'triangle', 0.08);
        playTone(1046.5, 0.4, 0.3, 'triangle', 0.1);
        break;
    }
  } catch {
    // Never let audio block gameplay
  }
}
