// Cenário: floresta fechada em noite sem lua. Só estrelas, faróis e poucas tochas; fantasmas e um túnel pelo morro.
import { DoubleSide, Group, Mesh, MeshBasicMaterial, Scene } from 'three';
import { onSky, stars } from './city.ts';
import { Geo, gridNormals, mix } from './geo.ts';
import { IRON, Night } from './night.ts';
import { ghostAt, newSample, PIT, Track } from './track.ts';
import { leafyTree, pineTree, rng, type P } from './world.ts';

const DARK = 0x070b16, FOG_END = 230;
const STARLIGHT: P = [0.17, 0.2, 0.31];
const TORCH: P = [1.2, 0.8, 0.4], PUMPKIN: P = [1, 0.45, 0.1], OIL: P = [1.15, 0.85, 0.5];
const BARK = [0x6b5544, 0x5c4a3e, 0x74604c], LEAVES = [0x2f6b45, 0x3a7a4a, 0x2a5f4c, 0x4a7a3f];
const ROCK = [0x7d7a80, 0x6d6a72, 0x8a868a], ORANGE = 0xff8a1f;

export class Forest extends Night {
  protected override readonly asphalt: [number, number] = [0x5c5f66, 0x666970];
  protected override readonly block = 120;
  override readonly hiss = 0.015;
  private readonly ghosts: Group[] = [];

  constructor(scene: Scene, track: Track) {
    super(scene, track, DARK, STARLIGHT, 45, FOG_END);
    this.placeLamps();
    this.buildSky();
    const rnd = rng(11);
    this.buildHills(() => mix(0x46603a, 0x3a4a34, rnd()), 15);
    this.buildRoad();
    this.buildTunnel();
    this.buildScenery();
    this.buildStart();
    this.buildGlow();
    this.buildGhosts();
  }

  protected sides(idx: number, band: number): [number, number] {
    const inside = this.inTunnel(idx * this.track.ds);
    const c = mix(inside ? 0x6d6a70 : 0x4c6238, 0x5c5238, ((idx * 7) % 10) / 10);
    return [c, band ? c : mix(c, 0x000000, 0.1)];
  }

  override update(dist: number, time: number, x: number, race: number): void {
    this.hideFar(FOG_END);
    this.aim(dist, x);
    const t = this.track, here = t.wrap(dist), eye = this.sky.position;
    t.def.ghosts!.forEach((g, i) => {
      const m = this.ghosts[i], away = Math.min(t.wrap(g.s - here), t.wrap(here - g.s));
      if (!(m.visible = away < 170)) return;
      const { x: off, dir } = ghostAt(g, race);
      const [px, py, pz] = this.point(g.s, off);
      m.position.set(px, py + 0.55 + 0.3 * Math.sin(time * 2.3 + i * 2), pz);
      // De frente para a pessoa, inclinado para onde vai
      m.rotation.set(0, Math.atan2(eye.x - px, eye.z - pz) + 0.45 * this.sideOf(g.s, dir), Math.sin(time * 1.7 + i) * 0.08);
      m.scale.y = 1 + 0.05 * Math.sin(time * 5 + i);
      // Some ao entrar no mato
      ((m.children[0] as Mesh).material as MeshBasicMaterial).opacity = 0.86 * Math.min(1, Math.max(0, (14 - Math.abs(off)) / 2.4)) * Math.min(1, (170 - away) / 40);
      m.children[1].visible = Math.abs(off) < 12.8;
    });
  }

  /** Para que lado da tela da pessoa o fantasma anda. */
  private sideOf(s: number, dir: number): number {
    const gap = this.track.wrap(s - this.playerAt);
    return gap < this.track.length / 2 ? dir : -dir;
  }

  private inTunnel(s: number, margin = 0): boolean {
    const [a, b] = this.track.def.tunnel!;
    return s > a - margin && s < b + margin;
  }

