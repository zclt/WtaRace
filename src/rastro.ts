// Cenário: serra catarinense no fim da tarde. Campos com araucárias, mirante, paredões em zigue-zague, neblina, cachoeiras, a vila do vale e o túnel.
import { BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Fog, InstancedMesh, LinearSRGBColorSpace, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, RepeatWrapping, Scene, ShaderMaterial, Vector3 } from 'three';
import { canvas, onSky } from './city.ts';
import { Geo, gridNormals, mix, type Light } from './geo.ts';
import { CURB, DESCENT, newSample, PIT, ROCK_EDGE, riverAt, RIVER_HEAD, Track } from './track.ts';
import { leafyTree, rng, World, type P } from './world.ts';

const HAZE = 0xf0cba6, MIST = 0xd3d2da, CLEAR: [number, number] = [150, 600], THICK: [number, number] = [6, 105];
/** Sol baixo a oeste, um pouco ao norte: aparece à frente de quem sai do túnel. */
const SUN = { az: Math.PI + 0.2, el: 0.13 };
const LATE: Light = { dir: [-0.6, 0.62, -0.42], sun: [0.54, 0.4, 0.22], shade: [0.66, 0.62, 0.68] };
const GRASS = 0x8fa650, FIELD = 0xb0ad5a, FOREST = 0x3f7345, CONCRETE = 0xc4beb2, STONE = [0x8f8478, 0x7c7268, 0xa1968a], WOOD = 0x8a6444, WHITE = 0xf8f4ea, ORANGE = 0xff8a1f, LAMP = 0xffe2a0;
/** Camadas do paredão, de baixo para cima. */
const ROCK = [0x7d6c62, 0x9c8674, 0x85746a, 0xb09780, 0x907c6e];
const LEAVES = [0x2f6f40, 0x3d8048, 0x55904a, 0x2a6248];
const CLOTHES = [0xe8412f, 0xf2c230, 0x2f8fd6, 0xffffff, 0x46b07f, 0x7a5ac0];
/** Cachoeiras do paredão: metro da pista, lado, largura e altura. */
const FALLS: [number, number, number, number][] = [[1222, 1, 4, 9], [1868, 1, 6, 25], [1908, 1, 5, 27], [1950, 1, 13, 30], [1986, 1, 6, 26], [2655, -1, 5, 14]];
const TURBINES: [number, number, number][] = [[-470, -180, 0.3], [-520, 20, 1.4], [-455, 210, 2.6], [-500, 400, 0.9], [-545, -330, 3.4], [-215, 40, 1.9], [-190, 215, 0.1], [-420, -470, 2.2]];

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const within = (s: number, [a, b]: readonly [number, number], soft: number) => smooth(a - soft, a, s) * smooth(b + soft, b, s);
const noise = (a: number, b: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

export class Rastro extends World {
  protected override readonly asphalt: [number, number] = [0x54555d, 0x5e5f68];
  protected override readonly paint: [number, number, number] = [0xd9402e, 0xffffff, 0xf4e6b8];
  protected override readonly block = 170;
  override hiss = 0;
  private readonly clock = { value: 0 };
  private readonly veil = { value: 0 };
  private readonly blades: InstancedMesh;
  /** Altura do paredão a cada 4 m, à esquerda e à direita, e quanto o terreno cai do lado de fora. */
  private readonly rows = Math.round(this.track.length / 4);
  private readonly step = this.track.length / this.rows;
  private readonly wall: Record<-1 | 1, Float32Array> = { [-1]: new Float32Array(this.rows), 1: new Float32Array(this.rows) };
  private readonly fall: Record<-1 | 1, Float32Array> = { [-1]: new Float32Array(this.rows), 1: new Float32Array(this.rows) };
  private readonly rnd = rng(91);
  private song = 0;

  constructor(scene: Scene, track: Track) {
    super(scene, track, HAZE, LATE);
    scene.fog = new Fog(HAZE, ...CLEAR);
    this.measure();
    this.buildSky();
    this.buildLand();
    this.buildRoad();
    this.dimTunnel();
    this.buildCliffs();
    this.buildTunnel();
    this.buildFalls();
    this.buildBridge();
    this.buildFields();
    this.buildLookout();
    this.buildSlopes();
    this.buildVillage();
    this.buildRocks();
    this.buildPatches(0x35404c, 0x5f6d7c, null, (g) => {
      g.box(0, 0, 0, 0.16, 1.1, 0.16, 0x666a72).box(0, 1, 0, 2.2, 1.7, 0.12, ORANGE, { lit: false });
      for (const x of [-0.5, 0.5]) g.box(x, 1.25, 0.1, 0.22, 0.5, 0.06, 0x1c1e26, { lit: false }).box(x, 1.75, 0.1, 0.22, 0.45, 0.06, 0x1c1e26, { tw: 0.02, lit: false });
    });
    this.cornerSigns();
    this.pitBoxes([0xe9dcc4, 0x7fae8c]);
    this.flush();
    this.buildStart();
    this.blades = this.buildTurbines();
    this.gantry(DESCENT.lookout[0] - 70, -13.8, 13.8, 8.2, 'MIRANTE DA SERRA', '#6b3f1c', '#ffffff', 13);
    this.gantry(655, -13.8, 13.8, 8.2, '⚠  DESCIDA EM ZIGUE-ZAGUE', '#e0a51c', '#1c1e26', 13);
    this.gantry(DESCENT.mist[0] - 45, -13.8, 13.8, 8.2, 'NEBLINA: SIGA AS PLACAS', '#3a4656', '#ffffff', 13);
    this.gantry(DESCENT.village[1] - 142, -13.8, 13.8, 8.2, 'VILA DO RIO DO RASTRO', '#0c6b42', '#ffffff', 13);
    this.gantry(track.def.tunnel![0] - 40, -13.8, 13.8, 8.2, 'TÚNEL DA SERRA', '#22303a', '#ffffff', 13);
  }

  protected sides(idx: number, band: number): [number, number] {
    const s = idx * this.track.ds, t = this.track;
    if (t.onBridge(s)) return [CONCRETE, band ? 0x9b9892 : 0x94918b];
    if (this.inTunnel(s)) return [0x77716c, band ? 0x8a837c : 0x827b75];
    const high = s < 600 || s > 3060, c = mix(high ? FIELD : 0x7c9a4c, GRASS, ((idx * 7) % 10) / 12), i = this.row(s);
    // No pé do paredão o acostamento é de terra e pedrinhas
    const edge = Math.max(this.wall[1][i], this.wall[-1][i]) > 2 ? mix(c, 0x8d7c6a, 0.6) : c;
    return [c, band ? edge : mix(edge, 0, 0.06)];
  }

  private row(s: number): number { return Math.floor(this.track.wrap(s) / this.step + 0.5) % this.rows; }
  private inTunnel(s: number, margin = 0): boolean { const [a, b] = this.track.def.tunnel!; return s > a - margin && s < b + margin; }
  /** Claridade dentro do túnel: clarão das bocas e poças de luz amarela. */
  private glow(s: number): P {
    const [a, b] = this.track.def.tunnel!, k = within(s, [a + 14, b - 14], 18), v = 0.52 + 0.2 * Math.cos((s - a) * 0.314);
    return [1 + (v * 1.15 - 1) * k, 1 + (v * 0.92 - 1) * k, 1 + (v * 0.66 - 1) * k];
  }
  override shade(dist: number): P { return this.glow(this.track.wrap(dist)); }

  override update(dist: number, time: number): void {
    const s = this.track.wrap(dist), k = within(s, [DESCENT.mist[0] + 20, DESCENT.mist[1] - 25], 70), fog = this.scene.fog as Fog, eye = this.sky.position;
    fog.color.copy(clear).lerp(misty, k);
    fog.near = CLEAR[0] + (THICK[0] - CLEAR[0]) * k ** 0.4;
    fog.far = CLEAR[1] + (THICK[1] - CLEAR[1]) * k ** 0.4;
    this.veil.value = k;
    this.hideFar(fog.far - (k > 0.5 ? 0 : 15));
    this.clock.value = time;
    this.hiss = 0.14 * Math.max(within(s, [1860, 2000], 60), 0.4 * within(s, [1210, 1235], 40), 0.7 * within(s, [2200, 2262], 50));
    if (time > this.song) { this.song = time + 3 + this.rnd() * 5; this.chirp = !this.inTunnel(s) && k < 0.5; }
    this.blades.visible = k < 0.8;
    if (this.blades.visible) TURBINES.forEach(([x, z, phase], i) => {
      const near = Math.hypot(x - eye.x, z - eye.z) < fog.far;
      turn.setFromAxisAngle(AXIS, phase + time * 0.9);
      this.blades.setMatrixAt(i, place.compose(spot.set(x, this.hubs[i], z), turn, size.setScalar(near ? 1 : 0.001)));
    });
    this.blades.instanceMatrix.needsUpdate = true;
  }

  /** Mede o terreno dos dois lados: onde ele sobe há paredão, onde desce há mureta. */
  private measure(): void {
    const t = this.track, [from, to] = t.def.bridge!;
    for (const q of [-1, 1] as const) {
      const rise = new Float32Array(this.rows), n = this.rows;
      for (let i = 0; i < n; i++) {
        const s = i * this.step, y = this.point(s, 0)[1], at = (o: number) => { const [x, , z] = this.point(s, q * o); return this.terrain.at(x, z) - y; };
        // Do lado de dentro da curva, o ponto não pode passar do centro dela
        const tight = t.k[t.index(s)] * q > 1 / 60;
        rise[i] = tight ? at(33) * 1.2 : Math.max(at(42), at(58) * 0.42);
        this.fall[q][i] = Math.min(at(33), at(48));
      }
      for (let i = 0; i < n; i++) {
        const s = i * this.step;
        let sum = 0;
        for (let d = -4; d <= 4; d++) sum += rise[(i + d + n) % n];
        const open = s < 600 || s > 3200 || (s > DESCENT.village[0] && s < DESCENT.village[1] + 20) ? 0 : 1, tall = FALLS.reduce((m, [at, side, w, h]) => (side === q ? Math.max(m, h * within(s, [at - w / 2 - 8, at + w / 2 + 8], 32)) : m), 0);
        const flat = 1 - within(s, [from - 6, to + 6], 14), h = sum / 9 < 1.6 ? 0 : Math.min(16, (sum / 9) * 1.05 + 1.5);
        this.wall[q][i] = Math.max(h * open * flat, tall);
      }
    }
  }

  private buildSky(): void {
    const rings: [number, number][] = [[-0.35, HAZE], [0.01, HAZE], [0.09, 0xf8cf9a], [0.22, 0xe3c3bc], [0.42, 0x9fb4d8], [0.85, 0x5f8cc8], [1.57, 0x4676b6]];
    const air = (e: number) => { const i = rings.findIndex(([a]) => a > e), [a, c] = rings[i - 1], [b, d] = rings[i]; return mix(c, d, (e - a) / (b - a)); };
    const g = this.skyDome(rings), rnd = rng(4), inside: P = [0, 0, 0];
    for (let k = 1; k <= 9; k++) { const u = k / 9, r = 0.13 * (1 - u) ** 1.25 + 0.034, glow = (e: number) => (k === 9 ? 0xfffbe2 : mix(air(e), 0xffe29a, u * 0.95)); this.puff(g, SUN.az, SUN.el, r, r, 612 - k * 3.6 - (0.164 - r) * 30, glow(SUN.el - r), glow(SUN.el + r)); }
    // Nuvens de fim de tarde, com a barriga rosada
    for (let i = 0; i < 14; i++) {
      const az = (i / 14) * 6.283 + rnd() * 0.25, e = 0.2 + rnd() * 0.3, w = 0.12 + rnd() * 0.12;
      if (Math.abs(az - SUN.az) < 0.3 && e < 0.32) continue;
      for (const [x, y, k, h] of [[-0.35, 0.006, 0.5, 0.17], [0.4, 0.008, 0.45, 0.16], [0, 0, 1, 0.1]]) this.puff(g, az + x * w, e + y, w * k, w * h, 600, 0xf0ab92, 0xfff0e0, 0.5);
    }
    // Serras ao longe, em três planos, mais altas a leste e a norte
    const N = 150, top = (az: number, k: number) => 0.045 - k * 0.022 + (0.016 - k * 0.003) * (Math.sin(az * 6 + k * 2) + 0.6 * Math.sin(az * 15 + k) + 0.3 * Math.sin(az * 34 + 2 * k)) + 0.016 * Math.cos(az + 0.6);
    for (const k of [0, 1, 2]) for (let i = 0; i < N; i++) {
      const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832, R = 560 - k * 4, c = [0xbfa9b4, 0x9f93a8, 0x857f99][k], low = mix(c, HAZE, 0.8);
      g.fade(onSky(a, -0.1 - k * 0.03, R), onSky(b, -0.1 - k * 0.03, R), onSky(b, top(b, k), R), onSky(a, top(a, k), R), [low, low, c, c], inside);
    }
    const mat = this.addSky(g);
    // Na neblina o céu inteiro some no branco
    const color = new Color(MIST);
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uVeil = this.veil; shader.uniforms.uMist = { value: color };
      shader.fragmentShader = 'uniform float uVeil; uniform vec3 uMist;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uMist, uVeil);\n#include <opaque_fragment>');
    };
    mat.customProgramCacheKey = () => 'veil';
  }

  private buildLand(): void {
    const rnd = rng(11);
    this.buildHills((a, b, c) => {
      const y = (a[1] + b[1] + c[1]) / 3, lo = Math.min(a[1], b[1], c[1]), steep = (Math.max(a[1], b[1], c[1]) - lo) / 14;
      if (y < 4) return y < 1.5 ? 0x7d715c : 0x9a8d6c;
      const green = mix(mix(0x6f9a4a, FOREST, smooth(14, 34, y)), mix(FIELD, GRASS, rnd() * 0.7), smooth(88, 101, y));
      return mix(mix(green, ROCK[Math.floor(rnd() * 5)], smooth(0.9, 1.7, steep) * 0.9), 0, rnd() * 0.07);
    }, 25);
  }

  /** Só o asfalto de dentro do túnel escurece: a cor de cada ponto já está pronta, então ela é ajustada aqui. */
  private dimTunnel(): void {
    const t = this.track, [a, b] = t.def.tunnel!;
    for (const { mesh, from, to } of this.spans) {
      if (mesh.renderOrder !== 1 || to < a || from > b) continue;
      const pos = mesh.geometry.getAttribute('position'), col = mesh.geometry.getAttribute('color');
      for (let i = 0; i < pos.count; i++) {
        let best = Infinity, at = 0;
        for (let q = t.index(a - 20); q < t.index(b + 20); q++) { const d = (t.px[q] - pos.getX(i)) ** 2 + (t.pz[q] - pos.getZ(i)) ** 2; if (d < best) { best = d; at = q * t.ds; } }
        const k = this.glow(at);
        col.setXYZ(i, col.getX(i) * k[0], col.getY(i) * k[1], col.getZ(i) * k[2]);
      }
    }
  }

  /** Beira da pista: brita, mureta nos precipícios, taipas nos campos e guarda-corpo da ponte. */
  protected override edge(g: Geo, i: number, s: number, ds: number): void {
    const t = this.track, e = (s + ds) % t.length, r = this.row(s), below: P = [this.point(s, 0)[0], -900, this.point(s, 0)[2]];
    const wall = (x: number, w: number, h: number, c: number, top = mix(c, 0xffffff, 0.2)) => {
      const X = x + Math.sign(x) * w, mid = this.point(s + ds / 2, x + Math.sign(x) * w / 2, h / 2);
      g.quad(this.point(s, x, -0.3), this.point(e, x, -0.3), this.point(e, x, h), this.point(s, x, h), c, mid);
      g.quad(this.point(s, x, h), this.point(e, x, h), this.point(e, X, h), this.point(s, X, h), top, mid);
      g.quad(this.point(s, X, -1.2), this.point(e, X, -1.2), this.point(e, X, h), this.point(s, X, h), c, mid);
    };
    for (const q of [-1, 1] as const) {
      const bed = t.def.gravel!.find((o) => o.side === q && s + ds / 2 > o.from && s + ds / 2 < o.to);
      if (bed) for (let k = 0; k < 5; k++) {
        const a = CURB + 0.15 + k * 1.16, c = mix(0xd6c39c, 0xa08f70, noise(i, k + q * 9) * 0.8), up = 0.05 + (k & 1) * 0.07;
        g.quad(this.point(s, q * a, up), this.point(s, q * (a + 1.16), 0.12 - up + 0.05), this.point(e, q * (a + 1.16), 0.12 - up + 0.05), this.point(e, q * a, up), c, below);
      }
      if (t.onBridge(s) || t.onBridge(s + ds)) {
        wall(q * 14.1, 0.4, 0.22, CONCRETE);
        for (const up of [0.62, 1]) g.quad(this.point(s, q * 14.2, up), this.point(e, q * 14.2, up), this.point(e, q * 14.2, up + 0.14), this.point(s, q * 14.2, up + 0.14), 0xf4efe2, this.point(s, q * 20, 0.5));
        const [x, y, z] = this.point(s, q * 14.3); g.place(x, y, z).box(0, 0, 0, 0.28, 1.2, 0.28, i % 5 ? 0xf4efe2 : ORANGE);
        continue;
      }
      if (this.inTunnel(s, 2) || (q === t.pitSide && s > PIT.start - 16 && s < PIT.end + 16) || this.wall[q][r] > 1.2) continue;
      const deck = q < 0 && s > 528 && s < 578;
      if (!deck && (bed || this.fall[q][r] < -5) && s > 440) wall(q * 14.1, 0.45, 0.85, i % 6 === 0 ? 0xf2c230 : i & 1 ? CONCRETE : 0xb6b0a4);
      else if (!deck && (s < 450 || s > 3120)) wall(q * 15.4, 0.8, 0.8 + noise(i, q) * 0.25, STONE[Math.floor(noise(i, q + 5) * 3)]);
    }
  }

  /** Perfil do paredão em uma fileira: distância do centro da pista e altura sobre ela. */
  private profile(i: number, q: -1 | 1): P[] {
    const s = i * this.step, H = this.wall[q][i], y = this.point(s, 0)[1], k = this.track.k[this.track.index(s)] * q, far = k > 1 / 60 ? 32 : 40 + Math.max(0, H - 16) * 1.3;
    const at = (off: number, up: number): P => { const [x, , z] = this.point(s, q * off); return [x, y + up, z]; }, j = (n: number, m: number) => (noise(i * 0.7 + q, n) - 0.4) * m, big = Math.min(1, H / 8);
    const [bx, , bz] = this.point(s, q * far), back = this.terrain.at(bx, bz) - y - 0.7;
    if (H < 0.4) return [14.7, 15, 15.6, 16.6, 19, 25, far].map((o) => { const [x, , z] = this.point(s, q * o); return at(o, Math.min(-4.5, this.terrain.at(x, z) - y - 2)); });
    return [
      at(14.55, -0.8), at(14.75 + j(1, 0.7) * big, H * 0.24), at(15.3 + j(2, 1.5) * big, H * 0.52 + j(3, 1) * big), at(16.2 + j(4, 1.9) * big, H * 0.8 + j(5, 1) * big), at(18.6 + j(6, 2) * big, H + j(7, 1.2) * big),
      at(Math.min(far - 4, 26), Math.max(H * 0.98 + j(8, 1) * big, H + (back - H) * 0.35)), at(far, back),
    ];
  }

  private buildCliffs(): void {
    const n = this.rows, per = 68, parts: Geo[] = [];
    for (const q of [-1, 1] as const) {
      const rows = Array.from({ length: n }, (_, i) => this.profile(i, q)), slope = gridNormals(rows, true), rnd = rng(19 + q);
      const tint = rows.map((r, i) => r.map((_, j) => {
        const s = i * this.step, wet = FALLS.some(([at, side, w]) => side === q && Math.abs(s - at) < w / 2 + 5);
        if (j > 4) return mix(s > 3000 ? FIELD : 0x6d9448, FOREST, rnd() * 0.5);
        if (j === 4) return mix(0x7d9450, ROCK[3], rnd() * 0.6);
        return mix(mix(ROCK[(j + Math.floor(i / 9)) % 5], 0x5d7a45, rnd() < 0.24 ? 0.55 : 0.08), 0x3c3a3c, (wet ? 0.45 : 0) + rnd() * 0.16);
      }));
      for (let b = 0; b < n; b += per) {
        const g = parts[b / per] ??= new Geo(this.tone), last = Math.min(n, b + per);
        for (let i = b; i < last; i++) {
          if ((this.wall[q][i] < 0.4 && this.wall[q][(i + 1) % n] < 0.4) || this.inTunnel(i * this.step, -2)) continue;
          const c = this.point(i * this.step, 0, 4);
          g.sheet(rows, slope, (r, j) => tint[r][j], (_, j) => { const p = rows[i][j]; return j > 3 ? [p[0], p[1] - 60, p[2]] : [2 * p[0] - c[0], 2 * p[1] - c[1], 2 * p[2] - c[2]]; }, i, i + 1, 0.75);
        }
      }
    }
    parts.forEach((g, i) => this.span(this.add(g, this.thin, 3), i * per * this.step, (i + 1) * per * this.step));
  }

  /** Túnel: revestimento de concreto, o morro por fora e os dois portais. */
  private buildTunnel(): void {
    const t = this.track, [a, b] = t.def.tunnel!, n = Math.round((b - a) / 6), ds = (b - a) / n, rnd = rng(29), inner: P[][] = [], outer: P[][] = [];
    const arch: [number, number][] = [[-14.5, -1.5], [-14.4, 4.6], [-11.8, 8.2], [-5.5, 10.4], [5.5, 10.4], [11.8, 8.2], [14.4, 4.6], [14.5, -1.5]], offs = [-60, -44, -30, -17, -6, 6, 17, 30, 44, 60];
    for (let i = 0; i <= n; i++) {
      const s = a + i * ds, y = this.point(s, 0)[1], ground = (o: number) => { const [x, , z] = this.point(s, o); return this.terrain.at(x, z) - y; };
      const top = Math.max(18, 0.72 * Math.min(ground(-60), ground(60)) + 4);
      inner.push(arch.map(([x, h]) => this.point(s, x, h)));
      outer.push(offs.map((o) => { const [x, , z] = this.point(s, o), dome = top * (1 - 0.3 * (o / 44) ** 2) + (i % n ? (rnd() - 0.5) * 2.4 : 0); return [x, y + (Math.abs(o) === 60 ? ground(o) - 1 : Math.max(ground(o) + 1, dome)), z]; }));
    }
    const inN = gridNormals(inner), outN = gridNormals(outer), grass = outer.map((r) => r.map(() => mix(0x6d9448, FOREST, rnd())));
    for (let k = 0; k < n; k += 15) {
      const last = Math.min(n, k + 15), h = new Geo(this.tone), g = new Geo();
      for (let i = k; i < last; i++) {
        const c = this.point(a + i * ds, 0, 4), shine = this.glow(a + i * ds), next = this.glow(a + (i + 1) * ds);
        const paint = (r: number, j: number) => { const v = r === i ? shine : next, base = j === 0 || j === 7 ? 0xb8b0a4 : j === 1 || j === 6 ? 0xe8e0d0 : 0xa8a096; return [0, 8, 16].reduce((m, q) => m | (Math.min(255, Math.round(((base >> q) & 255) * v[2 - q / 8] * 1.1)) << q), 0); };
        g.sheet(inner, inN, paint, (_, j) => { const p = inner[i][j]; return [2 * p[0] - c[0], 2 * p[1] - c[1], 2 * p[2] - c[2]]; }, i, i + 1);
        h.sheet(outer, outN, (r, j) => grass[r][j], () => c, i, i + 1, 0.15);
        if (i % 3 === 1) for (const x of [-5, 5]) { const [X, Y, Z] = this.point(a + i * ds, x, 9.9); t.at(a + i * ds, here); g.place(X, Y, Z, here.tx, here.tz).box(0, 0, 0, 0.7, 0.18, 2.4, 0xffd890, { lit: false }); }
      }
      this.span(this.add(g, this.thin, 3), a + k * ds, a + last * ds);
      this.span(this.add(h, this.thin, 3), a + k * ds, a + last * ds);
    }
    for (const [i, s, out] of [[0, a, -1], [n, b, 1]]) {
      const I = inner[i], O = outer[i], f = new Geo(this.tone), back = this.point(s - out * 30, 0, 5);
      for (let q = 0; q + 1 < I.length; q++) f.quad(I[q], I[q + 1], O[q + 2], O[q + 1], mix(ROCK[q % 5], 0x5d7a45, rnd() * 0.35), back);
      f.tri(O[0], O[1], I[0], ROCK[1], back); f.tri(O[9], O[8], I[7], ROCK[1], back);
      // Moldura de concreto em volta da boca
      for (let q = 0; q + 1 < I.length; q++) {
        const move = (p: P, k: number, d: number): P => { const c = this.point(s, 0, 3); return [c[0] + (p[0] - c[0]) * k + here.tx * d, c[1] + (p[1] - c[1]) * k, c[2] + (p[2] - c[2]) * k + here.tz * d]; };
        t.at(s, here);
        const d = out * 1.1;
        f.quad(move(I[q], 1, d), move(I[q + 1], 1, d), move(I[q + 1], 1.14, d), move(I[q], 1.14, d), CONCRETE, back);
        f.quad(move(I[q], 1, 0), move(I[q + 1], 1, 0), move(I[q + 1], 1, d), move(I[q], 1, d), 0x9a948a, move(I[q], 1.4, d / 2));
        f.quad(move(I[q], 1.14, 0), move(I[q + 1], 1.14, 0), move(I[q + 1], 1.14, d), move(I[q], 1.14, d), 0xb0aa9e, this.point(s, 0, 3));
      }
      this.span(this.add(f, this.thin, 3), s, s);
    }
  }

  /** Água que cai: listras que descem, calculadas no vídeo. As cascatas acompanham a rocha; a maior nasce no planalto e vira o rio. */
  private buildFalls(): void {
    const [c, x] = canvas(128, 256), rnd = rng(6);
    x.fillStyle = '#777'; x.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 260; i++) {
      const u = rnd() * 128, v = rnd() * 256, w = 1 + rnd() * 4, h = 20 + rnd() * 90;
      x.fillStyle = rnd() < 0.55 ? 'rgba(255,255,255,.3)' : 'rgba(0,0,0,.24)';
      for (const a of [-128, 0, 128]) for (const b of [-256, 0, 256]) { x.beginPath(); x.ellipse(u + a, v + b, w, h / 2, 0, 0, 7); x.fill(); }
    }
    const map = new CanvasTexture(c), fog = this.scene.fog as Fog;
    map.wrapS = map.wrapT = RepeatWrapping;
    const pos: number[] = [], uv: number[] = [], foam = new Geo(this.tone);
    /** Tira de água entre fileiras de pontos; `down` é a distância já percorrida pela queda. */
    const strip = (rows: P[][], wide: number) => {
      const across = rows[0].length - 1;
      let down = 0;
      for (let i = 0; i + 1 < rows.length; i++) {
        const m = across >> 1, len = Math.hypot(...[0, 1, 2].map((q) => rows[i + 1][m][q] - rows[i][m][q]));
        for (let j = 0; j < across; j++) for (const [I, J] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) {
          pos.push(...rows[i + I][j + J]); uv.push((j + J) / across, down + I * len, wide);
        }
        down += len;
      }
    };
    for (const [at, side, w] of FALLS) {
      const q = side as 1 | -1, cuts = 6, rows: P[][] = [];
      for (let j = 4; j >= 0; j--) rows.push(Array.from({ length: cuts + 1 }, (_, u) => {
        const s = (at + (u / cuts - 0.5) * w * (1.25 - j * 0.07)) / this.step, i = Math.floor(s), f = s - i, a = this.profile(i, q)[j], b = this.profile(i + 1, q)[j], m = this.point(s * this.step, 0);
        const p: P = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], l = Math.hypot(m[0] - p[0], m[2] - p[2]);
        return [p[0] + ((m[0] - p[0]) / l) * 0.75, p[1] + (j === 4 ? 0.35 : 0), p[2] + ((m[2] - p[2]) / l) * 0.75];
      }));
      strip(rows, w);
      for (let k = 0; k < w * 1.1; k++) { const [X, Y, Z] = this.point(at + (rnd() - 0.5) * w * 1.3, q * (14.3 + rnd() * 0.5)); foam.place(X, Y, Z).blob(0, -0.4, 0, 1 + rnd(), 0.8 + rnd() * 0.7, 1 + rnd(), 0xe8f2f6, { n: 7, lit: false, foot: 0xb8d0da }); }
    }
    const big: P[][] = [];
    for (let X = RIVER_HEAD - 84; X <= RIVER_HEAD + 18; X += 4) { const z = riverAt(RIVER_HEAD); big.push([-10, -5, 0, 5, 10].map((o) => [X, Math.max(0.5, this.terrain.at(X, z + o * 0.9) + 1.3), z + o * (0.8 + 0.4 * smooth(RIVER_HEAD - 70, RIVER_HEAD, X))])); }
    strip(big, 20);
    for (let k = 0; k < 26; k++) foam.place(RIVER_HEAD + rnd() * 16, 0, riverAt(RIVER_HEAD) + (rnd() - 0.5) * 22).blob(0, -0.4, 0, 2 + rnd() * 2.5, 1.4 + rnd() * 1.8, 2 + rnd() * 2.5, 0xe8f2f6, { n: 7, lit: false, foot: 0xb8d0da });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('aFall', new BufferAttribute(new Float32Array(uv), 3));
    g.computeBoundingSphere();
    const shared = { uMap: { value: map }, uTime: this.clock, uFog: { value: fog.color } };
    const water = new Mesh(g, new ShaderMaterial({
      side: DoubleSide, uniforms: shared,
      vertexShader: 'attribute vec3 aFall; varying vec3 vFall; varying float vD; void main() { vFall = aFall; vec4 v = modelViewMatrix * vec4(position, 1.); vD = -v.z; gl_Position = projectionMatrix * v; }',
      fragmentShader: `uniform sampler2D uMap; uniform float uTime; uniform vec3 uFog; varying vec3 vFall; varying float vD;
        void main() {
          float u = vFall.x * vFall.z * .11, a = texture2D(uMap, vec2(u, vFall.y * .035 - uTime * .55)).r, b = texture2D(uMap, vec2(u * 1.7 + .3, vFall.y * .05 - uTime * .8)).r, w = (a + b) * .5;
          if (min(vFall.x, 1. - vFall.x) * vFall.z < a * 1.1 - .25) discard;
          vec3 c = mix(vec3(.5, .66, .74), vec3(1., .99, .97), smoothstep(.34, .62, w));
          gl_FragColor = vec4(mix(c, uFog, smoothstep(${CLEAR[0]}., ${CLEAR[1]}., vD)), 1.);
        }`,
    }));
    water.renderOrder = 4;
    this.scene.add(water);
    this.add(foam, this.solid, 4);
    // O rio, com a mesma textura deitada
    const river = new Mesh(new PlaneGeometry(225, 160), new ShaderMaterial({
      uniforms: shared,
      vertexShader: 'varying vec3 vAt; varying float vD; void main() { vec4 w = modelMatrix * vec4(position, 1.), v = viewMatrix * w; vAt = w.xyz; vD = -v.z; gl_Position = projectionMatrix * v; }',
      fragmentShader: `uniform sampler2D uMap; uniform float uTime; uniform vec3 uFog; varying vec3 vAt; varying float vD;
        void main() {
          float a = texture2D(uMap, vec2(vAt.z * .06, uTime * .14 - vAt.x * .012)).r, b = texture2D(uMap, vec2(vAt.z * .11 + .4, uTime * .22 - vAt.x * .02)).r;
          vec3 c = mix(vec3(.24, .43, .46), vec3(.95, .9, .82), smoothstep(.5, .85, (a + b) * .5) * .8);
          gl_FragColor = vec4(mix(c, uFog, smoothstep(${CLEAR[0]}., ${CLEAR[1]}., vD)), 1.);
        }`,
    }));
    river.rotation.x = -Math.PI / 2;
    river.position.set(317, 0.5, 130);
    river.renderOrder = 6;
    this.scene.add(river);
  }

  /** Ponte de concreto em arcos sobre o rio. */
  private buildBridge(): void {
    const [from, to] = this.track.def.bridge!, g = new Geo(this.tone), y = this.point(from, 0)[1], n = 24, ds = (to - from) / n, spans = 3, long = (to - from) / spans;
    const p = (s: number, off: number, h: number): P => { const [x, , z] = this.point(s, off); return [x, h, z]; };
    const under = (s: number) => { const u = (((s - from) % long) / long) * 2 - 1; return y - 1.6 - 6.4 * (1 - Math.sqrt(Math.max(0, 1 - u * u * 0.96))); };
    for (let i = 0; i < n; i++) {
      const s = from + i * ds, e = s + ds, lo = under(s + 0.01), hi = under(e - 0.01), up = this.point(s, 14.5)[1] + 0.02, mid = p(s, 0, y - 1);
      for (const q of [-1, 1]) g.quad(p(s, q * 14.5, up), p(e, q * 14.5, this.point(e, 14.5)[1] + 0.02), p(e, q * 14.5, hi), p(s, q * 14.5, lo), mix(CONCRETE, 0x8a8478, 0.25), mid);
      g.quad(p(s, -14.5, lo), p(s, 14.5, lo), p(e, 14.5, hi), p(e, -14.5, hi), 0x8c867c, p(s, 0, y + 30));
    }
    for (let k = 0; k <= spans; k++) for (const q of [-9, 0, 9]) { const [x, , z] = p(from + k * long, q, 0); this.track.at(from + k * long, here); g.place(x, -5, z, here.tx, here.tz).box(0, 0, 0, 5, y - 2, 2.6, CONCRETE, { tw: 4, td: 1.8 }); }
    this.span(this.add(g, this.solid, 2), from, to);
  }

  /** Placa ou peça na beira da pista, de frente para quem vem. */
  private facing(s: number, off: number, make: (g: Geo) => void): void {
    this.put(s, off, (g) => { const [x, y, z] = this.point(s, off); this.track.at(s, here); g.place(x, y, z, -here.tx, -here.tz); make(g); }, 0);
  }

  private person(g: Geo, x: number, z: number, rnd: () => number, h = 1.1): void {
    const pick = (l: number[]) => l[Math.floor(rnd() * l.length)];
    g.cone(x, 0, z, 0.42, 0.8 * h, 0.34, pick([0x33405e, 0x5a4a4a, 0x2a2c34]), { n: 6 }).cone(x, 0.75 * h, z, 0.52, 0.72 * h, 0.36, pick(CLOTHES), { tw: 0.4, td: 0.3, n: 7 });
    g.blob(x, 1.42 * h, z, 0.36, 0.42, 0.36, pick([0xf2c9a0, 0xa8714a, 0x7a4e34, 0xe0ae84]), { n: 7, rings: 4, top: pick([0x2a1c18, 0x5a3a20, 0xc89a4a]) });
  }
  private parked(g: Geo, x: number, z: number, c: number): void {
    g.cone(x, 0.25, z, 4.2, 0.65, 1.8, c, { tw: 4, td: 1.7, sq: 5, n: 14, foot: mix(c, 0, 0.45) }).cone(x - 0.1, 0.9, z, 2.7, 0.55, 1.6, 0x2f3f4c, { tw: 1.9, td: 1.3, sq: 4, n: 14, top: c });
    for (const q of [-1.35, 1.35]) g.cone(x + q, 0, z, 0.7, 0.5, 1.86, 0x1c1e24, { sq: 5, n: 10 });
  }

  /** Araucária: tronco reto e a copa em taça, com os galhos virados para cima. */
  private araucaria(g: Geo, rnd: () => number): void {
    const h = 12 + rnd() * 7, w = 6.5 + rnd() * 2.5, bark = 0x7a5e4a, green = mix(0x2c5f3c, 0x447a42, rnd());
    g.cone(0, -1.5, 0, 0.95, h + 1, 0.95, bark, { tw: 0.5, td: 0.5, n: g.far ? 5 : 7 });
    const tiers = g.far ? 1 : 2;
    for (let k = 0; k < tiers; k++) {
      const y = h * (g.far ? 0.86 : 0.77 + k * 0.12), W = w * (g.far ? 1 : 0.8 + 0.2 * k), a0 = rnd() * 6, arms = g.far ? 5 : 6;
      for (let i = 0; i < arms; i++) {
        const a = a0 + (i / arms) * 6.283, x = Math.cos(a) * W * 0.44, z = Math.sin(a) * W * 0.44;
        if (!g.far) g.cone(0, y - 1.4, 0, 0.3, 1.5, 0.3, bark, { tx: x, tz: z, tw: 0.16, td: 0.16, n: 4 });
        g.blob(x, y - 0.3, z, W * 0.36, 1.2, W * 0.36, green, { n: 6, rings: 3, top: mix(green, 0xb8c860, 0.3) });
      }
    }
    g.blob(0, h * 0.97, 0, w * 0.6, 1.5, w * 0.6, green, { n: 7, rings: 3, top: mix(green, 0xb8c860, 0.3) });
  }

  private cow(g: Geo, x: number, z: number, rnd: () => number): void {
    const c = [0xf0e8da, 0x7a4a30, 0x3a3230][Math.floor(rnd() * 3)], q = rnd() < 0.5 ? 1 : -1, down = rnd() < 0.6;
    g.blob(x, 0.75, z, 2.2, 1.15, 0.95, c, { n: 9, rings: 5 }).cone(x + q * 1.05, down ? 0.25 : 1.35, z, 0.42, 0.75, 0.42, c, { tx: down ? -q * 0.1 : 0, tw: 0.5, td: 0.5, n: 6 }).blob(x + q * 0.2, 1.2, z + 0.1, 0.9, 0.72, 0.86, c === 0xf0e8da ? 0x4a3a32 : 0xe8dccb, { n: 7 });
    for (const X of [-0.7, 0.7]) for (const Z of [-0.26, 0.26]) g.cone(x + X, -0.2, z + Z, 0.24, 1.2, 0.24, mix(c, 0, 0.3), { n: 5 });
  }

  /** Quati: corpo pardo, focinho comprido e o rabo listrado para cima. */
  private coati(g: Geo, x: number, z: number, q: number, k: number): void {
    const fur = 0x9a6238, dark = 0x3e2a1e;
    g.blob(x, 0.3 * k, z, 1.5 * k, 0.72 * k, 0.62 * k, fur, { n: 9, rings: 5, foot: 0xc08a58 }).blob(x + q * 0.82 * k, 0.55 * k, z, 0.56 * k, 0.48 * k, 0.46 * k, fur, { n: 8, rings: 5 });
    g.cone(x + q * 1.02 * k, 0.6 * k, z, 0.3 * k, 0.24 * k, 0.26 * k, 0xe0c8a4, { tx: q * 0.26 * k, tw: 0.14 * k, td: 0.14 * k, n: 6 }).blob(x + q * 1.36 * k, 0.72 * k, z, 0.13 * k, 0.13 * k, 0.13 * k, dark, { n: 5, rings: 3 });
    for (const s of [-0.16, 0.16]) g.blob(x + q * 0.74 * k, 0.94 * k, z + s * k, 0.16 * k, 0.18 * k, 0.1 * k, dark, { n: 5, rings: 3 });
    for (const X of [-0.45, 0.45]) for (const Z of [-0.18, 0.18]) g.cone(x + X * k, -0.1, z + Z * k, 0.2 * k, 0.55 * k, 0.2 * k, dark, { n: 5 });
    for (let i = 0; i < 6; i++) g.cone(x - q * (0.68 + 0.05 * i) * k, (0.62 + i * 0.27) * k, z, (0.27 - i * 0.02) * k, 0.28 * k, (0.27 - i * 0.02) * k, i & 1 ? dark : 0xc89058, { tx: -q * 0.05 * k, tw: (0.25 - i * 0.02) * k, td: (0.25 - i * 0.02) * k, n: 6 });
  }

  /** Alto da serra: araucárias, gado, casa de fazenda e capim. */
  private buildFields(): void {
    const t = this.track, L = t.length, rnd = rng(42), put = this.put.bind(this), tree = (g: Geo) => this.araucaria(g, rnd);
    const bush = (g: Geo) => { const w = 1.6 + rnd() * 1.6; g.blob(0, -0.5, 0, w * 1.2, 1.5, w, rnd() < 0.5 ? 0x8f9a48 : 0x5f8a48, { lump: 0.09 }); };
    const rock = (g: Geo) => { const w = 1.4 + rnd() * 2; g.blob(0, -0.6, 0, w, w * 0.8, w * 0.85, STONE[Math.floor(rnd() * 3)], { lump: 0.09, crisp: 0.35, n: 7 }); };
    const herd = (g: Geo) => { g.far = false; for (let i = 0; i < 4; i++) this.cow(g, i * 3.4 - 5, (rnd() - 0.5) * 6, rnd); };
    for (let u = -290; u < 500; u += 9) for (const side of [-1, 1]) {
      const s = t.wrap(u), pit = side === t.pitSide && u > PIT.start - 36 && u < PIT.end + 28, r = rnd();
      if (!pit) put(s + rnd() * 6, side * (19 + rnd() * 6), r < 0.42 ? tree : r < 0.72 ? bush : rock);
      put(s + rnd() * 6, side * (31 + rnd() * 26), rnd() < 0.6 ? tree : bush, 27);
      if (rnd() < 0.55) put(s, side * (62 + rnd() * 50), tree, 45);
    }
    for (const [s, off] of [[20, -34], [335, 36], [410, -38], [L - 120, 38], [L - 60, -40], [250, -46]]) put(s, off, herd, 26);
    const farm = (g: Geo) => {
      g.far = false;
      g.box(0, -2, 0, 13, 5.4, 8, 0xe9dcc4).box(0, 3.4, 0, 14.6, 3, 9.8, 0x9c4a34, { tw: 9, td: 0.6 }).box(0, 0, 4.1, 1.4, 2.4, 0.16, 0x4a6a58).box(0, 2.7, 5.4, 13, 0.25, 3, 0x9c4a34);
      for (const x of [-6, -2.2, 2.2, 6]) g.box(x, -0.3, 6.6, 0.24, 3.1, 0.24, WOOD);
      for (const x of [-4, 4]) g.box(x, 1, 4.1, 1.6, 1.4, 0.16, 0xffd890, { lit: false });
      g.box(4.6, 5, -1, 1, 2.6, 1, 0x8a5a48);
    };
    put(320, -39, farm, 30); put(L - 95, 40, farm, 30);
  }

  /** Mirante: deque sobre o cânion, com gente, carros parados e uma família de quatis. */
  private buildLookout(): void {
    const rnd = rng(37);
    this.put(553, -20, (g) => {
      g.far = false;
      const o = this.point(553, -14.6), [, oy] = o; this.track.at(553, here);
      const l = Math.hypot(here.tx, here.tz);
      // z aponta para a pista; o deque vai de z 0 até z -13
      g.place(o[0], oy, o[2], -here.tz / l, here.tx / l);
      g.box(0, -9, -6.5, 44, 9.02, 13, CONCRETE, { top: 0xb9a384 });
      for (const y of [0.55, 1.05]) g.box(0, y, -12.8, 44, 0.12, 0.12, WOOD);
      for (let x = -22; x <= 22; x += 2.75) g.box(x, 0, -12.8, 0.18, 1.25, 0.18, WOOD);
      for (const x of [-21.9, 21.9]) for (const y of [0.55, 1.05]) g.box(x, y, -6.5, 0.12, 0.12, 12.6, WOOD);
      this.parked(g, -16, -4, 0x3f78a8); this.parked(g, -10.5, -4.2, 0xe8e6e0); this.parked(g, 16.5, -4, 0xc8483c);
      for (const x of [-6, -4.8, -1.5, 3, 4.1, 5.4, 10, 11]) this.person(g, x, -11 - rnd(), rnd, 1.1 + rnd() * 0.12);
      for (const x of [-3, 7.5]) g.cone(x, 0, -12, 0.24, 1.2, 0.24, 0x5a6068, { n: 6 }).cone(x, 1.2, -12.3, 0.36, 0.36, 0.9, 0x3f78a8, { n: 7 });
      // Quiosque de pinhão
      g.box(9, 0, -5, 4, 1.1, 2.6, WOOD, { top: 0xd8c4a0 }).cone(9, 2.6, -5, 6, 1.4, 4.6, 0x9c4a34, { tw: 1, td: 0.8, sq: 5, n: 12 });
      for (const x of [7.2, 10.8]) for (const z of [-6.1, -3.9]) g.box(x, 0, z, 0.16, 2.7, 0.16, WOOD);
      this.person(g, 9, -5.9, rnd);
      [[-4, -1.6, 1], [-1.2, -1.2, 1], [1.2, -2, -1], [3.4, -1.3, 1], [5.2, -1.8, -1]].forEach(([x, z, q], i) => this.coati(g, x, z, q, i === 2 ? 0.8 : 1.25));
    }, 0);
    // Outros quatis pela estrada
    for (const [s, off] of [[492, 16.4], [640, -15.6], [3150, -17]]) this.put(s, off, (g) => { g.far = false; for (let i = 0; i < 3; i++) this.coati(g, i * 2.3 - 2, (i % 2) * 0.8, i === 1 ? -1 : 1, i === 2 ? 0.8 : 1.25); }, 0);
    // Placas dos quatis
    for (const [s, off] of [[430, -15], [600, 15]]) this.facing(s, off, (g) => { g.box(0, 0, 0, 0.16, 1.3, 0.16, 0x666a72).box(0, 1.2, 0, 2.3, 1.7, 0.12, 0xf2c230, { lit: false }); g.place(...g.spot([0, 1.45, 0.16]), -here.tx, -here.tz); this.flatCoati(g); });
  }
  private flatCoati(g: Geo): void {
    const c = 0x1c1e26, o = { lit: false };
    g.box(0, 0.3, 0, 1, 0.42, 0.05, c, o).box(0.62, 0.42, 0, 0.5, 0.26, 0.05, c, { tw: 0.3, tx: 0.08, lit: false }).box(-0.55, 0.45, 0, 0.18, 0.75, 0.05, c, { tx: -0.12, lit: false }).box(-0.35, 0, 0, 0.14, 0.35, 0.05, c, o).box(0.35, 0, 0, 0.14, 0.35, 0.05, c, o);
  }

  /** Mata das encostas, vegetação no topo dos paredões e os postes acesos da estrada. */
  private buildSlopes(): void {
    const t = this.track, rnd = rng(31), leaf = () => LEAVES[Math.floor(rnd() * 4)], put = this.put.bind(this);
    const tree = (g: Geo) => leafyTree(g, 6 + rnd() * 5, 5 + rnd() * 3, leaf(), 0x6a5038, 2.5);
    const bush = (g: Geo) => { const w = 2 + rnd() * 2; g.blob(0, -0.8, 0, w * 1.2, 2, w, leaf(), { lump: 0.1, n: 7 }); };
    for (let s = 620; s < 3130; s += 7) {
      if (t.onBridge(s) || (s > 1930 && s < 2300) || this.inTunnel(s, 8)) continue;
      for (const q of [-1, 1] as const) {
        const at = s + rnd() * 5, H = this.wall[q][this.row(at)], inner = t.k[t.index(at)] * q > 1 / 60;
        if (H > 1.2) {
          // Em cima do paredão, na altura da crista
          if (rnd() < 0.8 && !FALLS.some(([f, side, w]) => side === q && Math.abs(at - f) < w / 2 + 2.5)) put(at, q * 15, (g) => {
            const off = 19 + rnd() * 3.5, [x, , z] = this.point(at, q * off), y = this.point(at, 0)[1] + H - 0.5;
            g.place(x, y, z, 0, 1); g.far = H > 9;
            if (rnd() < 0.5 && !inner) tree(g); else bush(g);
          }, 0);
          if (!inner) put(at, q * (44 + rnd() * 26), tree, 38);
        } else {
          put(at, q * (18.5 + rnd() * 3), rnd() < 0.35 && this.fall[q][this.row(at)] < -7 ? tree : bush, 16);
          put(at, q * (30 + rnd() * 34), tree, 28);
        }
      }
    }
    // Encosta ao fundo do vale
    for (let i = 0; i < 90; i++) put(2060 + rnd() * 480, -(34 + rnd() * 58), tree, 30);
    // Postes: a linha de luzes que desenha a serra
    for (let s = 625; s < 3080; s += 30) {
      if (this.inTunnel(s, 6) || t.def.rocks!.some((r) => s > r.from - 5 && s < r.to + 5)) continue;
      const i = this.row(s), q = this.wall[1][i] < this.wall[-1][i] ? 1 : -1;
      if (this.wall[q][i] > 1.2 || (t.onBridge(s))) continue;
      this.put(s, q * 14.9, (g) => { g.cone(0, -1.5, 0, 0.3, 9.2, 0.3, 0x8b9096, { tw: 0.18, td: 0.18, n: 6 }).box(0, 7.6, 1.1, 0.12, 0.12, 2.3, 0x8b9096).box(0, 7.42, 2.1, 0.55, 0.2, 1, LAMP, { lit: false }); }, 0);
    }
  }

  /** Vila do vale: casas de madeira coloridas, igreja, praça e gente na calçada. */
  private buildVillage(): void {
    const rnd = rng(23), put = this.put.bind(this), walls = [0xe9c46a, 0x7fb2a8, 0xd98a6a, 0xf0e6d2, 0x9cb87a, 0xb0c4d8, 0xc9706a];
    const house = (g: Geo) => {
      g.far = false;
      const w = 7.5 + rnd() * 3, two = rnd() < 0.35, h = two ? 5.6 : 3.3, c = walls[Math.floor(rnd() * walls.length)], d = 7, roof = mix(0x8f4a38, 0x6a4a40, rnd()), trim = 0xf8f0e0;
      g.box(0, -2.5, 0, w + 0.4, 2.7, d + 0.4, STONE[0]).box(0, 0.2, 0, w, h, d, c);
      // Tábuas em pé e telhado de duas águas, bem inclinado
      for (let x = -w / 2 + 0.7; x < w / 2 - 0.3; x += 1.1) g.box(x, 0.2, d / 2 + 0.02, 0.1, h, 0.06, mix(c, 0x000000, 0.16));
      g.box(0, h + 0.2, 0, w + 1.2, 3.4, d + 1.4, roof, { tw: w + 1.2, td: 0.3 });
      g.box(-w * 0.28, 0.2, d / 2 + 0.06, 1.2, 2.2, 0.14, 0x5a3c28).box(-w * 0.28, 2.4, d / 2 + 0.7, 2, 0.16, 1.4, roof);
      for (let f = 0; f < (two ? 2 : 1); f++) for (const x of f ? [-0.28, 0.24] : [0.24]) {
        g.box(x * w, 1.2 + f * 2.7, d / 2 + 0.05, 1.7, 1.4, 0.14, trim).box(x * w, 1.35 + f * 2.7, d / 2 + 0.1, 1.3, 1.1, 0.14, rnd() < 0.6 ? 0xffd890 : 0x4d6a78, { lit: false });
        for (const q of [-1.1, 1.1]) g.box(x * w + q, 1.2 + f * 2.7, d / 2 + 0.08, 0.5, 1.4, 0.12, mix(c, 0x2a3a30, 0.6));
      }
      g.box(w * 0.3, h + 1.6, -1, 0.8, 2.6, 0.8, 0x9a6a58);
      if (rnd() < 0.5) for (let x = -w / 2; x < w / 2; x += 0.9) g.blob(x, -0.1, d / 2 + 1.2, 0.9, 0.7, 0.8, [0x6fa04a, 0xd86a9a, 0x7a8ad8][Math.floor(rnd() * 3)], { n: 6, rings: 3 });
    };
    const church = (g: Geo) => {
      g.far = false;
      g.box(0, -2.5, -5, 9, 9, 15, WHITE).box(0, 6.5, -5, 10.2, 4.6, 16, 0x8f4a38, { tw: 0.4 }).box(0, -2.5, 3.6, 4.4, 14.5, 4.4, WHITE).box(0, 12, 3.6, 5, 0.4, 5, 0xd8c8a8).cone(0, 12.4, 3.6, 4.8, 7, 4.8, 0x5f7a78, { tw: 0.1, td: 0.1, n: 8 });
      g.box(0, 19, 3.6, 0.16, 1.8, 0.16, 0xe8c860).box(0, 19.9, 3.6, 1, 0.16, 0.16, 0xe8c860).box(0, 0, 5.85, 1.9, 3.2, 0.14, 0x5a3c28).box(0, 7.8, 5.85, 1.4, 2.2, 0.14, 0xffd890, { lit: false });
      for (const z of [-10, -6, -2]) for (const q of [-1, 1]) g.box(q * 4.55, 1.4, z, 0.14, 2.8, 1.2, 0xffd890, { lit: false });
    };
    put(2085, -33, church, 25);
    for (const side of [-1, 1]) for (let s = 2034; s < 2186; s += 13.5) if (side > 0 || Math.abs(s - 2085) > 13) put(s, side * (24 + rnd() * 2.5), house, 21);
    for (let s = 1760; s < 1850; s += 15) put(s, -(25 + rnd() * 3), house, 21);
    for (let s = 2060; s < 2180; s += 15) put(s, -(44 + rnd() * 4), house, 38);
    for (const [s, off] of [[2050, 17], [2072, -17.5], [2098, -17], [2120, 17.4], [2146, -17], [2160, 17], [1790, -17.5]]) put(s, off, (g) => { for (let i = 0; i < 3; i++) this.person(g, i * 1.1 - 1, rnd() * 0.8, rnd); }, 14);
    for (const [s, off, c] of [[2062, -17, 0xc8483c], [2112, -17, 0xe0b850], [2134, 17, 0x5078a8], [2176, -17, 0x6a9a7a]]) put(s, off, (g) => this.parked(g, 0, 0, c), 14);
    // Bandeirinhas atravessadas sobre a rua
    for (const s of [2098, 2130, 2160]) this.put(s, 15, (g) => {
      const a = this.point(s, -15.5, 8), b = this.point(s, 15.5, 8), at = (k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] - 1.4 * Math.sin(Math.PI * k), a[2] + (b[2] - a[2]) * k];
      for (const p of [a, b]) g.place(p[0], p[1] - 8.4, p[2]).cone(0, 0, 0, 0.22, 8.6, 0.22, WOOD, { n: 5 });
      for (let i = 0; i < 22; i++) { const p = at(i / 22), n = at((i + 1) / 22), c = CLOTHES[i % 6], low: P = [(p[0] + n[0]) / 2, p[1] - 0.95, (p[2] + n[2]) / 2]; g.tri(p, n, low, c, this.point(s + 20, 0)); }
    }, 0);
  }

  /** Pedras caídas: vêm do paredão e fecham meia pista, com cavaletes e placas antes. */
  private buildRocks(): void {
    const rnd = rng(57);
    for (const { from, to, side } of this.track.def.rocks!) {
      this.put(from, side * 14, (g) => {
        const boulder = (x: number, z: number, w: number, tall: number) => {
          const p = this.point(from + z, side * x), a = rnd() * 6.28, c = mix(ROCK[Math.floor(rnd() * 5)], 0xffffff, 0.08 + rnd() * 0.12);
          g.place(p[0], p[1], p[2], Math.cos(a), Math.sin(a)).blob(0, -tall * 0.35, 0, w * 1.16, tall * 1.38, w * 1.08, c, { n: 7, lump: 0.09, crisp: 0.4, foot: mix(c, 0x3a2e28, 0.4) });
        };
        for (let z = 1.9; z < to - from - 0.8; z += 1.9) for (let x = ROCK_EDGE; x < 15;) { const w = 1.7 + rnd() * 1.5; boulder(x + w * 0.62, z + rnd() * 0.5, w, 1 + rnd() * 0.9 + x * 0.19); x += w * 0.86; }
        for (const [x, z] of [[5, 5.5], [8.5, 4.5], [12, 6]]) boulder(x, z, 3.8, 3.4 + rnd());
        const [x, y, z] = this.point(from, 0); this.track.at(from, here); g.place(x, y, z, -here.tx, -here.tz);
        // De frente para quem vem, x positivo é a esquerda da pessoa
        for (const X of [2, 5.6, 9.2, 12.4]) {
          for (let k = 0; k < 4; k++) for (const Y of [0.55, 1.05]) g.box(-side * X - 1.2 + k * 0.8, Y, 0.3, 0.8, 0.32, 0.12, (k + (Y > 1 ? 1 : 0)) % 2 ? 0xffffff : ORANGE, { lit: false });
          for (const q of [-1.3, 1.3]) g.box(-side * X + q, -0.1, 0.1, 0.14, 1.6, 0.14, 0x5a5e66);
          g.box(-side * X + 1.3, 1.5, 0.1, 0.34, 0.34, 0.34, 0xffb347, { lit: false });
        }
      }, 0);
      for (const back of [100, 60, 30]) for (const q of [-1, 1]) this.facing(from - back, q * 13.4, (g) => {
        g.box(0, 0, 0, 0.16, 1, 0.16, 0x5a5e66).box(0, 0.9, 0, 2.3, 1.7, 0.12, ORANGE, { lit: false });
        for (const o of [-0.55, 0.25]) g.box((o + 0.35) * side, 1.75, 0.1, 0.36, 0.65, 0.08, 0x1c1e26, { tx: -0.4 * side, lit: false }).box((o - 0.05) * side, 1.1, 0.1, 0.36, 0.65, 0.08, 0x1c1e26, { tx: 0.4 * side, lit: false });
      });
    }
  }

  private readonly hubs: number[] = [];
  /** Torres eólicas: as torres em uma malha, as pás em outra, que gira. */
  private buildTurbines(): InstancedMesh {
    const g = new Geo(this.tone), white = 0xf4f2ee, H = 46;
    for (const [x, z] of TURBINES) {
      const y = this.terrain.at(x, z);
      this.hubs.push(y + H);
      g.place(x, y, z, 1, 0).cone(0, -3, 0, 3, H + 2, 3, white, { tw: 1.7, td: 1.7, n: 10 }).box(0, H - 1.2, -1.6, 2.2, 2.4, 6, white, { td: 5.4 });
    }
    this.span(this.add(g, this.solid, 3), 0, 0);
    // As pás giram no plano y-z, de frente para o leste
    const b = new Geo(this.tone);
    b.place(0, 0, 0).blob(2.2, -1.1, 0, 2.4, 2.2, 2.2, white, { n: 8 });
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * 6.2832, at = (r: number, w: number): P => [2.4, Math.cos(a) * r - Math.sin(a) * w, Math.sin(a) * r + Math.cos(a) * w];
      const cuts: [number, number, number][] = [[1, -0.5, 0.5], [5, -0.5, 1.7], [14, -0.3, 1.2], [23, 0, 0.3]];
      for (let i = 0; i < 3; i++) { const [r, p, q] = cuts[i], [R, P2, Q] = cuts[i + 1]; b.quad(at(r, p), at(r, q), at(R, Q), at(R, P2), white, [-9, 0, 0]); }
    }
    const m = new InstancedMesh(b.build(), new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), TURBINES.length);
    m.frustumCulled = false;
    m.renderOrder = 3;
    this.scene.add(m);
    return m;
  }
}

const here = newSample(), clear = new Color().setHex(HAZE, LinearSRGBColorSpace), misty = new Color().setHex(MIST, LinearSRGBColorSpace), AXIS = new Vector3(1, 0, 0), spot = new Vector3(), size = new Vector3(), place = new Matrix4(), turn = new Quaternion();
