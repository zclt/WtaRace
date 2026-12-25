// Cenário, dividido em blocos para só desenhar o que aparece. World tem o que toda pista usa; Coast é o litoral.
import {
  CanvasTexture, DoubleSide, Fog, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Scene, type Object3D,
} from 'three';
import { Geo, gridNormals, mix, type Tone } from './geo.ts';
import { BAY_LEN, bayAt, BAYS, CURB, newSample, patchEdges, PIT, PIT_WALL, SHOULDER, shoulderDrop, SKIRT, Terrain, Track } from './track.ts';

const HORIZON = 0xcfeefa;
const SAND = 0xf0d79a, GRASS = 0x63b04a, SEA = 0x1fa7c4;

export type P = [number, number, number];

export function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Palmeira de tronco curvo. O litoral e o oásis usam a mesma. */
export function palmTree(g: Geo, rnd: () => number, trunk: number, greens: [number, number], dark: number, base = 0): void {
  const h = 6 + rnd() * 3.5, lx = (rnd() - 0.5) * 2, lz = rnd() * 1.6, a0 = rnd() * 6, green = greens[rnd() < 0.5 ? 0 : 1];
  const bend = (u: number) => u * u, cuts = g.far ? [0, 1] : [0, 0.35, 0.7, 1];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const u = cuts[i], v = cuts[i + 1], y = i ? h * u : -base, w = (k: number) => 0.62 - 0.32 * k;
    g.cone(lx * bend(u), y, lz * bend(u), w(u), h * v - y, w(u), mix(trunk, 0xffffff, v * 0.1), { tw: w(v), td: w(v), tx: lx * (bend(v) - bend(u)), tz: lz * (bend(v) - bend(u)), n: g.far ? 4 : 6 });
  }
  const fronds = g.far ? 7 : 9, tip = mix(green, dark, 0.45);
  for (let i = 0; i < fronds; i++) {
    const a = a0 + (i / fronds) * 6.283, c = Math.cos(a), s = Math.sin(a), long = 1 + 0.12 * Math.sin(i * 2.3);
    const at = (r: number, y: number, w: number): P => [lx + c * r * long - s * w, h + y, lz + s * r * long + c * w];
    g.frond(g.far
      ? [[at(0, 0, 0), at(0, 0, 0)], [at(2.1, 0.55, 0.6), at(2.1, 0.55, -0.6)], [at(3.9, -1.1, 0), at(3.9, -1.1, 0)]]
      : [[at(0, 0, 0.12), at(0, 0, -0.12)], [at(1.2, 0.55, 0.5), at(1.2, 0.55, -0.5)], [at(2.4, 0.4, 0.58), at(2.4, 0.4, -0.58)], [at(3.4, -0.4, 0.38), at(3.4, -0.4, -0.38)], [at(4.1, -1.5, 0), at(4.1, -1.5, 0)]], green, tip);
  }
  if (!g.far) g.blob(lx, h - 0.5, lz, 0.75, 0.6, 0.75, mix(trunk, 0x3a2410, 0.4), { n: 6, rings: 3 });
}

/** Folhas em roseta, em volta de um ponto: samambaias, cicas, bananeiras. */
export function rosette(g: Geo, rnd: () => number, y: number, n: number, long: number, rise: number, wide: number, color: number, dark: number): void {
  const a0 = rnd() * 6;
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * 6.283, c = Math.cos(a), s = Math.sin(a), l = long * (0.85 + 0.3 * ((i * 0.618) % 1));
    const at = (r: number, h: number, w: number): P => [c * r * l - s * w, y + h * rise, s * r * l + c * w];
    const cuts: [number, number, number][] = g.far ? [[0, 0, 0.05], [0.5, 1, wide], [1, 0.2, 0]] : [[0, 0, 0.06], [0.3, 0.8, wide], [0.65, 0.95, wide * 0.8], [1, 0.1, 0]];
    g.frond(cuts.map(([r, h, w]): [P, P] => [at(r, h, w), at(r, h, -w)]), mix(color, dark, 0.35), mix(color, 0xffffff, 0.08));
  }
}

/** Árvore de copa redonda, em duas ou três bolas. */
export function leafyTree(g: Geo, h: number, w: number, green: number, bark: number, base = 0): void {
  g.cone(0, -base, 0, 0.7, h * 0.5 + base, 0.7, bark, { tw: 0.42, td: 0.42, n: g.far ? 4 : 6 });
  const light = mix(green, 0xffffff, 0.12);
  g.blob(0, h * 0.32, 0, w * 1.08, h * 0.74, w * 1.08, green, { lump: 0.07, top: light, rings: g.far ? 4 : 5 });
  if (g.far) return;
  g.blob(w * 0.3, h * 0.36, w * 0.18, w * 0.7, h * 0.44, w * 0.7, green, { n: 7, top: light, lump: 0.06 });
  g.blob(-w * 0.28, h * 0.52, w * 0.1, w * 0.64, h * 0.42, w * 0.64, green, { n: 7, top: light, lump: 0.06 });
}