  private placeLamps(): void {
    const add = (s: number, off: number, up: number, color: P, radius: number) => this.lamps.push({ p: this.point(this.track.wrap(s), off, up), color, radius });
    const [a, b] = this.track.def.tunnel!, L = this.track.length;
    for (let s = -40; s < 300; s += 34) { add(s, -13.4, 4.4, TORCH, 14); if (s < PIT.start - 20 || s > PIT.end) add(s + 17, 13.4, 4.4, TORCH, 14); else add(s + 17, 14.8, 4.4, TORCH, 14); }
    for (let s = a + 12, i = 0; s < b - 5; s += 22, i++) add(s, i % 2 ? 6 : -6, 8.2, OIL, 13);
    for (const s of [a - 1, b + 1]) for (const q of [-1, 1]) add(s, q * 13.6, 4.4, TORCH, 11);
    // Abóboras acesas nas curvas e na entrada dos fantasmas
    for (let s = 340, i = 0; s < L - 60; s += 95, i++) if (!this.inTunnel(s, 30)) add(s, (i % 2 ? 1 : -1) * 13.6, 0.9, PUMPKIN, 6);
  }

  private buildSky(): void {
    const g = this.skyDome([[-0.2, DARK], [0.02, DARK], [0.2, 0x080d1e], [0.6, 0x060a1a], [1.57, 0x040714]]);
    const rnd = rng(9), inside: P = [0, 0, 0];
    // Copas das árvores contra as estrelas
    for (let az = 0; az < 6.28; az += 0.035 + rnd() * 0.03) {
      const h = 0.07 + rnd() * 0.09;
      g.tri(onSky(az - 0.05, -0.1, 584), onSky(az + 0.05, -0.1, 584), onSky(az, h, 584), rnd() < 0.5 ? 0x03060c : 0x050910, inside, false);
    }
    this.addSky(g);
    stars(this.sky, rnd, 2600, 1.7, 0.4, undefined, 592);
    stars(this.sky, rnd, 420, 2.8, 0.75, undefined, 592);
  }

  /** Morro oco: revestimento de pedra por dentro, encosta por fora e dois portais. */
  private buildTunnel(): void {
    const t = this.track, [a, b] = t.def.tunnel!, n = Math.round((b - a) / 7), ds = (b - a) / n, rnd = rng(19);
    const arch: [number, number][] = [[-14.5, -1.5], [-14.4, 5], [-11.5, 8.6], [-5, 10.6], [5, 10.6], [11.5, 8.6], [14.4, 5], [14.5, -1.5]];
    const slope: [number, number][] = [[-82, -0.5], [-58, 0.3], [-38, 0.62], [-20, 0.86], [-7, 1], [7, 1], [20, 0.86], [38, 0.62], [58, 0.3], [82, -0.5]];
    const inner: P[][] = [], outer: P[][] = [];
    for (let i = 0; i <= n; i++) {
      const s = a + i * ds, u = i / n, top = 17 + 30 * Math.sin(Math.PI * u) ** 0.8, edge = i === 0 || i === n;
      inner.push(arch.map(([x, y]) => this.point(s, x + (edge ? 0 : (rnd() - 0.5) * 0.7), y + (edge ? 0 : rnd() * 0.5))));
      outer.push(slope.map(([x, k]) => this.point(s, 0, 0).map((v, q) => q === 1 ? v + k * top + (edge ? 0 : (rnd() - 0.5) * 3) : this.point(s, x)[q]) as P));
    }
    const inN = gridNormals(inner), outN = gridNormals(outer);
    const stone = inner.map((r, i) => r.map((_, q) => mix(ROCK[(i + q) % 3], 0x4a4850, rnd() * 0.6))), grass = outer.map((r) => r.map((_, q) => mix(q === 4 || q === 5 ? 0x5e6652 : 0x3f5a38, 0x5a5a52, rnd() * 0.6)));
    let g = new Geo(this.tone), h = new Geo(this.tone);
    for (let i = 0; i < n; i++) {
      const c = this.point(a + i * ds, 0, 4), far = (_: number, q: number): P => { const p = inner[i][q]; return [2 * p[0] - c[0], 2 * p[1] - c[1], 2 * p[2] - c[2]]; };
      g.sheet(inner, inN, (r, q) => stone[r][q], far, i, i + 1, 0.3);
      h.sheet(outer, outN, (r, q) => grass[r][q], () => c, i, i + 1, 0.1);
      if ((i + 1) % 12 === 0 || i === n - 1) {
        const from = a + Math.floor(i / 12) * 12 * ds;
        this.span(this.add(g, this.thin, 3), from, a + (i + 1) * ds);
        this.span(this.add(h, this.thin, 3), from, a + (i + 1) * ds);
        g = new Geo(this.tone); h = new Geo(this.tone);
      }
    }
    // Portais: rocha em volta da boca e um arco de blocos
    for (const [i, s, out] of [[0, a, -1], [n, b, 1]]) {
      const I = inner[i], O = outer[i], f = new Geo(this.tone), back = this.point(s - out * 30, 0, 5);
      for (let q = 0; q + 1 < I.length; q++) f.quad(I[q], I[q + 1], O[q + 2], O[q + 1], mix(ROCK[q % 3], 0x4c5a44, rnd() * 0.5), back);
      f.tri(O[0], O[1], I[0], ROCK[1], back); f.tri(O[9], O[8], I[7], ROCK[1], back);
      t.at(s, sample);
      for (let q = 0; q + 1 < arch.length; q++) for (let k = 0; k < 2; k++) {
        const m = (p: P, r: P, u: number): P => [p[0] + (r[0] - p[0]) * u, p[1] + (r[1] - p[1]) * u, p[2] + (r[2] - p[2]) * u];
        const c = m(I[q], I[q + 1], k / 2 + 0.25);
        f.place(c[0] + sample.tx * out * 0.5, c[1] - 0.9, c[2] + sample.tz * out * 0.5, sample.tx, sample.tz).box(0, -0.5, 0, 3.4, 3.3, 1.3, mix(ROCK[(q + k) % 3], 0xffffff, 0.15), { tw: 3 });
      }
      this.span(this.add(f, this.thin, 3), s, s);
    }
  }

