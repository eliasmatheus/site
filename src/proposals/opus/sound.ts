// Sound, generated on the fly with Web Audio: no recordings. Off until the visitor turns it on.
// A low room tone, the drill (filtered noise whose pitch follows the speed), a dull thud for the
// sand and a ringing strike for the hard band.

export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private drill: { gain: GainNode; filter: BiquadFilterNode } | null = null;
  private noise: AudioBuffer | null = null;
  on = false;

  private ensure(): AudioContext {
    if (this.ctx) return this.ctx;
    const ctx = new AudioContext();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.master = master;

    // Two seconds of brown noise, looped.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }
    this.noise = buf;

    // Room tone: very low, always there.
    const room = ctx.createBufferSource();
    room.buffer = buf;
    room.loop = true;
    const roomFilter = ctx.createBiquadFilter();
    roomFilter.type = 'lowpass';
    roomFilter.frequency.value = 180;
    const roomGain = ctx.createGain();
    roomGain.gain.value = 0.35;
    room.connect(roomFilter).connect(roomGain).connect(master);
    room.start();

    // The drill: band-passed noise, silent until the camera moves.
    const drill = ctx.createBufferSource();
    drill.buffer = buf;
    drill.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    filter.frequency.value = 120;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    drill.connect(filter).connect(gain).connect(master);
    drill.start();
    this.drill = { gain, filter };
    return ctx;
  }

  toggle(): boolean {
    this.on = !this.on;
    const ctx = this.ensure();
    if (ctx.state === 'suspended') void ctx.resume();
    this.master?.gain.setTargetAtTime(this.on ? 0.9 : 0, ctx.currentTime, 0.15);
    return this.on;
  }

  /** Called every frame with the camera speed in m/s. */
  speed(v: number): void {
    if (!this.on || !this.ctx || !this.drill) return;
    const a = Math.min(1, Math.abs(v) / 8);
    const t = this.ctx.currentTime;
    this.drill.gain.gain.setTargetAtTime(a * 0.9, t, 0.08);
    this.drill.filter.frequency.setTargetAtTime(90 + a * 260, t, 0.08);
  }

  /** The sampler going into loose sand. */
  thud(): void {
    if (!this.on || !this.ctx || !this.master || !this.noise) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(120, t + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1.4, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + 0.7);
  }

  /** Steel on hard ground: a short inharmonic ring. */
  strike(): void {
    if (!this.on || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (const [freq, amp, decay] of [
      [620, 0.35, 1.2],
      [1517, 0.18, 0.7],
      [2731, 0.1, 0.4],
      [4160, 0.05, 0.25],
    ] as const) {
      const o = ctx.createOscillator();
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(amp, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + decay + 0.05);
    }
  }

  /** The end of the plunge. */
  land(): void {
    if (!this.on || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 1);
    this.thud();
  }
}
