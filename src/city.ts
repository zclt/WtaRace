// Cenário: cidade à noite, com lua cheia. Toda a luz é gravada nas cores; nenhuma lâmpada é calculada por quadro.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, type Group, LinearFilter, LinearMipmapNearestFilter, Mesh,
  MeshBasicMaterial, PlaneGeometry, Points, PointsMaterial, RepeatWrapping, Scene,
} from 'three';
import { Geo, mix } from './geo.ts';
import { newSample, PIT, SHOULDER, shoulderDrop, Terrain, Track } from './track.ts';
import { leafyTree, rng, World, type P } from './world.ts';

const HORIZON = 0x2b2654;
const MOONLIGHT: P = [0.42, 0.46, 0.74];
const LAMP: P = [1, 0.76, 0.42];
const WARM = 0xffdf9e;
const NEON = [0xff3d9a, 0x2fe0ff, 0x7dff6a, 0xffc93c, 0xb06bff];
const SHOPS = [0xffd58a, 0xffe9bd, 0xa8e4ff, 0xffb377];
const WALLS = [0xffffff, 0xffd9c2, 0xc9dcff, 0xe6d2ff, 0xd2f0e4];
/** Direção da lua: perto do fim da reta principal, que aponta para o norte. */
const MOON = { az: -Math.PI / 2 + 0.07, el: 0.29 };

export const onSky = (az: number, el: number, r: number): P =>
  [Math.cos(az) * Math.cos(el) * r, Math.sin(el) * r, Math.sin(az) * Math.cos(el) * r];

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

/** Estrelas com uma faixa mais densa. `skip` deixa um pedaço do céu vazio. */
export function stars(sky: Group, rnd: () => number, n: number, size: number, dim: number, skip: (az: number, el: number) => boolean = () => false, r = 612): void {
  const pos: number[] = [], col: number[] = [];
  while (pos.length < n * 3) {
    const el = Math.asin(0.09 + rnd() * 0.91), az = rnd() * 6.283, v = onSky(az, el, r);
    const band = Math.abs(v[0] * 0.55 + v[1] * 0.45 - v[2] * 0.7) / r;
    if (rnd() > 0.45 + 0.55 * Math.exp(-((band / 0.16) ** 2))) continue;
    if (skip(az, el)) continue;
    const k = dim + rnd() * (1 - dim), t = rnd();
    pos.push(...v);
    col.push(k * (t < 0.2 ? 0.75 : 1), k * (t < 0.2 ? 0.85 : t > 0.85 ? 0.85 : 1), k * (t > 0.85 ? 0.65 : 1));
  }
  const b = new BufferGeometry();
  b.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  b.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  const m = new Points(b, new PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false }));
  m.renderOrder = 11; m.frustumCulled = false;
  sky.add(m);
}

