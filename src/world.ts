// Cenário, dividido em blocos para só desenhar o que aparece. World tem o que toda pista usa; Coast é o litoral.
import {
  CanvasTexture, DoubleSide, Fog, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Scene, type Object3D,
} from 'three';
import { Geo, mix, type Tone } from './geo.ts';
import { CURB, newSample, patchEdges, PIT, SHOULDER, shoulderDrop, SKIRT, Terrain, Track } from './track.ts';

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
    const g = new Geo(), R = 620, inside: P = [0, 0, 0], N = 16;
    const p = (e: number, i: number): P => {
      const a = (i / N) * Math.PI * 2;
      return [Math.cos(a) * Math.cos(e) * R, Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R];
    };
    // Cada anel leva a cor média das duas bordas: faixas suaves, no estilo retrô.
    for (let r = 0; r + 1 < rings.length; r++) {
      const [e0, c0] = rings[r], [e1, c1] = rings[r + 1], bands = 4;
      for (let b = 0; b < bands; b++) for (let i = 0; i < N; i++) {
        const a = e0 + ((e1 - e0) * b) / bands, z = e0 + ((e1 - e0) * (b + 1)) / bands;
        g.quad(p(a, i), p(a, i + 1), p(z, i + 1), p(z, i), mix(c0, c1, (b + 0.5) / bands), inside, false);
      }
    }
    return g;
  }

  protected addSky(g: Geo): MeshBasicMaterial {
    const mat = new MeshBasicMaterial({ vertexColors: true, fog: false, side: DoubleSide });
    this.add(g, mat, 10, this.sky);
    this.sky.children[0].frustumCulled = false;
    this.scene.add(this.sky);
    return mat;
  }

  /** Terreno em blocos, pintado triângulo a triângulo. */
  protected buildHills(paint: (a: P, b: P, c: P) => number, tile = 25): void {
    const t = this.terrain, C = Terrain.CELL;
    const at = (i: number, j: number): P => [Terrain.MIN_X + i * C, t.h[j * t.nx + i], Terrain.MIN_Z + j * C];
    for (let tj = 0; tj < t.nz - 1; tj += tile) for (let ti = 0; ti < t.nx - 1; ti += tile) {
      const g = new Geo(this.tone);
      for (let j = tj; j < Math.min(tj + tile, t.nz - 1); j++) for (let i = ti; i < Math.min(ti + tile, t.nx - 1); i++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1), below: P = [a[0], -900, a[2]];
        g.tri(a, b, c, paint(a, b, c), below);
        g.tri(b, d, c, paint(b, d, c), below);
      }
      this.span(this.add(g, this.solid, 4), 0, 0);
    }
  }

  /** Manchas sobre a pista: as mesmas bordas que a física usa. `mound` põe montinhos nas bordas. */
  protected buildPatches(from: number, to: number, mound: number | null, sign: (g: Geo) => void): void {
    const t = this.track, ds = t.length / Math.round(t.length / 4), rnd = rng(8), g = new Geo(this.tone);
    for (const p of t.def.patches ?? []) {
      const rows: number[] = [p.from + 0.05];
      for (let s = Math.ceil(p.from / ds) * ds; s < p.to; s += ds) if (s > p.from + 0.3) rows.push(s);
      rows.push(p.to - 0.05);
      for (let r = 0; r + 1 < rows.length; r++) {
        const s = rows[r], e = rows[r + 1], [a, b] = patchEdges(p, s)!, [A, B] = patchEdges(p, e)!, N = 4;
        for (let q = 0; q < N; q++) {
          const x = (k: number) => a + ((b - a) * k) / N, X = (k: number) => A + ((B - A) * k) / N;
          g.quad(this.point(s, x(q), 0.06), this.point(s, x(q + 1), 0.06), this.point(e, X(q + 1), 0.06), this.point(e, X(q), 0.06),
            mix(from, to, rnd() * 0.5), [0, -900, 0]);
        }
        // Montinhos nas bordas, para a mancha aparecer de longe
        if (mound !== null) for (const [x, side] of [[a, 1], [b, -1]]) {
          if (Math.abs(x) >= CURB || b - a < 2) continue;
          const [px, py, pz] = this.point(s, x + side * 0.4);
          g.place(px, py, pz, rnd() - 0.5, 1).box(0, 0, 0, 1 + rnd(), 0.16 + rnd() * 0.14, 1.6 + rnd() * 1.6, mound, { tw: 0.4, td: 0.8 });
        }
      }
      for (const side of [-1, 1]) this.put(p.from - 75, side * 13.2, sign);
    }
    this.add(g, this.solid, 1);
  }

  protected point(s: number, off: number, up = 0): P {
    const p = this.track.at(s, newSample()), h = Math.hypot(p.tx, p.tz);
    return [p.x - (p.tz / h) * off, p.y + this.drop(off) + up, p.z + (p.tx / h) * off];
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
      const curb = Math.abs(k) > 1 / 160 ? (i & 1 ? 0xe23d2e : 0xffffff) : 0xf4f4f0;
      const dash = i % 4 < 2 ? 0xf4f4f0 : asphalt;
      const inPit = s > PIT.start - 4 && s < PIT.end + 4;
      const box = s > PIT.box - 8 && s < PIT.box + 8;
      const pitGate = s < PIT.start + 26 || s > PIT.end - 26;
      const colors = [skirt, side, curb, asphalt, dash, asphalt, dash, asphalt, curb, side, skirt];
      if (this.rut !== null) {
        colors[2] = colors[8] = asphalt;
        colors[4] = colors[6] = this.rut;
      }
      if (inPit) {
        const right = t.pitSide > 0;
        colors[right ? 8 : 2] = pitGate ? (i & 1 ? 0xf2c230 : 0x3c3f4a) : 0xf2c230;
        colors[right ? 9 : 1] = box ? (i & 1 ? 0x2f8f5b : 0x38a86b) : 0x3c3f4a;
      }
      for (let c = 0; c < colors.length; c++) {
        if ((c === 0 || c === 10) && t.onBridge(s)) continue; // ponte não tem barranco
        g.quad(prev[c], prev[c + 1], next[c + 1], next[c], colors[c], [prev[c][0], -900, prev[c][2]], true,
          light && nextLight && [light[c], light[c + 1], nextLight[c + 1], nextLight[c]]);
      }
      this.edge?.(g, i, s, ds);
      prev = next; light = nextLight;
      if ((i + 1) % block === 0 || i === segs - 1) {
        this.span(this.add(g, this.solid, 1), Math.floor(i / block) * block * ds, s + ds);
        g = new Geo(this.tone);
      }
    }
  }

  protected nearest(x: number, z: number): number {
    let best = Infinity;
    for (let i = 0; i < this.track.n; i += 3) {
      best = Math.min(best, (this.track.px[i] - x) ** 2 + (this.track.pz[i] - z) ** 2);
    }
    return Math.sqrt(best);
  }

  private blocks: Geo[] = [];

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
    for (let i = 0; i < 4; i++) {
      const s = this.track.length - 8 - i * 9 + 2.6, x = i % 2 ? 3 : -3;
      g.quad(this.point(s, x - 1.3, 0.04), this.point(s, x + 1.3, 0.04), this.point(s + 0.3, x + 1.3, 0.04), this.point(s + 0.3, x - 1.3, 0.04),
        0xffffff, [0, -900, 0]);
    }
    this.add(g, this.solid, 2);
    this.gantry(4, -9.5, 9.5, 7.5, `WTA RACE  •  ${this.track.def.name.toUpperCase()}`, '#e8412f', '#ffffff');
    const p = this.track.pitSide;
    this.gantry(PIT.start + 8, 8.4 * p, 14.2 * p, 5.5, '⛽ BOX', '#f2c230', '#1c1e26');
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
    const inside: P = [0, 0, 0];
    // Sol e nuvens
    const disc = (az: number, e: number, r: number, color: number, sy = 1) => {
      const at = (k: number): P => {
        const t = (k / 10) * Math.PI * 2, A = az + (Math.cos(t) * r) / Math.cos(e), E = e + Math.sin(t) * r * sy, q = 600;
        return [Math.cos(A) * Math.cos(E) * q, Math.sin(E) * q, Math.sin(A) * Math.cos(E) * q];
      };
      for (let k = 1; k < 9; k++) g.tri(at(0), at(k), at(k + 1), color, inside, false);
    };
    disc(-0.55, 0.36, 0.055, 0xfff3b8);
    const rnd = rng(3);
    for (let i = 0; i < 11; i++) {
      const az = (i / 11) * 6.28 + rnd() * 0.3, e = 0.16 + rnd() * 0.22;
      disc(az, e, 0.1 + rnd() * 0.05, 0xffffff, 0.24);
      disc(az + 0.07, e + 0.02, 0.055, 0xffffff, 0.45);
    }
    this.addSky(g);

    const sea = new Mesh(new PlaneGeometry(2400, 2400), new MeshBasicMaterial({ color: SEA }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(900, 0, 0);
    sea.renderOrder = 6;
    this.scene.add(sea);
  }

  private buildTerrain(): void {
    const t = this.terrain, C = Terrain.CELL, tile = 15, rnd = rng(11);
    const at = (i: number, j: number): P => [Terrain.MIN_X + i * C, t.h[j * t.nx + i], Terrain.MIN_Z + j * C];
    const paint = (a: P, b: P, c: P) => {
      const y = (a[1] + b[1] + c[1]) / 3, x = (a[0] + b[0] + c[0]) / 3;
      let color = mix(GRASS, 0x2f7d3d, Math.min(1, Math.max(0, (y - 12) / 45)));
      if (x > 285) color = y < 0.4 ? 0xbfe6cf : y < 1.3 ? 0xe2c98c : SAND;
      return mix(color, 0x000000, rnd() * 0.07);
    };
    for (let tj = 0; tj < t.nz - 1; tj += tile) for (let ti = 0; ti < t.nx - 1; ti += tile) {
      const g = new Geo();
      for (let j = tj; j < Math.min(tj + tile, t.nz - 1); j++) for (let i = ti; i < Math.min(ti + tile, t.nx - 1); i++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1), below: P = [a[0], -900, a[2]];
        if (Math.max(a[1], b[1], c[1], d[1]) < -1) continue; // fundo do mar
        g.tri(a, b, c, paint(a, b, c), below);
        g.tri(b, d, c, paint(b, d, c), below);
      }
      this.add(g, this.solid, 4);
    }
  }

  private buildScenery(): void {
    const t = this.track, rnd = rng(42), put = this.put.bind(this);
    const palm = (g: Geo) => {
      const h = 6 + rnd() * 3.5, lx = (rnd() - 0.5) * 2, lz = rnd() * 1.6;
      g.box(0, 0, 0, 0.6, h / 2, 0.6, 0x9a7148, { tw: 0.42, td: 0.42, tx: lx * 0.35, tz: lz * 0.35 });
      g.box(lx * 0.35, h / 2, lz * 0.35, 0.42, h / 2, 0.42, 0xa87f54, { tw: 0.3, td: 0.3, tx: lx * 0.65, tz: lz * 0.65 });
      const a0 = rnd() * 6, green = rnd() < 0.5 ? 0x3da64a : 0x55b848;
      for (let i = 0; i < 7; i++) {
        const a = a0 + (i / 7) * 6.283, c = Math.cos(a), s = Math.sin(a), r = 2.1, R = 3.9, w = 0.62;
        const L: P = [lx + c * r - s * w, h + 0.55, lz + s * r + c * w], M: P = [lx + c * r + s * w, h + 0.55, lz + s * r - c * w];
        g.leaf([lx, h, lz], L, M, green);
        g.leaf(L, M, [lx + c * R, h - 1.1, lz + s * R], mix(green, 0x1d6b35, 0.25));
      }
      g.box(lx, h - 0.5, lz, 0.55, 0.5, 0.55, 0x7a4f2a);
    };
    const tree = (g: Geo) => {
      const h = 4 + rnd() * 3, w = 3 + rnd() * 1.8, green = [0x2f8a45, 0x3f9d4b, 0x5aa83f][Math.floor(rnd() * 3)];
      g.box(0, 0, 0, 0.6, h * 0.45, 0.6, 0x7a5636);
      g.box(0, h * 0.35, 0, w * 0.7, h * 0.35, w * 0.7, green, { tw: w, td: w });
      g.box(0, h * 0.7, 0, w, h * 0.45, w, mix(green, 0xffffff, 0.08), { tw: w * 0.4, td: w * 0.4 });
    };
    const flowers = [0xf06fa5, 0xffc93c, 0xf4f4f0];
    const bush = (g: Geo) => {
      const w = 1.6 + rnd();
      g.box(0, 0, 0, w, 0.9, w, 0x3f9d4b, { tw: w * 0.6, td: w * 0.6, top: flowers[Math.floor(rnd() * 3)] });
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
      for (const [x, z] of [[-2, 1.5], [2, 1.5], [-2, -1.5], [2, -1.5]]) g.box(x, 1.2, z, 0.2, 1.5, 0.2, 0xfaf3e3);
      g.box(0, 2.7, 0, 6, 1.8, 5, 0xd9b25f, { tw: 0.8, td: 0.8 });
    };
    const umbrella = (g: Geo) => {
      const c = [0xe8412f, 0xf2c230, 0x2f7fd6, 0xff7fb0][Math.floor(rnd() * 4)];
      g.box(0, 0, 0, 0.12, 2.2, 0.12, 0xffffff);
      g.box(0, 2.1, 0, 2.8, 0.75, 2.8, c, { tw: 0.2, td: 0.2 });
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
      g.box(0, -0.3, 0, 3, 1.6, 9, 0xffffff, { tw: 4, td: 11 });
      if (i % 2) {
        g.box(0, 1.3, 0, 0.25, 11, 0.25, 0x7a5636);
        g.leaf([0, 2, 0.3], [0, 12, 0.3], [0, 2, 5], walls[i % 5]);
        g.leaf([0, 2, -0.3], [0, 11, -0.3], [0, 2, -4], 0xffffff);
      } else g.box(0, 1.3, -1, 2.4, 2, 3.5, walls[i % 5]);
    }
    this.add(g, this.thin, 3);
  }
}
