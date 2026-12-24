// Festa da chegada: fogos para o 1º, confete para o 2º e serpentina para o 3º. Tudo em uma malha só, presa à câmera.
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, type PerspectiveCamera, type Scene } from 'three';
import { rng } from './world.ts';

const MAX = 720, DEPTH = 10, LAUNCH = 10, END = 14;
const COLORS = [0xffd23f, 0xff5a4a, 0x46d07f, 0x4cc4ff, 0xff6fc4, 0xffffff, 0xa6a8ff];
const SHELLS = 22, SPARKS = 72, RISE = 0.55, GLOW = 1.5;
const PIECES = 260, CANNON = 120;
const RIBBONS = 14, LINKS = 34;
const TAU = Math.PI * 2;

export class Party {
  /** Fica verdadeiro no quadro em que um fogo estoura: hora do som. */
  bang = false;
  private place = 0;
  private born = 0;
  private quads = 0;
  private wide = 1;
  private r = 1; private g = 1; private b = 1;
  private readonly pos = new Float32Array(MAX * 12);
  private readonly col = new Float32Array(MAX * 12);
  private readonly geo = new BufferGeometry();
  private readonly mesh: Mesh;
  /** Sorteios fixos: oito números por peça. */
  private readonly luck = new Float32Array(PIECES * 8);

