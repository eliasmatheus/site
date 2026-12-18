// Procedural Web Audio engine for LOAD PATH (/proposals/neon/).
// Zero external audio files. Generates restrained architectural room tone,
// mechanical caliper clicks, subterranean stress resonance, and equilibrium harmonics.

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private oscA: OscillatorNode | null = null;
  private oscB: OscillatorNode | null = null;
  private enabled = false;
  private lastTickAt = 0;

  isEnabled(): boolean {
    return this.enabled;
  }

  toggle(): boolean {
    if (this.enabled) {
      this.disable();
      return false;
    }
    this.enable();
    return this.enabled;
  }

  private enable(): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.0001;
      this.master.connect(this.ctx.destination);

      this.droneFilter = this.ctx.createBiquadFilter();
      this.droneFilter.type = 'lowpass';
      this.droneFilter.frequency.value = 180;
      this.droneFilter.Q.value = 1.4;
      this.droneFilter.connect(this.master);

      // Warm fifth architectural room drone (D2 + A2).
      const droneGain = this.ctx.createGain();
      droneGain.gain.value = 0.075;
      droneGain.connect(this.droneFilter);

      this.oscA = this.ctx.createOscillator();
      this.oscA.type = 'sine';
      this.oscA.frequency.value = 73.42;
      this.oscA.connect(droneGain);
      this.oscA.start();

      this.oscB = this.ctx.createOscillator();
      this.oscB.type = 'triangle';
      this.oscB.frequency.value = 110.0;
      const gainB = this.ctx.createGain();
      gainB.gain.value = 0.35;
      this.oscB.connect(gainB);
      gainB.connect(droneGain);
      this.oscB.start();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    this.master?.gain.cancelScheduledValues(now);
    this.master?.gain.setTargetAtTime(0.9, now, 0.25);
    this.enabled = true;
    this.playTick(620);
  }

  private disable(): void {
    this.enabled = false;
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.0001, now, 0.14);
  }

  /** Modulate room resonance smoothly with scroll progress and structural state. */
  setAtmosphere(scrollT: number, stressLevel: number): void {
    if (!this.enabled || !this.ctx || !this.droneFilter || !this.oscA) return;
    const now = this.ctx.currentTime;
    // Deep subsurface feels darker; retrofit and horizon open warmer harmonics.
    const baseFreq = 130 + scrollT * 190 + stressLevel * 95;
    this.droneFilter.frequency.setTargetAtTime(baseFreq, now, 0.12);
    const pitchShift = 73.42 * (1 - stressLevel * 0.045 + scrollT * 0.03);
    this.oscA.frequency.setTargetAtTime(pitchShift, now, 0.16);
  }

  /** Mechanical caliper / lens detent click. Throttled to stay musical. */
  playTick(freq = 880): void {
    if (!this.enabled || !this.ctx || !this.master) return;
    const nowMs = performance.now();
    if (nowMs - this.lastTickAt < 38) return;
    this.lastTickAt = nowMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.42, now + 0.028);

    env.gain.setValueAtTime(0.06, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    osc.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  /** Crystalline equilibrium chord when locking the footing sweet spot, the click, or 2026 retrofit. */
  playHarmonic(rootHz = 293.66): void {
    if (!this.enabled || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const ratios = [1, 1.5, 2, 2.5];
    ratios.forEach((ratio, idx) => {
      if (!this.ctx || !this.master) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(rootHz * ratio, now + idx * 0.045);

      env.gain.setValueAtTime(0.0001, now + idx * 0.045);
      env.gain.linearRampToValueAtTime(0.055 / (idx + 1), now + idx * 0.045 + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 1.45);

      osc.connect(env);
      env.connect(this.master);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 1.5);
    });
  }

  dispose(): void {
    try {
      this.oscA?.stop();
      this.oscB?.stop();
      void this.ctx?.close();
    } catch {
      // Context already closed.
    }
    this.ctx = null;
    this.master = null;
    this.droneFilter = null;
    this.oscA = null;
    this.oscB = null;
    this.enabled = false;
  }
}