  private buildScenery(): void {
    const t = this.track, rnd = rng(42), L = t.length, [ta, tb] = t.def.tunnel!;
    const put = (s: number, off: number, make: (g: Geo) => void, clear = 17) => { if (!this.inTunnel(t.wrap(s), 3)) this.put(s, off, make, clear); };
    const pine = (g: Geo) => {
      const h = 13 + rnd() * 8, w = 5 + rnd() * 2, green = LEAVES[Math.floor(rnd() * 4)];
      pineTree(g, h, w, green, BARK[Math.floor(rnd() * 3)], 1, 0.9);
    };
    /** Árvore seca, com galhos tortos que avançam sobre a pista. */
    const dead = (g: Geo) => {
      const h = 7 + rnd() * 4, c = BARK[Math.floor(rnd() * 3)], lean = (rnd() - 0.5) * 1.6;
      const n = 6;
      g.cone(0, -1, 0, 1.4, 2, 1.3, c, { tw: 1, td: 0.95, tx: lean * 0.1, n }).cone(lean * 0.1, 1, 0, 1, h * 0.55 - 1, 0.95, c, { tw: 0.75, td: 0.75, tx: lean * 0.9, n });
      g.cone(lean, h * 0.55, 0, 0.75, h * 0.45, 0.75, c, { n, tw: 0.2, td: 0.2, tx: -lean * 1.6, tz: 1.4 });
      for (let k = 0; k < 4; k++) {
        const y = h * (0.42 + k * 0.13), q = k % 2 ? 1 : -1, r = 1.6 + rnd() * 1.6, z = 0.6 + rnd() * 2.6;
        g.cone(lean, y, 0, 0.42, 1.1, 0.42, c, { n: 5, tw: 0.2, td: 0.2, tx: q * r * 0.6, tz: z * 0.5 });
        g.cone(lean + q * r * 0.6, y + 1.05, z * 0.5, 0.22, 1.3, 0.22, c, { n: 5, tw: 0.05, td: 0.05, tx: q * r * 0.5, tz: z * 0.8 });
      }
    };
    const round = (g: Geo) => {
      const h = 9 + rnd() * 5, w = 6 + rnd() * 2, green = LEAVES[Math.floor(rnd() * 4)];
      leafyTree(g, h, w, green, BARK[0], 1);
    };
    const bush = (g: Geo) => { const w = 2 + rnd() * 1.6; g.blob(0, -0.7, 0, w * 1.15, 2, w * 1.15, LEAVES[3], { lump: 0.08 }); };
    const grave = (g: Geo) => {
      const c = 0x9a9aa6, lean = (rnd() - 0.5) * 0.3;
      if (rnd() < 0.4) g.box(0, -0.2, 0, 0.3, 2, 0.25, c, { tx: lean }).box(lean * 0.6, 1.05, 0, 1.1, 0.3, 0.25, c);
      else g.box(0, -0.2, 0, 1.1, 1.3, 0.3, c, { tx: lean }).box(lean, 1.1, 0, 1.1, 0.22, 0.3, c, { tw: 0.94 }).box(lean, 1.32, 0, 0.94, 0.18, 0.3, c, { tw: 0.5 });
      g.blob(0, -0.2, 0.9, 1.2, 0.45, 1.9, 0x4a3f32, { rings: 4 });
    };
    // Mata fechada: três fileiras de cada lado
    for (const side of [-1, 1]) for (const [near, deep, step] of [[17.6, 4, 7], [25, 7, 8.5], [36, 16, 10]]) for (let s = 0; s < L - 4; s += step) {
      const pit = side === t.pitSide && s > PIT.start - 34 && s < PIT.end + 24;
      if (pit && near < 30) continue;
      const r = rnd(), at = s + rnd() * step * 0.7, off = side * (near + rnd() * deep);
      put(at, off, near < 20 ? (r < 0.3 ? dead : r < 0.62 ? pine : r < 0.8 ? round : bush) : r < 0.6 ? pine : round, Math.abs(off) - 2);
    }
    // Cemitério junto ao trecho dos fantasmas
    const g0 = t.def.ghosts!;
    for (let s = g0[0].s - 40; s < g0[g0.length - 1].s + 20; s += 6) for (const side of [-1, 1]) if (rnd() < 0.7) put(s + rnd() * 3, side * (14.2 + rnd() * 2), grave, 0);
    // Placa de aviso com um fantasma
    for (const side of [-1, 1]) for (const back of [100, 50]) this.put(g0[0].s - back, side * 13.2, (g) => {
      g.box(0, 0, 0, 0.16, 1.5, 0.16, 0x666a7c).box(0, 1.3, 0, 2.2, 2.1, 0.14, ORANGE, { lit: false });
      g.box(0, 1.6, 0.1, 1.15, 0.9, 0.06, 0xffffff, { lit: false }).box(0, 2.5, 0.1, 1.15, 0.6, 0.06, 0xffffff, { tw: 0.5, lit: false });
      for (const q of [-0.24, 0.24]) g.box(q, 2.25, 0.16, 0.2, 0.3, 0.05, 0x1c1e26, { lit: false });
    });
    // Tochas, lampiões do túnel e abóboras
    const torch = (g: Geo) => {
      g.cone(0, -0.3, 0, 0.3, 4.1, 0.3, BARK[2], { tw: 0.24, td: 0.24, n: 6 }).cone(0, 3.7, 0, 0.45, 0.4, 0.45, IRON, { tw: 0.74, td: 0.74, n: 8 });
      g.cone(0, 4.05, 0, 0.34, 0.25, 0.34, 0xffd27a, { tw: 0.52, td: 0.52, lit: false, n: 7 }).cone(0, 4.3, 0, 0.52, 0.75, 0.52, 0xff9a3a, { tw: 0, td: 0, foot: 0xffd27a, lit: false, n: 7 });
    };
    for (let s = -40; s < 300; s += 34) { this.set(s, -13.4, torch); this.set(s + 17, s < PIT.start - 20 || s > PIT.end ? 13.4 : 14.8, torch); }
    for (const s of [ta - 1, tb + 1]) for (const q of [-1, 1]) this.set(s, q * 13.6, torch);
    for (let s = ta + 12, i = 0; s < tb - 5; s += 22, i++) this.set(s, i % 2 ? 6 : -6, (g) => { g.box(0, 8.4, 0, 0.07, 2.2, 0.07, IRON); this.lantern(g, 0, 8.2); });
    for (let s = 340, i = 0; s < L - 60; s += 95, i++) if (!this.inTunnel(s, 30)) this.set(s, (i % 2 ? 1 : -1) * 13.6, (g) => {
      g.blob(0, -0.15, 0, 1.4, 1.2, 1.28, ORANGE, { n: 12, rings: 6 }).cone(0, 0.95, 0, 0.2, 0.32, 0.2, 0x3a6a3a, { tw: 0.12, td: 0.12, tx: 0.06, n: 5 });
      for (const q of [-0.3, 0.3]) g.box(q, 0.5, 0.6, 0.26, 0.26, 0.1, 0xffe98a, { tw: 0.05, lit: false });
      g.box(0, 0.15, 0.6, 0.75, 0.18, 0.1, 0xffe98a, { lit: false });
    }, true);
    // Refletores baixos: só brilham quando os faróis batem
    for (let s = 6; s < L - 6; s += 13) for (const side of [-1, 1]) {
      if (side === t.pitSide && s > PIT.start - 14 && s < PIT.end + 14) continue;
      this.set(s, side * 13.1, (g) => g.box(0, 0, 0, 0.12, 0.8, 0.12, IRON).box(0, 0.75, 0, 0.34, 0.3, 0.14, side > 0 ? 0xffffff : 0xff5a3c));
    }
    this.cornerSigns();
    this.pitBoxes([0x8a7f92, 0x4a7a78]);
    this.flush();
    this.gantry(g0[0].s - 150, -13.2, 13.2, 8, 'BOSQUE DOS FANTASMAS', '#1b1230', '#d8c8ff', 13);
    this.gantry(ta - 60, -13.2, 13.2, 8, 'TÚNEL DO MORRO', '#22303a', '#ffffff', 13);
  }

