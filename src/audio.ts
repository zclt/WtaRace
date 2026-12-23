// Som gerado na hora (sem arquivos): motor, atrito e avisos.
export class Sound {
  muted = false;
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private engine!: GainNode;
  private low!: BiquadFilterNode;
  private osc: OscillatorNode[] = [];
  private noise!: GainNode;
  private hush!: AudioBuffer;

  /** Só pode começar depois de uma tecla ou clique. */
  start(): void {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext({ latencyHint: 'balanced' }); } catch { return; }
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(c.destination);
    this.low = c.createBiquadFilter();
    this.low.type = 'lowpass';
    this.engine = c.createGain();
    this.engine.gain.value = 0;
    this.low.connect(this.engine).connect(this.master);
    for (const type of ['sawtooth', 'square'] as const) {
      const o = c.createOscillator();
      o.type = type; o.connect(this.low); o.start();
      this.osc.push(o);
    }
    const buf = c.createBuffer(1, c.sampleRate, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = c.createBufferSource(), f = c.createBiquadFilter();
    this.hush = n.buffer = buf; n.loop = true;
    f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.6;
    this.noise = c.createGain();
    this.noise.gain.value = 0;
    n.connect(f).connect(this.noise).connect(this.master);
    n.start();
  }

  /** Silencia enquanto o jogo está em segundo plano. */
  sleep(on: boolean): void {
    if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume());
  }

  toggle(): void {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.value = this.muted ? 0 : 0.5;
  }

  drive(on: boolean, rpm: number, gas: boolean, rough: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, hz = 48 + rpm * 125;
    this.osc[0].frequency.setTargetAtTime(hz, t, 0.04);
    this.osc[1].frequency.setTargetAtTime(hz * 0.503, t, 0.04);
    this.low.frequency.setTargetAtTime(300 + rpm * 1100 + (gas ? 500 : 0), t, 0.06);
    this.engine.gain.setTargetAtTime(on ? (gas ? 0.13 : 0.08) : 0, t, 0.08);
    this.noise.gain.setTargetAtTime(on ? rough : 0, t, 0.06);
  }

  /** Trovão: ruído grave que cresce rápido e some devagar. */
  thunder(): void {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    n.buffer = this.hush; n.loop = true;
    f.type = 'lowpass'; f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(60, t + 2.6);
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.9, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.55, t + 0.9);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.8);
    n.connect(f).connect(g).connect(this.master);
    n.start(t); n.stop(t + 2.9);
  }

  /** Estalo de ruído que some rápido, com o filtro descendo de `hz` a `to`. */
  private crack(type: BiquadFilterType, hz: number, to: number, dur: number, loud: number, delay = 0): void {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    n.buffer = this.hush; n.loop = true;
    f.type = type; f.frequency.setValueAtTime(hz, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(loud, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.connect(f).connect(g).connect(this.master);
    n.start(t); n.stop(t + dur);
  }

  /** Balão estourando. */
  pop(): void { this.crack('highpass', 700, 2500, 0.14, 0.9); this.tone(320, 0.16, 0, 'triangle', 70); }

  /** Fogo de artifício ao longe: um baque abafado e o crepitar. */
  firework(): void {
    this.crack('lowpass', 320, 70, 0.7, 0.32);
    for (let i = 0; i < 5; i++) this.crack('highpass', 3000, 4200, 0.05, 0.035, 0.35 + i * 0.09 + Math.random() * 0.05);
  }

  /** Canto de pássaro ao longe: assobios curtos e baixos. */
  bird(): void {
    const hz = 1700 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 3), up = Math.random() < 0.5 ? 1.35 : 0.75;
    for (let i = 0; i < n; i++) this.tone(hz, 0.13, i * 0.17, 'sine', hz * up, 0.035);
  }

  /** Gaivota: dois ou três gritos agudos que descem. */
  gull(): void {
    const hz = 1250 + Math.random() * 250, n = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < n; i++) this.tone(hz, 0.24, i * 0.3, 'triangle', hz * 0.62, 0.05);
  }

  /** Uivo ao longe: sobe depressa, segura e desce devagar. */
  howl(): void {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, hz = 300 + Math.random() * 60;
    for (const [k, loud] of [[1, 0.085], [2.01, 0.022]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(hz * k, t);
      o.frequency.exponentialRampToValueAtTime(hz * k * 1.9, t + 0.55);
      o.frequency.linearRampToValueAtTime(hz * k * 1.75, t + 1.5);
      o.frequency.exponentialRampToValueAtTime(hz * k * 1.05, t + 2.5);
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(loud, t + 0.45);
      g.gain.setValueAtTime(loud, t + 1.4);
      g.gain.exponentialRampToValueAtTime(0.001, t + 2.5);
      o.connect(g).connect(this.master);
      o.start(t); o.stop(t + 2.6);
    }
  }

  /** Gemido de zumbi: rouco, grave e curto. */
  groan(): void {
    const hz = 85 + Math.random() * 35;
    this.tone(hz, 0.9, 0, 'sawtooth', hz * 0.72, 0.05);
    this.tone(hz * 1.52, 0.7, 0.12, 'triangle', hz, 0.05);
  }

  tone(hz: number, dur: number, delay = 0, type: OscillatorType = 'square', to = hz, loud = 0.16): void {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(loud, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur);
  }

  tune(notes: number[], step = 0.12): void {
    notes.forEach((n, i) => this.tone(n, step * 1.6, i * step));
  }
}