/** 16 x 16 janelas; os prédios repetem a imagem a partir de pontos diferentes. */
function windowTexture(): CanvasTexture {
  const [c, x] = canvas(512, 512), rnd = rng(5);
  x.fillStyle = '#23264a'; x.fillRect(0, 0, 512, 512);
  const lit = ['#ffd88a', '#ffc868', '#fff0c4', '#bfe2ff', '#c08a4a'];
  for (let j = 0; j < 16; j++) {
    x.fillStyle = '#1b1d3a'; x.fillRect(0, j * 32, 512, 3);
    for (let i = 0; i < 16; i++) {
      x.fillStyle = rnd() < 0.42 ? lit[Math.floor(rnd() * lit.length)] : '#12142b';
      x.fillRect(i * 32 + 7, j * 32 + 8, 18, 17);
    }
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapNearestFilter;
  t.magFilter = LinearFilter;
  return t;
}

function moonTexture(): CanvasTexture {
  const [c, x] = canvas(512, 512);
  const halo = x.createRadialGradient(256, 256, 100, 256, 256, 256);
  halo.addColorStop(0, 'rgba(170,185,255,.55)'); halo.addColorStop(0.25, 'rgba(120,135,230,.24)'); halo.addColorStop(1, 'rgba(80,90,190,0)');
  x.fillStyle = halo; x.fillRect(0, 0, 512, 512);
  x.beginPath(); x.arc(256, 256, 118, 0, 7); x.fillStyle = '#fbf6df'; x.fill();
  x.save(); x.clip();
  // Mares e crateras
  for (const [a, b, r, k] of [[215, 205, 38, 1], [262, 192, 27, 1], [300, 222, 30, 1], [192, 262, 30, 1], [222, 296, 24, 1],
    [318, 268, 17, 1], [282, 322, 13, 0], [246, 342, 8, 0], [170, 318, 11, 0], [338, 300, 8, 0], [262, 262, 10, 0]]) {
    x.beginPath(); x.ellipse(a, b, r, r * 0.86, a, 0, 7);
    x.fillStyle = k ? 'rgba(160,160,178,.5)' : 'rgba(178,176,186,.65)'; x.fill();
  }
  const edge = x.createRadialGradient(240, 240, 60, 256, 256, 120);
  edge.addColorStop(0, 'rgba(150,150,200,0)'); edge.addColorStop(1, 'rgba(120,125,180,.4)');
  x.fillStyle = edge; x.fillRect(0, 0, 512, 512);
  x.restore();
  return new CanvasTexture(c);
}

function glowTexture(): CanvasTexture {
  const [c, x] = canvas(64, 64), g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,225,160,.9)'); g.addColorStop(0.25, 'rgba(255,190,100,.32)'); g.addColorStop(1, 'rgba(255,170,80,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}

/** Letreiro: centro, direita de quem está atrás dele, tamanho e qual texto. */
export interface Board { p: P; r: P; w: number; h: number; n: number; }
/** Todos os letreiros com texto em uma imagem e uma malha só. */
export function textBoards(scene: Scene, list: Board[], names: [string, string, string][]): void {
  const [c, x] = canvas(512, 512), pos: number[] = [], uv: number[] = [], rows = names.length;
  x.font = 'italic 900 42px "Arial Black", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  names.forEach(([text, bg, fg], i) => {
    x.fillStyle = bg; x.fillRect(0, i * 64, 512, 64);
    x.fillStyle = fg; x.fillText(text, 256, i * 64 + 35, 480);
  });
  for (const { p, r, w, h, n } of list) {
    // r é a direita de quem está no prédio olhando para a rua; para quem lê, é a esquerda.
    for (const [a, b] of [[1, -1], [-1, -1], [-1, 1], [1, -1], [-1, 1], [1, 1]]) {
      pos.push(p[0] + (r[0] * a * w) / 2, p[1] + (b * h) / 2, p[2] + (r[2] * a * w) / 2);
      uv.push((1 - a) / 2, 1 - (n + (b < 0 ? 0.98 : 0.02)) / rows);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  const m = new Mesh(g, new MeshBasicMaterial({ map: new CanvasTexture(c), side: DoubleSide }));
  m.renderOrder = 2;
  scene.add(m);
}

/** Prédios com janelas: paredes com textura, uma malha por bloco. */
export class Towers {
  private pos: number[] = []; private col: number[] = []; private uv: number[] = [];
  get empty(): boolean { return !this.pos.length; }

  add(x: number, y: number, z: number, fx: number, fz: number, w: number, h: number, d: number, tint: number, u0: number, v0: number): void {
    const at = (r: number, f: number): [number, number] => [x - fz * r + fx * f, z + fx * r + fz * f];
    const c = [at(-w / 2, -d / 2), at(w / 2, -d / 2), at(w / 2, d / 2), at(-w / 2, d / 2)];
    const push = (p: [number, number], up: number, u: number, v: number, k: number) => {
      this.pos.push(p[0], y + up, p[1]); this.uv.push(u, v);
      for (const s of [16, 8, 0]) this.col.push(Math.round(((tint >> s) & 255) * k));
    };
    for (let i = 0; i < 4; i++) {
      const a = c[i], b = c[(i + 1) % 4], cols = Math.max(1, Math.round((i % 2 ? d : w) / 3.2));
      // u0 negativo: parede lisa, sem janelas.
      const flat = u0 < 0, u = flat ? 0.002 : (u0 + i * 5) / 16, U = flat ? u : u + cols / 16;
      const v = flat ? 0.99 : v0 / 16, V = flat ? v : v + Math.round(h / 3.4) / 16, k = i === 2 ? 1 : 0.8;
      push(a, 0, u, v, k); push(a, h, u, V, k); push(b, h, U, V, k);
      push(a, 0, u, v, k); push(b, h, U, V, k); push(b, 0, U, v, k);
    }
    for (const i of [0, 3, 2, 0, 2, 1]) push(c[i], h, 0.002, 0.99, 0.9); // teto: cor lisa da parede
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('color', new BufferAttribute(new Uint8Array(this.col), 3, true));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.uv), 2));
    g.computeBoundingSphere();
    return g;
  }
}