  private buildGhosts(): void {
    const body = new Geo().place(0, 0, 0), eyes = new Geo().place(0, 0, 0);
    const ring = (r: number, y: number, wave = 0): P[] => Array.from({ length: 20 }, (_, i) => {
      const a = (i / 20) * 6.2832;
      return [Math.cos(a) * r, y + wave * (0.5 - 0.5 * Math.cos(a * 5)), Math.sin(a) * r * 0.75];
    });
    const rings = [ring(1.15, 0, 0.45), ring(0.95, 1), ring(0.85, 1.8), ring(0.72, 2.4), ring(0.42, 2.8)];
    const tint = [0xa8b8ee, 0xc4d0fa, 0xdce4ff, 0xf0f4ff, 0xffffff];
    for (let r = 0; r + 1 < rings.length; r++) for (let i = 0; i < 20; i++) {
      const j = (i + 1) % 20;
      // Pregas do lençol
      const c = (q: number, k: number) => mix(tint[k], 0x8fa4e8, 0.12 - 0.12 * Math.cos((q / 20) * 6.2832 * 5));
      body.fade(rings[r][i], rings[r][j], rings[r + 1][j], rings[r + 1][i], [c(i, r), c(j, r), c(j, r + 1), c(i, r + 1)], [0, 1.4, 0]);
    }
    for (let i = 0; i < 20; i++) body.tri(rings[4][i], rings[4][(i + 1) % 20], [0, 3, 0], 0xffffff, [0, 1.4, 0], false);
    // Peças locais: a frente do fantasma é +z do grupo
    body.place(0, 0, 0, 0, 1);
    eyes.place(0, 0, 0, 0, 1);
    for (const q of [-1, 1]) {
      body.cone(q * 0.95, 1.35, 0.25, 0.44, 0.4, 0.48, 0xe6ecff, { tx: q * 0.45, tz: 0.6, tw: 0.28, td: 0.28, lit: false });
      eyes.blob(q * 0.27, 1.98, 0.56, 0.28, 0.48, 0.14, 0x10131f, { n: 10, rings: 6, lit: false });
    }
    eyes.blob(0, 1.42, 0.62, 0.34, 0.46, 0.14, 0x10131f, { n: 10, rings: 6, lit: false });
    const skin = body.build(), face = eyes.build(), dark = new MeshBasicMaterial({ vertexColors: true });
    for (let i = 0; i < this.track.def.ghosts!.length; i++) {
      const g = new Group();
      const m = new Mesh(skin, new MeshBasicMaterial({ vertexColors: true, transparent: true, side: DoubleSide, fog: false }));
      m.renderOrder = 15;
      const f = new Mesh(face, dark);
      f.renderOrder = 16;
      g.add(m, f);
      this.scene.add(g);
      this.ghosts.push(g);
    }
  }
}

const sample = newSample();
