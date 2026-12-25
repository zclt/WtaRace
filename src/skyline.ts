// Cenário: metrópole à beira-mar em uma tarde de sol. A orla sob os arranha-céus, a roda-gigante, o centro em obras, a BR-101, o túnel e o molhe.
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Fog, LinearFilter, LinearMipmapNearestFilter, Mesh, MeshBasicMaterial, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial } from 'three';
import { type Board, canvas, onSky, textBoards } from './city.ts';
import { Geo, gridNormals, mix, type Light } from './geo.ts';
import { beam, Rides } from './rides.ts';
import { gull, Shoal } from './sealife.ts';
import { newSample, PIT, SHOULDER, shoulderDrop, SHORE, SKIRT, skylineSand, skylineWater, Track } from './track.ts';
import { leafyTree, palmTree, rng, World, type P } from './world.ts';

const HAZE = 0xcbe4f3, FOG: [number, number] = [230, 690];
/** Sol da tarde, a noroeste: os prédios fazem sombra na avenida e na areia. */
const SUN: P = [-0.698, 0.648, -0.305], RISE = SUN[1] / Math.hypot(SUN[0], SUN[2]);
const DAY: Light = { dir: SUN, sun: [0.47, 0.42, 0.33], shade: [0.66, 0.68, 0.74] };
/** Quanto sobra de cada cor na sombra de um prédio. */
const SHADOW: P = [0.6, 0.66, 0.77];
const WHITE = 0xfbf9f4, CONCRETE = 0xc6c5c0, PAVER = 0xcfc8bc, LANE = 0xc05a42, SAND = 0xf6e3b8, WET = 0xcdb68c, GRASS = 0x6fae4c, FOREST = 0x35763f, ORANGE = 0xff8a1f, YELLOW = 0xf2b824, STEEL = 0x9aa3ab;
const LEAVES = [0x2f7f42, 0x3a9148, 0x4ea04c, 0x2a6d43];
const CLOTHES = [0xe8412f, 0xf2c230, 0x2f8fd6, 0xffffff, 0x46b07f, 0xff7fb0];
/** Vidros espelhados e fachadas claras. */
const GLASS = [0xffffff, 0xd2ecff, 0xcff2ee, 0xe9e2ff, 0xffedd2], PALE = [0xffffff, 0xfff3e0, 0xf1f4f6, 0xf6e4d2, 0xe4ebf0];
const NAMES: [string, string, string][] = [
  ['SORVETERIA MARESIA', '#ff7fb0', '#ffffff'], ['EDIFÍCIO BRISA', '#12324a', '#ffffff'], ['PASTEL DO MOLHE', '#e0a51c', '#3a1c08'], ['FRENTE MAR IMÓVEIS', '#0f5f8a', '#ffffff'],
  ['CAFÉ DA BARRA', '#5a2f18', '#ffe9b8'], ['HOTEL ONDA ALTA', '#0b6b62', '#ffffff'], ['ALUGO: 80º ANDAR, VISTA PARA O MAR', '#ffd23f', '#1c1e26'], ['RODA-GIGANTE: SAÍDA 1 KM', '#7a2fb0', '#ffffff'],
];
/** Orla: da curva do molhe até a Barra Norte, passando pela largada. */
const FRONT: [number, number] = [2925, 735];
const WHEEL = { x: 232, z: -326, r: 32 }, TWINS: [number, number, number][] = [[190, 262, 168], [228, 228, 150]];
const CABLE: [P, P] = [[205, 19, 318], [30, 72, 470]], CABINS = 12;
const PASSAGES = [1885, 2135], CROSSWALKS = [340, 800, 1000, 1115, 1276];

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const within = (s: number, [a, b]: readonly [number, number], soft: number) => smooth(a - soft, a, s) * smooth(b + soft, b, s);

interface Tower { x: number; z: number; fx: number; fz: number; w: number; d: number; top: number; }

/** Paredes de prédio com janelas, já com o lado do sol mais claro. Colunas 0 a 6: sacadas; 7 a 13: vidro; 15: parede lisa. */
class Walls {
  private pos: number[] = []; private col: number[] = []; private uv: number[] = [];
  get empty(): boolean { return !this.pos.length; }

  add(x: number, y: number, z: number, fx: number, fz: number, w: number, h: number, d: number, tint: number, style: number, v0: number): void {
    const at = (r: number, f: number): [number, number] => [x - fz * r + fx * f, z + fx * r + fz * f];
    const c = [at(-w / 2, -d / 2), at(w / 2, -d / 2), at(w / 2, d / 2), at(-w / 2, d / 2)], n: [number, number][] = [[-fx, -fz], [-fz, fx], [fx, fz], [fz, -fx]];
    const push = (p: [number, number], up: number, u: number, v: number, k: number) => {
      this.pos.push(p[0], y + up, p[1]); this.uv.push(u, v);
      [16, 8, 0].forEach((s, q) => this.col.push(Math.min(255, Math.round(((tint >> s) & 255) * ([0.76, 0.81, 0.9][q] + [0.27, 0.2, 0.08][q] * k)))));
    };
    for (let i = 0; i < 4; i++) {
      const a = c[i], b = c[(i + 1) % 4], cols = Math.max(2, Math.min(7, Math.round((i % 2 ? d : w) / 3.2))), k = smooth(0, 0.6, n[i][0] * SUN[0] + n[i][1] * SUN[2]);
      const u = style < 0 ? 15.5 / 16 : (style * 7 + 0.02) / 16, U = style < 0 ? u : u + (cols - 0.04) / 16, v = v0 / 16, V = v + Math.round(h / 3.4) / 16;
      push(a, 0, u, v, k); push(a, h, u, V, k); push(b, h, U, V, k);
      push(a, 0, u, v, k); push(b, h, U, V, k); push(b, 0, U, v, k);
    }
    for (const i of [0, 3, 2, 0, 2, 1]) push(c[i], h, 15.5 / 16, 0.5, 0.7);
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

/** Sombra dos prédios no chão, em uma grade de 4 m: 0 ao sol, 1 na sombra. */
class Shade {
  private static readonly X = -160; private static readonly Z = -500; private static readonly C = 4;
  private readonly nx = 150; private readonly nz = 240;
  private readonly k = new Float32Array(this.nx * this.nz);

  cast({ x, z, fx, fz, w, d, top }: Tower, ground: number): void {
    const { X, Z, C } = Shade, reach = (top - ground) / RISE, flat = Math.hypot(SUN[0], SUN[2]), ux = SUN[0] / flat, uz = SUN[2] / flat, r = (w + d) / 2;
    // Direção do sol vista do prédio: para o lado e para a frente
    const dr = -fz * ux + fx * uz, df = fx * ux + fz * uz, ex = x - ux * reach, ez = z - uz * reach;
    const i0 = Math.max(0, Math.floor((Math.min(x, ex) - r - X) / C)), i1 = Math.min(this.nx - 1, Math.ceil((Math.max(x, ex) + r - X) / C));
    const j0 = Math.max(0, Math.floor((Math.min(z, ez) - r - Z) / C)), j1 = Math.min(this.nz - 1, Math.ceil((Math.max(z, ez) + r - Z) / C));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = X + i * C - x, pz = Z + j * C - z, a = -fz * px + fx * pz, b = fx * px + fz * pz;
      let lo = 0, hi = Infinity;
      for (const [p, v, half] of [[a, dr, w / 2], [b, df, d / 2]]) {
        if (Math.abs(v) < 1e-6) { if (Math.abs(p) > half) hi = -1; continue; }
        const m = (-half - p) / v, n = (half - p) / v;
        lo = Math.max(lo, Math.min(m, n)); hi = Math.min(hi, Math.max(m, n));
      }
      if (lo <= hi && lo < reach) this.k[j * this.nx + i] = 1;
    }
  }

  at(x: number, z: number): number {
    const u = (x - Shade.X) / Shade.C, v = (z - Shade.Z) / Shade.C;
    if (u < 0 || v < 0 || u >= this.nx - 1 || v >= this.nz - 1) return 0;
    const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, o = j * this.nx + i, k = this.k;
    return (k[o] * (1 - f) + k[o + 1] * f) * (1 - g) + (k[o + this.nx] * (1 - f) + k[o + this.nx + 1] * f) * g;
  }
}

export class Skyline extends World {
  protected override readonly asphalt: [number, number] = [0x565963, 0x5f626c];
  protected override readonly paint: [number, number, number] = [0xe0402f, 0xffffff, 0xfaf6e8];
  protected override readonly block = 230;
  private readonly clock = { value: 0 };
  private readonly rides = new Rides();
  private readonly boards: Board[] = [];
  private readonly shadow = new Shade();
  private readonly towers: Tower[] = [];
  /** Luz sobre os carros a cada 4 m, em três faixas da pista. */
  private readonly rows = Math.round(this.track.length / 4);
  private readonly lit = new Float32Array(this.rows * 9);
  private readonly tint: P = [1, 1, 1];
  private readonly cabins: Shoal;
  private readonly gulls: Shoal;
  private readonly rnd = rng(91);
  private song = 0;

