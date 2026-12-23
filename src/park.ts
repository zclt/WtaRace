// Cenário: parque de diversões à noite. Brinquedos acesos, fogos no céu, palhaços acenando, balões e pipoca na pista.
import { CatmullRomCurve3, Color, Euler, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Scene, Vector3 } from 'three';
import { type Board, onSky, stars, textBoards } from './city.ts';
import { Geo, mix } from './geo.ts';
import { Night } from './night.ts';
import { beam, Bulbs, Confetti, Fireworks, Rides } from './rides.ts';
import { REFILL } from './sim.ts';
import { patchEdges, PIT, Track } from './track.ts';
import { leafyTree, rng, type P } from './world.ts';

const DARK = 0x2a1a4c, FOG_END = 300;
const EVENING: P = [0.5, 0.46, 0.72];
const RED = 0xf0384a, CREAM = 0xfff3dc, YELLOW = 0xffcf3a, BLUE = 0x3aa0ff, GREEN = 0x4fd46a, PINK = 0xff6fb8, PURPLE = 0x9a6bff, ORANGE = 0xff8a1f, STEEL = 0x8f8aa8;
const PARTY = [RED, YELLOW, BLUE, GREEN, PINK, PURPLE], POPCORN = [0xfffaea, 0xfff0c4, 0xffe39a, 0xffd978];
/** Cores dos postes, uma depois da outra. */
const GLOW: [number, P][] = [[0xffe0a0, [1, 0.74, 0.42]], [0xff9ad0, [1, 0.42, 0.72]], [0x9ae4ff, [0.38, 0.8, 1]]];
const POST = 32;
/** Palhaços: metro da pista, lado e quantos. */
const CLOWNS: [number, number, number][] = [
  [48, -1, 2], [395, -1, 3], [600, -1, 1], [765, 1, 2], [930, 1, 2], [1105, -1, 2], [1375, -1, 3], [1610, -1, 2], [1765, 1, 2], [1970, -1, 1],
  [2175, -1, 3], [2370, -1, 2], [2555, 1, 2], [2715, 1, 2], [2880, -1, 3], [3035, -1, 2],
];
/** Ruas de barracas: começo, fim e lados. */
const ALLEYS: [number, number, number[]][] = [[285, 330, [1]], [455, 540, [-1, 1]], [820, 885, [-1, 1]], [1165, 1290, [-1, 1]], [1830, 1940, [-1, 1]], [2010, 2105, [-1]], [2240, 2320, [-1, 1]], [2605, 2665, [-1, 1]]];
/** Montanha-russa: metro da pista, lado e altura. Passa duas vezes por cima da reta. */
const COASTER: P[] = [[3085, -30, 3], [3110, -34, 8], [3145, -34, 20], [3175, -26, 22], [3195, 0, 13.5], [3212, 22, 5.5], [3232, 34, 12], [3215, 46, 15], [3180, 44, 6], [3150, 30, 14], [3130, 0, 12.5], [3112, -17, 9], [3092, -24, 3.5]];
const NAMES: [string, string, string][] = [
  ['PIPOCA', '#c81e34', '#fff3dc'], ['ALGODÃO DOCE', '#d63c8e', '#ffffff'], ['TIRO AO ALVO', '#1d3f9e', '#ffe06b'], ['PESCARIA', '#0c6f86', '#ffffff'],
  ['MAÇÃ DO AMOR', '#8f1230', '#ffd27a'], ['ARGOLAS', '#5a2fae', '#ffe06b'], ['CACHORRO-QUENTE', '#b34a0c', '#ffffff'], ['CIRCO ESTRELA', '#1a1440', '#ffd23f'],
];

export class Park extends Night {
  protected override readonly asphalt: [number, number] = [0x5a566e, 0x635f78];
  protected override readonly paint: [number, number, number] = [RED, 0xffffff, 0xfff0d0];
  protected override readonly block = 150;
  private readonly bulbs = new Bulbs();
  private readonly rides = new Rides();
  private readonly fireworks: Fireworks;
  private readonly confetti: Confetti;
  private readonly boards: Board[] = [];
  private readonly train: { mesh: Mesh; gap: number }[] = [];
  private rail!: CatmullRomCurve3;
  private railLength = 0;
  private air!: InstancedMesh;
  private readonly before: number[] = [];

  constructor(scene: Scene, track: Track) {
    super(scene, track, DARK, EVENING, 50, FOG_END);
    this.placeLamps();
    this.buildSky();
    const rnd = rng(11);
    this.buildHills(() => mix(0x4f8a56, 0x3f7450, rnd()), 37);
    this.buildRoad();
    this.buildPopcorn();
    this.buildStreet();
    this.buildScenery();
    this.buildClowns();
    this.buildRides();
    this.buildCoaster();
    this.buildStart();
    this.buildAir();
    textBoards(scene, this.boards, NAMES);
    this.rides.build(scene, this.solid, (g, m) => {
      const q = new Mesh(g, m);
      q.matrixAutoUpdate = false;
      q.renderOrder = 2;
      return q;
    }).forEach((m) => this.span(m, 0, 0));
    this.bulbs.build(scene, FOG_END);
    this.fireworks = new Fireworks(this.sky);
    this.confetti = new Confetti(scene);
  }

  /** Calçada de ladrilhos em duas cores. */
  protected sides(_: number, band: number): [number, number] { return band ? [0x7d9a78, 0xa890a6] : [0x76926f, 0x94809c]; }

  override update(dist: number, time: number, x: number): void {
    this.hideFar(FOG_END);
    this.aim(dist, x);
    this.rides.update(time);
    this.bulbs.update(time);
    const t = this.track, i = t.index(dist + 40);
    if (this.fireworks.update(time, Math.atan2(t.tz[i], t.tx[i]))) this.bang = true;
    for (const { mesh, gap } of this.train) {
      const u = (((time * 15 - gap) / this.railLength) % 1 + 1) % 1;
      this.rail.getPointAt(u, mesh.position);
      this.rail.getTangentAt(u, spare);
      mesh.lookAt(spare.add(mesh.position));
      mesh.visible = mesh.position.distanceTo(this.sky.position) < FOG_END;
    }
  }

  override balloons(popped: readonly number[], race: number, time: number): void {
    const list = this.track.def.balloons!;
    list.forEach((o, i) => {
      const age = race - popped[i], full = age >= REFILL ? 1 : Math.max(0, 1 - (REFILL - age) / 1.6), k = Math.max(0.001, (full * o.r) / 1.25);
      const [x, y, z] = this.point(o.s, o.x);
      // Estourou agora: os papeizinhos saem do meio do balão
      if (popped[i] > (this.before[i] ?? -Infinity) && age < 0.5) this.confetti.burst([x, y + 1.8, z], PARTY[i % PARTY.length], time);
      this.before[i] = popped[i];
      turn.setFromEuler(lean.set(0.05 * Math.sin(time * 1.3 + i * 2), i, 0.06 * Math.sin(time * 1.7 + i)));
      this.air.setMatrixAt(i, place.compose(spare.set(x, y, z), turn, size.setScalar(k)));
    });
    this.air.instanceMatrix.needsUpdate = true;
    this.confetti.update(time);
  }