export class City extends World {
  protected override readonly asphalt: [number, number] = [0x5a5e70, 0x636779];
  protected override readonly block = 200;
  /** Distância entre postes, que alternam de lado. */
  private readonly gap: number;
  private readonly posts: number;

  constructor(scene: Scene, track: Track) {
    super(scene, track, HORIZON, MOONLIGHT);
    this.posts = Math.round(track.length / 30 / 2) * 2;
    this.gap = track.length / this.posts;
    this.buildSky();
    this.buildGround();
    this.buildRoad();
    this.buildStreet();
    this.buildBuildings();
    this.buildStart();
  }

  protected sides(_: number, band: number): [number, number] {
    return band ? [0x6d6a80, 0x9a96a8] : [0x676479, 0x8d899c];
  }

  /** Os prédios tapam as outras ruas: só o trecho perto do carro precisa ser desenhado. */
  override update(dist: number): void {
    const L = this.track.length, s = this.track.wrap(dist);
    for (const { mesh, from, to } of this.spans) {
      const ahead = (from - s + L) % L, inside = s >= from && s <= to, behind = (s - to + L) % L;
      mesh.visible = inside || ahead < 600 || behind < 40;
    }
  }

  /** Calçada plana até os prédios. */
  protected override drop(off: number): number {
    return Math.abs(off) <= SHOULDER ? shoulderDrop(off) : -0.28;
  }

  /** Luar mais a luz alaranjada dos postes próximos. */
  protected override light(s: number, off: number): P {
    let k = 0;
    const near = Math.round(s / this.gap);
    for (let i = near - 1; i <= near + 1; i++) {
      const side = i & 1 ? 1 : -1, ds = (s - i * this.gap) / 10, dx = (off - side * 10) / 9;
      k += 0.95 * Math.exp(-ds * ds - dx * dx);
    }
    return [MOONLIGHT[0] + LAMP[0] * k, MOONLIGHT[1] + LAMP[1] * k, MOONLIGHT[2] + LAMP[2] * k];
  }

