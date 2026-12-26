/**
 * Procedural Web Audio API soundscape for the flight experience.
 * Zero external audio assets: synthesizes coastal night wind, cavernous concrete resonance,
 * a bright harmonic pad after the 2020 crack, velocity-driven flight rush, and tactile pulses.
 */

export interface FlightAudio {
  start(withSound: boolean): void;
  setEnabled(on: boolean): void;
  isEnabled(): boolean;
  update(t: number, velocity: number, guts: number): void;
  triggerCrackPulse(): void;
  triggerGutsPulse(opening: boolean): void;
  dispose(): void;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const smoothstep = (a: number, b: number, x: number): number => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

export function createFlightAudio(): FlightAudio {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let windGain: GainNode | null = null;
  let windFilter: BiquadFilterNode | null = null;
  let droneGain: GainNode | null = null;
  let droneFilter: BiquadFilterNode | null = null;
  let padGain: GainNode | null = null;
  let padFilter: BiquadFilterNode | null = null;
  let rushGain: GainNode | null = null;
  let rushFilter: BiquadFilterNode | null = null;
  let enabled = false;
  let initialized = false;
  let disposed = false;

  const ensureGraph = (): void => {
    if (initialized || disposed) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);

    // Reusable 3-second pink-ish noise buffer for coastal breeze and flight rush.
    const length = ctx.sampleRate * 3;
    const noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.08) * 0.35;
    }

    // 1. Coastal night wind (Stage 01)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 0.7;
    windGain = ctx.createGain();
    windGain.gain.value = 0.16;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();

    // 2. Concrete monolith sub-drone (Stage 01 -> 02)
    droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 180;
    droneGain = ctx.createGain();
    droneGain.gain.value = 0.12;
    droneFilter.connect(droneGain);
    droneGain.connect(master);

    const droneFreqs = [55, 82.41, 110.2];
    for (const freq of droneFreqs) {
      const osc = ctx.createOscillator();
      osc.type = freq < 70 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = freq < 70 ? 0.5 : 0.2;
      osc.connect(g);
      g.connect(droneFilter);
      osc.start();
    }

    // 3. Luminous Lydian shimmer pad (Stage 03 -> 04)
    padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 420;
    padFilter.Q.value = 0.8;
    padGain = ctx.createGain();
    padGain.gain.value = 0.0001;
    padFilter.connect(padGain);
    padGain.connect(master);

    // D major 9 / open fifths: D3, A3, E4, F#4, A4
    const padFreqs = [146.83, 220.0, 329.63, 369.99, 440.0];
    padFreqs.forEach((freq, idx) => {
      if (!ctx || !padFilter) return;
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (idx - 2) * 3.5;
      const g = ctx.createGain();
      g.gain.value = idx < 2 ? 0.14 : 0.075;
      osc.connect(g);
      g.connect(padFilter);
      osc.start();
    });

    // 4. Velocity-driven aerodynamic flight rush
    const rushSrc = ctx.createBufferSource();
    rushSrc.buffer = noiseBuffer;
    rushSrc.loop = true;
    rushFilter = ctx.createBiquadFilter();
    rushFilter.type = 'bandpass';
    rushFilter.frequency.value = 500;
    rushFilter.Q.value = 1.1;
    rushGain = ctx.createGain();
    rushGain.gain.value = 0.0001;
    rushSrc.connect(rushFilter);
    rushFilter.connect(rushGain);
    rushGain.connect(master);
    rushSrc.start();

    initialized = true;
  };

  const applyMaster = (on: boolean): void => {
    enabled = on;
    if (!ctx || !master) return;
    if (on && ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(on ? 0.42 : 0.0001, now, 0.18);
  };

  const triggerTone = (freqs: number[], duration: number, peak: number): void => {
    if (!enabled || !ctx || !master) return;
    const now = ctx.currentTime;
    for (let i = 0; i < freqs.length; i++) {
      const f = freqs[i];
      if (!f) continue;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.012, now + duration);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak / freqs.length, now + 0.04 + i * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + duration + 0.05);
    }
  };

  return {
    start(withSound: boolean) {
      if (withSound) {
        ensureGraph();
        applyMaster(true);
      } else {
        enabled = false;
      }
    },
    setEnabled(on: boolean) {
      if (on) ensureGraph();
      applyMaster(on);
    },
    isEnabled() {
      return enabled;
    },
    update(t: number, velocity: number, guts: number) {
      if (!initialized || !ctx || !enabled) return;
      const now = ctx.currentTime;
      const light = smoothstep(0.42, 0.72, t);
      const canyon = smoothstep(0.12, 0.34, t) * (1 - smoothstep(0.48, 0.62, t));
      const coast = 1 - smoothstep(0.08, 0.3, t);
      const speed = Math.min(1, Math.abs(velocity) * 26);

      if (windGain && windFilter) {
        windGain.gain.setTargetAtTime(0.02 + coast * 0.16, now, 0.12);
        windFilter.frequency.setTargetAtTime(280 + coast * 160 + guts * 180, now, 0.15);
      }
      if (droneGain && droneFilter) {
        droneGain.gain.setTargetAtTime(0.09 + canyon * 0.14 - light * 0.05, now, 0.15);
        droneFilter.frequency.setTargetAtTime(140 + canyon * 90 + guts * 260, now, 0.15);
      }
      if (padGain && padFilter) {
        padGain.gain.setTargetAtTime(0.0001 + light * 0.22, now, 0.2);
        padFilter.frequency.setTargetAtTime(420 + light * 1900 + guts * 900, now, 0.18);
      }
      if (rushGain && rushFilter) {
        rushGain.gain.setTargetAtTime(0.0001 + speed * 0.16, now, 0.08);
        rushFilter.frequency.setTargetAtTime(320 + speed * 1400 + light * 400, now, 0.08);
      }
    },
    triggerCrackPulse() {
      triggerTone([293.66, 440, 587.33, 880], 1.6, 0.22);
    },
    triggerGutsPulse(opening: boolean) {
      triggerTone(opening ? [329.63, 659.25, 987.77] : [440, 293.66], 0.55, 0.14);
    },
    dispose() {
      disposed = true;
      if (ctx) {
        void ctx.close();
        ctx = null;
      }
    },
  };
}
