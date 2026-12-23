// Cenário: mina abandonada, toda dentro da montanha. A luz e os faróis vêm de night.ts.
import type { Scene } from 'three';
import { Geo, gridNormals, mix } from './geo.ts';
import { newSample, PIT, ROCK_EDGE, SHOULDER, shoulderDrop, Track } from './track.ts';
import { IRON, Night } from './night.ts';
import { rng, type P } from './world.ts';

const DARK = 0x0a0807, FOG_END = 250;
/** Claridade mínima: dá para adivinhar as paredes nos trechos sem luminária. */
const AMBIENT: P = [0.13, 0.12, 0.15];
const OIL: P = [1.2, 0.84, 0.44], HAZARD: P = [1.1, 0.5, 0.12];
const CRYSTALS: [number, P][] = [[0x4fe3d6, [0.1, 0.5, 0.48]], [0xb07bff, [0.34, 0.2, 0.55]]];
const ROCK = [0x9a8571, 0x8c7a69, 0xa58d74, 0x857567], WOOD = 0x9b6c43, ORANGE = 0xff8a1f;

/** Salões: a galeria se alarga. Medidas do centro até a parede e altura do teto. */
const HALLS = [
  { from: -70, to: 310, left: 16.5, right: 20.8, top: 13.5 }, // largada e box
  { from: 1200, to: 1390, left: 20.8, right: 20.8, top: 21 }, // salão dos cristais, no fundo
  { from: 2020, to: 2095, left: 14.4, right: 20.8, top: 15 },
];
const GALLERY = { left: 14.4, right: 14.4, top: 10.4 };

export class Mine extends Night {
  protected override readonly asphalt: [number, number] = [0x6b6663, 0x76706c];
  protected override readonly block = 120;

  constructor(scene: Scene, track: Track) {
    super(scene, track, DARK, AMBIENT, 50, FOG_END);
    // As lâmpadas vêm primeiro: tudo o que é construído depois já nasce iluminado.
    this.placeLamps();
    this.buildRoad();
    this.buildWalls();
    this.buildSupports();
    this.buildRocks();
    this.buildScenery();
    this.buildStart();
    this.buildGlow();
  }

  protected sides(idx: number, band: number): [number, number] {
    const c = mix(0x8a7560, 0x75634f, ((idx * 7) % 10) / 10);
    return [c, band ? c : mix(c, 0x000000, 0.08)];
  }
  protected override drop(off: number): number { return Math.abs(off) <= SHOULDER ? shoulderDrop(off) : -0.28; }

  /** A rocha tapa o resto da mina: só o trecho à frente é desenhado. */
  override update(dist: number, _time: number, x: number): void {
    const t = this.track, L = t.length, s = t.wrap(dist);
    for (const { mesh, from, to } of this.spans) {
      mesh.visible = (s >= from && s <= to) || (from - s + L) % L < FOG_END + 10 || (s - to + L) % L < 25;
    }
    this.aim(dist, x);
  }

  private isDark(s: number): boolean {
    return (this.track.def.dark ?? []).some(([a, b]) => s > a && s < b);
  }

  /** Largura e altura da galeria, com passagem gradual para os salões. */
  private size(s: number): { left: number; right: number; top: number } {
    const out = { ...GALLERY }, L = this.track.length;
    for (const h of HALLS) {
      const u = s > h.to + 30 ? s - L : s, k = Math.min(1, Math.max(0, Math.min(u - h.from, h.to - u) / 14));
      for (const q of ['left', 'right', 'top'] as const) out[q] += (h[q] - out[q]) * k;
    }
    return out;
  }

  /** Escoras de madeira a cada 13 m nas galerias estreitas. */
  private supports(): { s: number; dark: boolean; n: number }[] {
    const L = this.track.length, n = Math.round(L / 13), out = [];
    for (let i = 0; i < n; i++) {
      const s = (i * L) / n;
      if (this.size(s).top < 10.6 && !(this.track.def.rocks ?? []).some((r) => s > r.from - 4 && s < r.to + 4)) out.push({ s, dark: this.isDark(s), n: i });
    }
    return out;
  }