  private buildSky(): void {
    const g = this.skyDome([[-0.12, HORIZON], [0.02, HORIZON], [0.14, 0x211f4e], [0.35, 0x131539], [0.8, 0x090b24], [1.57, 0x060719]]);
    const rnd = rng(9), inside: P = [0, 0, 0];
    // Silhueta da cidade no horizonte
    for (let az = 0; az < 6.28;) {
      const w = 0.03 + rnd() * 0.05, h = 0.035 + rnd() * rnd() * 0.12, R = 605;
      const p = (a: number, e: number, r = R) => onSky(a, e, r);
      g.quad(p(az, -0.1), p(az + w, -0.1), p(az + w, h), p(az, h), rnd() < 0.5 ? 0x1b1a3c : 0x211f46, inside, false);
      for (let k = 0; k < h * 90; k++) {
        const a = az + 0.004 + rnd() * (w - 0.011), e = 0.006 + rnd() * (h - 0.014);
        g.quad(p(a, e, 600), p(a + 0.004, e, 600), p(a + 0.004, e + 0.004, 600), p(a, e + 0.004, 600), rnd() < 0.8 ? 0xd9a860 : 0x8fb4e0, inside, false);
      }
      az += w;
    }
    this.addSky(g);

    const nearMoon = (az: number, el: number) => [0, 6.283].some((o) => Math.hypot(az - MOON.az - o, el - MOON.el) < 0.1);
    stars(this.sky, rnd, 3000, 1.6, 0.4, nearMoon);
    stars(this.sky, rnd, 560, 2.7, 0.75, nearMoon);

    const moon = new Mesh(new PlaneGeometry(176, 176),
      new MeshBasicMaterial({ map: moonTexture(), transparent: true, fog: false, depthWrite: false }));
    moon.position.set(...onSky(MOON.az, MOON.el, 598));
    moon.lookAt(0, 0, 0);
    moon.renderOrder = 12;
    this.sky.add(moon);
  }

  private buildGround(): void {
    const t = this.terrain, C = Terrain.CELL, step = 3, rnd = rng(11);
    const at = (i: number, j: number): P => {
      i = Math.min(i, t.nx - 1); j = Math.min(j, t.nz - 1);
      return [Terrain.MIN_X + i * C, t.h[j * t.nx + i] - 1, Terrain.MIN_Z + j * C];
    };
    const g = new Geo(this.tone);
    for (let j = 0; j < t.nz - 1; j += step) for (let i = 0; i < t.nx - 1; i += step) {
      const a = at(i, j);
      g.quad(a, at(i + step, j), at(i + step, j + step), at(i, j + step), mix(0x3d4160, 0x2c3050, rnd()), [a[0], -900, a[2]]);
    }
    this.add(g, this.solid, 4);
  }

  /** Mureta baixa no limite da pista. */
  protected override edge(g: Geo, i: number, s: number, ds: number): void {
    const e = (s + ds) % this.track.length;
    for (const side of [-1, 1]) {
      if (side > 0 && s > PIT.start - 14 && s < PIT.end + 14) continue;
      const x = side * 14, X = side * 14.35, c = (i >> 1) % 2 ? 0xd8d6e4 : 0xc0405a, a = this.light(s, x), b = this.light(e, x);
      const far = this.point(s, side * 20), top = this.point(s, x, 0.75), topE = this.point(e, x, 0.75);
      g.quad(this.point(s, x), this.point(e, x), topE, top, c, far, true, [a, b, b, a]);
      g.quad(top, topE, this.point(e, X, 0.75), this.point(s, X, 0.75), c, [far[0], -900, far[2]], true, [a, b, b, a]);
    }
  }

