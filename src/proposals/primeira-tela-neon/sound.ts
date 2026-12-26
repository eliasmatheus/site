/**
 * Quiet Web Audio ambient soundscape for the Neon Lab first screen.
 * Synthesized cleanly on click (zero audio buffers downloaded, auto-suspends on hidden tab):
 * gentle shallow tidal lap + night coastal air + muted A-minor architectural fifth drone.
 */

export interface NeonSound {
  setOn(enabled: boolean): void;
  readonly on: boolean;
  update(speed: number, progress: number): void;
  dispose(): void;
}

export function createNeonSound(): NeonSound {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let tideGain: GainNode | null = null;
  let droneFilter: BiquadFilterNode | null = null;
  let on = false;

  const build = (): void => {
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();
    const c = ctx;

    master = c.createGain();
    master.gain.value = 0;
    master.connect(c.destination);

    // Pinkish coastal noise buffer (3 seconds looped).
    const len = c.sampleRate * 3;
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        data[i] = (b0 + b1 + b2 + w * 0.1848) * 0.14;
      }
    }

    // Gentle shallow tidal breath.
    const noise = c.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    tideGain = c.createGain();
    tideGain.gain.value = 0.18;
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoGain = c.createGain();
    lfoGain.gain.value = 0.08;
    lfo.connect(lfoGain).connect(tideGain.gain);
    noise.connect(lp).connect(tideGain).connect(master);
    noise.start();
    lfo.start();

    // Quiet architectural fifth drone (A1 + E2 + A2).
    droneFilter = c.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 180;
    const droneGain = c.createGain();
    droneGain.gain.value = 0.12;
    droneFilter.connect(droneGain).connect(master);

    for (const [freq, type, gain] of [
      [55, 'triangle', 0.35],
      [82.41, 'sine', 0.25],
      [110, 'sine', 0.16],
    ] as const) {
      const osc = c.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const g = c.createGain();
      g.gain.value = gain;
      osc.connect(g).connect(droneFilter);
      osc.start();
    }
  };

  const applyGain = (fade = 0.35): void => {
    if (!ctx || !master) return;
    const audible = on && !document.hidden;
    if (audible && ctx.state !== 'running') void ctx.resume();
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(audible ? 0.85 : 0, ctx.currentTime, fade);
  };

  const onVisibility = (): void => applyGain(0.12);
  document.addEventListener('visibilitychange', onVisibility);

  return {
    get on() {
      return on;
    },
    setOn(enabled) {
      on = enabled;
      if (enabled && !ctx) build();
      applyGain(0.35);
    },
    update(speed, progress) {
      if (!ctx || !on || !droneFilter || !tideGain) return;
      const t = ctx.currentTime;
      droneFilter.frequency.setTargetAtTime(
        160 + progress * 240 + Math.min(1, Math.abs(speed) * 4) * 140,
        t,
        0.2,
      );
      tideGain.gain.setTargetAtTime(0.18 * (1 - 0.55 * progress), t, 0.3);
    },
    dispose() {
      document.removeEventListener('visibilitychange', onVisibility);
      void ctx?.close();
    },
  };
}