  /** Lado e metro em que não cabe poste nem mureta: a entrada do box. */
  private pit(s: number, side: number, room = 16): boolean { return side === this.track.pitSide && s > PIT.start - room && s < PIT.end + room; }
  private posts(): { s: number; i: number; gap: number }[] {
    const n = Math.round(this.track.length / POST / 2) * 2, gap = this.track.length / n;
    return Array.from({ length: n }, (_, i) => ({ s: i * gap, i, gap }));
  }

  private placeLamps(): void {
    const add = (s: number, off: number, up: number, color: P, radius: number) => this.lamps.push({ p: this.point(this.track.wrap(s), off, up), color, radius });
    for (const { s, i } of this.posts()) { const side = i & 1 ? 1 : -1; add(s, side * (this.pit(s, side) ? 15 : 12.6), 5.2, GLOW[i % 3][1], 15); }
    for (const [s, side] of CLOWNS) add(s - 4, side * 14.5, 4.5, [0.95, 0.85, 0.7], 8);
    for (const p of this.track.def.patches!) for (let s = p.from + 8; s < p.to; s += 18) add(s, p.x, 6, [0.42, 0.4, 0.34], 11);
    for (const [a, b, sides] of ALLEYS) for (const side of sides) for (let s = a + 4; s < b; s += 10) add(s, side * 18.5, 2.5, [0.7, 0.5, 0.28], 6);
  }