  constructor(scene: Scene, track: Track) {
    super(scene, track, HAZE, DAY);
    scene.fog = new Fog(HAZE, ...FOG);
    this.buildSky();
    this.buildSea();
    this.buildLand();
    this.buildTowers();
    this.buildRoad();
    this.buildBeach();
    this.buildFront();
    this.buildCenter();
    this.buildHighway();
    this.buildWoods();
    this.buildWorks();
    this.buildPatches(0xf3dca6, 0xdcbf84, 0xf6e3b8, (g) => {
      g.box(0, 0, 0, 0.16, 1.1, 0.16, 0x666a72).box(0, 1, 0, 2.2, 1.7, 0.12, ORANGE, { lit: false });
      g.box(0, 1.3, 0.1, 1.5, 0.75, 0.06, 0x1c1e26, { tw: 0.1, lit: false });
    });
    this.cornerSigns();
    this.pitBoxes([WHITE, 0x3fb8c8]);
    this.flush();
    this.shadeLow();
    this.buildTunnel();
    this.buildWheel();
    this.buildMolhe();
    this.buildOffshore();
    this.cabins = this.buildCable();
    this.gulls = new Shoal(gull(this.tone), new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), 9);
    scene.add(this.gulls.mesh);
    textBoards(scene, this.boards, NAMES);
    for (const m of this.rides.build(scene, this.thin, (g, m) => new Mesh(g, m))) this.span(m, 0, 0);
    this.buildStart();
    this.gantry(500, -14.4, 14.4, 8.4, '↑  BARRA NORTE  •  RODA-GIGANTE', '#0c6b42', '#ffffff', 14);
    this.gantry(770, -14.4, 14.4, 8.4, 'CENTRO', '#1a4fa0', '#ffffff', 13);
    this.gantry(1470, -14.4, 14.4, 8.4, '↑  BR-101', '#0c6b42', '#ffffff', 13);
    this.gantry(2010, -14.4, 14.4, 8.6, 'BR-101  •  TÚNEL A 300 m', '#0c6b42', '#ffffff', 13);
    this.gantry(2600, -14.4, 14.4, 8.4, 'BARRA SUL  •  MOLHE', '#7a4a1c', '#ffffff', 13);
  }

  private zone(s: number): 'front' | 'center' | 'ramp' | 'highway' | 'tunnel' | 'woods' {
    if (s >= FRONT[0] || s < FRONT[1]) return 'front';
    if (s < SHORE.center[1]) return 'center';
    if (s < SHORE.ramp[1]) return 'ramp';
    return this.inTunnel(s) ? 'tunnel' : s < 2400 ? 'highway' : 'woods';
  }
  private inTunnel(s: number, margin = 0): boolean { const [a, b] = this.track.def.tunnel!; return s > a - margin && s < b + margin; }
  /** Quanto a pista contrária da rodovia já se afastou da nossa. */
  private twin(s: number): number { return Math.min(smooth(1750, 1830, s), smooth(2300, 2230, s)); }

  protected override drop(off: number): number { return Math.abs(off) <= SHOULDER ? shoulderDrop(off) : -0.26; }

  protected sides(idx: number, band: number): [number, number] {
    const s = idx * this.track.ds;
    switch (this.zone(s)) {
      case 'front': case 'center': return [band ? PAVER : 0xc5beb1, band ? 0xbdb8ae : 0xb4afa5];
      case 'tunnel': return [0x77767a, band ? 0x8d8c8e : 0x858486];
      case 'highway': case 'ramp': return [band ? GRASS : 0x68a547, band ? 0x74777f : 0x6d7078];
      default: return [band ? 0x5fa047 : 0x589742, band ? 0x74aa52 : 0x6ca24c];
    }
  }

  /** Claridade dentro do túnel: clarão das bocas e poças de luz. */
  private glow(s: number): P {
    const [a, b] = this.track.def.tunnel!, k = within(s, [a + 14, b - 14], 18), v = 0.78 + 0.16 * Math.cos((s - a) * 0.314);
    return [1 + (v * 1.04 - 1) * k, 1 + (v - 1) * k, 1 + (v * 0.92 - 1) * k];
  }

  override shade(dist: number, x: number): P {
    const i = Math.floor(this.track.wrap(dist) / this.track.length * this.rows) % this.rows, o = (i * 3 + (x < -2.4 ? 0 : x > 2.4 ? 2 : 1)) * 3;
    // Passa de uma luz para a outra aos poucos, sem piscar
    for (let q = 0; q < 3; q++) this.tint[q] = this.lit[o + q];
    return this.tint;
  }

  override update(dist: number, time: number): void {
    this.hideFar(FOG[1] - 25);
    this.clock.value = time;
    this.rides.update(time);
    const L = this.track.length, s = this.track.wrap(dist), eye = this.sky.position;
    // Ruas e calçadas somem atrás dos prédios e dos morros: só o trecho perto do carro precisa ser desenhado
    for (const { mesh, from, to } of this.spans) if (to > from && !(s >= from && s <= to) && (from - s + L) % L > 480 && (s - to + L) % L > 40) mesh.visible = false;
    if (time > this.song) {
      this.song = time + 4 + this.rnd() * 6;
      if (this.zone(s) === 'front') this.cry = true; else if (this.zone(s) === 'woods') this.chirp = true;
    }
    this.cabins.mesh.visible = Math.hypot(eye.x - 120, eye.z - 390) < FOG[1];
    if (this.cabins.mesh.visible) for (let i = 0; i < CABINS; i++) {
      const u = (i / CABINS * 2 + time * 0.012) % 2, back = u > 1, k = back ? 2 - u : u, [a, b] = CABLE;
      spot[0] = a[0] + (b[0] - a[0]) * k + (back ? 2.2 : -2.2); spot[1] = a[1] + (b[1] - a[1]) * k - 14 * k * (1 - k); spot[2] = a[2] + (b[2] - a[2]) * k + (back ? 2.6 : -2.6);
      this.cabins.put(i, spot, HEAD, 1);
    }
    this.gulls.mesh.visible = eye.x > 40;
    if (this.gulls.mesh.visible) for (let i = 0; i < 9; i++) {
      const a = time * (0.16 + 0.02 * (i % 4)) + i * 2.4, r = 16 + (i % 3) * 9, z = -420 + i * 100;
      spot[0] = 366 + Math.cos(a) * r; spot[1] = 16 + (i % 4) * 4 + 2 * Math.sin(time * 0.7 + i); spot[2] = z + Math.sin(a) * r;
      way[0] = -Math.sin(a); way[2] = Math.cos(a);
      this.gulls.put(i, spot, way, 1.2, -0.3);
    }
  }

  // ---------- Céu, mar e chão ----------

