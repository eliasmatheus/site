/**
 * Sound, made in the browser (Web Audio), no recordings: the sea against the rocks, the wind of
 * the flight, a low drone in a minor key that opens to a major one when the light breaks out, a
 * camera shutter, and at the click a guitar (a plucked string, Karplus-Strong), because he plays.
 *
 * It goes quiet when the visitor looks away (the tab hidden, the window out of focus, the phone
 * locked or another app in front) and comes back when they return, only if it was on: a short
 * fade both ways, so nothing clicks, and the audio clock suspended while away.
 */

export interface Sound {
  start(on: boolean): void;
  /**
   * Makes the audio graph ahead of time, silent and suspended (creating an AudioContext can take
   * a long frame); the click then only resumes it. Called at the gate once loading is done.
   */
  prepare(): void;
  setOn(on: boolean): void;
  readonly on: boolean;
  update(o: {
    sea: number;
    speed: number;
    dark: number;
    colour: number;
    height: number;
    /** Half light at the bottom (core/bands.ts): everything comes down to half, and duller. */
    half: number;
    /** The ensemble keeping time after the conductor's entry, 0 to 1. */
    beat: number;
  }): void;
  shutter(): void;
  lamp(): void;
  error(): void;
  fixed(): void;
  /** The conductor's entry: everyone comes in at once, on his gesture. */
  entry(): void;
  /** Inside / Outside switched on (true) or off: a sweep that opens or closes. */
  guts(on: boolean): void;
}

/** Pink noise (Paul Kellet's filter) into d[from..to), carrying the filter's state across calls. */
function pinkNoise(d: Float32Array, from: number, to: number, b: [number, number, number]): void {
  for (let i = from; i < to; i++) {
    const w = Math.random() * 2 - 1;
    b[0] = 0.99765 * b[0] + w * 0.099046;
    b[1] = 0.963 * b[1] + w * 0.2965164;
    b[2] = 0.57 * b[2] + w * 1.0526913;
    d[i] = (b[0] + b[1] + b[2] + w * 0.1848) * 0.18;
  }
}