/** Pinheiro: saias de folhas uma sobre a outra, mais claras na ponta. */
export function pineTree(g: Geo, h: number, w: number, green: number, bark: number, base = 0.5, trunk = 0.6, snow?: number): void {
  g.cone(0, -base, 0, trunk, h * 0.3 + base, trunk, bark, { tw: trunk * 0.75, td: trunk * 0.75, n: g.far ? 4 : 6 });
  const tiers = g.far ? 3 : 4, n = g.far ? 6 : 9;
  for (let k = 0; k < tiers; k++) {
    const u = k / tiers, W = w * 1.08 * (1 - u * 0.78), y = h * (0.17 + u * 0.8), H = h * (k === tiers - 1 ? 1 - 0.17 - u * 0.8 : 0.36), last = k === tiers - 1;
    const c = mix(green, 0xffffff, u * 0.08), rim = mix(c, 0x000000, 0.18);
    if (snow === undefined) g.cone(0, y, 0, W, H, W, c, { tw: last ? 0 : W * 0.2, td: last ? 0 : W * 0.2, n, foot: rim });
    else {
      g.cone(0, y, 0, W, H * 0.42, W, c, { tw: W * 0.72, td: W * 0.72, n, foot: rim });
      g.cone(0, y + H * 0.34, 0, W * 0.84, H * 0.66, W * 0.84, snow, { tw: last ? 0 : W * 0.16, td: last ? 0 : W * 0.16, n });
    }
  }
}

export abstract class World {
  /** Céu, que acompanha a câmera. */
  readonly sky = new Group();
  protected readonly solid = new MeshBasicMaterial({ vertexColors: true });
  protected readonly thin = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  protected readonly terrain: Terrain;
  protected readonly scene: Scene;
  protected readonly track: Track;
  /** Cor da luz ambiente nas peças do cenário. */
  protected readonly tone: Tone;

  constructor(scene: Scene, track: Track, horizon: number, tone: Tone) {
    this.scene = scene;
    this.track = track;
    this.tone = tone;
    this.terrain = new Terrain(track);
    scene.fog = new Fog(horizon, 160, 560);
  }

  /** Cores da faixa de fora e do acostamento. */
  protected abstract sides(idx: number, band: number): [number, number];
  protected readonly asphalt: [number, number] = [0x4d515e, 0x565a68];
  /** Tinta da pista: as duas cores da zebra e o branco das faixas. */
  protected readonly paint: [number, number, number] = [0xe23d2e, 0xffffff, 0xf4f4f0];
  /** Luz em um ponto da pista; sem ela, vale o tom geral. */
  protected light?(s: number, off: number): P;
  protected drop(off: number): number { return shoulderDrop(off); }
  /** Peças extras na beira da pista, na mesma malha do asfalto. */
  protected edge?(g: Geo, i: number, s: number, ds: number): void;
  /** Tamanho dos blocos de cenário, em metros de pista. */
  protected readonly block: number = 110;
  /** Malhas que acompanham a rua, com o trecho (em metros) que cada uma cobre. */
  protected readonly spans: { mesh: Mesh; from: number; to: number }[] = [];
  protected span(mesh: Mesh | null, from: number, to: number): void {
    if (mesh) this.spans.push({ mesh, from, to });
  }
  /** Esconde o que já sumiu na névoa; o vídeo integrado sente cada malha a mais. */
  protected hideFar(end: number): void {
    const eye = this.sky.position;
    for (const { mesh } of this.spans) {
      const b = mesh.geometry.boundingSphere!;
      mesh.visible = b.center.distanceTo(eye) < end + b.radius;
    }
  }
  /** Um trovão acabou de chegar: quem toca o som apaga o aviso. */
  thunder = false;
  /** O mesmo para um fogo de artifício que acabou de abrir. */
  bang = false;
  /** O mesmo para um pássaro que acabou de cantar. */
  chirp = false;
  /** O mesmo para uma gaivota que acabou de gritar. */
  cry = false;
  /** O mesmo para um lobisomem que acabou de uivar e para um zumbi que acabou de gemer. */
  howl = false;
  groan = false;
  /** Mostra os balões da pista: `popped` é a hora da corrida em que cada um estourou. */
  balloons?(popped: readonly number[], race: number, time: number): void;
  /** Chiado de fundo (chuva, vento), de 0 a 1. */
  readonly hiss: number = 0;
  /** Estrada sem asfalto: sem zebra nem faixas pintadas, só os sulcos dos pneus. */
  protected readonly rut: number | null = null;
  /** Chamado a cada quadro com a posição do carro na pista, o relógio do jogo e o da corrida. */
  update(_dist: number, _time: number, _x: number, _race: number): void { /* o litoral mostra tudo o que a câmera alcança */ }
  /** Luz sobre um carro, onde ela muda ao longo da pista. */
  shade?(dist: number, x: number): P;
  /** Placas que brilham no escuro. */
  protected get brightSigns(): boolean { return !!this.light; }