  constructor() {
    const index = new Uint16Array(MAX * 6), rnd = rng(77);
    for (let i = 0; i < MAX; i++) index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    for (let i = 0; i < this.luck.length; i++) this.luck[i] = rnd();
    this.geo.setIndex(new BufferAttribute(index, 1));
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    this.geo.setAttribute('color', new BufferAttribute(this.col, 3).setUsage(DynamicDrawUsage));
    // Transparente só para ser desenhada por último, por cima de tudo.
    this.mesh = new Mesh(this.geo, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, forceSinglePass: true, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 999;
  }

  start(place: number, scene: Scene, now: number): void {
    this.stop();
    if (place > 3) return;
    this.place = place;
    this.born = now;
    scene.add(this.mesh);
  }

  stop(): void { this.place = 0; this.bang = false; this.mesh.removeFromParent(); }

  update(now: number, dt: number, camera: PerspectiveCamera): void {
    if (!this.place) return;
    const t = now - this.born;
    if (t > END) { this.stop(); return; }
    // Medidas da tela: y vai de -1 a 1, e x de -wide a wide.
    const half = DEPTH * Math.tan(camera.fov * Math.PI / 360);
    this.wide = camera.aspect;
    this.mesh.quaternion.copy(camera.quaternion);
    this.mesh.position.set(0, 0, -DEPTH).applyQuaternion(camera.quaternion).add(camera.position);
    this.mesh.scale.set(half, half, 1);
    this.quads = 0;
    if (this.place === 1) this.fireworks(t, dt); else if (this.place === 2) this.confetti(t); else this.streamers(t);
    this.geo.setDrawRange(0, this.quads * 6);
    this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true;
  }

  private paint(hex: number, k = 1): void {
    this.r = (hex >> 16) / 255 * k; this.g = (hex >> 8 & 255) / 255 * k; this.b = (hex & 255) / 255 * k;
  }

  /** Um quadrilátero com centro em (x, y) e meios lados (ax, ay) e (bx, by). */
  private quad(x: number, y: number, ax: number, ay: number, bx: number, by: number): void {
    if (this.quads >= MAX) return;
    const { pos, col } = this;
    let i = this.quads++ * 12;
    for (let k = 0; k < 4; k++, i += 3) {
      const u = k === 0 || k === 3 ? -1 : 1, v = k < 2 ? -1 : 1;
      pos[i] = x + ax * u + bx * v; pos[i + 1] = y + ay * u + by * v; pos[i + 2] = 0;
      col[i] = this.r; col[i + 1] = this.g; col[i + 2] = this.b;
    }
  }

  /** Risco de (x, y) até (x2, y2), com meia largura w. */
  private streak(x: number, y: number, x2: number, y2: number, w: number): void {
    const dx = (x2 - x) / 2, dy = (y2 - y) / 2, d = Math.hypot(dx, dy) || 1;
    this.quad(x + dx, y + dy, dx, dy, -dy / d * w, dx / d * w);
  }

  private fireworks(t: number, dt: number): void {
    const { luck, wide } = this, size = Math.min(1, 0.35 + wide * 0.5);
    for (let i = 0; i < SHELLS; i++) {
      // Os três primeiros sobem quase juntos; o resto vem em sequência.
      const age = t - (i < 3 ? i * 0.18 : 0.6 + (i - 2) * (LAUNCH - 1) / SHELLS), n = i * 8;
      if (age < 0 || age > RISE + GLOW) continue;
      const side = i % 2 ? 1 : -1;
      const x = side * (0.2 + luck[n] * 0.68) * wide, y = 0.26 + luck[n + 1] * 0.55, reach = (0.42 + luck[n + 2] * 0.25) * size;
      if (age < RISE) {
        const k = age / RISE, up = 1 - (1 - k) ** 2, tail = 1 - (1 - Math.max(0, k - 0.14)) ** 2;
        this.paint(0xfff1c0);
        this.streak(x * (0.8 + 0.2 * tail), -1.1 + (y + 1.1) * tail, x * (0.8 + 0.2 * up), -1.1 + (y + 1.1) * up, 0.007);
        continue;
      }
      const a = age - RISE;
      if (a < dt) this.bang = true;
      const one = COLORS[Math.floor(luck[n + 3] * COLORS.length)], two = COLORS[Math.floor(luck[n + 4] * COLORS.length)];
      const far = (s: number) => 1 - Math.exp(-3.4 * s), late = Math.max(0, a - 0.17), w = 0.0085 * (1 - (a / GLOW) ** 2) * Math.min(1, 0.3 + a * 5);
      for (let k = 0; k < SPARKS; k++) {
        // Faíscas espalhadas em uma esfera, vista de frente: cheia no meio e marcada na borda. O miolo tem outra cor.
        const inner = k % 3 === 0, turn = k * 2.39996 + luck[n + 5] * TAU, z = (k + 0.5) / SPARKS, r = reach * Math.sqrt(1 - z * z) * (inner ? 0.55 : 1);
        const cx = Math.cos(turn) * r, cy = Math.sin(turn) * r;
        this.paint(a < 0.08 ? 0xffffff : inner ? two : one);
        this.streak(x + cx * far(late), y + cy * far(late) - 0.16 * late * late, x + cx * far(a), y + cy * far(a) - 0.16 * a * a, w);
      }
    }
  }

  private confetti(t: number): void {
    const { luck, wide } = this;
    for (let i = 0; i < PIECES; i++) {
      const n = i * 8, a0 = luck[n], b0 = luck[n + 1], fall = 0.34 + luck[n + 2] * 0.3;
      let x: number, y: number, age: number;
      if (i < CANNON) {
        // Dois canhões, nos cantos de baixo.
        age = t - luck[n + 3] * 0.25 - (i % 4 > 1 ? 2.6 : 0);
        if (age < 0) continue;
        const side = i % 2 ? 1 : -1, go = 1 - Math.exp(-2.6 * age);
        x = side * wide * (1.05 - go * (0.1 + a0 * 1.1));
        y = -1.1 + go * (1.1 + b0 * 1.05) - fall * 0.8 * age * go;
      } else {
        age = t - luck[n + 3] * (LAUNCH - 1);
        if (age < 0) continue;
        x = (a0 * 2 - 1) * wide * 1.05;
        y = 1.1 - fall * age;
      }
      if (y < -1.15) continue;
      x += Math.sin(age * (1.6 + b0) + a0 * TAU) * 0.05;
      // A peça gira no ar: a largura abre e fecha, e o verso é mais escuro.
      const flip = Math.cos(age * (4 + luck[n + 4] * 5) + b0 * TAU), tilt = age * (luck[n + 5] - 0.5) * 3 + a0 * TAU;
      const s = 0.016 + luck[n + 6] * 0.011, c = Math.cos(tilt), d = Math.sin(tilt);
      this.paint(COLORS[i % COLORS.length], flip > 0 ? 1 : 0.7);
      this.quad(x, y, c * s * 1.5, d * s * 1.5, -d * s * flip, c * s * flip);
    }
  }

  private streamers(t: number): void {
    const { luck, wide } = this, reach = Math.min(1, 0.45 + wide * 0.4);
    for (let i = 0; i < RIBBONS; i++) {
      const n = i * 8, side = i % 2 ? 1 : -1, wait = i < 6 ? i * 0.09 : 1.4 + (i - 6) * 0.75;
      // As primeiras voltam a ser lançadas no fim.
      const again = i < 6 && t > 6.8, age = t - wait - (again ? 6.8 : 0);
      if (age < 0) continue;
      const over = 0.25 + luck[n] * 1.15, high = 1.35 + luck[n + 1] * 0.6, fall = 0.2 + luck[n + 2] * 0.1, phase = luck[n + 3] * TAU;
      const hang = 0.027 * Math.min(1, age * 0.8), curl = 0.05 * reach * Math.min(1, age * 2);
      const color = COLORS[(i * 3 + 1) % COLORS.length];
      let px = 0, py = 0;
      for (let k = 0; k <= LINKS; k++) {
        const a = Math.max(0, age - k * 0.022), go = 1 - Math.exp(-2.2 * a), spin = k * 0.75 + phase + age * 2.2;
        const x = side * wide * (1.12 - go * over) + Math.sin(spin) * curl + Math.sin(age * 1.3 + phase + k * 0.06) * 0.05;
        const y = -1.12 + go * high - fall * a * go + k * hang + Math.cos(spin) * curl * 0.35;
        if (k && Math.max(y, py) > -1.1 && Math.min(y, py) < 1.1) {
          // Fita enrolada: o lado de trás de cada volta fica na sombra.
          this.paint(color, Math.cos(spin) > 0 ? 1 : 0.66);
          this.quad((x + px) / 2, (y + py) / 2, (x - px) / 2, (y - py) / 2, 0, 0.017 * reach);
        }
        px = x; py = y;
      }
    }
  }
}
