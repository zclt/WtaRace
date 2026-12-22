// Cenário: mina abandonada, toda dentro da montanha. As luminárias ficam gravadas nos vértices;
// só os faróis da pessoa são somados pelo vídeo, vértice a vértice.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, Fog, Points, PointsMaterial, Scene, Vector3,
} from 'three';
import { canvas } from './city.ts';
import { Geo, mix, type Lamps } from './geo.ts';
import { newSample, PIT, ROCK_EDGE, SHOULDER, shoulderDrop, Track } from './track.ts';
import { rng, World, type P } from './world.ts';

const DARK = 0x0a0807, FOG_END = 250;
/** Claridade mínima: dá para adivinhar as paredes nos trechos sem luminária. */
const AMBIENT: P = [0.13, 0.12, 0.15];
const OIL: P = [1.2, 0.84, 0.44], HAZARD: P = [1.1, 0.5, 0.12];
const CRYSTALS: [number, P][] = [[0x4fe3d6, [0.1, 0.5, 0.48]], [0xb07bff, [0.34, 0.2, 0.55]]];
const ROCK = [0x9a8571, 0x8c7a69, 0xa58d74, 0x857567], WOOD = 0x9b6c43, IRON = 0x7d7f8a, FLAME = 0xffe2a0, ORANGE = 0xff8a1f;

/** Salões: a galeria se alarga. Medidas do centro até a parede e altura do teto. */
const HALLS = [
  { from: -70, to: 310, left: 16.5, right: 20.8, top: 13.5 }, // largada e box
  { from: 1200, to: 1390, left: 20.8, right: 20.8, top: 21 }, // salão dos cristais, no fundo
  { from: 2020, to: 2095, left: 14.4, right: 20.8, top: 15 },
];
const GALLERY = { left: 14.4, right: 14.4, top: 10.4 };

interface Lamp { p: P; color: P; radius: number; }

/** Luz de todas as lâmpadas próximas de um ponto, com busca por quadrados do mapa. */
function lighting(lamps: Lamp[]): Lamps {
  const CELL = 30, cells = new Map<string, Lamp[]>();
  return ([x, y, z]) => {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL), key = i + ',' + j;
    let near = cells.get(key);
    if (!near) {
      near = lamps.filter((l) => {
        const dx = Math.max(i * CELL - l.p[0], 0, l.p[0] - (i + 1) * CELL), dz = Math.max(j * CELL - l.p[2], 0, l.p[2] - (j + 1) * CELL);
        return Math.hypot(dx, dz) < l.radius * 2.3;
      });
      cells.set(key, near);
    }
    let [r, g, b] = AMBIENT;
    for (const { p, color, radius } of near) {
      const k = Math.exp(-((x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2) / (radius * radius));
      r += color[0] * k; g += color[1] * k; b += color[2] * k;
    }
    return [r, g, b];
  };
}

export class Mine extends World {
  protected override readonly asphalt: [number, number] = [0x6b6663, 0x76706c];
  protected override readonly block = 120;
  private readonly lamps: Lamp[];
  private readonly lit: Lamps;
  private readonly car = { uCar: { value: new Vector3() }, uDir: { value: new Vector3(0, 0, 1) } };
  private playerAt = 0;