  protected add(geo: Geo, mat: MeshBasicMaterial, order: number, parent: Object3D = this.scene): Mesh | null {
    if (geo.empty) return null;
    const m = new Mesh(geo.build(), mat);
    m.matrixAutoUpdate = false;
    m.renderOrder = order;
    parent.add(m);
    return m;
  }

  /** Céu em anéis: elevação (radianos) e cor de cada borda. */
  protected skyDome(rings: [number, number][]): Geo {
    const g = new Geo(), R = 620, inside: P = [0, 0, 0], N = 32;
    const p = (e: number, i: number): P => {
      const a = (i / N) * Math.PI * 2;
      return [Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R];
    };
    // A cor passa aos poucos de uma borda para a outra.
    for (let r = 0; r + 1 < rings.length; r++) {
      const [e0, c0] = rings[r], [e1, c1] = rings[r + 1], bands = 2;
      for (let b = 0; b < bands; b++) for (let i = 0; i < N; i++) {
        const a = e0 + ((e1 - e0) * b) / bands, z = e0 + ((e1 - e0) * (b + 1)) / bands;
        const low = mix(c0, c1, b / bands), high = mix(c0, c1, (b + 1) / bands);
        g.fade(p(a, i), p(a, i + 1), p(z, i + 1), p(z, i), [low, low, high, high], inside);
      }
    }
    return g;
  }

  /** Nuvem ou disco no céu: elipse que clareia de baixo para cima. `flat` achata a parte de baixo. */
  protected puff(g: Geo, az: number, e: number, w: number, h: number, r: number, low: number, high: number, flat = 1): void {
    const n = 20, at = (k: number): P => {
      const a = (k / n) * Math.PI * 2, A = az + (Math.cos(a) * w) / Math.cos(e), E = e + Math.sin(a) * h * (Math.sin(a) < 0 ? flat : 1);
      return [Math.cos(A) * Math.cos(E) * r, Math.sin(E) * r, Math.sin(A) * Math.cos(E) * r];
    };
    const c = (k: number) => mix(low, high, (1 + Math.sin((k / n) * Math.PI * 2)) / 2), up: P = [0, 1, 0];
    for (let k = 1; k < n - 1; k++) g.soft([at(0), at(k), at(k + 1)], [up, up, up], [c(0), c(k), c(k + 1)], [0, 0, 0], false);
  }

  protected addSky(g: Geo): MeshBasicMaterial {
    const mat = new MeshBasicMaterial({ vertexColors: true, fog: false, side: DoubleSide });
    this.add(g, mat, 10, this.sky);
    this.sky.children[0].frustumCulled = false;
    this.scene.add(this.sky);
    return mat;
  }