  private placeLamps(): void {
    const add = (s: number, off: number, up: number, color: P, radius: number) => this.lamps.push({ p: this.point(this.track.wrap(s), off, up), color, radius });
    for (const { s, dark, n } of this.supports()) if (!dark) add(s, n % 2 ? 5 : -5, 6, OIL, 12);
    for (let s = -60; s < 305; s += 24) { add(s, -10, 8, OIL, 14); add(s + 12, 11, 8, OIL, 14); }
    for (let s = 1212; s < 1385; s += 28) { add(s, -14.6, 7, OIL, 15); add(s + 14, 14.6, 7, OIL, 15); }
    for (let s = 2030; s < 2095; s += 20) add(s, 14.6, 7, OIL, 15);
    for (const r of this.track.def.rocks ?? []) for (const x of [1.4, 9]) add(r.from, r.side * x, 2, HAZARD, 8);
  }

  private buildWalls(): void {
    const t = this.track, n = Math.round(t.length / 5), ds = t.length / n, rnd = rng(19), per = 24;
    const rings: P[][] = [];
    for (let i = 0; i < n; i++) {
      const s = i * ds, { left, right, top } = this.size(s), mid = (right - left) / 2, out = () => rnd() * 1.1;
      const half = (w: number, q: number): [number, number][] => [
        [q * (w + out() * 0.6), -1], [q * (w + 0.4 + out()), top * 0.4 + rnd()], [q * (w * 0.94 + out()), top * 0.72 + rnd() * 0.6], [mid + q * (w - q * mid) * 0.55, top * 0.94 + out()],
      ];
      const pts = [...half(left, -1), [mid, top + out()] as [number, number], ...half(right, 1).reverse()];
      rings.push(pts.map(([x, y]) => this.point(s, x, y)));
    }
    // Rocha ondulada: a direção e a cor passam aos poucos de um ponto para o outro.
    const slope = gridNormals(rings, true), tint = rings.map((r) => r.map(() => mix(ROCK[Math.floor(rnd() * 4)], rnd() < 0.05 ? 0xe0b050 : 0x5e5148, rnd() * 0.6)));
    let g = new Geo(this.tone);
    for (let i = 0; i < n; i++) {
      // Virada para dentro: o "miolo" fica atrás da parede.
      const c = this.point(i * ds, 0, 4), far = (_: number, q: number): P => { const p = rings[i][q]; return [2 * p[0] - c[0], 2 * p[1] - c[1], 2 * p[2] - c[2]]; };
      g.sheet(rings, slope, (r, q) => tint[r][q], far, i, i + 1, 0.3);
      if ((i + 1) % per === 0 || i === n - 1) {
        this.span(this.add(g, this.thin, 3), Math.floor(i / per) * per * ds, (i + 1) * ds);
        g = new Geo(this.tone);
      }
    }
  }

  /** Cerca de madeira onde o salão é mais largo que a pista. */
  protected override edge(g: Geo, i: number, s: number, ds: number): void {
    const e = (s + ds) % this.track.length, w = this.size(s);
    for (const side of [-1, 1]) {
      if ((side < 0 ? w.left : w.right) < 15.6 || (side === this.track.pitSide && s > PIT.start - 14 && s < PIT.end + 14)) continue;
      const far = this.point(s, side * 30);
      for (const y of [0.35, 0.85]) g.quad(this.point(s, side * 14.1, y), this.point(e, side * 14.1, y), this.point(e, side * 14.1, y + 0.28), this.point(s, side * 14.1, y + 0.28), i & 1 ? WOOD : 0x8a5d38, far);
      const [x, y, z] = this.point(s, side * 14.2);
      this.track.at(s, sample);
      g.place(x, y, z, sample.tx, sample.tz).box(0, -0.2, 0, 0.26, 1.6, 0.26, 0x7d5533);
    }
  }

