let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainValue = 0.08,
  delay = 0
) {
  try {
    const ctx = getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainValue, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  } catch {
    // Ignore audio context restrictions
  }
}

export const soundFx = {
  diceRoll(muted: boolean) {
    if (muted) return;
    playTone(220, 0.05, 'triangle', 0.06, 0);
    playTone(280, 0.05, 'triangle', 0.06, 0.06);
    playTone(340, 0.06, 'triangle', 0.07, 0.12);
    playTone(260, 0.06, 'triangle', 0.05, 0.18);
  },
  stepHop(muted: boolean) {
    if (muted) return;
    playTone(480, 0.06, 'sine', 0.05, 0);
  },
  capture(muted: boolean) {
    if (muted) return;
    playTone(320, 0.09, 'sawtooth', 0.07, 0);
    playTone(180, 0.18, 'sawtooth', 0.08, 0.08);
  },
  blockade(muted: boolean) {
    if (muted) return;
    playTone(330, 0.08, 'triangle', 0.07, 0);
    playTone(440, 0.12, 'triangle', 0.07, 0.07);
  },
  home(muted: boolean) {
    if (muted) return;
    playTone(523.25, 0.1, 'sine', 0.08, 0);
    playTone(659.25, 0.12, 'sine', 0.08, 0.09);
    playTone(783.99, 0.2, 'sine', 0.09, 0.18);
  },
  victory(muted: boolean) {
    if (muted) return;
    playTone(523.25, 0.14, 'triangle', 0.09, 0);
    playTone(659.25, 0.14, 'triangle', 0.09, 0.12);
    playTone(783.99, 0.14, 'triangle', 0.09, 0.24);
    playTone(1046.5, 0.35, 'triangle', 0.1, 0.36);
  },
};