  /** Terreno em blocos. `paint` dá a cor de cada triângulo; cada ponto leva a média dos vizinhos. */
  protected buildHills(paint: (a: P, b: P, c: P) => number, tile = 25, floor = -Infinity): void {
    const t = this.terrain, C = Terrain.CELL;
    const rows = Array.from({ length: t.nz }, (_, j) => Array.from({ length: t.nx }, (_, i): P => [Terrain.MIN_X + i * C, t.h[j * t.nx + i], Terrain.MIN_Z + j * C]));
    const at = (i: number, j: number): P => rows[j][i], slope = gridNormals(rows);
    const sum = new Float32Array(t.nx * t.nz * 4);
    const spread = (color: number, ...ids: number[]) => {
      for (const o of ids) { for (let q = 0; q < 3; q++) sum[o * 4 + q] += (color >> (16 - q * 8)) & 255; sum[o * 4 + 3]++; }
    };
    for (let j = 0; j < t.nz - 1; j++) for (let i = 0; i < t.nx - 1; i++) {
      const o = j * t.nx + i, a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
      spread(paint(a, b, c), o, o + 1, o + t.nx);
      spread(paint(b, d, c), o + 1, o + t.nx + 1, o + t.nx);
    }
    const tint = (i: number, j: number) => { const o = (j * t.nx + i) * 4, k = (q: number) => Math.round(sum[o + q] / sum[o + 3]); return (k(0) << 16) | (k(1) << 8) | k(2); };
    for (let tj = 0; tj < t.nz - 1; tj += tile) for (let ti = 0; ti < t.nx - 1; ti += tile) {
      const g = new Geo(this.tone);
      for (let j = tj; j < Math.min(tj + tile, t.nz - 1); j++) for (let i = ti; i < Math.min(ti + tile, t.nx - 1); i++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1), below: P = [a[0], -900, a[2]];
        if (Math.max(a[1], b[1], c[1], d[1]) < floor) continue;
        g.softQuad([b, d, c, a], [slope[j][i + 1], slope[j + 1][i + 1], slope[j + 1][i], slope[j][i]], [tint(i + 1, j), tint(i + 1, j + 1), tint(i, j + 1), tint(i, j)], below);
      }
      this.span(this.add(g, this.solid, 4), 0, 0);
    }
  }

  /** Manchas sobre a pista: as mesmas bordas que a física usa. `mound` põe montinhos nas bordas. */
  protected buildPatches(from: number, to: number, mound: number | null, sign: (g: Geo) => void): void {
    const t = this.track, ds = t.length / Math.round(t.length / 4), rnd = rng(8), g = new Geo(this.tone), up: P = [0, 1, 0];
    for (const p of t.def.patches ?? []) {
      const rows: number[] = [p.from + 0.05];
      for (let s = Math.ceil(p.from / ds) * ds; s < p.to; s += ds) if (s > p.from + 0.3) rows.push(s);
      rows.push(p.to - 0.05);
      let near = [0, 1, 2, 3, 4].map(() => mix(from, to, rnd() * 0.5));
      for (let r = 0; r + 1 < rows.length; r++) {
        const next = near.map(() => mix(from, to, rnd() * 0.5));
        const s = rows[r], e = rows[r + 1], [a, b] = patchEdges(p, s)!, [A, B] = patchEdges(p, e)!, N = 4;
        for (let q = 0; q < N; q++) {
          const x = (k: number) => a + ((b - a) * k) / N, X = (k: number) => A + ((B - A) * k) / N;
          g.softQuad([this.point(s, x(q), 0.06), this.point(s, x(q + 1), 0.06), this.point(e, X(q + 1), 0.06), this.point(e, X(q), 0.06)],
            [up, up, up, up], [near[q], near[q + 1], next[q + 1], next[q]], [0, -900, 0]);
        }
        near = next;
        // Montinhos nas bordas, para a mancha aparecer de longe
        if (mound !== null) for (const [x, side] of [[a, 1], [b, -1]]) {
          if (Math.abs(x) >= CURB || b - a < 2) continue;
          const [px, py, pz] = this.point(s, x + side * 0.4);
          const w = 1 + rnd(), h = 0.16 + rnd() * 0.14;
          g.place(px, py, pz, rnd() - 0.5, 1).blob(0, -h, 0, w, h * 2.2, 1.6 + rnd() * 1.6, mound, { n: 7, rings: 4, lump: 0.08, foot: mound });
        }
      }
      for (const side of [-1, 1]) this.put(p.from - 75, side * 13.2, sign);
    }
    this.add(g, this.solid, 1);
  }

  protected point(s: number, off: number, up = 0): P {
    const p = this.track.at(s, newSample()), h = Math.hypot(p.tx, p.tz);
    return [p.x - (p.tz / h) * off, p.y + this.drop(off) + off * this.track.tiltAt(this.track.wrap(s)) + up, p.z + (p.tx / h) * off];
  }

  protected buildRoad(): void {
    const t = this.track, cols = [-SKIRT, -SHOULDER, -CURB, -7, -2.45, -2.2, 2.2, 2.45, 7, CURB, SHOULDER, SKIRT];
    const segs = Math.round(t.length / 4), ds = t.length / segs, block = 30;
    let g = new Geo(this.tone), prev = cols.map((c) => this.point(0, c));
    let light = this.light && cols.map((c) => this.light!(0, c));
    for (let i = 0; i < segs; i++) {
      const s = i * ds, next = cols.map((c) => this.point((s + ds) % t.length, c));
      const nextLight = this.light && cols.map((c) => this.light!((s + ds) % t.length, c));
      const idx = t.index(s), k = t.k[idx], band = (i >> 1) & 1;
      const asphalt = this.asphalt[band];
      const [skirt, side] = this.sides(idx, band);
      const curb = Math.abs(k) > 1 / 160 ? this.paint[i & 1 ? 0 : 1] : this.paint[2];
      const dash = i % 4 < 2 ? this.paint[2] : asphalt;
      const inPit = s > PIT.start - 4 && s < PIT.end + 4;
      const pitGate = s < PIT_WALL.from || s > PIT_WALL.to;
      const colors = [skirt, side, curb, asphalt, dash, asphalt, dash, asphalt, curb, side, skirt];
      if (this.rut !== null) {
        colors[2] = colors[8] = asphalt;
        colors[4] = colors[6] = this.rut;
      }
      if (inPit) {
        const right = t.pitSide > 0;
        colors[right ? 8 : 2] = pitGate ? (i & 1 ? 0xf2c230 : 0x3c3f4a) : 0xf2c230;
        colors[right ? 9 : 1] = 0x3c3f4a;
      }
      for (let c = 0; c < colors.length; c++) {
        if ((c === 0 || c === 10) && t.onBridge(s)) continue; // ponte não tem barranco
        g.quad(prev[c], prev[c + 1], next[c + 1], next[c], colors[c], [prev[c][0], -900, prev[c][2]], true,
          light && nextLight && [light[c], light[c + 1], nextLight[c + 1], nextLight[c]]);
      }
      this.edge?.(g, i, s, ds);
      this.pitWall(g, i, s, Math.min(s + ds, PIT_WALL.to));
      prev = next; light = nextLight;
      if ((i + 1) % block === 0 || i === segs - 1) {
        this.span(this.add(g, this.solid, 1), Math.floor(i / block) * block * ds, s + ds);
        g = new Geo(this.tone);
      }
    }
  }

  /** Um trecho da mureta entre a pista e o box, na malha do asfalto. */
  private pitWall(g: Geo, i: number, s: number, e: number): void {
    const { from, to, l, r } = PIT_WALL, q = this.track.pitSide, H = 0.85;
    if (e <= from || s >= to) return;
    const first = s <= from;
    s = Math.max(s, from);
    const color = i & 1 ? 0xf6f4ee : 0xe23d2e, p = (at: number, x: number, up: number) => this.point(at, x * q, up);
    const face = (a: P, b: P, c: P, d: P, k: number, inside: P) => g.quad(a, b, c, d, k, inside);
    const mid = (l + r) / 2, core = p((s + e) / 2, mid, H / 2);
    face(p(s, l, -0.1), p(e, l, -0.1), p(e, l, H), p(s, l, H), color, core);
    face(p(s, r, -0.1), p(e, r, -0.1), p(e, r, H), p(s, r, H), color, core);
    face(p(s, l, H), p(s, r, H), p(e, r, H), p(e, l, H), mix(color, 0xffffff, 0.35), core);
    // Pontas amarelas, para a mureta aparecer de longe
    if (first) face(p(s, l, -0.1), p(s, r, -0.1), p(s, r, H), p(s, l, H), 0xf2c230, core);
    if (e >= to) face(p(e, l, -0.1), p(e, r, -0.1), p(e, r, H), p(e, l, H), 0xf2c230, core);
  }

  protected nearest(x: number, z: number): number {
    let best = Infinity;
    for (let i = 0; i < this.track.n; i += 3) {
      best = Math.min(best, (this.track.px[i] - x) ** 2 + (this.track.pz[i] - z) ** 2);
    }
    return Math.sqrt(best);
  }

  protected blocks: Geo[] = [];

  /** Põe uma peça ao lado da pista, com a frente virada para ela. */
  protected put(s: number, off: number, make: (g: Geo) => void, clear = 17): void {
    const t = this.track, p = newSample();
    s = t.wrap(s);
    const [x, y, z] = this.point(s, off);
    if (Math.abs(off) > SHOULDER && t.onBridge(s)) return;
    if (Math.abs(off) > SHOULDER && this.nearest(x, z) < Math.min(clear, Math.abs(off) - 0.8)) return;
    const ground = Math.abs(off) < SKIRT ? Math.max(this.terrain.at(x, z), y) : this.terrain.at(x, z);
    if (ground < 0.5) return;
    t.at(s, p);
    const side = Math.sign(off), h = Math.hypot(p.tx, p.tz);
    const g = this.blocks[Math.floor(s / this.block)] ??= new Geo(this.tone);
    g.far = Math.abs(off) > 29;
    // "Frente" da peça aponta para a pista.
    g.place(x, ground - 0.15, z, (side * p.tz) / h, (-side * p.tx) / h);
    make(g);
  }

  protected flush(): void {
    this.blocks.forEach((g, i) => this.span(this.add(g, this.thin, 2), i * this.block, (i + 1) * this.block));
    this.blocks = [];
  }

  protected cornerSigns(): void {
    const t = this.track;
    // Placas de curva, do lado de fora
    for (let s = 0; s < t.length; s += 13) {
      const k = t.k[t.index(s)];
      if (Math.abs(k) < 1 / 85) continue;
      const side = k > 0 ? -1 : 1;
      this.put(s, side * 14.4, (g) => {
        g.box(-0.9, 0, 0, 0.15, 1.2, 0.15, 0x666666).box(0.9, 0, 0, 0.15, 1.2, 0.15, 0x666666);
        g.box(0, 0.9, 0, 2.6, 1.5, 0.15, 0xf2c230, { lit: !this.brightSigns });
        // Seta para dentro da curva. A frente da placa olha para a pista.
        const d = side > 0 ? -1 : 1, q = side;
        const dir = d * q * -1;
        for (const o of [-0.65, 0.35]) {
          g.box(o * dir, 1.65, 0.1, 0.4, 0.6, 0.08, 0x22252e, { tx: -0.4 * dir });
          g.box(o * dir - 0.4 * dir, 1.05, 0.1, 0.4, 0.6, 0.08, 0x22252e, { tx: 0.4 * dir });
        }
      });
    }
  }

  protected pitBoxes(colors: [number, number]): void {
    for (let i = 0; i < 4; i++) {
      this.put(PIT.box - 27 + i * 18, 19.5 * this.track.pitSide, (g) => {
        g.box(0, -3, 0, 17, 7.2, 6, colors[i % 2 ? 0 : 1]);
        g.box(0, 4.2, 0.8, 18, 0.5, 8.6, 0xe8412f);
        g.box(0, 0.2, 3, 12, 3, 0.2, 0x2b2f3a);
      }, 14);
    }
  }

  protected sign(text: string, w: number, h: number, bg: string, fg: string): Mesh {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 64;
    const x = c.getContext('2d')!;
    x.fillStyle = bg; x.fillRect(0, 0, 512, 64);
    x.fillStyle = fg; x.font = 'italic 900 46px "Arial Black", Arial, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, 256, 35, 490);
    return new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map: new CanvasTexture(c) }));
  }

  protected gantry(s: number, from: number, to: number, height: number, text: string, bg: string, fg: string, wide = Math.abs(to - from)): void {
    const a = this.point(s, from), b = this.point(s, to), t = this.track.at(s, newSample());
    const g = new Geo(this.tone), y = Math.max(a[1], b[1]);
    for (const q of [a, b]) g.place(q[0], q[1] - 0.5, q[2], t.tx, t.tz).box(0, 0, 0, 0.5, height + 0.5, 0.5, 0xfaf3e3);
    g.place((a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2, t.tx, t.tz).box(0, height - 1.5, 0, Math.abs(to - from) + 0.5, 1.9, 0.5, 0x22252e);
    this.add(g, this.solid, 2);
    const m = this.sign(text, wide, 1.6, bg, fg);
    m.position.set((a[0] + b[0]) / 2 - t.tx * 0.32, y + height - 0.55, (a[2] + b[2]) / 2 - t.tz * 0.32);
    m.rotation.y = Math.atan2(-t.tx, -t.tz);
    m.renderOrder = 2;
    this.scene.add(m);
  }

  protected buildStart(): void {
    const g = typeof this.tone === 'function' ? new Geo(this.tone) : new Geo();
    for (let i = 0; i < 14; i++) for (let j = 0; j < 3; j++) {
      const s = j * 1, x = i - 7;
      g.quad(this.point(s, x, 0.04), this.point(s, x + 1, 0.04), this.point(s + 1, x + 1, 0.04), this.point(s + 1, x, 0.04),
        (i + j) & 1 ? 0xffffff : 0x1c1e26, [0, -900, 0]);
    }
    // Vagas do grid
    for (let i = 0; i < 6; i++) {
      const s = this.track.length - 8 - i * 9 + 2.6, x = i % 2 ? 3 : -3;
      g.quad(this.point(s, x - 1.3, 0.04), this.point(s, x + 1.3, 0.04), this.point(s + 0.3, x + 1.3, 0.04), this.point(s + 0.3, x - 1.3, 0.04),
        0xffffff, [0, -900, 0]);
    }
    // Vagas de abastecimento: uma por carro, em verde, com a linha branca em volta
    const q = this.track.pitSide, inner = 11.3, outer = 14.4;
    const paint = (a: number, b: number, x: number, X: number, up: number, c: number) =>
      g.quad(this.point(a, x * q, up), this.point(a, X * q, up), this.point(b, X * q, up), this.point(b, x * q, up), c, [0, -900, 0]);
    for (let n = 0; n < BAYS; n++) {
      const a = bayAt(n) - BAY_LEN / 2, b = a + BAY_LEN;
      for (let k = 0; k < 3; k++) paint(a + k * 3, a + k * 3 + 3, inner, outer, 0.04, n & 1 ? 0x2f8f5b : 0x38a86b);
      paint(a, a + 0.25, inner, outer, 0.06, 0xffffff);
      if (n === BAYS - 1) paint(b - 0.25, b, inner, outer, 0.06, 0xffffff);
      for (let k = 0; k < 3; k++) paint(a + k * 3, a + k * 3 + 3, inner - 0.2, inner, 0.06, 0xffffff);
    }
    this.add(g, this.solid, 2);
    this.gantry(4, -9.5, 9.5, 7.5, `WTA RACE  •  ${this.track.def.name.toUpperCase()}`, '#e8412f', '#ffffff');
    const p = this.track.pitSide;
    this.gantry(PIT_WALL.from + 0.5, 8.35 * p, 14.2 * p, 5.5, '⛽ BOX', '#f2c230', '#1c1e26');
  }
}