  private buildSupports(): void {
    const rnd = rng(31);
    for (const { s, dark, n } of this.supports()) {
      const broken = dark && n % 4 === 0;
      this.set(s, 0, (g) => {
        const c = mix(WOOD, 0x5c3f27, rnd() * 0.6);
        for (const q of [-1, 1]) {
          g.box(q * 14, -0.4, 0, 0.6, 7.6, 0.6, c, { tx: q * -0.5, tz: broken && q > 0 ? 1.6 : 0 });
          if (!broken) g.box(q * 13.3, 5.1, 0, 0.35, 2, 0.4, c, { tx: q * -1.7 }); // mão-francesa
        }
        // Viga partida: metade continua no alto, metade pende junto à parede.
        if (broken) g.box(-9.6, 7, 0, 7.4, 0.6, 0.6, c, { tw: 7 }).box(12.9, 0, 1.2, 0.5, 6, 0.5, c, { tx: -1.4, tz: -1 });
        else g.box(0, 7, 0, 27.4, 0.65, 0.65, c);
        if (!dark) {
          const x = n % 2 ? 5 : -5;
          g.box(x, 6.3, 0, 0.06, 0.8, 0.06, IRON);
          this.lantern(g, x, 6);
        }
      });
    }
  }

  /** Desmoronamentos: cavaletes na frente e pedras do meio da pista até a parede. */
  private buildRocks(): void {
    const rnd = rng(57);
    for (const { from, to, side } of this.track.def.rocks ?? []) {
      this.set(from, 0, (g) => {
        const [ox, oy, oz] = this.point(from, 0);
        this.track.at(from, sample);
        const { tx, tz } = sample, h = Math.hypot(tx, tz);
        const boulder = (x: number, z: number, w: number, tall: number) => {
          const p = this.point(from + z, side * x), a = rnd() * 6.28, c = mix(ROCK[Math.floor(rnd() * 4)], 0xffffff, 0.08 + rnd() * 0.12);
          g.place(p[0], p[1], p[2], Math.cos(a), Math.sin(a));
          const lean = (rnd() - 0.5) * w * 0.25;
          g.blob(lean, -tall * 0.35, 0, w * 1.16, tall * 1.38, w * 1.08, c, { n: 7, lump: 0.09, crisp: 0.35, foot: mix(c, 0x3a2e28, 0.4) });
        };
        const len = to - from;
        for (let z = 1.9; z < len - 0.8; z += 1.9) {
          for (let x = ROCK_EDGE; x < 14.2;) {
            const w = 1.7 + rnd() * 1.5;
            boulder(x + w * 0.62, z + rnd() * 0.5, w, 1 + rnd() * 0.9 + x * 0.17);
            x += w * 0.86;
          }
        }
        for (const [x, z] of [[4, 6], [7.5, 5], [10.5, 7.5]]) boulder(x, z, 3.6, 3.4 + rnd());
        g.place(ox, oy, oz, tx / h, tz / h);
        // Cavaletes listrados, com uma luz de alerta em cada ponta
        for (const x of [2, 5.6, 9.2, 12.6]) {
          for (let k = 0; k < 4; k++) for (const y of [0.55, 1.05]) {
            g.box(side * x - 1.2 + k * 0.8, y, 0.2, 0.8, 0.32, 0.12, (k + (y > 1 ? 1 : 0)) % 2 ? 0xffffff : ORANGE, { lit: false });
          }
          for (const q of [-1.3, 1.3]) g.box(side * x + q, 0, 0.4, 0.14, 1.5, 0.14, IRON);
          g.box(side * x - side * 1.3, 1.5, 0.4, 0.34, 0.34, 0.34, 0xffb347, { lit: false });
        }
      });
      // Avisos com a seta para o lado livre
      const free = side > 0 ? 'ESQUERDA' : 'DIREITA', arrow = side > 0 ? '◀◀' : '▶▶';
      this.gantry(from - 130, -13.4, 13.4, 8.2, side > 0 ? `${arrow}  PEDRAS: ${free}` : `PEDRAS: ${free}  ${arrow}`, '#ff8a1f', '#1c1e26', 13);
      for (const back of [85, 45]) for (const q of [-1, 1]) this.set(from - back, q * 12.9, (g) => {
        g.box(0, 0, 0, 0.16, 1, 0.16, IRON).box(0, 0.9, 0, 2.3, 1.7, 0.12, ORANGE, { lit: false });
        for (const o of [-0.55, 0.25]) {
          // De frente para quem vem, x positivo é a esquerda da pessoa.
          g.box((o + 0.35) * side, 1.75, 0.1, 0.36, 0.65, 0.08, 0x1c1e26, { tx: -0.4 * side, lit: false });
          g.box((o - 0.05) * side, 1.1, 0.1, 0.36, 0.65, 0.08, 0x1c1e26, { tx: 0.4 * side, lit: false });
        }
      }, true);
    }
  }

