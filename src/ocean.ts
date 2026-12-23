// Cenário: alto-mar em dia de sol. Ilha da largada, ponte contínua com um vão estaiado, navios, e o túnel submerso de vidro.
// São dois mundos, e só um é desenhado por vez: o de cima da água e o de baixo, trocados dentro da parte fechada do túnel.
import { AdditiveBlending, CanvasTexture, BackSide, Color, DoubleSide, Fog, Group, InstancedMesh, LinearSRGBColorSpace, Mesh, MeshBasicMaterial, Path, RepeatWrapping, Scene, ShaderMaterial, Shape, ShapeGeometry, Vector3, type BufferGeometry } from 'three';
import { canvas } from './city.ts';
import { swaying } from './dinosaurs.ts';
import { Geo, mix, type Tone } from './geo.ts';
import { beam, Rides } from './rides.ts';
import { gull, ray, school, shark, Shoal, sway, whale } from './sealife.ts';
import { buoy, bulkShip, containerShip, trawler } from './ships.ts';
import { newSample, oceanLand, PIT, Track } from './track.ts';
import { leafyTree, palmTree, rng, World, type P } from './world.ts';

const HAZE = 0xd3ebf5, FOG: [number, number] = [220, 660], DEEP = 0x14699a, MURK: [number, number] = [10, 175];
const SUN = { az: Math.PI + 0.42, el: 0.5 };
const CONCRETE = 0xd9dcda, DARK = 0xaab2b6, WHITE = 0xfafaf6, SAND = 0xf6e3b4, GRASS = 0x7cb858, STEEL = 0xeef2f4;
const WET: Tone = [0.72, 0.98, 1.06];
/** Contorno do túnel por dentro, da base esquerda à direita: lado e altura sobre o piso. */
const ARCH: [number, number][] = [[-14.5, 1.3], [-14.3, 4.1], [-11.9, 6.9], [-6.8, 8.5], [0, 9], [6.8, 8.5], [11.9, 6.9], [14.3, 4.1], [14.5, 1.3]];
const shell = ([x, y]: [number, number]): [number, number] => [x * 1.085, y > 4 ? y * 1.13 : y];
/** Vão estaiado: metro da pista no meio, e a distância até cada torre. */
const SPAN = { mid: 921, half: 98, side: 88, top: 50 };
const PIER = 40;

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const noise = (a: number, b: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

export class Ocean extends World {
  protected override readonly asphalt: [number, number] = [0x565b66, 0x5f6470];
  protected override readonly paint: [number, number, number] = [0x1f8fd0, 0xffffff, 0xf8f8f4];
  protected override readonly block = 160;
  override hiss = 0.014;
  private readonly above = new Group();
  private readonly below = new Group();
  private readonly clock = { value: 0 };
  /** Trecho com paredes de vidro. */
  private readonly glass: [number, number];
  private readonly tube: [number, number];
  private readonly fleet: { mesh: Mesh; from: P; dir: [number, number]; pace: number; stop: number }[] = [];
  private readonly boats = new Rides();
  private readonly whales: Mesh[] = [];
  private readonly schools: { mesh: Mesh; at: P; r: number; pace: number }[] = [];
  private sharks!: Shoal; private rays!: Shoal; private gulls!: Shoal;
  private lamp!: Mesh;
  private dusk!: Mesh;
  private readonly rnd = rng(12);
  private song = 0;
  private warm = 2;

  constructor(scene: Scene, track: Track) {
    super(scene, track, HAZE, [1.05, 1.03, 0.98]);
    const [a, b] = (this.tube = track.def.tunnel!), p = newSample();
    let from = a, to = b;
    while (track.at(from, p).y > -11.8) from++;
    while (track.at(to, p).y > -11.8) to--;
    this.glass = [from, to];
    scene.fog = new Fog(HAZE, ...FOG);
    scene.background = deep;
    scene.add(this.above, this.below);
    this.buildSky();
    this.above.add(this.sky);
    this.buildSea();
    this.buildIsland();
    this.buildRoad();
    this.buildSpan();
    this.buildTube();
    this.buildPortals();
    this.cornerSigns();
    this.pitBoxes([WHITE, 0x3fb4d8]);
    this.flush();
    this.buildStart();
    this.buildShips();
    this.buildSeabed();
    this.buildLife();
    this.gantry(a - 70, -13.7, 13.7, 8, '↓  TÚNEL SUBMERSO', '#0d5f94', '#ffffff', 13);
    this.gantry(SPAN.mid - SPAN.half - SPAN.side - 40, -13.7, 13.7, 8, 'PONTE DO MAR ABERTO', '#0d5f94', '#ffffff', 13);
    this.gantry(track.def.bridge![1] - 40, -13.7, 13.7, 8, '↑  ILHA DA LARGADA', '#0c7a5a', '#ffffff', 13);
  }

  protected override get brightSigns(): boolean { return false; }

  protected sides(idx: number, band: number): [number, number] {
    const s = idx * this.track.ds;
    if (this.within(s)) return [DARK, band ? 0x7d8b98 : 0x74828f];
    if (this.track.onBridge(s)) return [CONCRETE, band ? 0xb9bec2 : 0xb1b6bb];
    return [band ? SAND : 0xf1dca9, band ? GRASS : 0x73ae50];
  }
  private within(s: number): boolean { return s >= this.tube[0] && s <= this.tube[1]; }

  /** Luz ao longo da volta: sol, lâmpadas na parte fechada do túnel e azul da água na parte de vidro. */
  protected override light(s: number, off: number): P {
    const [a, b] = this.tube, [c, d] = this.glass, k = smooth(a - 3, a + 22, s) * smooth(b + 3, b - 22, s);
    if (!k) return [1.05, 1.03, 0.98];
    const w = smooth(c - 14, c + 10, s) * smooth(d + 14, d - 10, s), n = noise(Math.round(s / 4), Math.round(off)), l = 0.68 + 0.1 * Math.cos(s * 0.39);
    const shine = 0.72 + 0.4 * n * n, day: P = [1.05, 1.03, 0.98], lamps: P = [l, l * 1.02, l * 1.04], water: P = [0.78 * shine, 1.02 * shine, 1.14 * shine];
    return day.map((v, i) => v + (lamps[i] + (water[i] - lamps[i]) * w - v) * k) as P;
  }
  override shade(dist: number, x: number): P {
    const s = this.track.wrap(dist), [r, g, b] = this.light(s, 0);
    if (!this.within(s)) return [1, 1, 1];
    const [c, d] = this.glass, k = s > c && s < d ? 0.94 + 0.1 * Math.sin(s * 0.4 + x) : 1.08;
    return [Math.min(1, r * k), Math.min(1, g * k), Math.min(1, b * k)];
  }

  /** Ponto pela altura sobre o eixo da pista, sem o caimento do acostamento. */
  private at(s: number, off: number, up: number): P { return this.point(s, off, up - this.drop(off)); }

  override update(dist: number, time: number, _x: number, race: number): void {
    const t = this.track, s = t.wrap(dist - 8), [a, b] = this.tube, [, d] = this.glass, eye = this.sky.position, fog = this.scene.fog as Fog;
    const under = s > a + 2 && s < d + 3, k = smooth(a + 2, a + 130, s) * smooth(b - 8, d + 4, s);
    // Os dois primeiros quadros montam também o mundo de baixo, escondido pelo mar: assim o jogo não engasga na entrada do túnel.
    const warm = this.warm > 0;
    if (warm || this.warm === 0) { this.warm--; for (const m of [...this.below.children, this.lamp, this.dusk]) m.frustumCulled = !warm && !(m instanceof InstancedMesh); }
    this.above.visible = !under;
    this.below.visible = under || warm;
    this.lamp.visible = warm || (under && s > (a + b) / 2);
    this.dusk.visible = warm || !under && s > a - 260 && s < b;
    fog.color.copy(clear).lerp(deep, k);
    fog.near = FOG[0] + (MURK[0] - FOG[0]) * k;
    fog.far = FOG[1] + (MURK[1] - FOG[1]) * k;
    this.hideFar(fog.far);
    this.clock.value = time;
    this.hiss = 0.014 + 0.03 * k;
    if (under || warm) this.swim(dist, time);
    if (!under) {
      this.boats.update(time);
      const sail = Math.max(0, race);
      for (const { mesh, from, dir, pace, stop } of this.fleet) {
        const go = Math.min(stop, sail * pace);
        mesh.position.set(from[0] + dir[0] * go, 0.25 * Math.sin(time * 0.5 + from[0]), from[2] + dir[1] * go);
        mesh.visible = Math.hypot(mesh.position.x - eye.x, mesh.position.z - eye.z) < FOG[1] + 80;
      }
      for (let i = 0; i < GULLS.length; i++) {
        const [x, y, z, r, v] = GULLS[i], q = time * v + i * 1.7;
        this.gulls.put(i, [x + Math.cos(q) * r, y + 2 * Math.sin(time * 0.6 + i), z + Math.sin(q) * r], [-Math.sin(q) * v, 0, Math.cos(q) * v], 1.5, v > 0 ? -0.4 : 0.4);
      }
      if (time > this.song) { this.song = time + 3 + this.rnd() * 5; this.cry = s < 420 || s > t.length - 200; }
    }
  }

  /** Baleias e tubarões acompanham quem passa, mais devagar que o carro: sempre há um à vista. */
  private swim(dist: number, time: number): void {
    const t = this.track, [a, b] = this.glass, s = t.wrap(dist), mid = (a + b) / 2;
    const path = (mesh: (at: P, dir: P) => void, home: number, pace: number, side: (u: number) => number, y: number, phase: number) => {
      const u = s - home, at = home + u * pace, l = side(u), slope = side(u + 1) - side(u), p = t.at(at, here), x = p.x, z = p.z, tx = p.tx, tz = p.tz, h = Math.hypot(tx, tz), bob = Math.sin(time * 0.45 + phase);
      mesh([x - (tz / h) * l, y + bob * 0.7, z + (tx / h) * l], [(tx * pace - tz * slope) / h, 0.05 * Math.cos(time * 0.45 + phase) * pace, (tz * pace + tx * slope) / h]);
    };
    const whaleAt = (i: number) => (at: P, dir: P) => { const m = this.whales[i]; m.position.set(...at); m.rotation.set(-Math.atan2(dir[1], Math.hypot(dir[0], dir[2])), Math.atan2(dir[0], dir[2]), 0, 'YXZ'); };
    // Uma ao lado na descida, a mãe e o filhote por cima do vidro no meio, outra ao lado na subida
    path(whaleAt(0), a + 95, 0.34, (u) => 26 - u * 0.02, -12.5, 0);
    path(whaleAt(1), mid + 20, 0.3, (u) => u * 0.2 + 6, -4.3, 1);
    path(whaleAt(2), mid + 42, 0.3, (u) => u * 0.2 - 2, -4.6, 2.4);
    path(whaleAt(3), b - 70, 0.34, (u) => -26 + u * 0.02, -12.5, 4);
    path(whaleAt(4), mid - 40, 0.2, () => -50, -15, 5);
    for (let i = 0; i < SHARKS; i++) {
      const put = (at: P, dir: P) => this.sharks.put(i, at, dir, 1.25 + ((i * 0.37) % 0.7), 0.1 * Math.sin(time * 0.7 + i));
      if (i < 6) { const q = i % 2 ? -1 : 1; path(put, a + 40 + i * ((b - a - 60) / 5.5), 0.5, (u) => q * (18.6 + 2.2 * Math.sin(time * 0.35 + i * 2) + Math.max(0, u) * 0.05), -11.4 - (i % 3) * 1.6, i * 1.3); continue; }
      // Os outros rondam em círculos
      const q = i % 2 ? -1 : 1, c = this.at(a + 60 + (i - 6) * ((b - a - 120) / (SHARKS - 7)), q * 40, 0), r = 13 + (i % 3) * 3, w = q * (0.26 + (i % 4) * 0.03), g = time * w + i;
      put([c[0] + Math.cos(g) * r, -9 - (i % 4) * 3, c[2] + Math.sin(g) * r], [-Math.sin(g) * w, 0, Math.cos(g) * w]);
    }
    for (let i = 0; i < RAYS; i++) {
      const c = this.at(a + 80 + i * ((b - a - 160) / (RAYS - 1)), i % 2 ? 30 : -30, 0), g = -time * 0.16 + i * 2;
      this.rays.put(i, [c[0] + Math.cos(g) * 11, -21 + (i % 3) * 4, c[2] + Math.sin(g) * 11], [Math.sin(g), 0, -Math.cos(g)], 1.3, -0.2);
    }
    for (const { mesh, at, r, pace } of this.schools) {
      const g = time * pace + at[0];
      mesh.visible = Math.hypot(at[0] - this.sky.position.x, at[2] - this.sky.position.z) < MURK[1] + r;
      mesh.position.set(at[0] + Math.cos(g) * r, at[1] + Math.sin(time * 0.4 + at[2]), at[2] + Math.sin(g) * r);
      mesh.rotation.y = Math.atan2(-Math.sin(g) * pace, Math.cos(g) * pace);
    }
  }

  private buildSky(): void {
    const g = this.skyDome([[-0.2, HAZE], [0.02, HAZE], [0.12, 0xa8dbf5], [0.32, 0x5cb6ee], [0.75, 0x2f8fe0], [1.57, 0x2178cc]]), rnd = rng(9);
    for (let k = 0; k < 12; k++) { const r = 0.2 - k * 0.0125, u = (k + 1) / 13; this.puff(g, SUN.az, SUN.el, r, r, 613 - k * 0.45, mix(mix(0x5cb6ee, 0x2f8fe0, (SUN.el - r - 0.32) / 0.43 > 0 ? (SUN.el - r - 0.32) / 0.43 : 0), 0xfff6cc, u ** 1.6 * 0.9), mix(mix(0x5cb6ee, 0x2f8fe0, (SUN.el + r - 0.32) / 0.43), 0xfff6cc, u ** 1.6 * 0.9)); }
    this.puff(g, SUN.az, SUN.el, 0.047, 0.047, 607, 0xfffbe0, 0xffffff);
    // Nuvens fofas de base reta: grandes no alto, em fila perto do horizonte
    const cloud = (az: number, e: number, w: number) => {
      for (const [x, y, k, h, r] of [[-0.62, 0, 0.34, 0.26, 605], [0.64, 0, 0.36, 0.24, 605], [-0.34, 0.03, 0.42, 0.46, 604], [0.36, 0.02, 0.42, 0.42, 603], [0.02, 0.05, 0.46, 0.62, 602], [0, 0, 1, 0.16, 600]]) this.puff(g, az + (x * w) / Math.cos(e), e + y * w, w * k, w * h, r, 0xcfdfec, 0xffffff, 0.35);
    };
    for (let i = 0; i < 13; i++) { const az = (i / 13) * 6.283 + rnd() * 0.3, e = 0.2 + rnd() * 0.3; if (Math.abs(az - SUN.az) > 0.34 || Math.abs(e - SUN.el) > 0.22) cloud(az, e, 0.13 + rnd() * 0.09); }
    for (let i = 0; i < 17; i++) cloud((i / 17) * 6.283 + rnd() * 0.25, 0.055 + rnd() * 0.05, 0.07 + rnd() * 0.05);
    this.addSky(g);
  }

  /** Buraco na água onde o túnel atravessa a superfície. */
  private hole(from: number, to: number): Path {
    const pts: [number, number][] = [], n = 8, S = (i: number) => from + ((to - from) * i) / n, add = (s: number, off: number) => { const p = this.point(s, off); pts.push([p[0], -p[2]]); };
    for (let i = 0; i <= n; i++) add(S(i), -15.1);
    for (let i = n; i >= 0; i--) add(S(i), 15.1);
    const path = new Path();
    pts.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    path.closePath();
    return path;
  }

  /** A superfície: por cima, ondas e o brilho do sol; por baixo, a claridade que entra na água. */
  private buildSea(): void {
    const t = this.track, [a, b] = this.tube, p = newSample(), [c, x] = canvas(256, 256), rnd = rng(6), R = 1300;
    let a0 = a, a1 = a, b0 = b, b1 = b;
    while (t.at(a0, p).y > 1.4) a0++;
    while (t.at(a1, p).y > -10.6) a1++;
    while (t.at(b1, p).y > 1.4) b1--;
    while (t.at(b0, p).y > -10.6) b0--;
    const shape = new Shape();
    shape.moveTo(-R, -R); shape.lineTo(R, -R); shape.lineTo(R, R); shape.lineTo(-R, R); shape.closePath();
    shape.holes.push(this.hole(a0, a1), this.hole(b0, b1));
    x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 620; i++) {
      const u = rnd() * 256, v = rnd() * 256, w = 5 + rnd() * 16, h = 1 + rnd() * 2.2;
      x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.3)' : 'rgba(0,0,0,.26)';
      for (const q of [-256, 0, 256]) for (const r of [-256, 0, 256]) { x.beginPath(); x.ellipse(u + q, v + r, w, h, 0, 0, 7); x.fill(); }
    }
    const waves = new CanvasTexture(c);
    waves.wrapS = waves.wrapT = RepeatWrapping;
    const vertexShader = 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
    const tex = `vec2 to = vAt.xz - cameraPosition.xz; float d = length(to);
      float a = texture2D(uWaves, vAt.zx * .019 + vec2(uTime * .012, uTime * .02)).r, b = texture2D(uWaves, vAt.zx * .05 - vec2(uTime * .021, uTime * .013)).r, w = a + b - 1.;`;
    const geo = new ShapeGeometry(shape), uniforms = { uWaves: { value: waves }, uTime: this.clock, uHaze: { value: clear }, uDeep: { value: deep }, uSun: { value: new Vector3(Math.cos(SUN.az), 0, Math.sin(SUN.az)) } };
    const top = new Mesh(geo, new ShaderMaterial({
      uniforms, vertexShader,
      fragmentShader: `uniform sampler2D uWaves; uniform float uTime; uniform vec3 uHaze, uSun; varying vec3 vAt;
        void main() {
          ${tex}
          float path = smoothstep(.86, 1., dot(to / d, uSun.xz)), low = smoothstep(0., 480., d);
          vec3 c = mix(vec3(.03, .42, .64), vec3(.22, .62, .84), low) + w * vec3(.16, .24, .24);
          c = mix(c, vec3(.96, .99, 1.), smoothstep(.36, .5, w) * .7);
          c += vec3(1., .95, .8) * path * (.05 + .8 * smoothstep(.1, .34, w)) * smoothstep(10., 90., d);
          gl_FragColor = vec4(mix(c, uHaze, smoothstep(${FOG[0]}., ${FOG[1]}., d) * (1. - path * .25)), 1.);
        }`,
    }));
    const roof = new Mesh(geo, new ShaderMaterial({
      uniforms, vertexShader, side: BackSide,
      fragmentShader: `uniform sampler2D uWaves; uniform float uTime; uniform vec3 uDeep; varying vec3 vAt;
        void main() {
          ${tex}
          float k = d / max(4., -cameraPosition.y);
          vec3 c = mix(vec3(.78, .97, 1.), vec3(.25, .7, .86), smoothstep(.4, 2.6, k)) + w * .5 * (1. - smoothstep(2., 8., k));
          gl_FragColor = vec4(mix(c, uDeep, smoothstep(${MURK[0]}., ${MURK[1]}., d)), 1.);
        }`,
    }));
    for (const [m, home, order] of [[top, this.above, 6], [roof, this.below, 5]] as const) { m.rotation.x = -Math.PI / 2; m.renderOrder = order; home.add(m); }
  }

  /** Um trecho da ponte ou do túnel, na mesma malha do asfalto. */
  protected override edge(g: Geo, i: number, s: number, ds: number): void {
    const t = this.track, e = (s + ds) % t.length, mid = this.at(s, 0, -1), band = (i >> 1) & 1;
    if (!t.onBridge(s)) {
      // Mureta baixa entre a pista e a praia, do lado de fora do box
      if (s > PIT.end + 16 || s < 340) for (const q of [-1, 1]) if (q !== t.pitSide || (s > PIT.end + 16 && s < 345)) this.rail(g, i, s, e, q, band);
      return;
    }
    const face = (a: [number, number], b: [number, number], c: number, l?: P) => g.quad(this.at(s, ...a), this.at(e, ...a), this.at(e, ...b), this.at(s, ...b), c, this.at(s, 0, -1.4), true, l && [l, l, l, l]);
    if (this.within(s)) {
      // Laje do túnel, vista de fora pelas curvas de vidro
      for (const q of [-1, 1]) { face([q * 15.7, 1.3], [q * 15.4, -1.4], 0x8fa4ae, WATER); face([q * 15.4, -1.4], [q * 9, -3], 0x748a96, WATER); }
      return;
    }
    for (const q of [-1, 1]) {
      this.rail(g, i, s, e, q, band);
      face([q * 14.7, 0.1], [q * 14.7, -0.9], CONCRETE); face([q * 14.7, -0.9], [q * 7.5, -2.9], DARK);
      // Postes de luz
      if (i % 12 === 6) { const p = this.at(s, q * 14.3, 0.5), h = this.at(s, q * 11.6, 8.8); beam(g, p, [p[0], p[1] + 7.6, p[2]], 0.24, STEEL); beam(g, [p[0], p[1] + 7.5, p[2]], h, 0.18, STEEL); beam(g, h, this.at(s, q * 10.6, 8.9), 0.34, WHITE); }
    }
    face([-7.5, -2.9], [7.5, -2.9], 0x8d979d);
    // Pilares: um par a cada 40 m, menos no vão estaiado; espuma na linha d'água
    const far = Math.abs(s - SPAN.mid);
    if (i % (PIER / 4) !== 3 || far < SPAN.half + 14 || mid[1] < 5) return;
    t.at(s, here);
    const l = Math.hypot(here.tx, here.tz), top = mid[1] - 1.8;
    for (const q of [-5, 5]) {
      const [x, , z] = this.at(s, q, 0);
      g.place(x, -3, z, here.tx / l, here.tz / l).cone(0, 0, 0, 3.4, top + 2, 2.6, CONCRETE, { tw: 2.6, td: 2, n: 10, foot: 0x8fa8a4 });
      if (oceanLand(x, z) < 0) g.cone(0, 3.05, 0, 6.4, 0.04, 5.4, 0xe4f5f8, { n: 12 }).cone(0, 1.6, 0, 5, 2.2, 4.2, 0x7f9a94, { tw: 4.8, td: 4, n: 10, top: CONCRETE });
    }
    g.box(0, top - 0.6, 0, 16, 1.9, 2.8, CONCRETE, { tw: 21 });
  }
  /** Proteção da ponte: mureta branca com faixa azul e um tubo por cima. */
  private rail(g: Geo, i: number, s: number, e: number, q: number, band: number): void {
    const f = (x: number, y: number, X: number, Y: number, c: number, core: P) => g.quad(this.at(s, x * q, y), this.at(e, x * q, y), this.at(e, X * q, Y), this.at(s, X * q, Y), c, core), core = this.at(s, q * 14.35, 0.2);
    f(14.05, -0.3, 14.12, 0.34, band ? WHITE : 0x2a94cf, core); f(14.12, 0.34, 14.6, 0.34, 0xffffff, core); f(14.6, 0.34, 14.7, -0.3, CONCRETE, core);
    for (const y of [0.62, 0.98]) f(14.3, y, 14.3, y + 0.12, STEEL, this.at(s, q * 20, 1));
    if (i & 1) { const p = this.at(s, q * 14.35, 0.3); beam(g, p, [p[0], p[1] + 0.76, p[2]], 0.12, 0xb8c2c8); }
  }

  /** Vão estaiado: duas torres em A e os cabos em leque. */
  private buildSpan(): void {
    const g = new Geo(this.tone), { mid, half, side, top: H } = SPAN, p = (s: number, off: number, up: number) => this.at(s, off, up);
    for (const d of [-1, 1]) {
      const s = mid + d * half, deck = p(s, 0, 0)[1], [cx, , cz] = p(s, 0, 0), foot = -3 - deck;
      this.track.at(s, here);
      const fx = here.tx, fz = here.tz;
      for (const q of [-1, 1]) {
        // Cada perna abre até o piso e fecha outra vez até a água
        beam(g, p(s, q * 11, foot), p(s, q * 17.6, -1), 3.4, CONCRETE); beam(g, p(s, q * 17.6, -1), p(s, q * 2.2, H - 12), 2.8, WHITE);
      }
      beam(g, p(s, -18, -2.4), p(s, 18, -2.4), 2.6, CONCRETE);
      beam(g, p(s, 0, H - 14), p(s, 0, H + 4), 4.2, WHITE);
      g.place(cx, -3, cz, fx, fz).cone(0, 0, 0, 38, 6, 17, CONCRETE, { tw: 36, td: 15, n: 16, sq: 4, foot: 0x7f9a94 }).cone(0, 3.06, 0, 44, 0.05, 22, 0xe4f5f8, { n: 18, sq: 3 });
      g.place(cx, deck + H + 4, cz, fx, fz).blob(0, 0, 0, 1.3, 1.5, 1.3, 0xff5038, { lit: false, n: 7 });
      for (const q of [-1, 1]) for (const to of [-1, 1]) for (let k = 1; k <= 8; k++) {
        const reach = to === -d ? half - 5 : side;
        beam(g, p(s, q * 0.9, H - 13 + k * 1.9), p(s + (to * reach * k) / 8, q * 14.9, 0.2), 0.26, 0xf4f8fa);
      }
    }
    this.span(this.add(g, this.solid, 2, this.above), 0, 0);
  }

  /** O túnel: paredes claras com lâmpadas na parte fechada; anéis de aço, vidro e reflexos na parte funda. */
  private buildTube(): void {
    const [a, b] = this.tube, [c, d] = this.glass, N = Math.round((b - a) / 8), ds = (b - a) / N, OUT = ARCH.map(shell), rnd = rng(5);
    const shine = new MeshBasicMaterial({ color: 0xd8f6ff, transparent: true, opacity: 0.13, depthWrite: false, side: DoubleSide, forceSinglePass: true });
    let g = new Geo(this.tone), z = new Geo();
    const open = (i: number) => a + i * ds >= c && a + (i + 1) * ds <= d;
    for (let i = 0; i < N; i++) {
      const s = a + i * ds, e = s + ds, core = this.at(s + ds / 2, 0, 3), l = [this.light(s, 0), this.light(e, 0)], away = (q: P): P => [2 * q[0] - core[0], 2 * q[1] - core[1], 2 * q[2] - core[2]];
      /** Faixa ao longo do túnel, de uma ponta do contorno à outra, vista de dentro ou de fora. */
      const strip = (p: [number, number], q: [number, number], color: number, inside: boolean, lit: 'lamp' | 'water' | 'glow', from = s, to = e) => {
        const A = this.at(from, ...p), k = lit === 'water' ? WATER : null;
        g.quad(A, this.at(to, ...p), this.at(to, ...q), this.at(from, ...q), color, inside ? away(A) : core, lit !== 'glow', k ? [k, k, k, k] : [l[0], l[1], l[1], l[0]]);
      };
      const glass = open(i);
      // Mureta da base, com um fio de luz
      for (const q of [-1, 1]) {
        strip([q * 14.5, -0.3], [q * 14.5, 1.3], i & 1 ? 0xe9eef0 : 0xd6dee2, true, 'lamp'); strip([q * 14.46, 0.95], [q * 14.46, 1.14], glass ? 0x7af0ff : 0xfff0c4, true, 'glow');
        strip([q * 14.5, 1.3], [q * 15.7, 1.3], 0xb9c8ce, false, 'lamp');
      }
      if (!glass) {
        for (let j = 0; j + 1 < ARCH.length; j++) {
          strip(ARCH[j], ARCH[j + 1], j === 0 || j === 7 ? (i % 3 === 2 ? 0x2f8cc0 : 0xdfe9ec) : j === 3 || j === 4 ? 0xaebcc4 : 0xcbd7dc, true, 'lamp');
          strip(OUT[j], OUT[j + 1], j % 7 ? 0xb4c0c4 : 0x9fb0b6, false, s < c - 60 || s > d + 60 ? 'lamp' : 'water');
        }
        for (const q of [-1, 1]) strip([q * 6.7, 8.42], [q * 8, 8], 0xfffbe8, true, 'glow', s + 1.4, e - 1.4);
      } else {
        // Anel; a cada nove, um mais largo, com luz
        const wide = i % 9 === 4;
        for (let j = 0; j + 1 < ARCH.length; j++) {
          if (wide) { strip(ARCH[j], ARCH[j + 1], 0xd3e2e8, true, 'lamp', s, s + 2.4); strip(OUT[j], OUT[j + 1], 0x9db4be, false, 'water', s, s + 2.4); if (j > 0 && j < 7) { const m = (k: number): [number, number] => [ARCH[j][0] + (ARCH[j + 1][0] - ARCH[j][0]) * k, ARCH[j][1] + (ARCH[j + 1][1] - ARCH[j][1]) * k - 0.05]; strip(m(0.12), m(0.88), 0x8af4ff, true, 'glow', s + 1, s + 1.4); } }
          else beam(g, this.at(s, ...ARCH[j]), this.at(s, ...ARCH[j + 1]), 0.3, 0xdce9ee);
          if (j > 0 && (j % 2 === 0 || j === 1 || j === 7)) beam(g, this.at(s, ...ARCH[j]), this.at(e, ...ARCH[j]), 0.16, 0xc6d8df);
          // Reflexos inclinados: é o que faz o vidro aparecer
          if (rnd() < 0.5) {
            const u = 0.1 + rnd() * 0.4, w = 0.1 + rnd() * 0.16, m = (k: number, q: number): P => { const [x, y] = [ARCH[j][0] + (ARCH[j + 1][0] - ARCH[j][0]) * k, ARCH[j][1] + (ARCH[j + 1][1] - ARCH[j][1]) * k]; return this.at(s + ds * q, x, y); };
            z.quad(m(0.06, u), m(0.06, u + w), m(0.94, u + w + 0.26), m(0.94, u + 0.26), 0xffffff, core, false);
          }
        }
        // Pés até o fundo do mar
        if (i % 5 === 0) for (const q of [-9, 9]) { const top = this.at(s, q, -2.6), y = this.terrain.at(top[0], top[2]) - 2; g.place(top[0], y, top[2]).cone(0, 0, 0, 4, top[1] - y, 4, 0x8aa0a8, { tw: 2.8, td: 2.8, n: 8, foot: 0x5a7680 }); }
      }
      if ((i + 1) % 13 === 0 || i === N - 1) {
        this.span(this.add(g, this.solid, 1), s, e);
        const m = this.add(z, shine, 12, this.below);
        this.span(m, s, e);
        g = new Geo(this.tone); z = new Geo();
      }
    }
  }

  /** Bocas do túnel: moldura de concreto e um molhe de pedras em volta. */
  private buildPortals(): void {
    const g = new Geo(this.tone), rnd = rng(8), OUT = ARCH.map(shell), [a, b] = this.tube, [c, d] = this.glass;
    for (const [s, out] of [[a, -1], [b, 1]]) {
      const back = this.at(s - out * 20, 0, 4), big = OUT.map(([x, y]): [number, number] => [x * 1.05, y * 1.12 + 0.4]);
      for (let j = 0; j + 1 < ARCH.length; j++) {
        const face = s + out * 1.4;
        g.quad(this.at(face, ...ARCH[j]), this.at(face, ...ARCH[j + 1]), this.at(face, ...big[j + 1]), this.at(face, ...big[j]), WHITE, back);
        g.quad(this.at(face, ...big[j]), this.at(face, ...big[j + 1]), this.at(s - out * 3, ...big[j + 1]), this.at(s - out * 3, ...big[j]), j & 1 ? 0x2a94cf : WHITE, this.at(s, 0, 3));
        g.quad(this.at(face, ...ARCH[j]), this.at(face, ...ARCH[j + 1]), this.at(s, ...ARCH[j + 1]), this.at(s, ...ARCH[j]), CONCRETE, this.at(s, ARCH[j][0] * 3, ARCH[j][1] * 3));
      }
      for (const q of [-1, 1]) {
        const p = this.at(s, q * 15.6, -8); this.track.at(s, here);
        g.place(p[0], p[1], p[2], here.tx, here.tz).box(0, 0, 0, 2.4, 9.6, 3, CONCRETE);
        // Molhe
        for (let k = 0; k < 34; k++) {
          const at = s - out * (-7 + k * 2.5), off = q * (18.4 + rnd() * 5 + (k % 3) * 1.6), [x, , z] = this.at(at, off, 0), w = 3 + rnd() * 3;
          g.place(x, 0, z, rnd() - 0.5, rnd() - 0.5).blob(0, -2.2, 0, w, 3 + rnd() * 2.6 * (1 - k / 44), w * 0.9, mix(0x8d9296, 0x6d7378, rnd()), { n: 6, rings: 4, lump: 0.14, foot: 0x4f6468, crisp: 0.5 });
        }
        const [x, , z] = this.at(s - out * 40, q * 27, 0);
        g.place(x, 0, z).cone(0, -1, 0, 3, 9, 3, q > 0 ? 0xe8412f : 0x2f9a5a, { tw: 2, td: 2, n: 10 }).blob(0, 8, 0, 1.6, 1.8, 1.6, 0xfff6c8, { lit: false, n: 8 });
      }
    }
    this.span(this.add(g, this.solid, 2, this.above), 0, 0);
    // Dia claro visto de dentro, na boca de saída
    const f = new Geo(), core = this.at(b - 40, 0, 4), up = (y: number) => mix(HAZE, 0x9ad4f2, y / 9), last = b + 2.5;
    for (let j = 0; j + 1 < ARCH.length; j++) { const p = ARCH[j], q = ARCH[j + 1]; f.fade(this.at(last, p[0], -1), this.at(last, q[0], -1), this.at(last, ...q), this.at(last, ...p), [HAZE, HAZE, up(q[1]), up(p[1])], [2 * this.at(last, 0, 4)[0] - core[0], 4, 2 * this.at(last, 0, 4)[2] - core[2]]); }
    this.lamp = this.add(f, new MeshBasicMaterial({ vertexColors: true, fog: false }), 4)!;
    // E o azul do fundo, visto da boca de entrada antes de o mundo de baixo aparecer
    const n = new Geo(), start = this.at(c + 12, 0, 4), end = this.at(c + 40, 0, 4);
    for (let j = 0; j + 1 < ARCH.length; j++) { const p = ARCH[j], q = ARCH[j + 1]; n.quad(this.at(c + 12, p[0], -1), this.at(c + 12, q[0], -1), this.at(c + 12, ...q), this.at(c + 12, ...p), 0x3f9cc4, [end[0], start[1], end[2]], false); }
    this.dusk = this.add(n, new MeshBasicMaterial({ vertexColors: true, fog: false }), 4)!;
    // Colarinho onde a parte fechada encontra o vidro
    const h = new Geo(WET);
    for (const [s, out] of [[a + Math.ceil((c - a) / this.pitch) * this.pitch, 1], [a + Math.floor((d - a) / this.pitch) * this.pitch, -1]]) for (let j = 0; j + 1 < ARCH.length; j++) h.quad(this.at(s, ...ARCH[j]), this.at(s, ...ARCH[j + 1]), this.at(s, ...OUT[j + 1]), this.at(s, ...OUT[j]), 0xc4d4da, this.at(s - out * 10, 0, 3));
    this.span(this.add(h, this.solid, 2, this.below), 0, 0);
  }
  private get pitch(): number { const [a, b] = this.tube; return (b - a) / Math.round((b - a) / 8); }

  private buildIsland(): void {
    const t = this.track, rnd = rng(21), put = this.put.bind(this), pick = (l: number[]) => l[Math.floor(rnd() * l.length)];
    this.buildHills((a, b, c) => {
      const y = (a[1] + b[1] + c[1]) / 3;
      return mix(y < 0.6 ? 0xd9cf9c : y < 3.4 ? SAND : mix(GRASS, 0x4f9a48, Math.min(1, (y - 4) / 8)), 0x000000, rnd() * 0.05);
    }, 25, -4);
    const palm = (g: Geo) => palmTree(g, rnd, 0x9a7a55, [0x46ab4c, 0x5fbd50], 0x1f7038);
    const tree = (g: Geo) => leafyTree(g, 5 + rnd() * 3, 4.4 + rnd() * 2, pick([0x3a9a4a, 0x4fae4c, 0x6ab84e]), 0x7a5a3a, 1);
    const bush = (g: Geo) => { const w = 1.8 + rnd() * 1.2; g.blob(0, -0.5, 0, w * 1.2, 1.7, w, 0x4aa04c, { lump: 0.1, top: pick([0xf06fa5, 0xffd23f, 0xffffff, 0xf2703a]) }); };
    const person = (g: Geo, x: number, y: number, z: number) => { g.cone(x, y, z, 0.5, 0.85, 0.4, pick([0xe8412f, 0xf2c230, 0x2f8fd6, 0xffffff, 0x46b07f, 0xf08ab8]), { tw: 0.42, td: 0.34, n: 5 }).blob(x, y + 0.85, z, 0.36, 0.42, 0.36, pick([0xf2c9a0, 0xa8714a, 0x7a4e34]), { n: 5, rings: 3 }); };
    const shade = (g: Geo) => {
      const c = pick([0xe8412f, 0xf2c230, 0x2f7fd6, 0x46b07f, 0xff7fb0]);
      g.cone(0, -0.4, 0, 0.12, 2.7, 0.12, WHITE, { n: 5 }).cone(0, 2.1, 0, 3.2, 0.8, 3.2, c, { tw: 0.3, td: 0.3, n: 10 });
      for (const x of [-1.6, 1.6]) g.box(x, -0.1, 0.4, 0.75, 0.45, 1.9, WHITE, { top: c });
      person(g, 0.6, 0, 1.8);
    };
    const hut = (g: Geo) => {
      const c = pick([0xff9a6c, 0x6cc8d8, 0xffd76a, 0xf7f3e6, 0x9ad08a, 0xf59ab8]);
      g.box(0, -3, 0, 7.4, 6.2, 5.6, c).box(0, 3.2, 0, 8.6, 2.2, 6.8, 0xc8623e, { tw: 5, td: 0.4 }).box(0, 0, 2.85, 1.2, 2.2, 0.14, 0x7a4a2b);
      for (const x of [-2.3, 2.3]) g.box(x, 1, 2.85, 1.3, 1.1, 0.14, 0x35627d);
    };
    /** Arquibancada coberta, cheia. */
    const stand = (g: Geo) => {
      for (let k = 0; k < 5; k++) { g.box(0, -2, -k * 1.5, 24, 2.7 + k * 0.85, 1.5, k & 1 ? 0xe3e8ea : 0xcdd5d9); for (let i = 0; i < 17; i++) if (rnd() < 0.85) person(g, -11 + i * 1.38, 0.7 + k * 0.85, -k * 1.5); }
      for (const x of [-11.6, 0, 11.6]) g.box(x, -1, -7.2, 0.4, 10, 0.4, STEEL);
      g.box(0, 8.4, -3.6, 25, 0.35, 9.4, 0x2a94cf, { tz: 0.4 });
      for (const x of [-12, -4, 4, 12]) { const q = g.spot([x, 8.7, 0.6]); beam(g, q, [q[0], q[1] + 3, q[2]], 0.12, STEEL); g.leaf([x, 11.6, 0.6], [x, 10.3, 0.6], [x + 1.9, 10.9, 0.6], pick([0xe8412f, 0xf2c230, 0x46b07f])); }
    };
    for (const s of [18, 48]) put(s, -21.5, stand, 16);
    const taken = (s: number, side: number) => side < 0 ? s > -4 && s < 68 : s > PIT.start - 30 && s < PIT.end + 22;
    for (const side of [-1, 1]) for (let s = -190; s < 350; s += 7.5) {
      const at = s + rnd() * 4, r = rnd();
      if (!taken(at, side)) put(at, side * (18.5 + rnd() * 5), r < 0.6 ? palm : r < 0.8 ? bush : tree, 15.5);
      if (rnd() < 0.62) put(at, side * (33 + rnd() * 7), side < 0 ? (rnd() < 0.7 ? tree : palm) : rnd() < 0.5 ? palm : shade, 30);
      if (rnd() < 0.6) put(at, side * (47 + rnd() * 9), rnd() < 0.55 ? shade : side < 0 ? palm : shade, 40);
    }
    for (let i = 0; i < 7; i++) put(96 + i * 17, -28 - (i % 2) * 4, hut, 22);
    // Farol listrado na ponta oeste
    put(-105, -50, (g) => {
      g.blob(0, -3, 0, 13, 5, 12, 0x9a9c98, { lump: 0.12, n: 9, crisp: 0.4 });
      for (let k = 0; k < 6; k++) { const w = (q: number) => 5.6 - q * 0.42; g.cone(0, 1.5 + k * 3.4, 0, w(k), 3.4, w(k), k & 1 ? 0xe23d2e : WHITE, { tw: w(k + 1), td: w(k + 1), n: 14 }); }
      g.cone(0, 21.9, 0, 4.8, 0.5, 4.8, 0x3a4450, { n: 14 }).cone(0, 22.4, 0, 2.3, 2.3, 2.3, 0xfff3b0, { n: 10, lit: false }).cone(0, 24.7, 0, 3, 1.8, 3, 0xe23d2e, { tw: 0.2, td: 0.2, n: 12 });
    }, 40);
    // Trapiche de madeira para o lado de dentro do circuito
    const g = new Geo(this.tone), wood = 0xb08a5e;
    t.at(228, here);
    const [x, , z] = this.point(228, -62);
    g.place(x, 0, z, here.tz, -here.tx);
    g.box(0, 2.2, 22, 4, 0.4, 62, wood).box(0, 2.2, 54, 16, 0.4, 7, wood);
    for (let k = -8; k < 56; k += 6) for (const q of [-1.8, 1.8]) g.cone(q, -5, k, 0.5, 8.4, 0.5, 0x7a6248, { n: 6 });
    for (const q of [-7, 7]) g.cone(q, -5, 54, 0.5, 8.4, 0.5, 0x7a6248, { n: 6 });
    this.span(this.add(g, this.solid, 2, this.above), 0, 0);
  }

  private buildShips(): void {
    const rnd = rng(31), ship = (make: (g: Geo) => void, from: P, dir: [number, number], pace: number, stop = Infinity) => {
      const l = Math.hypot(...dir), d: [number, number] = [dir[0] / l, dir[1] / l], g = new Geo(this.tone).place(0, 0, 0, ...d);
      make(g);
      const mesh = new Mesh(g.build(), this.thin);
      mesh.renderOrder = 3;
      this.above.add(mesh);
      this.fleet.push({ mesh, from, dir: d, pace, stop });
    };
    // O primeiro passa embaixo do vão estaiado durante a corrida; os outros cruzam ao largo
    ship((g) => containerShip(g, rnd, 0x24507e), [-147, 0, -745], [0, 1], 3.1, 880);
    ship((g) => bulkShip(g, 0x2c3a44, 0xe8a23a), [120, 0, -720], [-1, -0.05], 3.4);
    ship((g) => containerShip(g, rnd, 0x9a3328), [-650, 0, 90], [0.05, -1], 3.2);
    ship((g) => bulkShip(g, 0x1f6a5a, 0xf2f2ee), [470, 0, 330], [0.03, -1], 3.3);
    ship((g) => containerShip(g, rnd, 0x2f7a5c), [-60, 0, 690], [1, 0.08], 3);
    // Pesqueiros e boias, a pouca distância da ponte
    const hulls: [number, number][] = [[0x2f7fc0, 0xe8412f], [0xe8412f, 0x2f7fc0], [0xf0b030, 0x2f8a5a], [0x2f9a6a, 0xf0b030], [0xfafaf6, 0x2f7fc0], [0xe87a30, 0x24507e]];
    const L = this.track.length, spots: [number, number][] = [[395, -62], [440, 58], [520, 66], [600, -58], [690, 70], [1130, -66], [1205, 60], [1290, -58], [1318, 62], [2415, 62], [2440, -52], [2530, 62], [2600, 74], [2690, 58], [2780, 60], [2800, -62], [240, -108], [205, -122], [820, -90], [1000, 96]];
    const group = (s: number) => 'b' + Math.floor(s / 500);
    spots.forEach(([s, off], i) => {
      const [x, , z] = this.point(s % L, off * 1.2);
      if (oceanLand(x, z) > -14 || this.nearest(x, z) < 36) return;
      const g = new Geo(this.tone).place(x, 0, z, rnd() - 0.5, rnd() - 0.5), [c, trim] = hulls[i % hulls.length];
      trawler(g, c, trim);
      this.boats.add(group(s), g, { kind: 'lift', pivot: [x, 0, z], phase: i * 1.3, speed: 1.1, amp: 0.55 }, 1);
    });
    for (let s = 380, i = 0; s < 2840; s += 58, i++) {
      if (s > this.tube[0] + 20 && s < this.tube[1] - 10) continue;
      const [x, , z] = this.point(s, (i & 1 ? -1 : 1) * 30);
      if (oceanLand(x, z) > -10 || this.nearest(x, z) < 24) continue;
      const g = new Geo(this.tone).place(x, 0, z);
      buoy(g, i & 1 ? 0xe8412f : 0x2fa05a);
      this.boats.add(group(s), g, { kind: 'lift', pivot: [x, 0, z], phase: i, speed: 1.7, amp: 0.7 }, 1);
    }
    for (const m of this.boats.build(this.scene, this.thin, (g, m) => new Mesh(g, m))) { m.matrixAutoUpdate = false; m.renderOrder = 3; this.above.add(m); this.span(m, 0, 0); }
    this.gulls = new Shoal(gull(this.tone), swaying(this.clock, 7), GULLS.length);
    this.above.add(this.gulls.mesh);
  }

  /** Areia do fundo, pedras, corais, algas e um navio naufragado. */
  private buildSeabed(): void {
    const [a, b] = this.glass, rnd = rng(44), g = new Geo(WET), C = 18, X0 = -640, Z0 = -240, NX = 44, NZ = 46, T = this.terrain;
    const h = (x: number, z: number) => T.at(x, z), pt = (i: number, j: number): P => { const x = X0 + i * C, z = Z0 + j * C; return [x, h(x, z), z]; };
    const tint = ([x, , z]: P) => { const n = noise(x, z); return mix(mix(0xe6d9a8, 0xa8b088, n * 0.6), 0xfffbe0, noise(z, x) > 0.7 ? 0.35 : 0); }, up: P = [0, 1, 0];
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
      const p = pt(i, j), q = pt(i + 1, j), r = pt(i + 1, j + 1), s = pt(i, j + 1);
      if (this.nearest(p[0], p[2]) < MURK[1]) g.softQuad([p, q, r, s], [up, up, up, up], [tint(p), tint(q), tint(r), tint(s)], [p[0], -900, p[2]]);
    }
    this.add(g, this.solid, 4, this.below);
    const parts: Geo[] = [], weeds: Geo[] = [], pick = (l: number[]) => l[Math.floor(rnd() * l.length)], CORAL = [0xff7a6a, 0xffa84a, 0xe86ab8, 0xb87af0, 0xffd25a, 0x5ad8c0];
    const plant = (s: number, off: number, list: Geo[], make: (g: Geo) => void) => {
      const [x, , z] = this.point(s, off);
      if (this.nearest(x, z) < 19) return;
      const g = list[Math.floor((s - a + 60) / 230)] ??= new Geo(WET);
      g.far = Math.abs(off) > 50;
      g.place(x, h(x, z) - 0.3, z, rnd() - 0.5, rnd() - 0.5);
      make(g);
    };
    const rock = (g: Geo) => { const w = (g.far ? 12 : 5) + rnd() * 10; g.blob(0, -1.5, 0, w, (g.far ? 11 : 4) + rnd() * 9, w * 0.8, pick([0x93a6ac, 0x7f969e, 0xa8b2a4]), { lump: 0.16, n: 8, crisp: 0.3, top: 0x9cb08c }); };
    const coral = (g: Geo) => {
      const c = pick(CORAL), kind = rnd();
      if (kind < 0.4) for (let k = 0; k < 7; k++) { const q = k * 0.9, r = 0.6 + rnd(); beam(g, g.spot([0, 0, 0]), g.spot([Math.cos(q) * r * 1.7, 3 + rnd() * 3.4, Math.sin(q) * r * 1.7]), 0.55, mix(c, 0xffffff, rnd() * 0.25)); }
      else if (kind < 0.7) for (let k = 0; k < 3; k++) g.cone(rnd() * 2 - 1, k * 1.5, rnd() * 2 - 1, 0.8, 1.6, 0.8, mix(c, 0, 0.25), { tw: 5 - k, td: 5 - k, n: 9, top: c });
      else for (let k = 0; k < 4; k++) { const w = 1.8 + rnd() * 2; g.blob(rnd() * 5 - 2.5, -0.4, rnd() * 5 - 2.5, w, w * 0.9, w, k & 1 ? c : pick(CORAL), { n: 8 }); }
    };
    const kelp = (g: Geo) => {
      for (let k = 0; k < 5; k++) {
        const x = rnd() * 5 - 2.5, z = rnd() * 5 - 2.5, H = 7 + rnd() * 11, w = 0.45 + rnd() * 0.3, n = 6, c = pick([0x3f8a4a, 0x5a9a3c, 0x2f7a5a]);
        g.frond(Array.from({ length: n + 1 }, (_, i): [P, P] => { const u = i / n, b = Math.sin(u * 5 + k) * 0.7, q = w * (1 - u * u); return [[x + b - q, u * H, z], [x + b + q, u * H, z + 0.2]]; }), c, mix(c, 0xd8f07a, 0.45));
      }
    };
    for (let s = a - 40; s < b + 40; s += 6) for (const side of [-1, 1]) {
      if (rnd() < 0.55) plant(s, side * (21 + rnd() * 24), parts, rnd() < 0.3 ? rock : coral);
      if (rnd() < 0.3) plant(s, side * (45 + rnd() * 70), parts, rock);
      if (rnd() < 0.42) plant(s, side * (22 + rnd() * 40), weeds, kelp);
    }
    // Navio naufragado, tombado de lado
    const wreck = a + (b - a) * 0.3, rust = 0x8a5a44;
    plant(wreck, 44, parts, (g) => {
      const o = g.origin; this.track.at(wreck, here); g.far = false;
      g.place(o[0], o[1], o[2], here.tx, here.tz);
      const cuts: [number, number, number][] = [[-19, 3, 5], [-12, 4.4, 6.4], [6, 4.4, 6.4], [14, 2.4, 5], [20, 0.2, 1.2]], w = (z: number, x: number, y: number) => g.spot([x * 0.9 + y * 0.42, y * 0.9 - x * 0.42 + 1, z]);
      for (let i = 0; i + 1 < cuts.length; i++) {
        const [z, p, q] = cuts[i], [Z, P1, Q] = cuts[i + 1], core = w((z + Z) / 2, 0, 3);
        for (const f of [-1, 1]) if (i !== 1 || f > 0) g.quad(w(z, f * p, -1), w(Z, f * P1, -1), w(Z, f * Q, 7), w(z, f * q, 7), mix(rust, 0x5a7a70, rnd() * 0.6), core);
        if (i !== 2) g.quad(w(z, -q, 6.6), w(z, q, 6.6), w(Z, Q, 6.6), w(Z, -Q, 6.6), 0x6a6a5c, w(z, 0, -9));
      }
      g.box(3, 6, -9, 6, 5, 7, mix(rust, 0xc8c8b8, 0.4), { tx: 1.6 }).box(3.6, 9, -9, 6.2, 1.1, 7.1, 0x22343c, { tx: 0.4 });
      beam(g, w(3, 0, 6), w(3, 1, 20), 0.6, rust); beam(g, w(3, 0.8, 16), w(10, -4, 15), 0.35, rust);
    });
    for (const g of parts) if (g) this.span(this.add(g, this.thin, 3, this.below), 0, 0);
    const mat = swaying(this.clock, 0.9);
    for (const g of weeds) if (g && !g.empty) {
      const geo = g.build(), m = new Mesh(sway(geo, ([x, y, z]) => { const u = Math.max(0, y - h(x, z)) / 14; return [1.6 * u * u, 0, 0.8 * u * u, x * 0.1 + y * 0.12]; }), mat);
      m.matrixAutoUpdate = false; m.renderOrder = 3;
      this.below.add(m); this.span(m, 0, 0);
    }
    // Raios de sol que atravessam a água
    const f = new Geo(), dim = 0x0c2c34;
    for (let i = 0; i < 12; i++) {
      const [x, , z] = this.point(a + ((i + 0.5) / 12) * (b - a), (i & 1 ? -1 : 1) * (24 + rnd() * 26)), w = 2 + rnd() * 3, q = rnd() * 3, c = Math.cos(q) * w, s = Math.sin(q) * w, X = x + 9, Z = z + 5;
      f.fade([x - c, -0.5, z - s], [x + c, -0.5, z + s], [X + c * 2, -30, Z + s * 2], [X - c * 2, -30, Z - s * 2], [dim, dim, 0, 0], [x, -9, z - 50]);
    }
    const rays = this.add(f, new MeshBasicMaterial({ vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false, side: DoubleSide, forceSinglePass: true }), 11, this.below);
    this.span(rays, 0, 0);
  }

  private buildLife(): void {
    const rnd = rng(63), [a, b] = this.glass, // Um material para as malhas soltas e outro para cada grupo: dividir o mesmo obriga o vídeo a trocar de programa a cada quadro.
      slow = swaying(this.clock, 1.5), quick = swaying(this.clock, 4.2), big = whale(WET);
    big.boundingSphere!.radius += 1.5;
    for (const size of [1.5, 1.05, 0.55, 1.45, 1.9]) {
      const m = new Mesh<BufferGeometry>(big, slow);
      m.scale.setScalar(size); m.renderOrder = 3;
      this.below.add(m); this.whales.push(m);
    }
    this.sharks = new Shoal(shark(WET), quick, SHARKS);
    this.rays = new Shoal(ray(WET), swaying(this.clock, 1.5), RAYS);
    this.below.add(this.sharks.mesh, this.rays.mesh);
    const kinds = [school(WET, rnd, 70, [0xffd23f, 0xffe27a, 0xf5b52a], 0.95), school(WET, rnd, 80, [0xdfeef4, 0xbcd4e0, 0xf4fafa], 0.8), school(WET, rnd, 60, [0xff8a4a, 0xff6a5a, 0xffb07a], 0.9)], fast = swaying(this.clock, 8);
    for (let i = 0; i < 9; i++) {
      const p = this.at(a + 35 + (i / 8) * (b - a - 70), (i & 1 ? -1 : 1) * (27 + (i % 3) * 4), 0), m = new Mesh(kinds[i % 3], fast);
      m.renderOrder = 3;
      this.below.add(m);
      this.schools.push({ mesh: m, at: [p[0], -10 - (i % 4) * 3, p[2]], r: 5 + (i % 3) * 1.5, pace: i & 1 ? 0.3 : -0.26 });
    }
  }
}

// Este arquivo é lido antes de o jogo desligar a conversão de cores: aqui as cores entram já como finais.
const clear = new Color().setHex(HAZE, LinearSRGBColorSpace), deep = new Color().setHex(DEEP, LinearSRGBColorSpace), here = newSample(), SHARKS = 14, RAYS = 5, WATER: P = [0.66, 0.92, 1];
/** Voos das gaivotas: centro, raio e ritmo. Umas na ilha, outras sobre os pesqueiros e a ponte. */
const GULLS: [number, number, number, number, number][] = [
  [235, 17, 60, 26, 0.35], [262, 20, 10, 30, -0.3], [220, 15, 120, 22, 0.4], [270, 18, -90, 28, 0.33], [240, 22, 190, 32, -0.28], [300, 14, 90, 20, 0.42], [250, 16, -200, 24, -0.36],
  [200, 18, -380, 26, 0.34], [120, 20, -440, 24, -0.38], [-380, 20, -440, 28, 0.32], [-420, 16, -340, 22, 0.4], [80, 15, 330, 22, -0.4], [150, 17, 485, 26, 0.34], [250, 16, 430, 24, -0.33],
];