export class Coast extends World {
  constructor(scene: Scene, track: Track) {
    super(scene, track, HORIZON, [1, 1, 1]);
    this.buildSky();
    this.buildTerrain();
    this.buildRoad();
    this.buildScenery();
    this.buildStart();
  }

  protected sides(idx: number, band: number): [number, number] {
    const c = this.track.px[idx] > 262 ? (band ? SAND : 0xe6cb8a) : band ? 0x6cba50 : 0x5fac47;
    return [c, c];
  }

  private buildSky(): void {
    const g = this.skyDome([[-0.12, HORIZON], [0.03, HORIZON], [0.16, 0x8fd6f5], [0.4, 0x4fb2ee], [0.8, 0x2b8fe0], [1.57, 0x2380d4]]);
    // Sol e nuvens fofas, de base reta
    this.puff(g, -0.55, 0.36, 0.055, 0.055, 600, 0xffeeaa, 0xfff8d0);
    const rnd = rng(3);
    for (let i = 0; i < 11; i++) {
      const az = (i / 11) * 6.28 + rnd() * 0.3, e = 0.16 + rnd() * 0.22;
      const w = 0.1 + rnd() * 0.05;
      // As de trás primeiro
      for (const [x, y, k, h, r] of [[-0.45, 0.004, 0.42, 0.3, 604], [0.5, 0.004, 0.45, 0.32, 603], [0.08, 0.012, 0.5, 0.42, 602], [0, 0, 1, 0.17, 600]]) {
        this.puff(g, az + x * w, e + y, w * k, w * h, r, 0xdcebf6, 0xffffff, 0.45);
      }
    }
    this.addSky(g);

    const sea = new Mesh(new PlaneGeometry(2400, 2400), new MeshBasicMaterial({ color: SEA }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(900, 0, 0);
    sea.renderOrder = 6;
    this.scene.add(sea);
  }

  private buildTerrain(): void {
    const rnd = rng(11);
    this.buildHills((a: P, b: P, c: P) => {
      const y = (a[1] + b[1] + c[1]) / 3, x = (a[0] + b[0] + c[0]) / 3;
      let color = mix(GRASS, 0x2f7d3d, Math.min(1, Math.max(0, (y - 12) / 45)));
      if (x > 285) color = y < 0.4 ? 0xbfe6cf : y < 1.3 ? 0xe2c98c : SAND;
      return mix(color, 0x000000, rnd() * 0.07);
    }, 15, -1); // sem o fundo do mar
  }

  private buildScenery(): void {
    const t = this.track, rnd = rng(42), put = this.put.bind(this);
    const palm = (g: Geo) => palmTree(g, rnd, 0x9a7148, [0x3da64a, 0x55b848], 0x1d6b35);
    const tree = (g: Geo) => {
      const h = 4 + rnd() * 3, w = 3 + rnd() * 1.8, green = [0x2f8a45, 0x3f9d4b, 0x5aa83f][Math.floor(rnd() * 3)];
      leafyTree(g, h, w, green, 0x7a5636);
    };
    const flowers = [0xf06fa5, 0xffc93c, 0xf4f4f0];
    const bush = (g: Geo) => {
      const w = 1.6 + rnd();
      g.blob(0, -0.45, 0, w * 1.15, 1.6, w * 1.15, 0x3f9d4b, { top: flowers[Math.floor(rnd() * 3)], lump: 0.08 });
    };
    const walls = [0xff8a5c, 0xffd166, 0x5cc8c0, 0xf27ba5, 0x8fb8f0, 0xfaf3e3, 0xa5d86e];
    const house = (g: Geo) => {
      const w = 7 + rnd() * 3, floors = rnd() < 0.35 ? 2 : 1, h = 3.2 * floors, c = walls[Math.floor(rnd() * walls.length)];
      g.box(0, -2, 0, w, h + 2, 7, c);
      g.box(0, h, 0, w + 0.9, 1.7, 7.9, 0xc65a3a, { tw: w - 1.5, td: 0.6 });
      g.box(0, 0, 3.5, 1.2, 2.2, 0.16, 0x7a4a2b);
      for (let f = 0; f < floors; f++) for (const s of [-1, 1]) {
        g.box(s * w * 0.3, 1 + f * 3.2, 3.5, 1.5, 1.2, 0.16, 0x35627d);
        g.box(s * w * 0.3, 0.82 + f * 3.2, 3.55, 1.8, 0.18, 0.3, 0xffffff);
      }
    };
    const kiosk = (g: Geo) => {
      const c = walls[Math.floor(rnd() * 4)];
      g.box(0, -1, 0, 4.4, 2.2, 3.4, c);
      for (const [x, z] of [[-2, 1.5], [2, 1.5], [-2, -1.5], [2, -1.5]]) g.cone(x, 1.2, z, 0.2, 1.5, 0.2, 0xfaf3e3, { n: 6 });
      g.cone(0, 2.7, 0, 6.6, 1.8, 5.6, 0xe3c072, { tw: 0.8, td: 0.8, n: 12, foot: 0xc79a48 });
    };
    const umbrella = (g: Geo) => {
      const c = [0xe8412f, 0xf2c230, 0x2f7fd6, 0xff7fb0][Math.floor(rnd() * 4)];
      g.cone(0, 0, 0, 0.12, 2.2, 0.12, 0xffffff, { n: 5 });
      g.cone(0, 2.1, 0, 3, 0.45, 3, c, { tw: 1.9, td: 1.9, n: 10 }).cone(0, 2.55, 0, 1.9, 0.35, 1.9, mix(c, 0xffffff, 0.12), { tw: 0, td: 0, n: 10 });
      g.box(1.6, 0, 0.4, 0.7, 0.4, 1.8, 0xffffff, { top: c });
    };

    for (let s = 0, i = 0; s < t.length - 5; s += 12.5, i++) {
      const idx = t.index(s), coast = t.px[idx] > 262, z = t.pz[idx];
      const village = z > 150 && !coast;
      for (const side of [-1, 1]) {
        const jitter = rnd() * 6, off = side * (18.5 + rnd() * 5);
        if (side > 0 && s > PIT.start - 30 && s < PIT.end + 30) {
          if (i % 2) put(s + jitter, 35 + rnd() * 5, umbrella);
          continue;
        }
        const r = rnd();
        if (coast && side > 0) {
          if (i % 7 === 3) put(s, 24, kiosk, 19);
          else put(s + jitter, off, palm);
          put(s + jitter, 33 + rnd() * 8, umbrella);
        } else if (coast || village) {
          if (i % 2 === 0) put(s, side * 27, house, 22);
          else put(s + jitter, off, r < 0.7 ? palm : bush);
        } else {
          put(s + jitter, off, r < 0.2 ? palm : r < 0.8 ? tree : bush);
          put(s + jitter + 6, side * (30 + rnd() * 25), tree, 19);
        }
      }
    }

    this.cornerSigns();
    this.pitBoxes([0xfaf3e3, 0x5cc8c0]);
    this.flush();

    // Barcos
    const g = new Geo();
    for (let i = 0; i < 9; i++) {
      g.place(420 + rnd() * 130, 0, -420 + i * 95, rnd() - 0.5, 1);
      g.cone(0, -0.3, 0, 2.8, 1.6, 9, 0xffffff, { tw: 4, td: 11.5, n: 14, foot: 0xc9dbe6 });
      if (i % 2) {
        g.cone(0, 1.3, 0, 0.25, 11, 0.25, 0x7a5636, { n: 5 });
        g.leaf([0, 2, 0.3], [0, 12, 0.3], [0, 2, 5], walls[i % 5]);
        g.leaf([0, 2, -0.3], [0, 11, -0.3], [0, 2, -4], 0xffffff);
      } else g.cone(0, 1.3, -1, 2.6, 2, 3.8, walls[i % 5], { tw: 2, td: 2.8, sq: 5, n: 12 });
    }
    this.add(g, this.thin, 3);
  }
}