  /** Postes, árvores, carros parados, placas e boxes. */
  private buildStreet(): void {
    const t = this.track, rnd = rng(42);
    const heads: number[] = [];
    for (let i = 0; i < this.posts; i++) {
      const s = i * this.gap, side = i & 1 ? 1 : -1;
      this.put(s, side * 14.4, (g) => {
        g.cone(0, 0, 0, 0.36, 8.2, 0.36, 0x8a8fa8, { tw: 0.2, td: 0.2, n: 7 });
        g.box(0, 8, 1.6, 0.16, 0.16, 3.4, 0x8a8fa8);
        g.box(0, 7.82, 3.2, 0.6, 0.18, 1.3, WARM, { lit: false });
      }, 13);
      const h = this.point(s, side * 11.2, 8);
      heads.push(...h);
    }
    const lamps = new BufferGeometry();
    lamps.setAttribute('position', new BufferAttribute(new Float32Array(heads), 3));
    const glow = new Points(lamps, new PointsMaterial({
      map: glowTexture(), size: 4.5, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false,
    }));
    glow.renderOrder = 13;
    this.scene.add(glow);

    const tree = (q: Geo) => {
      const h = 4 + rnd() * 2, w = 2.6 + rnd();
      q.cone(0, 0, 0, 1.6, 0.5, 1.6, 0x9a96a8, { n: 10 });
      leafyTree(q, h, w, 0x46a570, 0x7a5636);
    };
    const paints = [0xd9dce8, 0x5a78c8, 0xb84a5a, 0x5f6478, 0xd0a840];
    const parked = (q: Geo) => {
      const c = paints[Math.floor(rnd() * paints.length)];
      q.cone(0, 0.25, 0, 4.2, 0.4, 1.8, c, { tw: 4.3, td: 1.9, sq: 5, n: 16, foot: mix(c, 0x000000, 0.4) }).cone(0, 0.65, 0, 4.3, 0.22, 1.9, c, { tw: 3.9, td: 1.65, sq: 5, n: 16 });
      q.cone(-0.1, 0.86, 0, 2.7, 0.5, 1.6, 0x2a3350, { tw: 1.8, td: 1.3, sq: 4, n: 16 }).cone(-0.1, 1.36, 0, 1.8, 0.07, 1.3, c, { tw: 1.5, td: 1.05, sq: 4, n: 16 });
      for (const x of [-1.35, 1.35]) q.cone(x, 0, 0, 0.7, 0.55, 1.86, 0x15161e, { sq: 5, n: 12 });
    };
    for (let s = 8; s < t.length - 8; s += 11) for (const side of [-1, 1]) {
      if (side > 0 && s > PIT.start - 30 && s < PIT.end + 20) continue;
      const r = rnd();
      if (r < 0.3) this.put(s, side * 16.8, tree, 15.5);
      else if (r < 0.55) this.put(s, side * 16.6, parked, 15.5);
    }
    this.cornerSigns();
    this.pitBoxes([0xd6d2ea, 0x5cc8c0]);

    this.gantry(t.length * 0.36, -14.6, 14.6, 8.4, 'CENTRO  •  PRAÇA DA LUA', '#0c6b42', '#ffffff', 13);
    this.gantry(t.length * 0.79, -14.6, 14.6, 8.4, 'AVENIDA LUA CHEIA', '#1a4fa0', '#ffffff', 13);
  }