  private buildSky(): void {
    const g = this.skyDome([[-0.2, HAZE], [0.02, HAZE], [0.12, 0xa9d6f2], [0.32, 0x5fb2ea], [0.7, 0x2f8bdc], [1.57, 0x1f74cc]]), rnd = rng(4), inside: P = [0, 0, 0];
    const az = Math.atan2(SUN[2], SUN[0]) + 6.283, el = Math.asin(SUN[1]);
    for (const [r, c, d] of [[0.13, 0x9ccdf0, 612], [0.09, 0xc4e2f4, 609], [0.055, 0xfff6d8, 606], [0.04, 0xfffef2, 603]]) this.puff(g, az, el, r, r, d, c, c);
    // Nuvens de bom tempo, de base reta
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * 6.283 + rnd() * 0.3, e = 0.17 + rnd() * 0.3, w = 0.08 + rnd() * 0.07;
      for (const [x, y, k, h, r] of [[-0.45, 0.004, 0.42, 0.32, 598], [0.5, 0.004, 0.45, 0.3, 597], [0.06, 0.012, 0.52, 0.44, 596], [0, 0, 1, 0.16, 594]]) this.puff(g, a + x * w, e + y, w * k, w * h, r, 0xd5e6f3, 0xffffff, 0.45);
    }
    // Serra do Mar a oeste e ao sul; a leste, só o horizonte
    const N = 150, top = (a: number, k: number) => (0.012 + 0.05 * smooth(0.55, -0.4, Math.cos(a))) * (k ? 0.62 : 1) * (1 + 0.24 * Math.sin(a * 7 + k * 2) + 0.14 * Math.sin(a * 17 + k) + 0.08 * Math.sin(a * 37)) - 0.012;
    for (const k of [0, 1]) for (let i = 0; i < N; i++) {
      const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832, R = 586 - k * 4, c = k ? 0x7fa6b4 : 0xa3c3d6, low = mix(c, HAZE, 0.7);
      g.fade(onSky(a, -0.03, R), onSky(b, -0.03, R), onSky(b, Math.max(-0.02, top(b, k)), R), onSky(a, Math.max(-0.02, top(a, k)), R), [low, low, c, c], inside);
    }
    this.addSky(g);
  }

  /** Mar verde e azul, com as ondas que quebram na areia, calculado no vídeo. */
  private buildSea(): void {
    const [c, x] = canvas(256, 256), rnd = rng(6);
    x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 620; i++) {
      const u = rnd() * 256, v = rnd() * 256, w = 5 + rnd() * 16, h = 1 + rnd() * 2.2;
      x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.3)' : 'rgba(0,0,0,.26)';
      for (const a of [-256, 0, 256]) for (const b of [-256, 0, 256]) { x.beginPath(); x.ellipse(u + a, v + b, h, w, 0, 0, 7); x.fill(); }
    }
    const waves = new CanvasTexture(c);
    waves.wrapS = waves.wrapT = RepeatWrapping;
    const sea = new Mesh(new PlaneGeometry(2600, 2600), new ShaderMaterial({
      uniforms: { uWaves: { value: waves }, uTime: this.clock, uHaze: { value: new Color(HAZE) } },
      vertexShader: 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      // A distância até a areia é a mesma conta de skylineWater
      fragmentShader: `uniform sampler2D uWaves; uniform float uTime; uniform vec3 uHaze; varying vec3 vAt;
        void main() {
          vec2 p = vAt.xz; float d = length(p - cameraPosition.xz);
          float a = texture2D(uWaves, p * .02 + vec2(-uTime * .02, uTime * .008)).r, b = texture2D(uWaves, p * .051 + vec2(-uTime * .03, -uTime * .012)).r, w = a + b - 1.;
          float deep = max(p.x - 374. - 4. * sin(p.y * .022), max(min(-486. - p.y, p.x - 50.), min(p.y - 436., p.x - 120.)));
          vec3 c = mix(vec3(.47, .8, .74), vec3(.13, .6, .7), smoothstep(2., 34., deep));
          c = mix(c, vec3(.07, .4, .64), smoothstep(30., 190., deep)) + w * .2;
          float surf = smoothstep(.72, .96, sin(deep * .42 + uTime * .8 + a * 4.)) * smoothstep(30., 6., deep) + smoothstep(3.4 + 2. * sin(uTime * .6 + p.y * .05), .4, deep);
          c = mix(c, vec3(.98, 1., 1.), clamp(surf, 0., 1.) * .88) + .35 * smoothstep(.34, .5, w);
          gl_FragColor = vec4(mix(c, uHaze, smoothstep(${FOG[0]}., ${FOG[1]}., d)), 1.);
        }`,
    }));
    sea.rotation.x = -Math.PI / 2;
    sea.renderOrder = 6;
    this.scene.add(sea);
  }

  private buildLand(): void {
    const rnd = rng(11);
    this.buildHills((a, b, c) => {
      const x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3, z = (a[2] + b[2] + c[2]) / 3, wet = skylineWater(x, z);
      let color = wet > -62 ? (wet > -8 ? WET : SAND) : mix(GRASS, FOREST, smooth(24, 44, y));
      if (x > -110 && x < 330 && z > -440 && z < 250 && wet < -62) color = 0xb4b2a8; // quadras da cidade
      return mix(color, 0x000000, rnd() * 0.07);
    }, 45, -2);
  }

  /** Beira da pista: calçadão, calçadas, faixa de pedestres, mureta da rodovia e a pista contrária. */
  protected override edge(g: Geo, i: number, s: number, ds: number): void {
    const t = this.track, e = (s + ds) % t.length, band = (i >> 1) & 1, mid = this.point(s, 0), top: P = [mid[0], -900, mid[2]], zone = this.zone(s);
    const strip = (a: number, b: number, up: number, c: number, A = a, B = b, end = up) => g.quad(this.point(s, a, up), this.point(s, b, end), this.point(e, B, end), this.point(e, A, up), c, top);
    const wall = (x: number, y0: number, y1: number, c: number, from = x * 1.6) => g.quad(this.point(s, x, y0), this.point(e, x, y0), this.point(e, x, y1), this.point(s, x, y1), c, this.point(s, from));
    if (zone === 'tunnel') return;
    const near = CROSSWALKS.find((c) => s <= c && c < s + ds);
    if (near !== undefined) for (let x = -6.4; x < 6; x += 1.6) g.quad(this.point(near - 2, x, 0.035), this.point(near - 2, x + 0.8, 0.035), this.point(near + 2, x + 0.8, 0.035), this.point(near + 2, x, 0.035), WHITE, top);
    const pit = s > PIT.start - 16 && s < PIT.end + 16;
    if (zone === 'front' || zone === 'center') {
      for (const q of [-1, 1]) if (!(q > 0 && pit)) { wall(q * 14, 0, 0.34, band ? WHITE : 0xf2c230); strip(q > 0 ? 14 : -14.5, q > 0 ? 14.5 : -14, 0.34, WHITE); }
      strip(-27, -SKIRT, 0, band ? PAVER : 0xc5beb1); strip(-32, -27, -4, 0xb4b2a8, -32, -27, 0);
      if (zone === 'center') { strip(SKIRT, 27, 0, band ? PAVER : 0xc5beb1); strip(27, 32, 0, 0xb4b2a8, 27, 32, -4); return; }
      // Ciclovia vermelha e calçadão de pedras em ondas, com a mureta da areia
      if (!pit) strip(15.2, 18, 0.03, band ? LANE : 0xb5523b);
      for (let k = 0; k < 4; k++) strip(18.2 + k * 1.6, 19.8 + k * 1.6, 0.03, (i + k) & 1 ? 0xf3efe6 : 0x9d9a98);
      strip(SKIRT, 25, 0, PAVER);
      wall(25, -1.6, 0.45, WHITE, 40); wall(25.5, -2.4, 0.45, WHITE, 10); strip(25, 25.5, 0.45, 0xffffff);
      return;
    }
    // Rodovia, alça e descida: defensa metálica; na rodovia, mureta de concreto no meio
    const [skirt] = this.sides(t.index(s), band), under = mix(skirt, 0x000000, 0.06), k = this.twin(s), K = this.twin(e);
    for (const q of [-1, 1]) {
      if (q < 0 && zone === 'highway') { wall(-14, 0, 0.9, band ? 0xd8d6d0 : 0xcac8c2); strip(-14.4, -14, 0.9, 0xe6e4de); continue; }
      wall(q * 14, 0.38, 0.72, band ? 0xd4d9dd : 0xc2c8cd);
      if (i & 1) wall(q * 14.05, 0, 0.4, 0x7d8288);
    }
    strip(SKIRT, 27.5, 0, under, SKIRT, 27.5, -4);
    const inner = -14.6 - 0.6 * k, Inner = -14.6 - 0.6 * K, outer = -14.6 - 13 * k, Outer = -14.6 - 13 * K, far = Math.min(-SKIRT, outer), Far = Math.min(-SKIRT, Outer);
    if (k > 0.02 && K > 0.02) {
      const at = (f: number, w: number, c: number, up: number) => strip(inner + (outer - inner) * f - w / 2, inner + (outer - inner) * f + w / 2, up, c, Inner + (Outer - Inner) * f - w / 2, Inner + (Outer - Inner) * f + w / 2);
      strip(outer, inner, 0.05, this.asphalt[band], Outer, Inner);
      at(0.05, 0.28, 0xf0c040, 0.09); at(0.95, 0.28, WHITE, 0.09);
      if (i % 4 < 2) at(0.5, 0.24, WHITE, 0.09);
    }
    strip(far - 5.5, far, -4, under, Far - 5.5, Far, 0.04);
  }

  // ---------- Prédios ----------

  /** Fachadas: sacadas com guarda-corpo de vidro à esquerda, vidro espelhado à direita. */
  private facade(): CanvasTexture {
    const [c, x] = canvas(512, 512), rnd = rng(5), glass = ['#5f90b0', '#6fa0be', '#4f7f9f', '#86b4cc'], sky = ['#7dc0e4', '#69b1da', '#92cdea', '#5aa3cf', '#a9dbf0'];
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 512, 512);
    for (let j = 0; j < 16; j++) for (let i = 0; i < 14; i++) {
      const X = i * 32, Y = j * 32;
      if (i < 7) {
        x.fillStyle = glass[Math.floor(rnd() * 4)]; x.fillRect(X + 3, Y + 7, 26, 18);
        x.fillStyle = 'rgba(255,255,255,.8)'; x.fillRect(X + 15, Y + 7, 2, 18);
        x.fillStyle = 'rgba(190,226,238,.75)'; x.fillRect(X + 1, Y + 18, 30, 8);
        x.fillStyle = '#d8d6d0'; x.fillRect(X, Y + 28, 32, 2);
      } else {
        const g = x.createLinearGradient(X, Y, X + 32, Y + 32), a = Math.floor(rnd() * 5);
        g.addColorStop(0, sky[a]); g.addColorStop(1, sky[(a + 2) % 5]);
        x.fillStyle = g; x.fillRect(X, Y, 32, 32);
        x.fillStyle = '#3f6f8e'; x.fillRect(X, Y + 29, 32, 3); x.fillRect(X, Y, 2, 32);
        if (rnd() < 0.12) { x.fillStyle = 'rgba(255,255,255,.45)'; x.fillRect(X + 2, Y, 30, 29); }
      }
    }
    const t = new CanvasTexture(c);
    t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = LinearMipmapNearestFilter; t.magFilter = LinearFilter;
    return t;
  }

  private buildTowers(): void {
    const t = this.track, rnd = rng(77), blocks = Array.from({ length: 6 }, () => new Walls()), pick = (l: number[]) => l[Math.floor(rnd() * l.length)], tops = new Geo(this.tone);
    /** Prédio no lugar (x, z), de frente para (fx, fz). `rank`: 2 na beira da rua, com detalhes; 1 atrás; 0 ao fundo, só paredes. */
    const tower = (s: number, off: number, x: number, z: number, y: number, fx: number, fz: number, w: number, d: number, h: number, clear: number, rank: number): boolean => {
      if (Math.hypot(x - WHEEL.x, z - WHEEL.z) < 50 || TWINS.some(([a, b]) => Math.hypot(a - x, b - z) < 22 + w / 2) || skylineWater(x, z) > -70) return false;
      if (this.towers.some((o) => Math.hypot(o.x - x, o.z - z) < (o.w + w) / 2 + (rank ? 0.5 : 4))) return false;
      for (const r of [-0.5, 0, 0.5]) for (const f of [-0.5, 0.5]) if (this.nearest(x - fz * w * r + fx * d * f, z + fx * w * r + fz * d * f) < clear) return false;
      // De tempos em tempos, prédios baixos deixam uma faixa de sol chegar à avenida
      const lit = (z + (300 - x) * (SUN[2] / SUN[0]) + 1150) % 115;
      if (x < 290 && z > -260 && Math.abs(lit - 57) < 21) h = Math.min(h, Math.max(10, (272 - x) * RISE * 0.85));
      const floors = Math.round(h / 3.4), style = rnd() < 0.45 ? 1 : 0, tint = pick(style ? GLASS : PALE), v = Math.floor(rnd() * 16), base = rank === 2 ? 4.4 : 0, ground = Math.min(y, this.terrain.at(x, z));
      const g = blocks[(z < -140 ? 0 : z < 60 ? 1 : 2) + (x > 170 ? 3 : 0)];
      h = floors * 3.4;
      const step = h > 60 && rnd() < 0.5 ? Math.round(floors * (0.62 + rnd() * 0.2)) * 3.4 : h;
      g.add(x, y + base, z, fx, fz, w, step, d, tint, style, v);
      if (step < h) g.add(x, y + base + step, z, fx, fz, w * 0.74, h - step, d * 0.78, tint, style, v);
      g.add(x, ground - 4, z, fx, fz, w, y + base - ground + 4.02, d, rank === 2 ? mix(tint, 0x8a8f96, 0.35) : tint, -1, 0);
      const top = y + base + h;
      this.towers.push({ x, z, fx, fz, w, d, top });
      if (!rank) return true;
      const crown = rnd(), W = step < h ? w * 0.74 : w, D = step < h ? d * 0.78 : d, accent = pick([0x2f86b8, 0xe8b24a, 0xffffff, 0x4cb8b0, 0xd9634a]);
      tops.far = rank < 2;
      tops.place(x, top, z, fx, fz);
      // Topos: vela inclinada, cúpula, agulha ou casa de máquinas
      if (crown < 0.28) tops.box(0, 0, 0, W, 9, D * 0.4, tint, { tw: W * 0.12, tx: W * 0.42, td: D * 0.3 });
      else if (crown < 0.45) tops.cone(0, 0, 0, W * 0.86, 3, D * 0.86, WHITE, { n: 12 }).cone(0, 3, 0, W * 0.8, 6, D * 0.8, 0x8ccbe6, { tw: W * 0.2, td: D * 0.2, n: 12 });
      else if (crown < 0.62) tops.box(0, 0, 0, W * 0.6, 4, D * 0.6, mix(tint, 0xffffff, 0.3)).box(0, 4, 0, 1, 17, 1, 0xe4e8ec, { tw: 0.15, td: 0.15 });
      else tops.box(0, 0, 0, W + 0.5, 0.8, D + 0.5, WHITE).box(W * 0.14, 0.8, 0, W * 0.36, 3.6, D * 0.5, mix(tint, 0x9a9fa6, 0.3)).box(-W * 0.24, 0.8, 0, W * 0.3, 0.5, D * 0.6, 0x5cc8e0);
      if (rank === 2) this.putAt(s, (q) => {
        q.place(x, y + base, z, fx, fz);
        const X = (rnd() - 0.5) * w * 0.4, B = w * (style ? 0.16 : 0.44);
        if (style) for (const k of [-0.5, 0.5]) q.box(k * w, 0, d / 2, 0.7, step, 1.1, accent);
        else for (let k = 1; k < step / 3.4; k++) q.box(X, k * 3.4 - 0.5, d / 2 + 0.7, B, 0.95, 1.5, k & 1 ? tint : WHITE);
        // Térreo: portaria de vidro, marquise e canteiros
        q.box(0, -base + 0.1, d / 2 + 0.08, w * 0.84, 3.4, 0.25, 0x4f7c92).box(0, -0.7, d / 2 + 1, w * 0.94, 0.45, 2.4, accent);
        for (const k of [-0.44, -0.15, 0.15, 0.44]) q.box(k * w, -base, d / 2 + 0.3, 0.5, base - 0.6, 0.5, WHITE);
        if (rnd() < 0.42) this.boards.push({ p: q.spot([0, 0.55, d / 2 + 1.9]), r: [-fz, 0, fx], w: w * 0.72, h: w * 0.085 + 0.4, n: Math.floor(rnd() * 6) });
      });
      return true;
    };
    const along = (at: number, off: number, w: number, d: number, h: number, clear: number, rank: number) => {
      const s = t.wrap(at), [x, y, z] = this.point(s, off), side = Math.sign(off);
      t.at(s, here);
      const l = Math.hypot(here.tx, here.tz);
      tower(s, off, x, z, y, (side * here.tz) / l, (-side * here.tx) / l, w, d, h, clear, rank);
    };
    // Parede de arranha-céus da avenida
    for (let s = -112; s < 348;) { const w = 16 + rnd() * 7, d = 17 + rnd() * 5; along(s + w / 2, -(26 + d / 2), w, d, 62 + rnd() * rnd() * 85, 25, 2); s += w + 3.5 + rnd() * 6; }
    // Centro: ruas estreitas, com prédios dos dois lados
    for (const side of [-1, 1]) for (let s = 742; s < 1432;) { const w = 13 + rnd() * 7, d = 13 + rnd() * 4; along(s + w / 2, side * (21 + d / 2), w, d, 26 + rnd() * 52, 20.3, 2); s += w + 1.5 + rnd() * 5; }
    // Miolo das quadras e fundo da cidade, mais simples
    for (let gx = -62; gx < 262; gx += 31) for (let gz = -470; gz < 250; gz += 33) {
      const x = gx + rnd() * 8, z = gz + rnd() * 8, w = 15 + rnd() * 7, tall = x > 150 ? 66 + rnd() * 62 : 30 + rnd() * 56;
      if (x < 130 && z > 130) continue;
      tower(0, 0, x, z, this.terrain.at(x, z), x > 60 ? 1 : 0, x > 60 ? 0 : 1, w, 15 + rnd() * 5, tall, 34, rnd() < 0.35 ? 1 : 0);
    }
    // Bairro baixo entre o centro e a rodovia
    for (let gx = -262; gx < -10; gx += 26) for (let gz = -300; gz < 190; gz += 27) {
      const x = gx + rnd() * 9, z = gz + rnd() * 9;
      if (this.nearest(x, z) > 42) tower(0, 0, x, z, this.terrain.at(x, z), 0, 1, 10 + rnd() * 6, 10 + rnd() * 5, 7 + rnd() * rnd() * 26, 40, 0);
    }
    const mat = new MeshBasicMaterial({ vertexColors: true, map: this.facade() });
    for (const b of blocks) {
      if (b.empty) continue;
      const m = new Mesh(b.build(), mat);
      m.matrixAutoUpdate = false; m.renderOrder = 3;
      this.scene.add(m);
      this.span(m, 0, 0);
    }
    this.span(this.add(tops, this.solid, 3), 0, 0);
    this.buildTwins();
    for (const o of this.towers) this.shadow.cast(o, 5.5);
    for (let i = 0; i < this.rows; i++) for (let k = 0; k < 3; k++) {
      const s = (i + 0.5) * t.length / this.rows, [x, , z] = this.point(s, (k - 1) * 4.6), dark = this.shadow.at(x, z), glow = this.glow(s);
      for (let q = 0; q < 3; q++) this.lit[(i * 3 + k) * 3 + q] = (1 + (SHADOW[q] - 1) * dark * 0.85) * glow[q];
    }
  }

  /** As torres gêmeas da Barra Sul: redondas, em faixas de vidro, com uma vela no alto. */
  private buildTwins(): void {
    const g = new Geo(this.tone);
    TWINS.forEach(([x, z, h], i) => {
      const y = this.terrain.at(x, z), floors = Math.round(h / 5.2);
      g.place(x, y, z, 1, i ? 0.4 : -0.3).cone(0, -3, 0, 38, 12, 32, WHITE, { sq: 4, n: 18, top: 0xe4ddd0 });
      for (let k = 0; k < floors; k++) {
        // A planta gira e afina aos poucos
        const u = k / floors, w = 25 - 6 * u * u, d = 20 - 5 * u * u, Y = 9 + k * 5.2, a = 0.5 * u + (i ? 0.4 : -0.3);
        g.place(x, y, z, 1, a).cone(0, Y, 0, w - 1, 4.1, d - 1, k & 1 ? 0x7fc3e4 : 0x6db4da, { sq: 3, n: 14 }).cone(0, Y + 4.1, 0, w, 1.1, d, WHITE, { sq: 3, n: 14 });
      }
      const Y = 9 + floors * 5.2;
      g.box(0, Y, 0, 14, 20, 9, 0x8ccbe6, { tw: 1, td: 6, tx: 6 }).box(-1.4, Y, 0, 14, 20.6, 1, WHITE, { tw: 1, tx: 6.6 });
      this.towers.push({ x, z, fx: 1, fz: 0, w: 20, d: 22, top: y + Y + 8 });
    });
    this.span(this.add(g, this.solid, 3), 0, 0);
  }

  /** Peça em coordenadas do mundo, na malha do trecho s. */
  private putAt(s: number, make: (g: Geo) => void): void {
    const g = this.blocks[Math.floor(this.track.wrap(s) / this.block)] ??= new Geo(this.tone);
    g.far = false;
    make(g);
  }

  /** Escurece o que está à sombra dos prédios e dentro do túnel: as cores já estão prontas, então são ajustadas aqui. */
  private shadeLow(): void {
    const t = this.track, [a, b] = t.def.tunnel!;
    for (const { mesh, from, to } of this.spans) {
      if (mesh.renderOrder > 2) continue;
      const pos = mesh.geometry.getAttribute('position'), col = mesh.geometry.getAttribute('color'), road = mesh.renderOrder === 1, deep = road && to > a && from < b;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = y > 13 ? 0 : this.shadow.at(x, z) * smooth(13, 8, y);
        let r = 1 + (SHADOW[0] - 1) * k, g = 1 + (SHADOW[1] - 1) * k, q = 1 + (SHADOW[2] - 1) * k;
        if (deep) {
          let best = Infinity, at = 0;
          for (let n = t.index(a - 20); n < t.index(b + 20); n++) { const d = (t.px[n] - x) ** 2 + (t.pz[n] - z) ** 2; if (d < best) { best = d; at = n * t.ds; } }
          const o = this.glow(at);
          r *= o[0]; g *= o[1]; q *= o[2];
        }
        if (r + g + q < 2.99) col.setXYZ(i, col.getX(i) * r, col.getY(i) * g, col.getZ(i) * q);
      }
    }
  }

  // ---------- Orla ----------

  /** Areia em malha fina, para a sombra recortada dos prédios aparecer. */
  private buildBeach(): void {
    const L = this.track.length, offs = [25.3, 30, 35, 40, 45, 50, 55, 60, 66, 73, 82], rnd = rng(15), rows: P[][] = [], tint: number[][] = [];
    for (let s = FRONT[0] - L; s <= FRONT[1]; s += 4) {
      const line = offs.map((o): P => { const [x, , z] = this.point(this.track.wrap(s), o); return [x, Math.max(-1.6, skylineSand(skylineWater(x, z))), z]; });
      rows.push(line);
      tint.push(line.map(([x, , z]) => {
        const k = this.shadow.at(x, z) * 0.9, wet = skylineWater(x, z), c = mix(mix(SAND, WET, smooth(-9, -3, wet)), 0xe2c88e, rnd() * 0.3);
        return [16, 8, 0].reduce((m, q, j) => m | (Math.round(((c >> q) & 255) * (1 + (SHADOW[j] - 1) * k)) << q), 0);
      }));
    }
    const slope = gridNormals(rows), per = 60;
    for (let b = 0; b < rows.length - 1; b += per) {
      const g = new Geo(this.tone), last = Math.min(rows.length - 1, b + per);
      g.sheet(rows, slope, (i, j) => tint[i][j], (i, j) => [rows[i][j][0], -900, rows[i][j][2]], b, last);
      this.span(this.add(g, this.solid, 3), 0, 0);
    }
  }

  /** Peça na areia, de frente para a pista. */
  private sand(s: number, off: number, make: (g: Geo) => void): void {
    s = this.track.wrap(s);
    const [x, , z] = this.point(s, off), wet = skylineWater(x, z);
    if (wet > -5) return;
    this.track.at(s, here);
    const { tx, tz } = here;
    this.putAt(s, (g) => { g.far = true; g.place(x, skylineSand(wet), z, tz, -tx); make(g); });
  }

  private person(g: Geo, x: number, z: number, rnd: () => number): void {
    const h = 1 + rnd() * 0.2, pick = (l: number[]) => l[Math.floor(rnd() * l.length)];
    g.cone(x, 0, z, 0.42, 0.8 * h, 0.34, pick([0x33405e, 0xd98f6a, 0x2a8fb0, 0xa8714a]), { n: 6 }).cone(x, 0.75 * h, z, 0.5, 0.72 * h, 0.36, pick(CLOTHES), { tw: 0.4, td: 0.3, n: 6 });
    g.blob(x, 1.42 * h, z, 0.36, 0.42, 0.36, pick([0xf2c9a0, 0xa8714a, 0x7a4e34, 0xe0ae84]), { n: 6, rings: 3, top: pick([0x2a1c18, 0x5a3a20, 0xc89a4a]) });
  }
  private parked(g: Geo, rnd: () => number): void {
    const c = [0xf2f0ea, 0xc8483c, 0x3f78a8, 0x6f747c, 0xe0b040][Math.floor(rnd() * 5)];
    g.cone(0, 0.25, 0, 4.2, 0.65, 1.8, c, { tw: 4, td: 1.7, sq: 5, n: 14, foot: mix(c, 0, 0.45) }).cone(-0.1, 0.9, 0, 2.7, 0.55, 1.6, 0x2f3f4c, { tw: 1.9, td: 1.3, sq: 4, n: 14, top: c });
    for (const q of [-1.35, 1.35]) g.cone(q, 0, 0, 0.7, 0.5, 1.86, 0x1c1e24, { sq: 5, n: 10 });
  }
  private lampPost(g: Geo, h = 9): void {
    g.cone(0, -0.4, 0, 0.32, h + 0.4, 0.32, 0xd4d9dd, { tw: 0.18, td: 0.18, n: 6 }).box(0, h - 0.4, 1.3, 0.14, 0.14, 2.8, 0xd4d9dd).box(0, h - 0.55, 2.6, 0.45, 0.16, 1, 0xfffbe8);
  }

  private buildFront(): void {
    const rnd = rng(42), L = this.track.length, put = this.put.bind(this);
    const palm = (g: Geo) => palmTree(g, rnd, 0xa08058, [0x46a24a, 0x5cb850], 0x246d38);
    const kiosk = (g: Geo) => {
      g.box(0, -0.3, 0, 5, 1.5, 3, WHITE, { top: 0xd8a868 }).box(0, 1.2, -1.2, 5, 1.6, 0.3, 0x3fb8c8);
      for (const x of [-2.4, 2.4]) g.box(x, 1.2, 1.3, 0.16, 1.6, 0.16, WHITE);
      g.box(0, 2.8, 0, 6.4, 0.35, 4.6, YELLOW, { tw: 6, td: 4.2 });
      this.person(g, -1.4, 2.5, rnd); this.person(g, 1, 2.7, rnd);
    };
    const shade = (g: Geo) => {
      const c = [0xe8412f, 0xf2c230, 0x2f7fd6, 0xff7fb0, 0x46b07f, 0xffffff][Math.floor(rnd() * 6)];
      g.cone(0, -0.4, 0, 0.12, 2.6, 0.12, WHITE, { n: 4 }).cone(0, 2, 0, 3.1, 0.85, 3.1, c, { tw: 0.3, td: 0.3, n: 8, foot: mix(c, 0xffffff, 0.3) });
      for (const q of [-1.3, 1.3]) g.box(q, 0, 0.3, 0.7, 0.4, 1.8, WHITE, { top: q > 0 ? c : 0xf4e8d0 });
      if (rnd() < 0.5) this.person(g, 2.4, 0.6, rnd);
    };
    const guard = (g: Geo) => {
      for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) g.box(x, -0.4, z, 0.2, 3.2, 0.2, WHITE);
      g.box(0, 2.6, 0, 3.4, 0.25, 3.4, WHITE).box(0, 2.85, -0.3, 2.6, 1.9, 2.4, 0xe8412f).box(0, 3.3, 0.95, 1.8, 0.9, 0.1, 0x35627d).box(0, 4.75, 0, 3.6, 0.3, 3.6, YELLOW).box(1.6, 4.9, 0, 0.1, 2.6, 0.1, WHITE).box(2.2, 6.7, 0, 1.2, 0.7, 0.06, 0xe8412f);
    };
    const net = (g: Geo) => { for (const x of [-4.5, 4.5]) g.box(x, -0.3, 0, 0.16, 2.9, 0.16, 0x3f78a8); g.box(0, 1.6, 0, 9, 0.9, 0.05, 0xf4f0e2); for (const [x, z] of [[-3, 2.4], [2, 3], [-2, -3], [3, -2.2]]) this.person(g, x, z, rnd); };
    for (let s = FRONT[0] - L, i = 0; s < FRONT[1]; s += 11, i++) {
      const pit = s > PIT.start - 30 && s < PIT.end + 26;
      if (!pit) {
        put(s, 21.2, i % 7 === 3 ? kiosk : palm, 13);
        if (i % 3 === 0) put(s + 5, 14.9, (g) => this.lampPost(g), 13);
        else put(s + 5, 17.4 + rnd() * 2.4, (g) => { this.person(g, 0, 0, rnd); if (rnd() < 0.5) this.person(g, 0.9, 0.3, rnd); }, 13);
      }
      if (s > -100 && s < 470) put(s + 3, -(17.4 + rnd() * 0.8), i % 4 === 1 ? (g) => this.parked(g, rnd) : (g) => leafyTree(g, 4.6 + rnd() * 1.6, 3.4 + rnd(), LEAVES[Math.floor(rnd() * 4)], 0x7a5c40), 13);
      for (let k = 0; k < 3; k++) if (rnd() < 0.72) this.sand(s + rnd() * 9, 31 + k * 9 + rnd() * 5, shade);
      if (i % 12 === 5) this.sand(s, 41, guard);
      if (i % 12 === 10) this.sand(s, 55, net);
      if (rnd() < 0.6) this.sand(s + 6, 58 + rnd() * 10, (g) => this.person(g, 0, 0, rnd));
    }
    // Gramado e árvores da praça da roda-gigante
    for (let s = 535; s < 730; s += 9) put(s, -(18 + rnd() * 6), rnd() < 0.5 ? palm : (g) => leafyTree(g, 5 + rnd() * 2, 4 + rnd(), LEAVES[Math.floor(rnd() * 4)], 0x7a5c40), 16);
    // Jardins da Barra Sul
    for (let s = 2915; s < 3050; s += 8) put(s, -(19 + rnd() * 10), rnd() < 0.6 ? palm : (g) => leafyTree(g, 5 + rnd() * 3, 4 + rnd() * 2, LEAVES[Math.floor(rnd() * 4)], 0x7a5c40), 17);
  }

  // ---------- Centro ----------

  private buildCenter(): void {
    const rnd = rng(23), put = this.put.bind(this);
    const tree = (g: Geo) => { g.cone(0, -0.1, 0, 1.6, 0.5, 1.6, CONCRETE, { n: 8 }); leafyTree(g, 4.4 + rnd() * 1.4, 3 + rnd() * 0.8, LEAVES[Math.floor(rnd() * 4)], 0x7a5c40); };
    const light = (g: Geo) => {
      g.box(0, -0.3, 0, 0.22, 6.6, 0.22, 0x3a3f48).box(0, 6, 2.4, 0.16, 0.16, 4.8, 0x3a3f48).box(0, 5, 4.4, 0.7, 1.9, 0.5, 0x22262e);
      [0xff4a3a, 0xffc93c, 0x4ce07a].forEach((c, k) => g.box(0, 6.3 - k * 0.58, 4.4, 0.74, 0.4, 0.54, k === 2 ? c : mix(c, 0x22262e, 0.55), { lit: false }));
    };
    for (let s = 742; s < 1430; s += 8.5) for (const side of [-1, 1]) {
      const r = rnd();
      if (this.track.gates.some((g) => s > g.from - 12 && s < g.to + 8)) continue;
      if (r < 0.3) put(s, side * 17.2, tree, 15); else if (r < 0.5) put(s, side * 16.6, (g) => this.parked(g, rnd), 15);
      else if (r < 0.8) put(s, side * (15.6 + rnd() * 3), (g) => { this.person(g, 0, 0, rnd); if (rnd() < 0.5) this.person(g, 1, 0.3, rnd); }, 14);
      else put(s, side * 15, (g) => this.lampPost(g, 7.5), 14);
    }
    for (const c of CROSSWALKS.slice(1)) for (const side of [-1, 1]) put(c + side * 4, side * 14.7, light, 13);
  }

  /** Obras: vala com terra, retroescavadeira, cones e barreira listrada, com setas para o lado livre. */
  private buildWorks(): void {
    const t = this.track, rnd = rng(57), low = { lit: false };
    t.def.blocks!.forEach((b, n) => {
      const side = b.l < -7 ? -1 : 1;
      this.putAt(b.from, (g) => {
        const at = (z: number, x: number) => { const [X, Y, Z] = this.point(b.from + z, side * x); t.at(b.from + z, here); g.place(X, Y, Z, -here.tx, -here.tz); };
        const cone = (z: number, x: number) => { at(z, x); g.box(0, 0, 0, 0.72, 0.09, 0.72, 0x2a2c34).cone(0, 0.09, 0, 0.5, 0.42, 0.5, ORANGE, { tw: 0.34, td: 0.34, n: 8 }).cone(0, 0.51, 0, 0.34, 0.22, 0.34, 0xffffff, { tw: 0.26, td: 0.26, n: 8 }).cone(0, 0.73, 0, 0.26, 0.34, 0.26, ORANGE, { tw: 0.08, td: 0.08, n: 8 }); };
        for (let z = 0.6; z < 10; z += 1.55) cone(z, 0.75);
        for (let x = 2; x < 13; x += 1.7) cone(9.7, x);
        // Vala e montes de terra
        at(5.6, 7.4); g.box(0, 0.02, 0, 10.4, 0.05, 6.6, 0x4a3a2e);
        for (let k = 0; k < 7; k++) { at(3 + rnd() * 5.6, 3 + rnd() * 9.5); const w = 1.8 + rnd() * 2; g.blob(0, -w * 0.25, 0, w, w * 0.8, w, mix(0x8a6444, 0xb08a60, rnd()), { n: 7, rings: 4, lump: 0.1, crisp: 0.3 }); }
        // Tubos de concreto e a máquina
        for (const x of [11, 12.4]) { at(3.4, x); g.cone(0, 0, 0, 1.2, 1.7, 1.2, CONCRETE, { n: 12, top: 0x3a3c42 }); }
        at(6, n === 1 ? 5.6 : 6.4);
        for (const x of [-1.15, 1.15]) g.cone(x, 0, 0, 0.6, 0.85, 3.4, 0x26282e, { sq: 5, n: 12 });
        g.box(0, 0.85, 0, 2.5, 1.1, 2.8, YELLOW, { tw: 2.3, td: 2.5 }).box(-0.5, 1.95, 0, 1.4, 1.5, 1.5, 0x37505e, { tw: 1.2, td: 1.3, top: YELLOW }).box(0.7, 1.95, -0.6, 0.9, 0.7, 1.2, mix(YELLOW, 0, 0.12));
        beam(g, g.spot([0.5, 1.9, 0.9]), g.spot([0.5, 4.7, 2.6]), 0.5, YELLOW); beam(g, g.spot([0.5, 4.7, 2.6]), g.spot([0.5, 2.1, 4.2]), 0.4, YELLOW);
        g.box(0.5, 1.1, 4.1, 1, 1.1, 0.9, 0x5a5e66, { tw: 0.7 });
        // Barreira de frente para quem vem
        for (const X of [1.9, 5.2, 8.5, 11.8]) {
          at(0.2, X);
          for (let k = 0; k < 4; k++) for (const Y of [0.5, 1.05]) g.box(-1.2 + k * 0.8, Y, 0, 0.8, 0.36, 0.12, (k + (Y > 1 ? 1 : 0)) % 2 ? 0xffffff : ORANGE, low);
          for (const q of [-1.3, 1.3]) g.box(q, -0.1, -0.1, 0.14, 1.6, 0.14, 0x5a5e66);
          g.box(1.3, 1.5, -0.1, 0.34, 0.34, 0.34, 0xffd447, low);
        }
        // Placa grande, com a seta para a passagem
        at(0.9, 4); g.box(0, 0, -0.1, 0.2, 2, 0.2, 0x5a5e66).box(0, 1.7, 0, 3.4, 1.9, 0.14, ORANGE, low);
        for (const o of [-0.9, 0, 0.9]) g.box((o + 0.2) * side, 2.65, 0.1, 0.42, 0.75, 0.08, 0x1c1e26, { tx: -0.4 * side, lit: false }).box((o - 0.2) * side, 1.9, 0.1, 0.42, 0.75, 0.08, 0x1c1e26, { tx: 0.4 * side, lit: false });
      });
      // Avisos antes, dos dois lados
      for (const back of [75, 48, 24]) for (const q of [-1, 1]) this.put(b.from - back, q * 13.4, (g) => {
        const [x, y, z] = this.point(b.from - back, q * 13.4);
        t.at(b.from - back, here);
        g.place(x, y, z, -here.tx, -here.tz).box(0, 0, 0, 0.16, 1, 0.16, 0x5a5e66).box(0, 0.9, 0, 2.3, 1.7, 0.12, ORANGE, low);
        for (const o of [-0.55, 0.25]) g.box((o + 0.35) * side, 1.75, 0.1, 0.36, 0.65, 0.08, 0x1c1e26, { tx: -0.4 * side, lit: false }).box((o - 0.05) * side, 1.1, 0.1, 0.36, 0.65, 0.08, 0x1c1e26, { tx: 0.4 * side, lit: false });
      }, 0);
    });
  }

  // ---------- Rodovia, túnel e mata ----------

  private buildHighway(): void {
    const t = this.track, rnd = rng(31), put = this.put.bind(this), leaf = () => LEAVES[Math.floor(rnd() * 4)];
    const wood = (g: Geo) => { if (rnd() < 0.18) palmTree(g, rnd, 0x8f7f68, [0x3f8f45, 0x57a24c], 0x20602f, 1); else leafyTree(g, 7 + rnd() * 6, 6 + rnd() * 3.5, leaf(), 0x6a5038, 2); };
    const bush = (g: Geo) => { const w = 1.7 + rnd() * 1.5; g.blob(0, -0.5, 0, w * 1.2, 1.6, w * 1.1, leaf(), { lump: 0.09 }); };
    for (let s = 1445; s < 2300; s += 9) {
      const j = () => rnd() * 5, open = PASSAGES.some((p) => Math.abs(s - p) < 14);
      if (!open) put(s + j(), 19.5 + rnd() * 4, rnd() < 0.6 ? wood : bush, 16);
      put(s + j(), 36 + rnd() * 9, wood, 28); put(s + j(), 54 + rnd() * 28, wood, 36);
      // Do lado da cidade, só arbustos baixos: a vista fica aberta
      if (!open && rnd() < 0.6) put(s + j(), -(this.twin(s) > 0.3 ? 31 : 19.5) - rnd() * 4, bush, 18);
      if (this.twin(s) > 0.9 && Math.floor(s / 9) % 4 === 0) put(s, -14.7, (g) => { this.lampPost(g, 10); g.box(0, 9.6, -1.3, 0.14, 0.14, 2.8, 0xd4d9dd).box(0, 9.45, -2.6, 0.45, 0.16, 1, 0xfffbe8); }, 13);
    }
    // Painéis de propaganda
    for (const [s, off, n] of [[1800, 25, 6], [1955, 25, 5], [2080, 25, 7], [2215, 25, 3], [1500, 25, 1]]) this.putAt(s, (g) => {
      const [x, y, z] = this.point(s, off);
      t.at(s, here);
      g.place(x, y, z, -here.tx, -here.tz);
      for (const q of [-4.5, 4.5]) g.box(q, -6, -0.3, 0.5, 11, 0.5, STEEL);
      g.box(0, 4.6, -0.1, 14, 4.2, 0.35, WHITE).box(0, 4.4, 0.4, 14, 0.2, 1.2, STEEL);
      const c = g.spot([0, 6.7, 0.12]), a = g.spot([0, 0, 0]), r = g.spot([1, 0, 0]);
      this.boards.push({ p: c, r: [r[0] - a[0], 0, r[2] - a[2]], w: 13.4, h: 2.4, n });
    });
    for (const s of PASSAGES) this.passage(s, rnd);
    // Estátua no alto do morro, de braços abertos para a cidade
    let best: P = [-450, 0, 0];
    for (let x = -430; x < -385; x += 9) for (let z = 130; z < 250; z += 12) { const y = this.terrain.at(x, z); if (y > best[1]) best = [x, y, z]; }
    const g = new Geo(this.tone).place(best[0], best[1] - 1, best[2], 1, 0.1);
    g.cone(0, -3, 0, 13, 8, 13, CONCRETE, { tw: 9, td: 9, n: 12 }).cone(0, 5, 0, 5.4, 15, 4.4, WHITE, { tw: 4.2, td: 3.2, n: 10 }).cone(0, 20, 0, 4.4, 5, 3.2, WHITE, { tw: 3, td: 2.4, n: 10 }).blob(0, 25, 0, 2.6, 3.4, 2.6, WHITE, { n: 8 });
    for (const q of [-1, 1]) g.box(q * 5, 21.4, 0, 8, 1.8, 1.8, WHITE, { td: 1.4 });
    this.span(this.add(g, this.solid, 2), 0, 0);
  }

  /** Passarela de pedestres sobre a rodovia. */
  private passage(s: number, rnd: () => number): void {
    this.putAt(s, (g) => {
      const [x, y, z] = this.point(s, 0), up = 7.6, a = -33, b = 21, mid = (a + b) / 2, long = b - a;
      this.track.at(s, here);
      const { tx, tz } = here;
      g.place(x, y, z, tx, tz);
      g.box(mid, up, 0, long, 0.6, 3.2, CONCRETE);
      for (const q of [-1.6, 1.6]) { for (const h of [1.5, 2.1]) g.box(mid, up + h - 0.4, q, long, 0.12, 0.12, 0x2f86b8); for (let X = a; X <= b; X += 3) g.box(X, up + 0.6, q, 0.14, 2.8, 0.14, 0x2f86b8); }
      g.box(mid, up + 3.4, 0, long, 0.2, 3.8, 0x3f9ac8, { td: 2.6 });
      for (const X of [a + 0.6, -14.4, b - 0.6]) g.box(X, -6, 0, 0.9, up + 6, 1.8, mix(CONCRETE, 0, 0.08));
      // Rampas nas pontas
      for (const [X, q] of [[a, 1], [b, 1]]) for (let k = 0; k < 8; k++) g.box(X, -5, q * (2.6 + k * 2.4), 2.6, 5 + up - k * 1.25, 2.5, k & 1 ? CONCRETE : 0xd2d0ca);
      for (const X of [-20, -7, -5.8, 3, 11]) { const [px, py, pz] = g.spot([X, up + 0.6, 0]); g.place(px, py, pz, tx, tz); this.person(g, 0, 0, rnd); g.place(x, y, z, tx, tz); }
    });
  }

  /** Túnel em curva: revestimento claro com faixa azul, o morro por fora e os dois portais. */
  private buildTunnel(): void {
    const t = this.track, [a, b] = t.def.tunnel!, n = Math.round((b - a) / 6), ds = (b - a) / n, rnd = rng(29), inner: P[][] = [], outer: P[][] = [];
    const arch: [number, number][] = [[-14.5, -1.5], [-14.4, 4.6], [-11.8, 8.2], [-5.5, 10.4], [5.5, 10.4], [11.8, 8.2], [14.4, 4.6], [14.5, -1.5]], offs = [-60, -44, -30, -17, -6, 6, 17, 30, 44, 60], shell = [0x2f7fb0, 0xe6ecee, 0xc6cbcd, 0xaab0b4];
    for (let i = 0; i <= n; i++) {
      const s = a + i * ds, y = this.point(s, 0)[1], ground = (o: number) => { const [x, , z] = this.point(s, o); return this.terrain.at(x, z) - y; }, top = Math.max(20, 0.72 * Math.min(ground(-60), ground(60)) + 6);
      inner.push(arch.map(([x, h]) => this.point(s, x, h)));
      outer.push(offs.map((o) => { const [x, , z] = this.point(s, o), dome = top * (1 - 0.3 * (o / 44) ** 2) + (i % n ? (rnd() - 0.5) * 2.4 : 0); return [x, y + (Math.abs(o) === 60 ? ground(o) - 1 : Math.max(ground(o) + 1, dome)), z]; }));
    }
    const inN = gridNormals(inner), outN = gridNormals(outer), green = outer.map((r) => r.map(() => mix(0x4f9446, FOREST, rnd()))), light = new Geo(), hill = new Geo(this.tone);
    for (let i = 0; i < n; i++) {
      const c = this.point(a + i * ds, 0, 4), glow = [this.glow(a + i * ds), this.glow(a + (i + 1) * ds)];
      const paint = (r: number, j: number) => { const v = glow[r - i], base = shell[Math.min(j, 7 - j)]; return [0, 8, 16].reduce((m, q) => m | (Math.min(255, Math.round(((base >> q) & 255) * v[2 - q / 8] * 1.1)) << q), 0); };
      light.sheet(inner, inN, paint, (_, j) => { const p = inner[i][j]; return [2 * p[0] - c[0], 2 * p[1] - c[1], 2 * p[2] - c[2]]; }, i, i + 1);
      hill.sheet(outer, outN, (r, j) => green[r][j], () => c, i, i + 1, 0.15);
      if (i % 3 === 1) for (const x of [-5, 5]) { const [X, Y, Z] = this.point(a + i * ds, x, 9.9); t.at(a + i * ds, here); light.place(X, Y, Z, here.tx, here.tz).box(0, 0, 0, 0.7, 0.18, 2.4, 0xfff6dc, { lit: false }); }
      // Copas sobre o morro
      for (let k = 0; k < 3; k++) { const o = outer[i][1 + Math.floor(rnd() * 8)], w = 6 + rnd() * 5; hill.place(o[0] + rnd() * 5, o[1], o[2] + rnd() * 5).blob(0, -w * 0.2, 0, w, w * 0.85, w, LEAVES[Math.floor(rnd() * 4)], { n: 7, rings: 4, lump: 0.08 }); }
    }
    this.span(this.add(light, this.thin, 3), a, b);
    this.span(this.add(hill, this.thin, 3), a, b);
    const f = new Geo(this.tone);
    for (const [i, s, out] of [[0, a, -1], [n, b, 1]]) {
      const I = inner[i], O = outer[i], back = this.point(s - out * 30, 0, 5), c = this.point(s, 0, 3);
      for (let q = 0; q + 1 < I.length; q++) f.quad(I[q], I[q + 1], O[q + 2], O[q + 1], mix(0x8d7a68, 0x4f7a42, 0.35 + rnd() * 0.4), back);
      f.tri(O[0], O[1], I[0], 0x5d8a48, back); f.tri(O[9], O[8], I[7], 0x5d8a48, back);
      t.at(s, here);
      const move = (p: P, k: number, d: number): P => [c[0] + (p[0] - c[0]) * k + here.tx * d, c[1] + (p[1] - c[1]) * k, c[2] + (p[2] - c[2]) * k + here.tz * d], d = out * 1.4;
      for (let q = 0; q + 1 < I.length; q++) {
        f.quad(move(I[q], 1, d), move(I[q + 1], 1, d), move(I[q + 1], 1.18, d), move(I[q], 1.18, d), WHITE, back);
        f.quad(move(I[q], 1, 0), move(I[q + 1], 1, 0), move(I[q + 1], 1, d), move(I[q], 1, d), 0xa8a6a0, move(I[q], 1.4, d / 2));
        f.quad(move(I[q], 1.18, 0), move(I[q + 1], 1.18, 0), move(I[q + 1], 1.18, d), move(I[q], 1.18, d), CONCRETE, c);
      }
    }
    this.span(this.add(f, this.thin, 3), a, b);
  }

  private buildWoods(): void {
    const rnd = rng(37), put = this.put.bind(this), [a, b] = SHORE.woods;
    const wood = (g: Geo) => { if (rnd() < 0.2) palmTree(g, rnd, 0x8f7f68, [0x3f8f45, 0x57a24c], 0x20602f, 1); else leafyTree(g, 8 + rnd() * 6, 6.5 + rnd() * 3.5, LEAVES[Math.floor(rnd() * 4)], 0x6a5038, 2); };
    const fern = (g: Geo) => { const w = 1.8 + rnd() * 1.6; g.blob(0, -0.5, 0, w * 1.3, 1.7, w * 1.1, rnd() < 0.7 ? 0x4f9a48 : 0xd98fc0, { lump: 0.09 }); };
    for (let s = a; s < b; s += 7) for (const side of [-1, 1]) {
      const j = () => rnd() * 5;
      put(s + j(), side * (18.5 + rnd() * 3.5), rnd() < 0.72 ? wood : fern, 16);
      if (side > 0 || s < 2800) { put(s + j(), side * (29 + rnd() * 8), wood, 24); put(s + j(), side * (42 + rnd() * 26), wood, 30); }
    }
  }

  // ---------- Marcos ----------

  private buildWheel(): void {
    const { x, z, r } = WHEEL, y = this.terrain.at(x, z), hub: P = [x, y + r + 7, z], right: [number, number] = [0.98, 0.2], g = new Geo(this.tone), ring = new Geo(this.tone), N = 28, speed = 0.09;
    const at = (a: number, k: number, d: number): P => [hub[0] + Math.cos(a) * k * right[0] - d * right[1], hub[1] + Math.sin(a) * k, hub[2] + Math.cos(a) * k * right[1] + d * right[0]];
    g.place(x, y, z).cone(0, -4, 0, 72, 4.5, 72, 0xd8d0c2, { n: 24, foot: CONCRETE }).cone(0, 0.5, 0, 40, 0.5, 40, 0xe9e4da, { n: 24 });
    for (const d of [-4, 4]) for (const q of [-1, 1]) beam(g, [hub[0] + q * 17 * right[0] - d * 1.9 * right[1], y, hub[2] + q * 17 * right[1] + d * 1.9 * right[0]], at(0, 0, d * 0.7), 1.3, WHITE);
    beam(g, at(0, 0, -4), at(0, 0, 4), 2.6, 0x2f86b8);
    g.place(x, y, z, 0.34, -0.94).box(0, 0.5, 12, 15, 4.4, 6, WHITE).box(0, 4.9, 12, 16.5, 0.5, 7.5, 0x2f86b8);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832;
      for (const d of [-1.5, 1.5]) { beam(ring, at(a, r, d), at(b, r, d), 0.6, WHITE); beam(ring, at(a, r * 0.9, d), at(b, r * 0.9, d), 0.32, 0xdfe8ee); if (i % 2 === 0) beam(ring, at(a, 1, d * 1.6), at(a, r, d), 0.24, 0xe6edf2); }
      beam(ring, at(a, r, -1.5), at(a, r * 0.9, 1.5), 0.24, 0xdfe8ee);
      const cab = new Geo(this.tone), p = at(a, r + 1.6, 0);
      cab.place(...p).blob(0, -1.7, 0, 2.9, 3.4, 2.9, 0x4aa3d4, { n: 9, rings: 5, top: WHITE, foot: 0x2f6f98 });
      this.rides.add('wheel', cab, { kind: 'hang', pivot: hub, right, speed, rim: [Math.cos(a) * (r + 1.6), Math.sin(a) * (r + 1.6)] }, r * 2);
    }
    this.rides.add('wheel', g, { kind: 'lift', pivot: hub, speed: 0, amp: 0 });
    this.rides.add('wheel', ring, { kind: 'spin', pivot: hub, right, speed });
  }

  /** Bondinhos entre a Barra Sul e o alto do morro, por cima da pista. */
  private buildCable(): Shoal {
    const [a, b] = CABLE, g = new Geo(this.tone), at = (k: number, side: number): P => [a[0] + (b[0] - a[0]) * k + side * 2.2, a[1] + (b[1] - a[1]) * k - 14 * k * (1 - k) + 3.4, a[2] + (b[2] - a[2]) * k + side * 2.6];
    for (const q of [-1, 1]) for (let i = 0; i < 16; i++) beam(g, at(i / 16, q), at((i + 1) / 16, q), 0.16, 0x4a4f58);
    const d: [number, number] = [b[0] - a[0], b[2] - a[2]];
    for (const [k, w] of [[0, 13], [1, 13]]) {
      const [x, y, z] = at(k, 0), floor = this.terrain.at(x, z);
      g.place(x, floor, z, d[0], d[1]).box(0, -4, 0, w * 0.7, y - floor - 1.6, 10, CONCRETE).box(0, y - floor - 5.6, 0, w, 0.7, 15, WHITE).box(0, y - floor + 1.4, 0, w + 1, 1.6, 16, 0xe8412f, { tw: w * 0.7, td: 14 });
      for (const X of [-w / 2 + 0.6, w / 2 - 0.6]) for (const Z of [-6.6, 6.6]) g.box(X, y - floor - 5, Z, 0.5, 6.6, 0.5, WHITE);
    }
    for (const k of [0.52, 0.76]) { const [x, y, z] = at(k, 0), floor = this.terrain.at(x, z); g.place(x, floor, z, d[0], d[1]).box(0, -3, 0, 2.4, y - floor + 3.4, 2.4, WHITE, { tw: 1.2, td: 1.2 }).box(0, y - floor, 0, 8, 0.7, 1, 0xe8412f); }
    this.span(this.add(g, this.solid, 2), 0, 0);
    const c = new Geo(this.tone).place(0, 0, 0, 0, 1);
    c.cone(0, -1.2, 0, 2.4, 1.1, 2.8, 0xe8412f, { sq: 4, n: 14 }).cone(0, -0.1, 0, 2.4, 1.3, 2.8, 0x4f86a4, { sq: 4, n: 14, tw: 2.1, td: 2.5 }).cone(0, 1.2, 0, 2.2, 0.3, 2.6, WHITE, { sq: 4, n: 14 }).box(0, 1.5, 0, 0.16, 2, 0.16, 0x4a4f58).box(0, 3.3, 0, 0.3, 0.3, 1.2, 0x4a4f58);
    const s = new Shoal(c.build(), new MeshBasicMaterial({ vertexColors: true }), CABINS);
    HEAD[0] = d[0]; HEAD[2] = d[1];
    this.scene.add(s.mesh);
    return s;
  }

  /** Molhe da Barra Sul: pedras, passarela, pescadores e o farol na ponta. */
  private buildMolhe(): void {
    const g = new Geo(this.tone), rnd = rng(19), a: P = [330, 2.6, 392], b: P = [462, 2.6, 452], l = Math.hypot(b[0] - a[0], b[2] - a[2]), fx = (b[0] - a[0]) / l, fz = (b[2] - a[2]) / l;
    const home = () => g.place(a[0], a[1], a[2], fx, fz);
    home().box(0, -4, l / 2, 6, 4, l, CONCRETE, { top: 0xd6cfc2 });
    for (const q of [-1, 1]) for (let z = 8; z < l + 6; z += 2.6) { const w = 2.4 + rnd() * 1.8; g.blob(q * (4 + rnd() * 1.6), -3.4 + rnd() * 0.5, z, w, w * 0.95, w, mix(0x7d7a78, 0xa8a29a, rnd()), { n: 6, rings: 3, lump: 0.1, crisp: 0.5 }); }
    for (let z = 6; z < l; z += 17) g.box(-2.7, 0, z, 0.18, 4.6, 0.18, WHITE).box(-2.4, 4.5, z, 0.9, 0.16, 0.4, 0xfffbe8);
    for (let k = 0; k < 14; k++) this.person(g, (rnd() - 0.5) * 4, 6 + rnd() * (l - 14), rnd);
    g.cone(0, 0, l - 4, 4.4, 1.2, 4.4, CONCRETE, { n: 12 });
    for (let k = 0; k < 5; k++) g.cone(0, 1.2 + k * 2.2, l - 4, 2.7 - k * 0.2, 2.2, 2.7 - k * 0.2, k & 1 ? WHITE : 0xe0402f, { tw: 2.5 - k * 0.2, td: 2.5 - k * 0.2, n: 12 });
    g.cone(0, 12.2, l - 4, 2.8, 0.3, 2.8, WHITE, { n: 12 }).cone(0, 12.5, l - 4, 1.5, 1.6, 1.5, 0xfff2b0, { n: 10, lit: false }).cone(0, 14.1, l - 4, 2.1, 1.1, 2.1, 0xe0402f, { tw: 0.1, td: 0.1, n: 10 });
    this.span(this.add(g, this.solid, 3), 0, 0);
  }

  /** Ilha verde em frente à praia, o barco pirata dos passeios, lanchas e veleiros. */
  private buildOffshore(): void {
    const g = new Geo(this.tone), rnd = rng(13);
    g.place(545, 0, -40);
    g.blob(0, -9, 0, 104, 18, 60, 0xa89c88, { n: 14, rings: 6, lump: 0.05, crisp: 0.3 }).blob(-4, -6, 0, 88, 30, 48, FOREST, { n: 14, rings: 6, lump: 0.05, top: 0x57a04a });
    for (let k = 0; k < 46; k++) { const u = rnd() * 6.283, v = Math.sqrt(rnd()) * 0.86, w = 6 + rnd() * 5; g.blob(-4 + Math.cos(u) * v * 40, 20 * Math.sqrt(1 - v * v) + 1, Math.sin(u) * v * 21, w, w * 0.8, w, LEAVES[Math.floor(rnd() * 4)], { n: 6, rings: 3 }); }
    // Barco pirata, com velas e bandeiras
    const wood = 0x8a5a34;
    g.place(436, 0, 95, 0.25, -1).cone(0, -1, 0, 6, 5, 22, wood, { tw: 8.4, td: 27, n: 16, foot: 0x5a3820, top: 0xc49a68 }).box(0, 4, -9.5, 7, 3.6, 7, wood, { td: 8, top: 0xc49a68 }).box(0, 4.6, -13.2, 5, 1.6, 0.4, YELLOW).box(0, 4, 10.6, 4.6, 1.8, 5, wood, { tw: 2, tz: 2 });
    beam(g, g.spot([0, 5, 12]), g.spot([0, 8.6, 20]), 0.4, wood);
    for (const [z, h] of [[-6, 19], [1.5, 24], [8, 18]]) {
      g.cone(0, 3.6, z, 0.7, h, 0.7, wood, { tw: 0.35, td: 0.35, n: 7 });
      for (const [y, w, H] of [[5.4, 9.5, h * 0.38], [6 + h * 0.4, 7.4, h * 0.3]]) g.box(0, y, z + 0.7, w, H, 0.3, WHITE, { tw: w * 0.84, tz: -0.4 }).box(0, y + H, z + 0.3, w * 0.94, 0.25, 0.25, wood);
      g.box(0, 3.6 + h, z - 1, 0.08, 1.2, 2, 0x22252e);
    }
    [[408, -250], [470, -190], [430, -110], [410, 20], [500, 170], [420, 210], [470, 290], [418, 330], [520, -330], [300, 520], [220, 500], [160, -540], [250, -530], [390, -400]].forEach(([x, z], i) => {
      const c = [WHITE, 0x2f7fb8, 0xf2c230, 0xe0402f, 0x3fb8a8][i % 5];
      g.place(x, 0, z, rnd() - 0.5, rnd() - 0.5).cone(0, -0.4, 0, 2.2, 1.5, 7, c, { tw: 3.2, td: 9.4, n: 14, foot: mix(c, 0, 0.3), top: 0xe8dcc6 });
      if (i % 2) { g.cone(0, 1, 0.4, 0.2, 11, 0.2, WHITE, { n: 5 }); for (const o of [-0.05, 0.05]) { g.leaf([o, 1.8, 0.1], [o, 11.4, 0.1], [o, 1.8, -4.4], WHITE); g.leaf([o, 1.7, 0.8], [o, 10, 0.6], [o, 1.5, 4.3], c === WHITE ? 0xe0402f : c); } }
      else g.box(0, 1, -0.6, 2, 1.2, 3, WHITE, { tw: 1.6, td: 2 }).box(0, 1.3, -0.5, 2.04, 0.5, 2.6, 0x2f4454);
    });
    this.add(g, this.thin, 3);
  }
}

const here = newSample(), spot: P = [0, 0, 0], way: P = [0, 0, 1], HEAD: P = [0, 0, 1];