  private buildScenery(): void {
    const t = this.track, rnd = rng(42), nearRock = (s: number) => (t.def.rocks ?? []).some((r) => s > r.from - 12 && s < r.to + 12);
    const cart = (g: Geo) => {
      const ore = [0xe0b050, 0x6a5a50, 0x4fe3d6][Math.floor(rnd() * 3)];
      g.box(0, 0.5, 0, 1.5, 1.1, 2.2, 0x8b5a44, { tw: 1.9, td: 2.8 }).blob(0, 1.1, 0, 1.75, 1.1, 2.6, ore, { lump: 0.1, crisp: 0.3 });
      for (const z of [-0.7, 0.7]) g.wheel(0, 0.35, z, 0.35, 1.5, IRON, 0x55565f);
    };
    const crystal = (g: Geo, c: number, k = 1) => {
      for (let i = 0; i < 5; i++) {
        const h = (0.8 + rnd() * 1.7) * k, w = (0.35 + rnd() * 0.3) * k, x = (i - 2) * 0.5 * k, lean = (i - 2) * 0.25 * k;
        g.box(x, -0.2, rnd() * 0.5, w, h, w, i % 2 ? c : mix(c, 0xffffff, 0.35), { tw: w * 0.9, td: w * 0.9, tx: lean, lit: false });
        g.box(x + lean, h - 0.2, 0.2, w * 0.9, w, w * 0.9, mix(c, 0xffffff, 0.5), { tw: 0.02, td: 0.02, lit: false });
      }
    };
    /** Galeria lateral fechada com tábuas. */
    const sealed = (g: Geo) => {
      g.box(0, -0.3, -0.5, 5, 4.9, 0.9, 0x120d0a, { lit: false });
      for (const q of [-1, 1]) g.box(q * 2.6, -0.3, 0, 0.5, 5.2, 0.6, WOOD);
      g.box(0, 4.7, 0, 6, 0.55, 0.65, WOOD);
      g.box(-2.3, 0.9, 0.2, 0.5, 0.5, 0.12, 0xb08050, { tx: 4.6 }).box(0, 1.6, 0.25, 5.4, 0.42, 0.12, 0xa87848).box(0, 2.9, 0.2, 5.2, 0.42, 0.12, 0x98683c);
    };
    const barrels = (g: Geo) => {
      for (const x of [-0.7, 0.6]) g.cone(x, -0.2, 0, 0.85, 0.65, 0.85, 0x8a5a3a, { tw: 1.05, td: 1.05 }).cone(x, 0.45, 0, 1.05, 0.65, 1.05, 0x8a5a3a, { tw: 0.85, td: 0.85, top: 0x5a3a24 });
    };
    let hue = 0;
    for (let s = 6; s < t.length - 6; s += 13, hue++) {
      const w = this.size(s);
      if (nearRock(s)) continue;
      for (const side of [-1, 1]) {
        const room = side < 0 ? w.left : w.right, pit = side === t.pitSide && s > PIT.start - 30 && s < PIT.end + 20, r = rnd();
        if (pit) continue;
        if (room > 18) {
          if (r < 0.4) this.set(s, side * 17, cart);
          else if (r < 0.7) this.put(s, side * 18.5, (g) => crystal(g, CRYSTALS[hue % 2][0], 1.8), 0);
          else this.put(s, side * 18.6, (g) => g.cone(0, -0.5, 0, 4, w.top * 0.22, 3.6, ROCK[1], { tw: 2.3, td: 2.1, n: 12, crisp: 0.2 }).cone(0, w.top * 0.22 - 0.5, 0, 2.3, w.top * 0.3, 2.1, ROCK[1], { tw: 1.8, td: 1.7, n: 12, crisp: 0.2 }).cone(0, w.top * 0.52 - 0.5, 0, 1.8, w.top * 0.32, 1.7, ROCK[2], { tw: 2.6, td: 2.4, n: 12, crisp: 0.2 }).cone(0, w.top * 0.84 - 0.5, 0, 2.6, w.top * 0.26, 2.4, ROCK[2], { tw: 5, td: 4.5, n: 12, crisp: 0.2 }), 0);
        } else if (r < 0.13) this.put(s, side * 14.1, sealed, 0);
        else if (r < 0.3) this.put(s, side * 14.2, barrels, 0);
        else if (r < 0.42 && this.isDark(s)) this.put(s, side * 14.2, (g) => crystal(g, CRYSTALS[hue % 2][0]), 0);
        // Refletores baixos: só brilham quando os faróis batem
        if (room < 15) this.set(s, side * 13.75, (g) => g.box(0, 0, 0, 0.12, 0.8, 0.12, IRON).box(0, 0.75, 0, 0.34, 0.3, 0.14, side > 0 ? 0xffffff : 0xff5a3c));
      }
      // Estalactites nos salões altos
      if (w.top > 14) for (let k = 0; k < 4; k++) {
        const x = -15 + rnd() * 30, h = 2 + rnd() * 3.5, r = 0.8 + rnd();
        this.set(s + rnd() * 12, x, (g) => g.cone(0, w.top * 0.96 - h, 0, 0.08, h * 0.65, 0.08, ROCK[k], { tw: r * 0.5, td: r * 0.5, n: 8 }).cone(0, w.top * 0.96 - h * 0.35, 0, r * 0.5, h * 0.35, r * 0.5, ROCK[k], { tw: r * 1.25, td: r * 1.25, n: 8 }));
      }
    }
    // Trilhos e luminárias dos salões
    for (let s = 1206; s < 1384; s += 4) for (const side of [-1, 1]) this.set(s, side * 17, (g) => {
      for (const q of [-0.6, 0.6]) g.box(q, 0, 2, 0.12, 0.16, 4.2, IRON);
      g.box(0, 0, 0, 1.9, 0.08, 0.4, WOOD);
    });
    const post = (s: number, off: number) => this.set(s, off, (g) => {
      g.cone(0, -0.2, 0, 0.4, 7.8, 0.4, WOOD, { tw: 0.32, td: 0.32, n: 7 }).box(-Math.sign(off) * 0.5, 7.3, 0, 1.3, 0.2, 0.2, WOOD);
      this.lantern(g, -Math.sign(off), 7);
    });
    for (let s = 1212; s < 1385; s += 28) { post(s, -14.6); post(s + 14, 14.6); }
    for (let s = 2030; s < 2095; s += 20) post(s, 14.6);
    for (let s = -60; s < 305; s += 24) for (const [d, x] of [[0, -10], [12, 11]]) this.set(s + d, x, (g) => { g.box(0, 8.2, 0, 0.07, 6, 0.07, IRON); this.lantern(g, 0, 8); });

    this.cornerSigns();
    this.pitBoxes([0xd8c8b0, 0x5cc8c0]);
    this.flush();
    this.gantry(1206, -14.2, 14.2, 9, 'SALÃO DOS CRISTAIS', '#0e4a4c', '#ffffff', 13);
  }
}

const sample = newSample();