  private buildBuildings(): void {
    const t = this.track, rnd = rng(77), size = 320, p = newSample();
    const n = Math.ceil(t.length / size), towers = Array.from({ length: n }, () => new Towers());
    const placed: [number, number, number][] = [];
    let sign = 0;
    const boards: Board[] = [];
    const names: [string, string, string][] = [
      ['HOTEL LUAR', '#2a0f3a', '#ff6fb5'], ['CAFÉ 24 HORAS', '#3a1c08', '#ffd27a'], ['CINE ESTRELA', '#08253a', '#6fe6ff'],
      ['PIZZARIA DO ZECA', '#3a0c0c', '#ffb86b'], ['SABIÁ GT', '#e8412f', '#ffffff'], ['KARAOKÊ', '#1d0f3a', '#b9ff7a'],
      ['RÁDIO NOTURNA', '#0f1440', '#ffe06b'], ['PADARIA CENTRAL', '#33240a', '#fff0c4'],
    ];
    const building = (s: number, off: number, w: number, d: number, h: number, row: number): void => {
      s = t.wrap(s);
      t.at(s, p);
      const side = Math.sign(off), l = Math.hypot(p.tx, p.tz), fx = (side * p.tz) / l, fz = (-side * p.tx) / l;
      const [x, y, z] = this.point(s, off), y0 = y - 0.1;
      if (placed.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + w / 2 - 0.5)) return;
      for (const r of [-0.5, 0, 0.5]) for (const f of [-0.5, 0.5]) {
        if (this.nearest(x - fz * w * r + fx * d * f, z + fx * w * r + fz * d * f) < 18.6) return;
      }
      placed.push([x, z, w / 2]);
      const i = Math.floor(s / size), tint = WALLS[Math.floor(rnd() * WALLS.length)], base = 4;
      // O térreo fica fora da textura: vitrines iluminadas na frente, parede lisa no resto.
      towers[i].add(x, y0 + base, z, fx, fz, w, h, d, tint, Math.floor(rnd() * 16), Math.floor(rnd() * 16));
      towers[i].add(x, y0 - 5, z, fx, fz, w, 5 + base, d, 0xf4e8ff, -1, 0);
      this.put(s, off, (g) => {
        g.place(x, y0, z, fx, fz);
        if (h > 40) g.box(0, base + h, 0, 0.5, 7, 0.5, 0x8a8fa8, { tw: 0.1, td: 0.1 }).box(0, base + h + 7, 0, 0.8, 0.8, 0.8, 0xff3b30, { lit: false });
        else if (rnd() < 0.6) g.box(w * 0.2, base + h, 0, 3, 2.2, 3, 0x6a6888);
        if (row) return;
        const shops = Math.max(1, Math.round(w / 6)), sw = w / shops;
        for (let k = 0; k < shops; k++) {
          const cx = -w / 2 + sw * (k + 0.5), c = SHOPS[Math.floor(rnd() * SHOPS.length)];
          if (rnd() < 0.8) g.box(cx, 0.5, d / 2, sw * 0.76, 2.3, 0.2, c, { lit: false });
          g.box(cx, 3, d / 2 + 0.6, sw * 0.9, 0.3, 1.3, NEON[Math.floor(rnd() * 5)], { lit: rnd() < 0.5 });
        }
        if (rnd() < 0.38) { // letreiro vertical, de lado para a rua
          const c = NEON[Math.floor(rnd() * 5)], hh = Math.min(h - 3, 5 + rnd() * 6), e = rnd() < 0.5 ? -1 : 1;
          g.box(e * w * 0.42, base + 1, d / 2 + 0.9, 0.35, hh, 1.5, mix(c, 0x000000, 0.72), { lit: false });
          for (let k = 0; k < Math.floor(hh / 1.6); k++) g.box(e * w * 0.42, base + 1.4 + k * 1.6, d / 2 + 0.9, 0.5, 1, 1, c, { lit: false });
        }
      }, 0);
      if (!row && w > 13 && h > 12 && sign < 16 && s > sign * (t.length / 16)) {
        boards.push({ p: [x + fx * (d / 2 + 0.2), y0 + base + 2.2, z + fz * (d / 2 + 0.2)], r: [-fz, 0, fx], w: w * 0.8, h: w * 0.1 + 0.4, n: sign++ % names.length });
      }
    };
    for (const side of [-1, 1]) for (let s = 4; s < t.length - 8;) {
      const w = 11 + rnd() * 9, d = 11 + rnd() * 3, back = side > 0 && s > PIT.start - 45 && s < PIT.end + 25 ? 11 : 0;
      building(s + w / 2, side * (20.4 + back + d / 2), w, d, 9 + rnd() * rnd() * 30, 0);
      s += w + (rnd() < 0.2 ? 6 : 0.8);
    }
    for (const side of [-1, 1]) for (let s = 0; s < t.length; s += 34) {
      building(s + rnd() * 12, side * (54 + rnd() * 10), 16 + rnd() * 6, 16, 38 + rnd() * 42, 1);
    }
    this.flush();
    textBoards(this.scene, boards, names);
    const mat = new MeshBasicMaterial({ vertexColors: true, map: windowTexture() });
    for (const w of towers) {
      if (w.empty) continue;
      const m = new Mesh(w.build(), mat);
      m.matrixAutoUpdate = false; m.renderOrder = 3;
      this.scene.add(m);
    }
  }
}