  constructor(scene: Scene, track: Track) {
    const lamps: Lamp[] = [], lit = lighting(lamps);
    super(scene, track, DARK, lit);
    this.lamps = lamps;
    this.lit = lit;
    scene.background = new Color(DARK);
    scene.fog = new Fog(DARK, 50, FOG_END);
    for (const m of [this.solid, this.thin]) m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.car);
      shader.vertexShader = 'attribute vec3 aLight; uniform vec3 uCar, uDir;\n' + shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
        vec3 toV = position - uCar, lum = aLight * 2.;
        float ahead = dot(toV, uDir), wide = length(toV - uDir * ahead);
        float beam = smoothstep(-1., 7., ahead) * (1. - smoothstep(35., 115., ahead)) * (1. - smoothstep(.3, 1., wide / (5. + max(ahead, 0.) * .32)));
        vColor.rgb *= max(lum, min(lum + vec3(1., .92, .74) * beam, vec3(1.15)));`);
    };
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
  protected override get brightSigns(): boolean { return true; }
  protected override drop(off: number): number { return Math.abs(off) <= SHOULDER ? shoulderDrop(off) : -0.28; }

  /** A rocha tapa o resto da mina: só o trecho à frente é desenhado. */
  override update(dist: number, _time: number, x: number): void {
    const t = this.track, L = t.length, s = t.wrap(dist);
    for (const { mesh, from, to } of this.spans) {
      mesh.visible = (s >= from && s <= to) || (from - s + L) % L < FOG_END + 10 || (s - to + L) % L < 25;
    }
    this.playerAt = dist;
    t.at(s, sample);
    this.car.uCar.value.set(...this.point(s, x, 0.8));
    this.car.uDir.value.set(sample.tx, sample.ty, sample.tz).normalize();
  }

  override shade(dist: number, x: number): P {
    const L = this.track.length, [r, g, b] = this.lit(this.point(this.track.wrap(dist), x, 1));
    let gap = dist - this.playerAt;
    gap -= Math.round(gap / L) * L;
    // Quem está à frente aparece nos faróis da pessoa; o próprio carro nunca some.
    const k = gap > 2 ? 0.75 * Math.max(0, 1 - gap / 100) : 0.3;
    return [Math.min(1.2, r + k), Math.min(1.2, g + k), Math.min(1.2, b + k)];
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
    let g = new Geo(this.tone);
    for (let i = 0; i < n; i++) {
      const a = rings[i], b = rings[(i + 1) % n];
      const c = this.point(i * ds, 0, 4), far = (p: P): P => [2 * p[0] - c[0], 2 * p[1] - c[1], 2 * p[2] - c[2]];
      for (let q = 0; q + 1 < a.length; q++) {
        // Virada para dentro: o "miolo" fica atrás da parede.
        const color = () => mix(ROCK[Math.floor(rnd() * 4)], rnd() < 0.04 ? 0xe0b050 : 0x5e5148, rnd() * 0.45), back = far(a[q]);
        g.tri(a[q], a[q + 1], b[q + 1], color(), back);
        g.tri(a[q], b[q + 1], b[q], color(), back);
      }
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

  /** Peça com x para a direita e z para a frente de quem corre (ou de frente para quem vem). */
  private set(s: number, off: number, make: (g: Geo) => void, facing = false): void {
    s = this.track.wrap(s);
    this.put(s, Math.abs(off) < 0.01 ? 0.01 : off, (g) => {
      const [x, y, z] = this.point(s, off);
      this.track.at(s, sample);
      const d = facing ? -1 : 1;
      g.place(x, y, z, sample.tx * d, sample.tz * d);
      make(g);
    }, 0);
  }

  private lantern(g: Geo, x: number, y: number, z = 0): void {
    g.box(x, y - 0.35, z, 0.42, 0.5, 0.42, FLAME, { lit: false }).box(x, y + 0.15, z, 0.6, 0.18, 0.6, IRON, { tw: 0.2, td: 0.2 }).box(x, y - 0.45, z, 0.55, 0.1, 0.55, IRON);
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
          g.box(0, -0.4, 0, w * 0.86, tall * 0.45 + 0.4, w * 0.8, c, { tw: w, td: w * 0.94, tx: lean });
          g.box(lean, tall * 0.45, 0, w, tall * 0.55, w * 0.94, c, { tw: w * 0.5, td: w * 0.42, tx: lean });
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
      g.box(0, 0.5, 0, 1.5, 1.1, 2.2, 0x8b5a44, { tw: 1.9, td: 2.8 }).box(0, 1.5, 0, 1.6, 0.6, 2.4, ore, { tw: 0.6, td: 1 });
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
      for (const x of [-0.7, 0.6]) g.box(x, -0.2, 0, 0.8, 0.65, 0.8, 0x8a5a3a, { tw: 1, td: 1 }).box(x, 0.45, 0, 1, 0.65, 1, 0x8a5a3a, { tw: 0.8, td: 0.8, top: 0x5a3a24 });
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
          else this.put(s, side * 18.6, (g) => g.box(0, -0.5, 0, 3.4, w.top * 0.5, 3, ROCK[1], { tw: 1.8, td: 1.7 }).box(0, w.top * 0.5 - 0.5, 0, 1.8, w.top * 0.6, 1.7, ROCK[2], { tw: 4.5, td: 4 }), 0);
        } else if (r < 0.13) this.put(s, side * 14.1, sealed, 0);
        else if (r < 0.3) this.put(s, side * 14.2, barrels, 0);
        else if (r < 0.42 && this.isDark(s)) this.put(s, side * 14.2, (g) => crystal(g, CRYSTALS[hue % 2][0]), 0);
        // Refletores baixos: só brilham quando os faróis batem
        if (room < 15) this.set(s, side * 13.75, (g) => g.box(0, 0, 0, 0.12, 0.8, 0.12, IRON).box(0, 0.75, 0, 0.34, 0.3, 0.14, side > 0 ? 0xffffff : 0xff5a3c));
      }
      // Estalactites nos salões altos
      if (w.top > 14) for (let k = 0; k < 4; k++) {
        const x = -15 + rnd() * 30, h = 2 + rnd() * 3.5, r = 0.8 + rnd();
        this.set(s + rnd() * 12, x, (g) => g.box(0, w.top * 0.96 - h, 0, 0.1, h, 0.1, ROCK[k], { tw: r, td: r }));
      }
    }
    // Trilhos e luminárias dos salões
    for (let s = 1206; s < 1384; s += 4) for (const side of [-1, 1]) this.set(s, side * 17, (g) => {
      for (const q of [-0.6, 0.6]) g.box(q, 0, 2, 0.12, 0.16, 4.2, IRON);
      g.box(0, 0, 0, 1.9, 0.08, 0.4, WOOD);
    });
    const post = (s: number, off: number) => this.set(s, off, (g) => {
      g.box(0, -0.2, 0, 0.35, 7.8, 0.35, WOOD).box(-Math.sign(off) * 0.5, 7.3, 0, 1.3, 0.2, 0.2, WOOD);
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

  /** Halo de todas as luminárias, em um desenho só. */
  private buildGlow(): void {
    const [c, x] = canvas(64, 64), g = x.createRadialGradient(32, 32, 1, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,220,150,.85)'); g.addColorStop(0.25, 'rgba(255,175,80,.3)'); g.addColorStop(1, 'rgba(255,140,50,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const b = new BufferGeometry();
    b.setAttribute('position', new BufferAttribute(new Float32Array(this.lamps.flatMap((l) => [l.p[0], l.p[1] - 0.1, l.p[2]])), 3));
    const m = new Points(b, new PointsMaterial({ map: new CanvasTexture(c), size: 3.6, transparent: true, blending: AdditiveBlending, depthWrite: false }));
    m.renderOrder = 13;
    this.scene.add(m);
  }
}

const sample = newSample();