export function createSound(): Sound {
  let ctx: AudioContext | null = null;
  let on = false;
  let master: GainNode | null = null;
  let tone: BiquadFilterNode | null = null;
  let seaGain: GainNode | null = null;
  let windGain: GainNode | null = null;
  let windSource: AudioBufferSourceNode | null = null;
  let windFilter: BiquadFilterNode | null = null;
  let droneFilter: BiquadFilterNode | null = null;
  let droneGain: GainNode | null = null;
  let third: OscillatorNode | null = null;
  let shimmer: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  /** When the next beat of the ensemble falls (audio clock). */
  let nextBeat = 0;

  /** The noise made ahead, a slice per task (prepare), so building the graph is quick. */
  let pink: Float32Array<ArrayBuffer>[] | null = null;
  let preparing = false;

  const build = (): void => {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    const c = ctx;
    master = c.createGain();
    master.gain.value = 0;
    tone = c.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 2000;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    tone.connect(master).connect(comp).connect(c.destination);

    // Noise, pinkish (Paul Kellet's filter), about four seconds, looped: made ahead when it
    // could be (prepare), here at once when sound is turned on before that.
    if (pink) {
      const made = pink;
      noise = c.createBuffer(2, made[0]?.length ?? 1, c.sampleRate);
      made.forEach((d, ch) => noise?.copyToChannel(d, ch));
    } else {
      const len = c.sampleRate * 4;
      noise = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) pinkNoise(noise.getChannelData(ch), 0, len, [0, 0, 0]);
    }

    // The sea: noise, low, swelling like waves on rocks.
    const sea = c.createBufferSource();
    sea.buffer = noise;
    sea.loop = true;
    const seaLp = c.createBiquadFilter();
    seaLp.type = 'lowpass';
    seaLp.frequency.value = 520;
    const swell = c.createGain();
    swell.gain.value = 0.5;
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoGain = c.createGain();
    lfoGain.gain.value = 0.45;
    lfo.connect(lfoGain).connect(swell.gain);
    seaGain = c.createGain();
    seaGain.gain.value = 0;
    sea.connect(seaLp).connect(swell).connect(seaGain).connect(tone);
    sea.start();
    lfo.start();

    // The wind of the flight: band-passed noise, as loud as he is fast.
    const wind = c.createBufferSource();
    wind.buffer = noise;
    wind.loop = true;
    wind.playbackRate.value = 0.7;
    windSource = wind;
    windFilter = c.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.8;
    windGain = c.createGain();
    windGain.gain.value = 0;
    wind.connect(windFilter).connect(windGain).connect(tone);
    wind.start(0, 1.3);

    // The drone: A minor, low and closed; the third rises to C sharp when the light breaks.
    droneFilter = c.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 220;
    droneFilter.Q.value = 0.6;
    droneGain = c.createGain();
    droneGain.gain.value = 0.0;
    droneFilter.connect(droneGain).connect(tone);
    const voice = (f: number, type: OscillatorType, g: number, detune = 0): OscillatorNode => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = detune;
      const gg = c.createGain();
      gg.gain.value = g;
      o.connect(gg).connect(droneFilter as BiquadFilterNode);
      o.start();
      return o;
    };
    voice(55, 'sawtooth', 0.18, -4);
    voice(55, 'sawtooth', 0.18, 5);
    voice(82.41, 'triangle', 0.22);
    voice(110, 'sawtooth', 0.08, 3);
    third = voice(130.81, 'triangle', 0.14);
    // Shimmer above, only in the light: E5 and B5, quiet.
    shimmer = c.createGain();
    shimmer.gain.value = 0;
    for (const f of [659.25, 987.77, 1318.5]) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      const trem = c.createOscillator();
      trem.frequency.value = 0.2 + f / 4000;
      const tg = c.createGain();
      tg.gain.value = 0.3;
      const og = c.createGain();
      og.gain.value = 0.5;
      trem.connect(tg).connect(og.gain);
      o.connect(og).connect(shimmer);
      o.start();
      trem.start();
    }
    shimmer.connect(tone);
  };

  const burst = (at: number, dur: number, freq: number, gain: number): void => {
    if (!ctx || !noise || !tone) return;
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f).connect(g).connect(ctx.destination);
    s.start(at, Math.random() * 3, dur + 0.05);
  };

  const thump = (at: number, f: number, gain: number, dur: number): void => {
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f, at);
    o.frequency.exponentialRampToValueAtTime(f * 0.5, at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(ctx.destination);
    o.start(at);
    o.stop(at + dur + 0.02);
  };

  /** A plucked string (Karplus-Strong), rendered once into a buffer. */
  const pluck = (at: number, freq: number, gain: number): void => {
    if (!ctx || !tone) return;
    const sr = ctx.sampleRate;
    const n = Math.floor(sr * 3.2);
    const buf = ctx.createBuffer(1, n, sr);
    const d = buf.getChannelData(0);
    const p = Math.max(2, Math.round(sr / freq));
    const ring = new Float32Array(p);
    for (let i = 0; i < p; i++) ring[i] = Math.random() * 2 - 1;
    let idx = 0;
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const cur = ring[idx] ?? 0;
      const next = ring[(idx + 1) % p] ?? 0;
      const v = 0.4985 * (cur + next);
      ring[idx] = v;
      // A gentle body: one-pole low-pass on the output.
      prev = prev + 0.55 * (cur - prev);
      d[i] = prev;
      idx = (idx + 1) % p;
    }
    const s = ctx.createBufferSource();
    s.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = gain;
    const pan = ctx.createStereoPanner();
    pan.pan.value = (Math.random() - 0.5) * 0.6;
    s.connect(g).connect(pan).connect(ctx.destination);
    s.start(at);
  };

  /** Away: the tab hidden or the window out of focus. The visitor's choice (`on`) is kept. */
  let away = typeof document !== 'undefined' && document.hidden;
  let suspendTimer = 0;
  const audible = (): boolean => on && !away;
  /** Fades to where it should be: up only when on and not away. Short when leaving or coming back. */
  const apply = (fade: number): void => {
    if (!ctx || !master) return;
    const c = ctx;
    window.clearTimeout(suspendTimer);
    if (audible() && c.state !== 'running') void c.resume();
    master.gain.cancelScheduledValues(c.currentTime);
    master.gain.setValueAtTime(master.gain.value, c.currentTime);
    master.gain.setTargetAtTime(audible() ? 0.9 : 0, c.currentTime, fade);
    // Once faded out while away, stop the audio clock (no CPU, nothing to hear).
    if (away) {
      suspendTimer = window.setTimeout(() => {
        if (away && c.state === 'running') void c.suspend();
      }, fade * 6000);
    }
  };
  if (typeof document !== 'undefined') {
    const look = (): void => {
      const next = document.hidden || !document.hasFocus();
      if (next === away) return;
      away = next;
      apply(0.08);
    };
    document.addEventListener('visibilitychange', look);
    addEventListener('blur', look);
    addEventListener('focus', look);
    addEventListener('pagehide', look);
    addEventListener('pageshow', look);
  }

  const api: Sound = {
    get on() {
      return on;
    },
    prepare() {
      // At the gate, before any click: the noise a slice per task, then the graph, so no tap
      // there waits on it.
      if (ctx || preparing) return;
      preparing = true;
      const len = 48000 * 4;
      const made = [new Float32Array(len), new Float32Array(len)];
      const state: [number, number, number][] = [
        [0, 0, 0],
        [0, 0, 0],
      ];
      const SLICE = 24000;
      let at = 0;
      const step = (): void => {
        if (ctx) return;
        const end = Math.min(len, at + SLICE);
        made.forEach((d, ch) => pinkNoise(d, at, end, state[ch] ?? [0, 0, 0]));
        at = end;
        if (at < len) {
          setTimeout(step, 0);
          return;
        }
        pink = made;
        setTimeout(() => {
          if (!ctx) build();
        }, 0);
      };
      step();
    },
    start(withSound) {
      // Muted, nothing is made: the audio graph and its noise cost a long frame at the click.
      // It is made the first time sound is turned on (always inside a click).
      api.setOn(withSound);
    },
    setOn(v) {
      on = v;
      if (v && !ctx) build();
      apply(0.4);
    },
    update({ sea, speed, dark, colour, height, half, beat }) {
      if (
        !ctx ||
        !audible() ||
        !seaGain ||
        !windGain ||
        !windFilter ||
        !droneFilter ||
        !droneGain ||
        !tone
      )
        return;
      const t = ctx.currentTime;
      const low = Math.max(0, 1 - height / 40);
      // At the bottom, everything at half.
      const level = 1 - 0.5 * half;
      seaGain.gain.setTargetAtTime(0.5 * sea * low * level, t, 0.3);
      // The wind is the flight's speed: louder, brighter and a little higher as he goes faster.
      const v = Math.min(1, Math.abs(speed) * 11);
      windGain.gain.setTargetAtTime((0.03 + 0.45 * v * v + 0.1 * v) * level, t, 0.12);
      windFilter.frequency.setTargetAtTime(450 + 2200 * v, t, 0.15);
      windFilter.Q.setTargetAtTime(0.7 + 1.6 * v, t, 0.2);
      windSource?.playbackRate.setTargetAtTime(0.65 + 0.45 * v, t, 0.25);
      droneGain.gain.setTargetAtTime((0.16 + 0.08 * dark + 0.06 * colour) * level, t, 0.5);
      droneFilter.frequency.setTargetAtTime(160 + 300 * (1 - dark) + 1400 * colour, t, 0.6);
      tone.frequency.setTargetAtTime(
        (1400 + 2400 * (1 - dark) + 14000 * colour) * (1 - 0.6 * half),
        t,
        0.5,
      );
      third?.frequency.setTargetAtTime(colour > 0.5 ? 138.59 : 130.81, t, 0.4);
      shimmer?.gain.setTargetAtTime(0.025 * colour, t, 0.8);
      // In time: a soft low pulse on every beat (100 a minute), as loud as the ensemble is in.
      if (beat > 0.02) {
        if (nextBeat < t) nextBeat = t + 0.05;
        while (nextBeat < t + 0.2) {
          thump(nextBeat, 70, 0.16 * beat, 0.22);
          nextBeat += 0.6;
        }
      }
    },
    entry() {
      if (!ctx || !audible()) return;
      const t = ctx.currentTime + 0.02;
      // All at once: A major over the drone, the downbeat under it.
      thump(t, 55, 0.4, 0.6);
      [110, 164.81, 220, 277.18, 329.63, 440].forEach((f, i) => {
        pluck(t + i * 0.008, f, 0.5 - i * 0.04);
      });
    },
    shutter() {
      if (!ctx || !audible()) return;
      const t = ctx.currentTime + 0.01;
      // A focal-plane shutter: two curtains, a mirror's thump.
      burst(t, 0.03, 3200, 0.5);
      thump(t, 120, 0.25, 0.08);
      burst(t + 0.07, 0.04, 2400, 0.35);
    },
    lamp() {
      if (!ctx || !audible()) return;
      const t = ctx.currentTime + 0.01;
      burst(t, 0.015, 5200, 0.25);
      thump(t, 60, 0.12, 0.25);
    },
    error() {
      if (!ctx || !audible()) return;
      const t = ctx.currentTime + 0.01;
      for (const [i, f] of [220, 185].entries()) {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t + i * 0.12);
        g.gain.linearRampToValueAtTime(0.05, t + i * 0.12 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 0.11);
        o.connect(g).connect(ctx.destination);
        o.start(t + i * 0.12);
        o.stop(t + i * 0.12 + 0.13);
      }
    },
    guts(on) {
      if (!ctx || !audible()) return;
      const t = ctx.currentTime + 0.01;
      // A scan: a sine sweeping up (or down when it closes) through a band-passed shimmer.
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(on ? 180 : 900, t);
      o.frequency.exponentialRampToValueAtTime(on ? 900 : 180, t + 0.7);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.95);
      burst(t, 0.6, on ? 4200 : 1800, 0.18);
    },
    fixed() {
      if (!ctx || !audible()) return;
      const t = ctx.currentTime + 0.02;
      // E major, add nine, let ring: E2 B2 E3 G#3 B3 F#4.
      [82.41, 123.47, 164.81, 207.65, 246.94, 369.99].forEach((f, i) => {
        pluck(t + i * 0.055, f, 0.55 - i * 0.05);
      });
    },
  };
  return api;
}