  private buildSky(): void {
    const g = this.skyDome([[-0.2, DARK], [0.02, DARK], [0.12, 0x33205c], [0.28, 0x1d1748], [0.6, 0x100f33], [1.57, 0x090a22]]), rnd = rng(9), inside: P = [0, 0, 0];
    // Árvores e outros brinquedos do parque no horizonte
    for (let az = 0; az < 6.28; az += 0.05 + rnd() * 0.05) this.puff(g, az, 0.01, 0.05 + rnd() * 0.03, 0.03 + rnd() * 0.035, 600, 0x1b1238, 0x24184a);
    const dot = (az: number, e: number, c: number, w = 0.0032) => g.quad(onSky(az - w, e - w, 594), onSky(az + w, e - w, 594), onSky(az + w, e + w, 594), onSky(az - w, e + w, 594), c, inside, false);
    for (const [az, r, c] of [[0.75, 0.07, PINK], [2.6, 0.055, BLUE], [4.5, 0.065, YELLOW]]) {
      for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; dot(az + Math.cos(a) * r, 0.11 + Math.sin(a) * r, mix(i & 1 ? c : CREAM, DARK, 0.4)); if (i % 3 === 0) for (const k of [0.33, 0.66]) dot(az + Math.cos(a) * r * k, 0.11 + Math.sin(a) * r * k, mix(c, DARK, 0.6), 0.0022); }
    }
    for (const [az, h, c] of [[1.55, 0.09, RED], [3.1, 0.11, PURPLE], [4.6, 0.09, RED], [6.0, 0.1, BLUE]]) for (let k = 0; k <= 9; k++) for (const q of [-1, 1]) dot(az + q * 0.1 * (1 - k / 9), 0.02 + h * (k / 9) ** 1.6, k & 1 ? c : CREAM, 0.0026);
    this.addSky(g);
    stars(this.sky, rnd, 900, 1.1, 0.25, undefined, 612);
    stars(this.sky, rnd, 110, 2, 0.6, undefined, 612);
  }

  /** Mureta colorida no limite da pista. */
  protected override edge(g: Geo, i: number, s: number, ds: number): void {
    const e = (s + ds) % this.track.length;
    for (const side of [-1, 1]) {
      if (this.pit(s, side, 14)) continue;
      const x = side * 14, X = side * 14.4, h = 0.7, c = [RED, CREAM, BLUE, CREAM, YELLOW, CREAM][(i >> 1) % 6], far = this.point(s, side * 20), a = this.point(s, x, h), b = this.point(e, x, h);
      g.quad(this.point(s, x), this.point(e, x), b, a, c, far);
      g.quad(a, b, this.point(e, X, h), this.point(s, X, h), mix(c, 0xffffff, 0.25), [far[0], -900, far[2]]);
    }
  }

  /** Trechos cobertos de pipoca, com uma caixa tombada ao lado e placas antes. */
  private buildPopcorn(): void {
    this.buildPatches(0xeccf8c, 0xfaeabc, null, (q) => {
      q.box(0, 0, 0, 0.16, 1.5, 0.16, STEEL).box(0, 1.3, 0, 2.2, 2.1, 0.14, ORANGE, { lit: false });
      for (let k = 0; k < 5; k++) q.box(-0.44 + k * 0.22, 1.5, 0.1, 0.2, 0.95, 0.06, k & 1 ? CREAM : RED, { lit: false, tx: (k - 2) * 0.06 });
      for (const [x, y] of [[-0.4, 2.4], [0, 2.4], [0.4, 2.4], [-0.2, 2.7], [0.2, 2.7]]) q.blob(x, y, 0.12, 0.42, 0.4, 0.12, CREAM, { n: 7, rings: 3, lit: false });
    });
    const rnd = rng(29);
    for (const p of this.track.def.patches!) {
      const g = new Geo(this.tone);
      for (let i = 0, n = (p.to - p.from) * Math.min(16, p.w * 2) * 1.1; i < n; i++) {
        const s = p.from + rnd() * (p.to - p.from), [a, b] = patchEdges(p, s)!, x = a + rnd() * (b - a), w = 0.24 + rnd() * rnd() * 0.34, [X, Y, Z] = this.point(s, x, 0.03);
        g.place(X, Y, Z, rnd() - 0.5, rnd() - 0.5).blob(0, -0.02, 0, w * 1.2, w, w, POPCORN[Math.floor(rnd() * 4)], { n: 5, rings: 3, lump: 0.22, foot: 0xe0b25c });
      }
      this.span(this.add(g, this.solid, 1), p.from, p.to);
      const side = p.x ? Math.sign(p.x) : 1;
      this.put((p.from + p.to) / 2, side * 18.5, (q) => {
        this.tub(q, 1.7, 2.3, 4.6, rnd);
        for (let i = 0; i < 26; i++) { const w = 0.5 + rnd() * 0.5; q.blob((rnd() - 0.5) * 9, -0.1, 2.2 + rnd() * 2, w * 1.2, w, w, POPCORN[i % 4], { n: 6, rings: 3, lump: 0.2 }); }
      }, 15);
    }
  }

  /** Caixa de pipoca listrada, cheia até transbordar. */
  private tub(g: Geo, r0: number, r1: number, h: number, rnd: () => number): void {
    this.stripes(g, 0, -0.4, 0, r0, r1, h, 14, RED, CREAM);
    for (let i = 0; i < 15; i++) { const a = i * 2.4, d = r1 * 0.85 * Math.sqrt(i / 15), w = r1 * (0.5 + rnd() * 0.2); g.blob(Math.cos(a) * d, h - 0.8 + (r1 - d) * 0.45, Math.sin(a) * d, w, w * 0.9, w, POPCORN[i % 4], { n: 7, rings: 4, lump: 0.16 }); }
  }

  /** Tronco de cone em gomos de duas cores: lonas, caixas, tetos. */
  private stripes(g: Geo, x: number, y: number, z: number, r0: number, r1: number, h: number, n: number, c0: number, c1: number, lit = true): void {
    const p = (i: number, r: number, up: number): P => { const a = (i / n) * 6.2832; return g.spot([x + Math.cos(a) * r, y + up, z + Math.sin(a) * r]); }, mid = g.spot([x, y + h / 2 - (r1 < r0 ? r0 : 0), z]);
    for (let i = 0; i < n; i++) {
      const c = i & 1 ? c1 : c0;
      if (r1 < 0.05) g.tri(p(i, r0, 0), p(i + 1, r0, 0), p(i, 0, h), c, mid, lit); else g.quad(p(i, r0, 0), p(i + 1, r0, 0), p(i + 1, r1, h), p(i, r1, h), c, mid, lit);
    }
  }

  /** Postes com globos coloridos e varais de lâmpadas de um poste ao outro. */
  private buildStreet(): void {
    const all = this.posts(), H = 5.6;
    let order = 0;
    const string = (a: P, b: P, sag: number, n: number, g?: Geo) => {
      let last = a;
      for (let k = 1; k <= n; k++) {
        const u = k / n, p: P = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u];
        if (g) beam(g, last, p, 0.05, 0x3a3458);
        if (k < n) this.bulbs.add([p[0], p[1] - 0.12, p[2]], PARTY[order % 6], order++, 0.55);
        last = p;
      }
    };
    for (const { s, i, gap } of all) for (const side of [-1, 1]) {
      if (this.pit(s, side)) { if ((i & 1 ? 1 : -1) === side) this.set(s, side * 15, (g) => this.globe(g, GLOW[i % 3][0], 5)); continue; }
      const lamp = (i & 1 ? 1 : -1) === side;
      this.set(s, side * 14.7, (g) => {
        g.cone(0, -0.6, 0, 0.34, H + 0.6, 0.34, i % 2 ? RED : CREAM, { tw: 0.2, td: 0.2, n: 7 });
        if (lamp) { g.box(-side * 1, H - 0.15, 0, 2.1, 0.14, 0.14, STEEL).blob(-side * 2.1, H - 0.85, 0, 0.85, 0.85, 0.85, GLOW[i % 3][0], { n: 9, rings: 5, lit: false }); }
        const e = this.track.wrap(s + gap);
        if (!this.pit(e, side)) string(this.point(s, side * 14.7, H), this.point(e, side * 14.7, H), 1.3, 8, g);
      });
      if (lamp) this.bulbs.add(this.point(s, side * 12.6, H - 0.45), GLOW[i % 3][0], i, 3.2);
    }
    // Varais por cima da pista nas ruas de barracas
    for (const [a, b, sides] of ALLEYS) if (sides.length > 1) for (const { s, gap } of all) if (s > a - 10 && s < b) this.set(s, 14.7, (g) => {
      const top = 9.2;
      for (const q of [-1, 1]) beam(g, this.point(s, q * 14.7, 5), this.point(s, q * 14.7, top), 0.16, CREAM);
      string(this.point(s, -14.7, top), this.point(s, 14.7, top), 1.5, 13, g);
      if (s + gap < b) { beam(g, this.point(s + gap / 2, 14.7, -0.5), this.point(s + gap / 2, 14.7, top), 0.16, CREAM); string(this.point(s, -14.7, top), this.point(s + gap / 2, 14.7, top), 1.5, 13, g); }
    });
  }

  private globe(g: Geo, color: number, h: number): void { g.cone(0, -0.6, 0, 0.3, h + 0.6, 0.3, CREAM, { tw: 0.18, td: 0.18, n: 7 }).blob(0, h, 0, 0.9, 0.9, 0.9, color, { n: 9, rings: 5, lit: false }); }

  private buildScenery(): void {
    const t = this.track, rnd = rng(42), L = t.length, put = this.put.bind(this), pick = (l: number[]) => l[Math.floor(rnd() * l.length)];
    const person = (g: Geo, x: number, z: number) => {
      const h = 1 + rnd() * 0.3, c = pick([...PARTY, CREAM, 0x5a78c8]);
      g.cone(x, 0, z, 0.42, 0.8 * h, 0.36, pick([0x3a4a7a, 0x4a3a5a, 0x6a5a4a]), { n: 6 }).cone(x, 0.75 * h, z, 0.5, 0.72 * h, 0.38, c, { tw: 0.4, td: 0.3, n: 7 }).blob(x, 1.42 * h, z, 0.36, 0.42, 0.36, pick([0xf2c9a0, 0xa8714a, 0x7a4e34, 0xe0ae84]), { n: 7, rings: 4, top: pick([0x2a1c18, 0x5a3a20, 0xc89a4a]) });
    };
    let shop = 0;
    const booth = (g: Geo) => {
      const n = shop++ % 7, c = [RED, PINK, BLUE, 0x18a0b8, RED, PURPLE, ORANGE][n], w = 6.4;
      g.box(0, -2, -1.6, w, 5, 0.2, mix(c, 0x000000, 0.25)).box(0, -2, 0.9, w, 3, 0.5, c).box(0, 1, 1, w + 0.3, 0.14, 0.9, CREAM);
      for (const q of [-1, 1]) g.box(q * w * 0.49, -2, -0.4, 0.2, 5, 2.6, mix(c, 0xffffff, 0.2)).box(q * w * 0.49, 1, 1.2, 0.14, 2.1, 0.14, CREAM);
      for (let k = 0; k < 8; k++) g.box(-w / 2 + (k + 0.5) * (w / 8), 2.75, 1.5, w / 8, 0.12, 1.7, k & 1 ? CREAM : c, { tz: -1.5, td: 2.3, lit: true }).box(-w / 2 + (k + 0.5) * (w / 8), 2.5, 2.3, w / 8, 0.32, 0.06, k & 1 ? CREAM : c);
      g.box(0, 3, -0.6, w, 0.5, 2.6, mix(c, 0x000000, 0.15));
      // Prateleira acesa com prêmios
      g.box(0, 1.2, -1.45, w - 0.5, 1.55, 0.06, 0xffe2a0, { lit: false });
      for (let k = 0; k < 7; k++) g.blob(-2.5 + k * 0.84, 1.15 + (k & 1) * 0.65, -1.1, 0.52, 0.58, 0.45, n < 2 ? POPCORN[k % 4] : PARTY[(k + n) % 6], { n: 6, rings: 3 });
      this.board(g, [0, 4.05, 0.85], w * 0.95, 1, n);
      for (let k = 0; k <= 8; k++) this.bulbs.add(g.spot([-w / 2 + k * (w / 8), 4.68, 0.9]), k & 1 ? YELLOW : CREAM, k, 0.45);
      for (let k = Math.floor(rnd() * 3); k >= 0; k--) person(g, -2 + rnd() * 4, 2.5 + rnd() * 0.8);
    };
    const tree = (g: Geo) => {
      const h = 5 + rnd() * 3, w = 3.6 + rnd() * 1.4;
      leafyTree(g, h, w, pick([0x3f9a5a, 0x4aa860, 0x358a5c]), 0x7a5a48, 2);
      if (!g.far) for (let k = 0; k < 6; k++) { const a = k * 2.4, y = 0.4 + (k / 6) * 0.5; this.bulbs.add(g.spot([Math.cos(a) * w * 0.56 * Math.sin(y * 2.6), h * y, Math.sin(a) * w * 0.56 * Math.sin(y * 2.6)]), pick(PARTY), k, 0.5); }
    };
    const lollipop = (g: Geo) => {
      const c = pick([RED, PINK, BLUE, GREEN, PURPLE]), h = 3.4 + rnd();
      g.cone(0, -2, 0, 0.24, h + 2, 0.24, CREAM, { n: 7 });
      for (let k = 0; k < 4; k++) g.blob(0, h - 0.3 + k * 0.33, 0.02 + k * 0.07, 2.7 - k * 0.66, 2.7 - k * 0.66, 0.42, k & 1 ? CREAM : c, { n: 14, rings: 6 });
    };
    const cane = (g: Geo) => {
      for (let k = 0; k < 7; k++) g.cone(0, -1.4 + k * 0.7, 0, 0.44, 0.7, 0.44, k & 1 ? CREAM : RED, { n: 7 });
      for (let k = 0; k < 6; k++) { const p = (i: number): P => { const a = (i / 6) * 3.3; return g.spot([0.75 - Math.cos(a) * 0.75, 3.5 + Math.sin(a) * 0.85, 0]); }; beam(g, p(k), p(k + 1), 0.42, k & 1 ? CREAM : RED); }
    };
    const bunch = (g: Geo) => {
      g.box(0, -1, 0, 0.6, 1.4, 0.6, YELLOW);
      for (let k = 0; k < 8; k++) { const a = k * 2.4, r = 0.35 + (k % 4) * 0.28, y = 3 + (k % 3) * 0.65; g.cone(0, 0.4, 0, 0.02, y - 0.3, 0.02, CREAM, { tx: Math.cos(a) * r, tz: Math.sin(a) * r, n: 3 }).blob(Math.cos(a) * r, y, Math.sin(a) * r, 0.85, 1, 0.85, PARTY[k % 6], { n: 8, rings: 5, top: mix(PARTY[k % 6], 0xffffff, 0.35) }); }
    };
    const cotton = (g: Geo) => { g.cone(0, -1, 0, 0.1, 3, 0.1, CREAM, { tw: 0.7, td: 0.7, n: 8 }); for (const [x, y, w] of [[0, 1.8, 2], [0.4, 2.7, 1.6], [-0.4, 2.9, 1.5], [0, 3.5, 1.1]]) g.blob(x, y, 0, w, w * 0.8, w, 0xff9ad0, { lump: 0.07, top: 0xffc4e4 }); };
    const tent = (g: Geo) => {
      const c = pick(PARTY), r = 3.4;
      this.stripes(g, 0, -2, 0, r, r, 5, 12, c, CREAM); this.stripes(g, 0, 3, 0, r + 0.5, 0, 3, 12, c, CREAM);
      g.cone(0, 5.9, 0, 0.12, 1.4, 0.12, CREAM, { n: 5 }).leaf([0, 7.2, 0], [0, 6.6, 0], [1.1, 6.9, 0], YELLOW);
      for (let k = 0; k < 12; k++) this.bulbs.add(g.spot([Math.cos(k * 0.5236) * (r + 0.5), 3, Math.sin(k * 0.5236) * (r + 0.5)]), CREAM, k, 0.5);
    };
    const crowd = (g: Geo) => { for (let k = 0; k < 4; k++) person(g, -2.4 + k * 1.5 + rnd() * 0.6, rnd() * 1.2 - 0.4); };
    const busy = (s: number, side: number, room: number) => CLOWNS.some(([a, q, n]) => q === side && Math.abs(s - a) < n * 2 + room) || (s > 3070 && s < 3248) || t.def.patches!.some((p) => (p.x ? Math.sign(p.x) : 1) === side && Math.abs(s - (p.from + p.to) / 2) < 7 + room);
    for (const side of [-1, 1]) {
      const alley = (s: number) => ALLEYS.some(([a, b, q]) => q.includes(side) && s > a - 3 && s < b + 3);
      for (const [a, b, q] of ALLEYS) if (q.includes(side)) for (let s = a + 4; s < b; s += 9) if (!busy(s, side, 2)) put(s, side * 20, booth, 17);
      for (let s = 5; s < L - 4; s += 8.5) {
        const r = rnd(), at = s + rnd() * 3, off = side * (17.6 + rnd() * 2);
        if (this.pit(s, side, 26) || alley(s) || busy(at, side, 1)) continue;
        put(at, off, r < 0.28 ? tree : r < 0.42 ? lollipop : r < 0.54 ? cane : r < 0.66 ? bunch : r < 0.76 ? cotton : r < 0.88 ? crowd : (g) => this.tub(g, 0.9, 1.25, 2.4, rnd), 15.5);
      }
      for (let s = 0; s < L - 8; s += 18) { const r = rnd(), at = s + rnd() * 6; if (at > 3070 && at < 3250) continue; put(at, side * (28 + rnd() * 8), r < 0.3 && !this.pit(s, side, 26) ? tent : tree, 24); if (rnd() < 0.45) put(at + 6, side * (42 + rnd() * 26), tree, 36); }
    }
    this.cornerSigns();
    this.pitBoxes([0xffe0ee, 0x7ad0e8]);
    this.flush();
    this.gantry(420, -13.2, 13.2, 8.6, '★  PARQUE DAS LUZES  ★', '#5a1f8a', '#ffd23f', 13);
    this.gantry(1560, -13.2, 13.2, 8.6, 'CIRCO ESTRELA  •  HOJE', '#b01c34', '#fff3dc', 13);
  }

  /** Letreiro na frente da peça que está sendo montada. */
  private board(g: Geo, at: P, w: number, h: number, n: number): void {
    const a = g.spot([0, 0, 0]), b = g.spot([1, 0, 0]);
    g.box(at[0], at[1] - h / 2 - 0.1, at[2] - 0.12, w + 0.3, h + 0.2, 0.16, YELLOW, { lit: false });
    this.boards.push({ p: g.spot(at), r: [b[0] - a[0], 0, b[2] - a[2]], w, h, n });
  }

  /** Palhaços grandes sobre tambores de circo, virados para quem chega. Os braços abanam no vídeo. */
  private buildClowns(): void {
    const rnd = rng(8), K = 1.75;
    let n = 0;
    for (const [from, side, many] of CLOWNS) for (let q = 0; q < many; q++, n++) {
      const s = from + (q - (many - 1) / 2) * 4.6, at = this.point(s, side * 17.2), look = this.point(this.track.wrap(s - 32), side * 2), fx = look[0] - at[0], fz = look[2] - at[2], l = Math.hypot(fx, fz), right: [number, number] = [-fz / l, fx / l];
      const base = this.point(s, 0)[1] + 0.95, still = new Geo(this.tone).place(at[0], base, at[2], fx, fz), body = new Geo(this.tone).place(at[0], base, at[2], fx, fz);
      const [c, d, e] = [PARTY[n % 6], PARTY[(n + 2) % 6], PARTY[(n + 1) % 6]], hair = [ORANGE, GREEN, RED, BLUE, PINK][n % 5], skin = 0xffe4d0, group = `c${from}`, phase = n * 1.9;
      const cone = (g: Geo, x: number, y: number, z: number, w: number, h: number, D: number, color: number, o: { tw?: number; td?: number; tx?: number; tz?: number; n?: number } = {}) => g.cone(x * K, y * K, z * K, w * K, h * K, D * K, color, { n: 9, ...o, tw: (o.tw ?? w) * K, td: (o.td ?? D) * K, tx: (o.tx ?? 0) * K, tz: (o.tz ?? 0) * K });
      const ball = (g: Geo, x: number, y: number, z: number, w: number, h: number, D: number, color: number, lit = true) => g.blob(x * K, y * K, z * K, w * K, h * K, D * K, color, { n: 9, rings: 5, lit });
      this.stripes(still, 0, -3.4, 0, 1.75, 1.45, 3.4, 12, d, CREAM);
      still.cone(0, -0.02, 0, 3.1, 0.14, 3.1, YELLOW, { n: 14 });
      // Sapatões, calça larga, camisa de bolas e gola
      for (const k of [-1, 1]) { ball(body, k * 0.24, 0.06, 0.18, 0.3, 0.22, 0.66, RED); cone(body, k * 0.2, 0.18, 0, 0.34, 0.6, 0.36, d, { tw: 0.4, td: 0.42 }); }
      ball(body, 0, 0.62, 0, 0.92, 0.95, 0.74, c);
      for (const [x, y] of [[0, 0.88], [0, 1.1], [0, 1.32]]) ball(body, x, y - 0.05, 0.36 - Math.abs(y - 1.1) * 0.22, 0.13, 0.13, 0.1, YELLOW);
      for (const [x, y] of [[-0.26, 0.92], [0.27, 1.02], [-0.24, 1.22]]) ball(body, x, y, 0.27, 0.15, 0.15, 0.1, CREAM);
      cone(body, 0, 1.44, 0, 0.5, 0.1, 0.44, CREAM, { tw: 0.92, td: 0.8, n: 12 }); cone(body, 0, 1.54, 0, 0.88, 0.07, 0.76, e, { tw: 0.4, td: 0.36, n: 12 });
      // Cabeça: rosto claro, nariz vermelho e sorriso
      ball(body, 0, 1.53, 0, 0.62, 0.68, 0.6, skin);
      for (const k of [-1, 1]) {
        for (const [x, y, w] of [[0.33, 1.82, 0.32], [0.4, 1.68, 0.28], [0.25, 1.98, 0.28]]) ball(body, k * x, y, -0.06, w, w, w, hair);
        ball(body, k * 0.13, 1.89, 0.24, 0.17, 0.24, 0.08, 0xffffff); ball(body, k * 0.13, 1.92, 0.275, 0.08, 0.13, 0.05, 0x1c1a2a);
        ball(body, k * 0.2, 1.73, 0.225, 0.12, 0.1, 0.06, 0xff9aa8);
      }
      ball(body, 0, 1.6, 0.18, 0.4, 0.16, 0.16, 0xffffff); ball(body, 0, 1.63, 0.225, 0.3, 0.09, 0.12, RED); ball(body, 0, 1.75, 0.25, 0.17, 0.17, 0.16, 0xff2a3a, false);
      cone(body, 0, 2.13, 0, 0.44, 0.05, 0.44, d, { n: 10 }); cone(body, 0, 2.17, 0, 0.34, 0.42, 0.34, e, { tw: 0.04, td: 0.04, tx: 0.05 }); ball(body, 0.05, 2.54, 0, 0.13, 0.13, 0.13, CREAM);
      const both = rnd() < 0.45, wave = rnd() < 0.5 ? -1 : 1;
      for (const k of [-1, 1]) {
        const g = both || k === wave ? new Geo(this.tone).place(at[0], base, at[2], fx, fz) : body;
        if (g === body) {
          // Mão que segura três balões
          cone(g, k * 0.4, 1.32, 0, 0.24, 0.12, 0.24, c, { tw: 0.2 }); cone(g, k * 0.62, 0.96, 0.22, 0.2, 0.45, 0.22, c, { tx: -k * 0.22, tz: -0.2, tw: 0.24 }); ball(g, k * 0.62, 0.84, 0.24, 0.22, 0.2, 0.22, 0xffffff);
          for (let b = 0; b < 3; b++) { const X = k * (0.72 + b * 0.24), Y = 2.1 + (b % 2) * 0.36, col = PARTY[(n + b * 2 + 1) % 6]; cone(g, k * 0.62, 0.95, 0.24, 0.012, Y - 0.9, 0.012, CREAM, { tx: X - k * 0.62, tz: -0.2, n: 3 }); g.blob(X * K, Y * K, 0, 0.42 * K, 0.5 * K, 0.42 * K, col, { n: 9, rings: 5, top: mix(col, 0xffffff, 0.4) }); }
          continue;
        }
        cone(g, k * 0.36, 1.3, 0, 0.26, 0.62, 0.26, c, { tw: 0.22, td: 0.22, tx: k * 0.36 }); cone(g, k * 0.72, 1.9, 0, 0.3, 0.08, 0.3, CREAM, { n: 9 });
        ball(g, k * 0.74, 1.95, 0, 0.28, 0.28, 0.16, 0xffffff);
        for (const [x, y, h] of [[-0.13, 2.14, 0.17], [-0.04, 2.18, 0.2], [0.05, 2.18, 0.2], [0.14, 2.12, 0.17]]) cone(g, k * 0.74 + x, y - 0.03, 0, 0.075, h, 0.08, 0xffffff, { tx: x * 0.4, n: 5 });
        this.rides.add(group, g, { kind: 'swing', pivot: g.spot([k * 0.36 * K, 1.35 * K, 0]), right, phase: phase + (both ? 0 : k), speed: 6.2, amp: 0.42 }, 2);
      }
      this.rides.add(group, still, { kind: 'swing', pivot: at, right, speed: 0, amp: 0 });
      this.rides.add(group, body, { kind: 'swing', pivot: [at[0], base, at[2]], right, phase, speed: 3.1, amp: 0.05 }, 1);
    }
  }

  /** Lugar plano no mapa: x, z e altura do terreno. */
  private spot(x: number, z: number): P { return [x, this.terrain.at(x, z), z]; }

  private buildRides(): void {
    this.wheel(384, -424, -1, 0.03, 25, 0.13, PINK);
    this.wheel(62, -292, 0.35, -1, 22, -0.12, BLUE);
    this.wheel(-335, 118, 0.9, 0.5, 22, 0.12, YELLOW);
    for (const [s, off] of [[330, -34], [905, -33], [1240, 36], [2070, 33], [2530, 34], [2850, 33]]) this.carousel(s, off);
    for (const [x, z, c] of [[-120, -170, PURPLE], [205, 262, RED], [-130, 130, GREEN]]) this.tower(x, z, c);
    this.bigTop(-78, 424, 16);
    this.bigTop(-330, -160, 14);
    this.castle(292, 512);
  }

  /** Roda-gigante, de frente para (fx, fz). */
  private wheel(x: number, z: number, fx: number, fz: number, R: number, speed: number, color: number): void {
    const at = this.spot(x, z), hub: P = [x, at[1] + R + 4, z], l = Math.hypot(fx, fz), right: [number, number] = [-fz / l, fx / l], group = `w${x}`, n = 14;
    const base = new Geo(this.tone).place(x, at[1], z, fx, fz), ring = new Geo(this.tone).place(...hub, fx, fz);
    for (const d of [-2.6, 2.6]) for (const q of [-1, 1]) beam(base, base.spot([q * R * 0.5, -2, d * 1.6]), base.spot([0, R + 4, d]), 0.9, CREAM);
    base.box(0, -2, 0, R * 1.3, 3, 9, PURPLE, { top: STEEL }).box(0, 1, 0, 9, 0.8, 6, CREAM);
    const rim = (i: number, r: number, d: number): P => { const a = (i / 28) * 6.2832; return ring.spot([Math.cos(a) * r, Math.sin(a) * r, d]); };
    for (const d of [-1.5, 1.5]) {
      for (let i = 0; i < 28; i++) {
        beam(ring, rim(i, R, d), rim(i + 1, R, d), 0.42, i & 1 ? color : CREAM, false);
        beam(ring, rim(i, R * 0.62, d), rim(i + 1, R * 0.62, d), 0.24, mix(color, DARK, 0.25), false);
        if (i % 2 === 0) beam(ring, rim(i, 1, d), rim(i, R, d), 0.2, mix(i % 4 ? color : CREAM, DARK, 0.3), false);
      }
    }
    for (let i = 0; i < 28; i++) ring.blob(Math.cos((i / 28) * 6.2832) * R, Math.sin((i / 28) * 6.2832) * R - 0.45, 1.9, 0.9, 0.9, 0.5, PARTY[i % 6], { n: 6, rings: 3, lit: false });
    ring.blob(0, -1.7, 0, 3.4, 3.4, 5, YELLOW, { n: 12, rings: 6, lit: false });
    this.rides.add(group, base, { kind: 'lift', pivot: at, speed: 0, amp: 0 });
    this.rides.add(group, ring, { kind: 'spin', pivot: hub, right, speed });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832, u = Math.cos(a) * R, v = Math.sin(a) * R, g = new Geo().place(...hub, fx, fz), c = PARTY[i % 6];
      g.cone(u, v - 2.7, 0, 1.7, 1.1, 1.7, c, { tw: 2.3, td: 2.3, n: 9 }).cone(u, v - 0.6, 0, 2.6, 0.9, 2.6, c, { tw: 0.2, td: 0.2, n: 9 }).cone(u, v - 1.7, 0, 1.7, 1.1, 1.7, 0xffe2a0, { n: 8, lit: false });
      this.rides.add(group, g, { kind: 'hang', pivot: hub, right, speed, rim: [u, v] });
    }
    this.halo(hub, color);
  }

  /** Clarão suave de um brinquedo grande. */
  private halo(p: P, color: number): void { this.bulbs.add(p, mix(color, 0x000000, 0.35), 0, 14); }

  private carousel(s: number, off: number): void {
    const p = this.point(s, off), at: P = [p[0], Math.max(this.terrain.at(p[0], p[2]), p[1]) + 0.2, p[2]], group = `m${s}`, spin = 0.55, R = 6;
    const make = () => new Geo(this.tone).place(...at);
    const base = make(), top = make();
    base.cone(0, -3, 0, R * 2.2, 3.4, R * 2.2, RED, { n: 20, top: CREAM });
    top.cone(0, 0.4, 0, 2.6, 5, 2.6, YELLOW, { n: 10, foot: PINK });
    this.stripes(top, 0, 5.2, 0, R + 0.7, 0, 3.2, 16, RED, CREAM);
    this.stripes(top, 0, 4.3, 0, R + 0.7, R + 0.7, 0.9, 16, YELLOW, PINK, false);
    top.blob(0, 8.1, 0, 0.9, 0.9, 0.9, YELLOW, { lit: false });
    this.rides.add(group, base, { kind: 'lift', pivot: at, speed: 0, amp: 0 });
    this.rides.add(group, top, { kind: 'turn', pivot: at, speed: spin });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.2832, g = make(), c = [CREAM, 0xe8c090, 0xd0d8ff, 0xffc4dc][i % 4], x = Math.cos(a) * (R - 1.2), z = Math.sin(a) * (R - 1.2), o = g.spot([x, 0, z]);
      // Cavalinho na direção do giro: a frente é a tangente
      const f = g.spot([x - Math.sin(a), 0, z + Math.cos(a)]);
      g.place(...o, f[0] - o[0], f[2] - o[2]);
      g.cone(0, 0.4, 0, 0.12, 4.6, 0.12, YELLOW, { n: 5, lit: false });
      g.blob(0, 1.35, 0, 0.75, 0.85, 1.9, c, { n: 8 }).cone(0, 1.75, 0.65, 0.5, 1, 0.55, c, { tw: 0.32, td: 0.4, tz: 0.4 }).blob(0, 2.5, 1.3, 0.4, 0.45, 0.95, c, { n: 7 });
      g.cone(0, 1.95, 0.4, 0.16, 0.95, 0.3, PARTY[i % 6], { tz: 0.4, n: 5 }).blob(0, 1.95, -0.15, 0.82, 0.35, 0.75, PARTY[(i + 1) % 6], { n: 7, rings: 3 }).cone(0, 0.9, -1.1, 0.2, 0.9, 0.2, PARTY[i % 6], { tz: 0.25, n: 5 });
      for (const [lx, lz, k] of [[-0.24, 0.6, 0.5], [0.24, 0.6, 0.2], [-0.24, -0.6, -0.2], [0.24, -0.6, -0.5]]) g.cone(lx, 0.7, lz + k, 0.14, 0.95, 0.16, c, { tw: 0.24, td: 0.28, tz: -k, n: 5 });
      this.rides.add(group, g, { kind: 'turn', pivot: at, speed: spin, amp: 0.35, rim: [i * 2.1, 0] }, 1);
    }
    for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.2832; this.bulbs.add([at[0] + Math.cos(a) * (R + 0.9), at[1] + 4.2, at[2] + Math.sin(a) * (R + 0.9)], k & 1 ? YELLOW : CREAM, k, 0.6); }
  }

  /** Torre com um anel de cadeiras que sobe devagar e desce. */
  private tower(x: number, z: number, color: number): void {
    const at = this.spot(x, z), H = 40, g = new Geo(this.tone).place(...at), ring = new Geo().place(...at);
    for (const a of [-1.3, 1.3]) for (const b of [-1.3, 1.3]) g.box(a, -2, b, 0.4, H + 2, 0.4, color, { lit: false });
    for (let k = 0; k < 13; k++) for (const q of [-1.3, 1.3]) { beam(g, g.spot([-1.3, k * 3, q]), g.spot([1.3, k * 3 + 3, q]), 0.2, CREAM); beam(g, g.spot([q, k * 3, -1.3]), g.spot([q, k * 3 + 3, 1.3]), 0.2, CREAM); }
    g.cone(0, -2, 0, 11, 3, 11, color, { n: 16, top: CREAM }).cone(0, H, 0, 4.6, 3.4, 4.6, YELLOW, { tw: 0.2, td: 0.2, n: 10, lit: false });
    this.stripes(ring, 0, 3, 0, 3.2, 3.2, 1.6, 12, RED, YELLOW, false);
    for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.2832; ring.blob(Math.cos(a) * 3.6, 2, Math.sin(a) * 3.6, 1, 1.4, 1, PARTY[k % 6], { n: 6, rings: 4 }); }
    this.rides.add(`t${x}`, g, { kind: 'lift', pivot: at, speed: 0, amp: 0 });
    this.rides.add(`t${x}`, ring, { kind: 'lift', pivot: at, speed: 0.7, phase: x, amp: H - 8 }, H);
    for (let k = 0; k < 13; k++) for (const q of [-1, 1]) this.bulbs.add([at[0] + q * 1.6, at[1] + 2 + k * 3, at[2] + q * 1.6], PARTY[k % 6], k * 1.6, 1);
  }

  /** Lona de circo listrada. */
  private bigTop(x: number, z: number, R: number): void {
    const at = this.spot(x, z), g = new Geo(this.tone);
    // A entrada olha para a pista mais próxima
    const t = this.track;
    let k = 0;
    for (let i = 0; i < t.n; i++) if (Math.hypot(t.px[i] - x, t.pz[i] - z) < Math.hypot(t.px[k] - x, t.pz[k] - z)) k = i;
    g.place(...at, t.px[k] - x, t.pz[k] - z);
    this.stripes(g, 0, -3, 0, R, R, 9, 24, RED, CREAM);
    this.stripes(g, 0, 6, 0, R + 1, R * 0.42, 5.5, 24, RED, CREAM);
    this.stripes(g, 0, 11.5, 0, R * 0.42, 0, 5.5, 24, RED, CREAM);
    this.stripes(g, 0, 5.2, 0, R + 1.05, R + 1.05, 0.9, 24, YELLOW, BLUE, false);
    g.box(0, -2, R - 0.2, 5, 6.5, 1, 0xffd98a, { lit: false }).box(0, -2, R, 6.2, 7.4, 0.8, YELLOW);
    g.box(0, -2, R + 0.5, 4.2, 6, 0.2, 0x5a1a3a, { lit: false });
    this.board(g, [0, 6.6, R + 1.3], 9, 1.3, 7);
    g.cone(0, 16.8, 0, 0.25, 4, 0.25, CREAM, { n: 6 }).leaf([0, 20.6, 0], [0, 19, 0], [3, 19.8, 0], YELLOW);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832, p = g.spot([Math.cos(a) * (R + 1), 6, Math.sin(a) * (R + 1)]), q = g.spot([0, 17, 0]); for (let u = 0; u < 7; u++) this.bulbs.add([p[0] + ((q[0] - p[0]) * u) / 7, p[1] + 0.3 + (u < 5 ? u * 1.25 : 5.5 + (u - 4.4) * 1.9), p[2] + ((q[2] - p[2]) * u) / 7], u & 1 ? YELLOW : CREAM, u + i * 0.5, 0.9); }
    this.span(this.add(g, this.thin, 2), 0, 0);
  }

  /** Castelo iluminado no fim da reta. */
  private castle(x: number, z: number): void {
    const at = this.spot(x, z), g = new Geo(this.tone).place(at[0], at[1], at[2], 0, -1), wall = 0xf0c8ec, shade = 0xc89ae0;
    const spire = (X: number, Z: number, r: number, h: number, c: number) => {
      g.cone(X, -3, Z, r * 2, h + 3, r * 2, wall, { n: 12, foot: 0x8a5ac0, lit: false }).cone(X, h, Z, r * 2.5, 0.9, r * 2.5, CREAM, { n: 12, lit: false }).cone(X, h + 0.9, Z, r * 2.4, r * 3.6, r * 2.4, c, { tw: 0, td: 0, n: 12, lit: false, foot: mix(c, 0x000000, 0.35) });
      for (let y = 4; y < h - 1; y += 4.2) for (const q of [-0.35, 0.35]) g.box(X + q * r, y, Z + r * 0.93, r * 0.28, 1.6, 0.3, 0xffe08a, { lit: false });
      this.bulbs.add(g.spot([X, h + 1 + r * 3.6, Z]), YELLOW, X, 1.6);
    };
    g.box(0, -3, 0, 34, 13, 12, shade, { lit: false, top: wall }).box(0, -3, 1, 14, 21, 12, wall, { lit: false });
    for (let k = 0; k < 12; k++) g.box(-16 + k * 2.9, 10, 5.4, 1.5, 1.3, 1, wall, { lit: false });
    spire(-17, 3, 2.6, 17, BLUE); spire(17, 3, 2.6, 17, BLUE); spire(-8, 4, 2.2, 24, PINK); spire(8, 4, 2.2, 24, PINK); spire(0, -1, 3.4, 33, PURPLE);
    g.cone(0, -3, 7.4, 7, 9.5, 1.2, 0x5a2a7a, { n: 12, sq: 3, lit: false });
    this.span(this.add(g, this.solid, 2), 0, 0);
    this.halo([x, at[1] + 18, z - 10], PURPLE);
  }

  /** Trilhos sobre a reta, colunas só fora da pista e um trenzinho que não para. */
  private buildCoaster(): void {
    const g = new Geo(this.tone), pts = COASTER.map(([s, off, h]) => { const p = this.point(s, off); return new Vector3(p[0], this.point(s, 0)[1] + h, p[2]); });
    this.rail = new CatmullRomCurve3(pts, true, 'centripetal');
    this.rail.arcLengthDivisions = 600;
    this.railLength = this.rail.getLength();
    const n = Math.round(this.railLength / 3), at = Array.from({ length: n + 1 }, (_, i) => { const p = this.rail.getPointAt((i % n) / n), d = this.rail.getTangentAt((i % n) / n), l = Math.hypot(d.x, d.z) || 1; return { p, r: [-d.z / l, d.x / l] }; });
    const rail = (i: number, k: number, up = 0): P => { const { p, r } = at[i]; return [p.x + r[0] * k, p.y + up, p.z + r[1] * k]; };
    for (let i = 0; i < n; i++) {
      for (const k of [-0.75, 0.75]) beam(g, rail(i, k), rail(i + 1, k), 0.2, i % 4 < 2 ? 0xffe06b : 0xffb83a, false);
      beam(g, rail(i, 0, -0.75), rail(i + 1, 0, -0.75), 0.42, 0xd8365a, false);
      beam(g, rail(i, -0.75), rail(i, 0.75), 0.14, CREAM); beam(g, rail(i, -0.75), rail(i, 0, -0.75), 0.12, CREAM); beam(g, rail(i, 0.75), rail(i, 0, -0.75), 0.12, CREAM);
      if (i & 1) this.bulbs.add(rail(i, 0.95, 0.1), PARTY[(i >> 1) % 6], i * 0.5, 0.7);
      const q = rail(i, 0, -0.9);
      if (i % 4 === 0 && this.nearest(q[0], q[2]) > 16) {
        const y = this.terrain.at(q[0], q[2]) - 1;
        for (const k of [-1, 1]) beam(g, [q[0] + at[i].r[0] * k * (0.5 + (q[1] - y) * 0.13), y, q[2] + at[i].r[1] * k * (0.5 + (q[1] - y) * 0.13)], q, 0.36, CREAM);
      }
    }
    this.span(this.add(g, this.solid, 2), 3080, 3240);
    // A frente do carrinho é +z do objeto
    for (let i = 0; i < 4; i++) {
      const q = new Geo().place(0, 0, 0, 0, 1), c = PARTY[i];
      q.cone(0, 0.15, 0, 1.7, 0.95, 2.7, c, { sq: 4, n: 14, tw: 1.9, td: 2.9, foot: mix(c, 0x000000, 0.4) }).box(0, 0.95, -0.9, 1.5, 0.75, 0.3, mix(c, 0x000000, 0.3));
      if (!i) q.blob(0, 0.2, 1.3, 1.6, 0.9, 1.4, YELLOW, { n: 9 });
      for (const k of [-0.4, 0.4]) { q.cone(k, 0.95, 0, 0.5, 0.5, 0.36, PARTY[(i + 3) % 6], { n: 6 }).blob(k, 1.4, 0, 0.4, 0.45, 0.4, 0xe0ae84, { n: 7, top: 0x3a2418 }); for (const h of [-0.2, 0.2]) q.cone(k + h, 1.3, 0, 0.11, 0.75, 0.11, 0xe0ae84, { tx: h * 0.5, n: 4 }); }
      const m = new Mesh(q.build(), new MeshBasicMaterial({ vertexColors: true }));
      m.renderOrder = 2;
      this.scene.add(m);
      this.train.push({ mesh: m, gap: i * 3.3 });
    }
  }

  /** Balões da pista: um desenho só. No vértice, o vermelho é a luz sobre a cor do balão, e o verde é o brilho branco. */
  private buildAir(): void {
    const g = new Geo().place(0, 0, 0), up = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255), tint = (k: number, shine = 0) => (up(k) << 16) | (up(shine) << 8);
    const n = 16, rings = 12, R = 1.25, inside: P = [0, 1.95, 0], sun: P = [-0.35, 0.8, -0.48], flat: [P, P, P, P] = [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]];
    const at = (k: number, i: number): { p: P; c: number } => {
      const v = (k / rings) * Math.PI, a = (i / n) * 6.2832, y = -Math.cos(v), r = Math.sin(v) * (1 + 0.1 * y) * R, d: P = [Math.cos(a) * Math.sin(v), y, Math.sin(a) * Math.sin(v)];
      const l = d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2];
      return { p: [Math.cos(a) * r, 1.95 + y * 1.45, Math.sin(a) * r], c: tint(0.72 + 0.28 * l, Math.max(0, l) ** 16 * 0.85) };
    };
    for (let k = 0; k < rings; k++) for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [at(k, i), at(k, i + 1), at(k + 1, i + 1), at(k + 1, i)];
      g.softQuad([a.p, b.p, c.p, d.p], flat, [a.c, b.c, c.c, d.c], inside, false);
    }
    g.cone(0, 0.32, 0, 0.34, 0.22, 0.34, tint(0.55), { tw: 0.1, td: 0.1, lit: false, n: 8 }).cone(0, 0.06, 0, 0.05, 0.3, 0.05, tint(0.1, 0.8), { lit: false, n: 4 });
    // Peso e sombra no chão
    g.cone(0, 0, 0, 0.6, 0.12, 0.6, tint(0.4), { lit: false, n: 10 }).cone(0, 0.015, 0, 2.3, 0.01, 2.3, tint(0.12, 0.08), { lit: false, n: 16 });
    const mat = new MeshBasicMaterial({ vertexColors: true });
    mat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor.rgb = instanceColor.rgb * color.r + color.g;'); };
    const list = this.track.def.balloons!;
    this.air = new InstancedMesh(g.build(), mat, list.length);
    list.forEach((_, i) => { this.air.setColorAt(i, new Color(PARTY[i % PARTY.length])); this.before.push(-Infinity); });
    this.air.frustumCulled = false;
    this.air.renderOrder = 1;
    this.scene.add(this.air);
  }
}

const spare = new Vector3(), size = new Vector3(), place = new Matrix4(), turn = new Quaternion(), lean = new Euler();
