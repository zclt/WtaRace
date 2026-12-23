// Cenário: Florianópolis no fim da tarde. A avenida à beira da baía, a ponte pênsil de ferro, a rodovia entre os morros e as dunas do norte.
import { CanvasTexture, Color, Fog, InstancedMesh, LinearFilter, LinearMipmapNearestFilter, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, RepeatWrapping, Scene, ShaderMaterial, Vector3 } from 'three';
import { type Board, canvas, onSky, textBoards, Towers } from './city.ts';
import { Geo, mix, type Light } from './geo.ts';
import { beam } from './rides.ts';
import { newSample, PIT, SHOULDER, shoulderDrop, SKIRT, Track } from './track.ts';
import { leafyTree, palmTree, rng, World, type P } from './world.ts';

const HAZE = 0xf3d3b0, FOG: [number, number] = [170, 640];
/** O sol se põe a oeste, no rumo da ponte: fica dentro da segunda torre para quem passa pela primeira. */
const SUN = { az: Math.PI + 0.035, el: 0.12 };
const LATE: Light = { dir: [-0.86, 0.46, -0.2], sun: [0.5, 0.37, 0.2], shade: [0.68, 0.66, 0.7] };
const STEEL = 0xb4bcc4, CONCRETE = 0xc9c4ba, PAVER = 0xb9b2a8, LANE = 0xb2553f, GRASS = 0x74a551, FOREST = 0x3f7a45, SAND = 0xfbeccb, WHITE = 0xf8f4ea;
const LEAVES = [0x2f7a42, 0x3a8a48, 0x4c9a4a, 0x2a6b45];
const NAMES: [string, string, string][] = [
  ['PADARIA DA VILA', '#8a3b12', '#ffe9b8'], ['PRANCHAS & CIA', '#0f5f8a', '#ffffff'], ['MERCADO DO NORTE', '#b3261e', '#ffffff'], ['OSTRAS FRESCAS', '#0b4a52', '#ffe06b'],
  ['PASTEL DE BERBIGÃO', '#e0a51c', '#3a1c08'], ['TAINHA NA BRASA', '#5a1f14', '#ffd27a'], ['POUSADA DAS DUNAS', '#1f6b4a', '#ffffff'], ['MATERIAIS DA ILHA', '#23407a', '#ffd23f'],
];
/** Trechos, em metros a partir da largada. O primeiro começa antes dela. */
const AVENUE: [number, number] = [-150, 590], HILLS: [number, number] = [1640, 2285], DUNES: [number, number] = [2480, 2920];
const SHOPS: [number, number][] = [[1405, 1555], [1605, 1650], [2290, 2475]];
/** Pista do sentido contrário, à esquerda. */
const TWIN: [number, number][] = [[-120, 540], [1420, 2440]];
const OVERPASS = 1581, PIER = 335;

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Island extends World {
  protected override readonly asphalt: [number, number] = [0x5a5a62, 0x64636b];
  protected override readonly paint: [number, number, number] = [0xd9402e, 0xffffff, 0xf6efe0];
  protected override readonly block = 210;
  private readonly boards: Board[] = [];
  private readonly clock = { value: 0 };
  private traffic!: InstancedMesh;
  private readonly drivers: { from: number; to: number; at: number; lane: number; v: number }[] = [];

  constructor(scene: Scene, track: Track) {
    super(scene, track, HAZE, LATE);
    scene.fog = new Fog(HAZE, ...FOG);
    this.buildSky();
    this.buildSea();
    this.buildLand();
    this.buildRoad();
    this.buildBridge();
    this.buildBuildings();
    this.buildShops();
    this.buildAvenue();
    this.buildNature();
    this.buildOverpass();
    this.cornerSigns();
    this.pitBoxes([WHITE, 0x5cb8c8]);
    this.flush();
    textBoards(scene, this.boards, NAMES);
    this.buildBoats();
    this.buildTraffic();
    this.buildStart();
    this.gantry(500, -14.6, 14.6, 8.4, '↑  PONTE HERCÍLIO LUZ', '#0c6b42', '#ffffff', 13);
    this.gantry(1450, -14.6, 14.6, 8.4, '↑  SC-403  •  INGLESES', '#0c6b42', '#ffffff', 13);
    this.gantry(2425, -14.6, 14.6, 8.4, 'PRAIA DOS INGLESES', '#7a4a1c', '#ffffff', 13);
    this.gantry(2905, -14.6, 14.6, 8.4, '↑  BEIRA-MAR NORTE', '#0c6b42', '#ffffff', 13);
  }

  private within(s: number, [a, b]: [number, number]): boolean {
    const L = this.track.length;
    return (s >= a && s <= b) || (s - L >= a && s - L <= b);
  }
  /** Quanto a pista contrária já se afastou da nossa: 0 onde as duas se juntam. */
  private twin(s: number): number {
    const L = this.track.length;
    let k = 0;
    for (const [a, b] of TWIN) for (const q of [s, s - L]) k = Math.max(k, Math.min(smooth(a, a + 70, q), 1 - smooth(b - 70, b, q)));
    return k;
  }

  /** Chão plano até a borda do aterro; depois quem desce é `edge`. */
  protected override drop(off: number): number { return Math.abs(off) <= SHOULDER ? shoulderDrop(off) : -0.26; }

  protected sides(idx: number, band: number): [number, number] {
    const s = idx * this.track.ds, t = this.track;
    if (t.onBridge(s)) return [CONCRETE, band ? 0xaeb1b4 : 0xa6a9ad];
    if (this.within(s, AVENUE)) return [band ? GRASS : 0x6c9d4c, band ? PAVER : 0xb1aaa0];
    if (this.within(s, DUNES)) return [band ? SAND : 0xf5e4bf, band ? SAND : 0xf3e1ba];
    return [band ? 0x6a9a4c : 0x639247, band ? 0x7fa659 : 0x779e53];
  }

  override update(_dist: number, time: number): void {
    this.hideFar(FOG[1] - 30);
    this.clock.value = time;
    const eye = this.sky.position;
    this.drivers.forEach((d, i) => {
      const span = d.to - d.from, s = d.to - ((d.at + time * d.v) % span), k = Math.min(1, Math.min(s - d.from, d.to - s) / 14);
      const at = this.track.wrap(s), [x, y, z] = this.point(at, -d.lane, 0.06);
      this.track.at(at, here);
      size.setScalar(Math.hypot(x - eye.x, z - eye.z) < FOG[1] ? Math.max(0.001, k) : 0.001);
      turn.setFromAxisAngle(UP, Math.atan2(here.tx, here.tz));
      this.traffic.setMatrixAt(i, place.compose(spot.set(x, y, z), turn, size));
    });
    this.traffic.instanceMatrix.needsUpdate = true;
  }

  private buildSky(): void {
    const rings: [number, number][] = [[-0.2, HAZE], [0.015, HAZE], [0.1, 0xf9d9a8], [0.24, 0xdcd9cf], [0.45, 0x96c3e0], [0.85, 0x5a9ed6], [1.57, 0x4388c8]];
    const air = (e: number) => { const i = rings.findIndex(([a]) => a > e), [a, c] = rings[i - 1], [b, d] = rings[i]; return mix(c, d, (e - a) / (b - a)); };
    const g = this.skyDome(rings), rnd = rng(4), inside: P = [0, 0, 0];
    // Clarão e disco do sol
    for (let k = 1; k <= 9; k++) { const u = k / 9, r = 0.125 * (1 - u) ** 1.25 + 0.036, glow = (e: number) => (k === 9 ? 0xfffbe6 : mix(air(e), 0xffe9a8, u * 0.95)); this.puff(g, SUN.az, SUN.el, r, r, 612 - k * 3.6 - (0.161 - r) * 30, glow(SUN.el - r), glow(SUN.el + r)); }
    // Nuvens compridas de fim de tarde, com a barriga dourada
    for (let i = 0; i < 15; i++) {
      const az = (i / 15) * 6.283 + rnd() * 0.25, e = 0.2 + rnd() * 0.32, w = 0.12 + rnd() * 0.12;
      if (Math.abs(az - SUN.az) < 0.3 && e < 0.32) continue;
      for (const [x, y, k, h] of [[-0.35, 0.006, 0.5, 0.17], [0.4, 0.008, 0.45, 0.16], [0, 0, 1, 0.1]]) this.puff(g, az + x * w, e + y, w * k, w * h, 600, 0xf7c795, 0xfff3e2, 0.5);
    }
    // Serra no continente, mais alta a oeste, e os morros da ilha
    const N = 150, top = (az: number, k: number) => {
      const west = 0.5 + 0.5 * Math.cos(az - Math.PI);
      return (0.022 + 0.05 * west) * (k ? 0.62 : 1) + (0.011 + 0.012 * west) * (Math.sin(az * 7 + k * 2) + 0.55 * Math.sin(az * 17 + k) + 0.3 * Math.sin(az * 37 + 2 * k));
    };
    for (const k of [0, 1]) for (let i = 0; i < N; i++) {
      const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832, R = 560 - k * 4, c = k ? 0x9c98a4 : 0xbfaeb0, low = mix(c, HAZE, 0.75);
      g.fade(onSky(a, -0.03, R), onSky(b, -0.03, R), onSky(b, top(b, k), R), onSky(a, top(a, k), R), [low, low, c, c], inside);
    }
    this.addSky(g);
  }

  /** Água com ondinhas e o caminho dourado do sol, calculados no vídeo. */
  private buildSea(): void {
    const [c, x] = canvas(256, 256), rnd = rng(6);
    x.fillStyle = '#808080'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 620; i++) {
      const u = rnd() * 256, v = rnd() * 256, w = 5 + rnd() * 16, h = 1 + rnd() * 2.2;
      x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.3)' : 'rgba(0,0,0,.26)';
      for (const a of [-256, 0, 256]) for (const b of [-256, 0, 256]) { x.beginPath(); x.ellipse(u + a, v + b, w, h, 0, 0, 7); x.fill(); }
    }
    const waves = new CanvasTexture(c);
    waves.wrapS = waves.wrapT = RepeatWrapping;
    const mat = new ShaderMaterial({
      uniforms: { uWaves: { value: waves }, uTime: this.clock, uHaze: { value: new Color(HAZE) }, uSun: { value: new Vector3(Math.cos(SUN.az), 0, Math.sin(SUN.az)) } },
      vertexShader: 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform sampler2D uWaves; uniform float uTime; uniform vec3 uHaze, uSun; varying vec3 vAt;
        void main() {
          vec2 to = vAt.xz - cameraPosition.xz; float d = length(to);
          float a = texture2D(uWaves, vAt.zx * .021 + vec2(uTime * .012, uTime * .02)).r, b = texture2D(uWaves, vAt.zx * .053 - vec2(uTime * .021, uTime * .013)).r, w = a + b - 1.;
          float path = smoothstep(.9, 1., dot(to / d, uSun.xz)), low = smoothstep(0., 420., d);
          vec3 c = mix(vec3(.16, .43, .52), vec3(.62, .66, .64), low * .75) + w * .22;
          c += vec3(1., .74, .4) * path * (.16 + .75 * smoothstep(.02, .3, w));
          gl_FragColor = vec4(mix(c, uHaze, smoothstep(${FOG[0]}., ${FOG[1]}., d) * (1. - path * .3)), 1.);
        }`,
    });
    const sea = new Mesh(new PlaneGeometry(2600, 2600), mat);
    sea.rotation.x = -Math.PI / 2;
    sea.renderOrder = 6;
    this.scene.add(sea);
  }

  private buildLand(): void {
    const rnd = rng(11);
    this.buildHills((a, b, c) => {
      const x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3, z = (a[2] + b[2] + c[2]) / 3;
      let color = mix(GRASS, FOREST, Math.min(1, Math.max(0, (y - 14) / 22)));
      if (z < -335 && x > -175 && x < 285) color = mix(SAND, 0x9db56a, 0.45 * Math.max(0, Math.sin(x * 0.06) * Math.sin(z * 0.09)));
      if (y < 2.6) color = y < 0.5 ? 0xb9a878 : 0xe3cf9e;
      return mix(color, 0x000000, rnd() * 0.07);
    }, 25, -2);
    // Morro da Cruz, atrás dos prédios da avenida, fora da grade do terreno
    const g = new Geo(this.tone), rows: P[][] = [];
    for (let j = 0; j <= 26; j++) {
      const z = -640 + j * 50, h = 46 + 26 * Math.sin(j * 0.7) + 14 * Math.sin(j * 1.9 + 1), fade = smooth(560, 380, z) * smooth(-620, -470, z);
      rows.push([[412, 1.5, z], [450, 2 + h * 0.3 * fade, z], [500, 2 + h * 0.8 * fade, z], [560, 2 + h * fade, z], [640, -4, z]]);
    }
    for (let j = 0; j < 26; j++) for (let i = 0; i < 4; i++) {
      const [a, b, c, d] = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]];
      g.quad(a, b, c, d, mix(FOREST, 0x5d9150, rnd()), [a[0], -900, a[2]]);
    }
    this.add(g, this.solid, 4);
  }

  /** Beira da pista: calçadão e mureta da baía, pista contrária, grades da ponte e defensas da rodovia. */
  protected override edge(g: Geo, i: number, s: number, ds: number): void {
    const t = this.track, e = (s + ds) % t.length, band = (i >> 1) & 1, top: P = [this.point(s, 0)[0], -900, this.point(s, 0)[2]];
    const strip = (a: number, b: number, up: number, c: number, A = a, B = b, end = up) => g.quad(this.point(s, a, up), this.point(s, b, end), this.point(e, B, end), this.point(e, A, up), c, top);
    const wall = (x: number, y0: number, y1: number, c: number) => g.quad(this.point(s, x, y0), this.point(e, x, y0), this.point(e, x, y1), this.point(s, x, y1), c, this.point(s, x * 1.6));
    const pit = s > PIT.start - 16 && s < PIT.end + 16, bay = this.within(s, AVENUE);
    if (t.onBridge(s)) {
      for (const q of [-1, 1]) {
        for (const y of [0.45, 1]) wall(q * 14, y - 0.09, y + 0.09, 0xd4d9dd);
        wall(q * 14.02, 0, 0.18, 0x8f979f);
        const p = this.point(s, q * 14.1);
        beam(g, p, [p[0], p[1] + 1.1, p[2]], 0.14, 0xaab2b9);
      }
      return;
    }
    // Direita
    if (bay) {
      if (!pit) { strip(9.2, 11.4, 0.03, band ? LANE : 0xa94e3a); wall(14, 0, 0.42, WHITE); strip(14, 14.4, 0.42, 0xffffff); }
      strip(14.5, 17.4, 0.03, band ? PAVER : 0xafa89d);
      strip(SKIRT, 24.6, 0, GRASS); strip(24.6, 25.2, 0.35, CONCRETE);
      g.quad(this.point(s, 25.2, 0.35), this.point(e, 25.2, 0.35), this.point(e, 26.4, -4.6), this.point(s, 26.4, -4.6), 0xa39c92, this.point(s, 10));
    } else {
      const [c] = this.sides(t.index(s), band);
      strip(SKIRT, 27.5, 0, mix(c, 0x000000, 0.06), SKIRT, 27.5, -4);
      if (!this.within(s, DUNES)) { wall(14, 0.38, 0.72, band ? 0xc3c8cc : 0xb5babf); if (i & 1) wall(14.05, 0, 0.4, 0x7d8288); }
    }
    // Esquerda: a outra pista, separada por um canteiro
    const k = this.twin(s), K = this.twin(e), c = bay ? WHITE : band ? 0xc3c8cc : 0xb5babf;
    if (!this.within(s, DUNES)) { if (bay) { wall(-14, 0, 0.42, WHITE); strip(-14.4, -14, 0.42, 0xffffff); } else { wall(-14, 0.38, 0.72, c); if (i & 1) wall(-14.05, 0, 0.4, 0x7d8288); } }
    const inner = -14.6 - 2 * k, Inner = -14.6 - 2 * K, outer = -14.6 - 13 * k, Outer = -14.6 - 13 * K, side = this.sides(t.index(s), band)[0];
    if (k > 0.02 && K > 0.02) {
      const at = (f: number, F: number, w: number, color: number, up: number) => strip(inner + (outer - inner) * f - w / 2, inner + (outer - inner) * f + w / 2, up, color, Inner + (Outer - Inner) * F - w / 2, Inner + (Outer - Inner) * F + w / 2);
      strip(outer, inner, 0.05, this.asphalt[band], Outer, Inner);
      at(0.03, 0.03, 0.28, 0xf0c040, 0.09); at(0.97, 0.97, 0.28, WHITE, 0.09);
      if (i % 4 < 2) at(0.5, 0.5, 0.24, WHITE, 0.09);
    }
    const far = Math.min(-SKIRT, outer), Far = Math.min(-SKIRT, Outer);
    strip(far - 5.5, far, -4, mix(side, 0x000000, 0.06), Far - 5.5, Far, 0.04);
  }

  /** Ponte Hercílio Luz: duas torres de ferro, corrente de barras que vira o banzo da treliça no meio do vão, e viadutos treliçados. */
  private buildBridge(): void {
    const t = this.track, [from, to] = t.def.bridge!, mid = 934, half = 145, H = 57, W = 15.4, g = new Geo(this.tone), dark = mix(STEEL, 0x39424c, 0.42);
    const p = (s: number, off: number, up: number): P => this.point(s, off, up - this.drop(off));
    const near = (a: P, b: P, w: number, c = STEEL) => beam(g, a, b, w, c);
    /** Altura da corrente e do alto da treliça sobre o piso; u vai de -1 a 1 entre as torres. */
    const chain = (u: number) => 5.4 + (H - 5.4) * u * u, truss = (u: number) => Math.min(10, chain(u));
    const N = 22, at = (i: number) => mid + ((i / N) * 2 - 1) * half, uu = (i: number) => (i / N) * 2 - 1;
    for (const q of [-1, 1]) {
      const x = q * W;
      for (let i = 0; i < N; i++) {
        const [s, e, u, v] = [at(i), at(i + 1), uu(i), uu(i + 1)], first = i === 0, last = i === N - 1;
        // Banzo de baixo, banzo de cima, montantes e diagonais em V
        near(p(s, x, -0.5), p(e, x, -0.5), 0.9);
        if (!first && !last) near(p(s, x, truss(u)), p(e, x, truss(v)), 0.75);
        else near(p(first ? s : e, x, 0), p(first ? e : s, x, truss(first ? v : u)), 0.75);
        if (!first) near(p(s, x, -0.4), p(s, x, truss(u)), 0.42, dark);
        if (!first && !last) { const up = i & 1; near(p(s, x, up ? truss(u) : 0), p(e, x, up ? 0 : truss(v)), 0.42, dark); }
        // Corrente dupla de barras e pendurais
        if (chain(u) > 10 || chain(v) > 10) for (const y of [0, 0.75]) near(p(s, x, chain(u) + y), p(e, x, chain(v) + y), 0.42, dark);
        if (chain(u) > 11 && !first) near(p(s, x, truss(u)), p(s, x, chain(u)), 0.16, dark);
      }
      // Das torres até as ancoragens
      for (const d of [-1, 1]) {
        const s = mid + d * half, end = d < 0 ? from - 12 : to + 10;
        for (const y of [0, 0.75]) near(p(s, x, H + y), p(end, x, 1.2 + y), 0.42, dark);
        g.place(...p(end + d * 2, x, -5)).box(0, 0, 0, 7, 7.2, 4.4, CONCRETE, { tw: 5.4 });
      }
    }
    // Torres: pernas que se fecham para o alto, travadas em X, com pórtico em arco sobre a pista
    for (const s of [mid - half, mid + half]) {
      const foot = 2.4 - p(s, 0, 0)[1], leg = (y: number) => 16.4 - (y / H) * 3.6, L = 1.05;
      for (const q of [-1, 1]) {
        for (const d of [-L, L]) near(p(s + d, q * leg(foot), foot), p(s + d * 0.8, q * leg(H), H + 1), 1.15);
        for (let y = foot + 2; y < H; y += 3.4) near(p(s - L, q * leg(y), y), p(s + L * 0.95, q * leg(y + 1.7), y + 1.7), 0.3, dark);
        const [X, , Z] = p(s, q * leg(foot), 0);
        g.place(X, 0, Z).cone(0, -4, 0, 7, 6.6, 7, CONCRETE, { tw: 5.6, td: 5.6, n: 14, top: 0xddd8cd });
      }
      const levels = [15.5, 29, 42, H - 3];
      for (const d of [-L, L]) {
        for (let k = 0; k < levels.length; k++) {
          const y = levels[k], a = leg(y);
          near(p(s + d, -a, y), p(s + d, a, y), 0.8);
          if (k + 1 < levels.length) { const Y = levels[k + 1], b = leg(Y); near(p(s + d, -a, y), p(s + d, b, Y), 0.5); near(p(s + d, a, y), p(s + d, -b, Y), 0.5); }
        }
        near(p(s + d, -leg(foot + 1), foot + 1), p(s + d, leg(-2), -2), 0.5, dark); near(p(s + d, leg(foot + 1), foot + 1), p(s + d, -leg(-2), -2), 0.5, dark);
        // Arco sob a primeira travessa
        const arch = (a: number): P => p(s + d, Math.cos(a) * leg(12), 10.4 + Math.sin(a) * 4.6);
        for (let k = 0; k < 8; k++) near(arch((k / 8) * Math.PI), arch(((k + 1) / 8) * Math.PI), 0.55);
        for (let k = 0; k < 7; k++) { const a = leg(H), w = (2 * a) / 7; near(p(s + d, -a + k * w, k & 1 ? H : H - 3), p(s + d, -a + (k + 1) * w, k & 1 ? H - 3 : H), 0.32, dark); }
        near(p(s + d, -leg(H), H), p(s + d, leg(H), H), 0.8);
      }
    }
    // Tabuleiro: laterais e fundo; nos viadutos, treliça por baixo e cavaletes
    const step = 11, n = Math.round((to - from) / step), S = (i: number) => from + ((to - from) * i) / n;
    for (let i = 0; i < n; i++) {
      const [s, e] = [S(i), S(i + 1)], side = s < mid - half - 2 || e > mid + half + 2;
      g.quad(p(s, -14.6, -1.3), p(s, 14.6, -1.3), p(e, 14.6, -1.3), p(e, -14.6, -1.3), 0x6d757d, p(s, 0, 40));
      for (const q of [-1, 1]) {
        g.quad(p(s, q * 14.55, -0.15), p(e, q * 14.55, -0.15), p(e, q * 14.55, -1.3), p(s, q * 14.55, -1.3), 0x9aa2aa, p(s, 0, -0.7));
        if (!side) continue;
        const x = q * 13, y = -7;
        near(p(s, x, y), p(e, x, y), 0.6); near(p(s, x, y), p(s, x, -1.2), 0.4, dark);
        near(p(s, x, i & 1 ? y : -1.2), p(e, x, i & 1 ? -1.2 : y), 0.4, dark);
      }
      near(p(s, -14.4, -1.5), p(s, 14.4, -1.5), 0.6, dark);
    }
    for (const s of [from + 24, to - 30]) {
      /** Pé do cavalete: vai até o chão, ou até o fundo da água. */
      const foot = (d: number, off: number): P => { const [x, , z] = p(s + d, off, 0); return [x, this.terrain.at(x, z) - 1, z]; };
      for (const d of [-3, 3]) {
        for (const q of [-1, 1]) near(foot(d * 1.6, q * 15.5), p(s + d, q * 12.6, -7), 0.8);
        near(foot(d * 1.6, -15.5), p(s + d, 12.6, -7), 0.35, dark); near(foot(d * 1.6, 15.5), p(s + d, -12.6, -7), 0.35, dark);
      }
    }
    // Encontros de concreto
    for (const [s, d] of [[from, -1], [to, 1]]) { const [x, y, z] = p(s + d * 4, 0, -17); t.at(s, here); g.place(x, y, z, here.tx, here.tz).box(0, 0, 0, 31, 16.4, 9, CONCRETE); }
    this.span(this.add(g, this.solid, 2), from, to);
  }

  /** Paredes brancas com janelas, faixas de sacada e vidros que já refletem o sol. */
  private facade(): CanvasTexture {
    const [c, x] = canvas(512, 512), rnd = rng(5), glass = ['#6d8ea3', '#7f9fb2', '#5c7b90', '#94afbc', '#ffdca0'];
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 512, 512);
    for (let j = 1; j < 16; j++) for (let i = 0; i < 16; i++) {
      x.fillStyle = glass[Math.floor(rnd() * (rnd() < 0.4 ? 5 : 4))]; x.fillRect(i * 32 + 5, j * 32 + 7, 22, 17);
      x.fillStyle = 'rgba(255,255,255,.75)'; x.fillRect(i * 32 + 15, j * 32 + 7, 2, 17);
      x.fillStyle = '#cfc9bf'; x.fillRect(i * 32, j * 32 + 27, 32, 3);
    }
    const t = new CanvasTexture(c);
    t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = LinearMipmapNearestFilter; t.magFilter = LinearFilter;
    return t;
  }

  private buildBuildings(): void {
    const t = this.track, L = t.length, rnd = rng(77), size = 330, blocks = Array.from({ length: Math.ceil(L / size) }, () => new Towers()), placed: [number, number, number][] = [];
    const tints = [0xfff6e6, 0xf3e6d2, 0xe9eef0, 0xf2d9c0, 0xffffff, 0xdfe6ea, 0xe8d8c8], accents = [0xb5654a, 0x4f7f96, 0x8a9a6a, 0xd0a060, 0x7d8794];
    const tower = (at: number, off: number, w: number, d: number, h: number, clear: number) => {
      const s = t.wrap(at), side = Math.sign(off), [x, py, z] = this.point(s, off);
      t.at(s, here);
      const l = Math.hypot(here.tx, here.tz), fx = (side * here.tz) / l, fz = (-side * here.tx) / l, ground = Math.min(py, this.terrain.at(x, z));
      if (ground < 2 || placed.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + w / 2)) return;
      for (const r of [-0.5, 0, 0.5]) for (const f of [-0.5, 0.5]) if (this.nearest(x - fz * w * r + fx * d * f, z + fx * w * r + fz * d * f) < clear) return;
      placed.push([x, z, w / 2]);
      const q = blocks[Math.floor(s / size)], tint = tints[Math.floor(rnd() * tints.length)], c = accents[Math.floor(rnd() * accents.length)], floors = Math.round(h / 3.4);
      h = floors * 3.4;
      q.add(x, py + 4, z, fx, fz, w, h, d, tint, Math.floor(rnd() * 16), Math.floor(rnd() * 16));
      q.add(x, ground - 4, z, fx, fz, w, py + 8 - ground, d, mix(tint, 0x9a9086, 0.3), -1, 0);
      this.put(s, off, (g) => {
        g.place(x, py, z, fx, fz);
        // Coluna de sacadas, faixa colorida, portaria e casa de máquinas
        const X = (rnd() - 0.5) * w * 0.35, B = w * 0.46;
        for (let k = 0; k < floors; k++) g.box(X, 4 + k * 3.4, d / 2 + 0.6, B, 1.05, 1.3, k % 2 ? tint : mix(tint, 0xffffff, 0.4));
        g.box(X > 0 ? -w * 0.42 : w * 0.42, 4, d / 2 + 0.12, w * 0.1, h, 0.3, c).box(0, 0.2, d / 2 + 0.1, w * 0.7, 3.2, 0.3, 0x55707f).box(0, 3.5, d / 2 + 1, w * 0.8, 0.35, 2.4, WHITE);
        g.box(0, 4 + h, 0, w + 0.5, 0.7, d + 0.5, mix(tint, 0xffffff, 0.3)).box(w * 0.12, 4.7 + h, 0, w * 0.34, 3.2, d * 0.45, mix(tint, 0x8a8078, 0.25));
      }, 0);
    };
    // Paredão de prédios da avenida, em duas fileiras
    for (let s = AVENUE[0] - 40; s < 690;) { const w = 15 + rnd() * 7, d = 13 + rnd() * 4; tower(s + w / 2, -(37 + d / 2), w, d, 30 + rnd() * 24, 33); s += w + 4 + rnd() * 4; }
    for (let s = AVENUE[0] - 20; s < 560; s += 30) tower(s + rnd() * 8, -(68 + rnd() * 5), 17 + rnd() * 5, 14, 46 + rnd() * 26, 56);
    // Bairro do continente, mais baixo, nas duas margens da cabeceira
    for (const side of [-1, 1]) for (let s = 1185; s < 1400;) { const w = 13 + rnd() * 6, d = 12 + rnd() * 3; tower(s + w / 2, side * (30 + d / 2), w, d, 12 + rnd() * 22, 27); s += w + 5 + rnd() * 7; }
    const mat = new MeshBasicMaterial({ vertexColors: true, map: this.facade(), color: 0xfff0da });
    for (const b of blocks) {
      if (b.empty) continue;
      const m = new Mesh(b.build(), mat);
      m.matrixAutoUpdate = false; m.renderOrder = 3;
      this.scene.add(m);
      this.span(m, 0, 0);
    }
  }

  /** Comércio da rodovia: lojas de um ou dois andares com letreiro, vitrine e toldo. */
  private buildShops(): void {
    const rnd = rng(23), walls = [0xf2e3c8, 0xe58a5a, 0x7fc0c4, 0xf0c860, 0xe7e2da, 0xc9d8a0, 0xd9836f];
    let n = 0;
    for (const zone of SHOPS) for (const side of [-1, 1]) for (let s = zone[0] + 8; s < zone[1] - 6; s += 19 + rnd() * 4) {
      const off = side * (side < 0 ? 39 : 27.5);
      if (Math.abs(s - OVERPASS) < 24) continue;
      const [x, , z] = this.point(s, off);
      if (this.nearest(x, z) < Math.abs(off) - 1.5) continue;
      this.put(s, off, (g) => {
        const w = 12 + rnd() * 4, two = rnd() < 0.45, h = two ? 7.4 : 4.6, c = walls[Math.floor(rnd() * walls.length)], id = n++ % NAMES.length, D = 9, lift = 1.7;
        g.place(...g.spot([0, lift, 0]), g.spot([0, 0, 1])[0] - g.origin[0], g.spot([0, 0, 1])[2] - g.origin[2]);
        g.box(0, -5, 0, w, h + 5, D, c, { top: 0xb8a894 }).box(0, h, 0, w + 0.4, 0.6, D + 0.4, WHITE);
        g.box(0, 0, D / 2 + 0.05, w * 0.84, 2.5, 0.2, 0x4d6a78).box(-w * 0.2, 0, D / 2 + 0.12, 0.2, 2.5, 0.2, WHITE).box(w * 0.2, 0, D / 2 + 0.12, 0.2, 2.5, 0.2, WHITE);
        g.box(0, 2.6, D / 2 + 1, w * 0.92, 0.25, 2, mix(c, 0x8a2f1c, 0.55), { tz: 0.1 });
        if (two) for (const q of [-0.3, 0, 0.3]) g.box(q * w, 5, D / 2 + 0.05, w * 0.18, 1.5, 0.2, 0x5b7d8f);
        const y = two ? 4 : h + 1.1, a = g.spot([0, 0, 0]), b = g.spot([1, 0, 0]);
        if (!two) g.box(0, h, D / 2 - 0.2, w * 0.86, 2.1, 0.3, mix(c, 0xffffff, 0.3));
        this.boards.push({ p: g.spot([0, y, D / 2 + (two ? 0.35 : 0.08)]), r: [b[0] - a[0], 0, b[2] - a[2]], w: w * 0.8, h: 1.35, n: id });
        if (rnd() < 0.7) this.parked(g, -w * 0.2, D / 2 + 4, rnd);
      }, 0);
    }
  }

  private parked(g: Geo, x: number, z: number, rnd: () => number): void {
    const c = [0xe8e6e0, 0xb9443a, 0x4a6a8c, 0x6f747c, 0xd8b04a][Math.floor(rnd() * 5)];
    g.cone(x, 0.25, z, 4.2, 0.65, 1.8, c, { tw: 4, td: 1.7, sq: 5, n: 14, foot: mix(c, 0, 0.45) }).cone(x - 0.1, 0.9, z, 2.7, 0.55, 1.6, 0x2f3f4c, { tw: 1.9, td: 1.3, sq: 4, n: 14, top: c });
    for (const q of [-1.35, 1.35]) g.cone(x + q, 0, z, 0.7, 0.5, 1.86, 0x1c1e24, { sq: 5, n: 10 });
  }

  private person(g: Geo, x: number, z: number, rnd: () => number): void {
    const h = 1 + rnd() * 0.2, pick = (l: number[]) => l[Math.floor(rnd() * l.length)];
    g.cone(x, 0, z, 0.42, 0.8 * h, 0.34, pick([0x33405e, 0x5a4a4a, 0x2a2c34]), { n: 6 }).cone(x, 0.75 * h, z, 0.5, 0.72 * h, 0.36, pick([0xe8412f, 0xf2c230, 0x2f8fd6, 0xffffff, 0x46b07f]), { tw: 0.4, td: 0.3, n: 7 });
    g.blob(x, 1.42 * h, z, 0.36, 0.42, 0.36, pick([0xf2c9a0, 0xa8714a, 0x7a4e34, 0xe0ae84]), { n: 7, rings: 4, top: pick([0x2a1c18, 0x5a3a20, 0xc89a4a]) });
  }

  /** Poste de dois braços, no canteiro entre as pistas. */
  private lampPost(g: Geo, both: boolean): void {
    g.cone(0, -0.4, 0, 0.36, 9.8, 0.36, 0x9ba1a6, { tw: 0.2, td: 0.2, n: 7 });
    for (const q of both ? [-1, 1] : [1]) g.box(0, 9.2, q * 1.5, 0.14, 0.14, 3, 0x9ba1a6).box(0, 9.05, q * 2.9, 0.42, 0.16, 1.1, 0xfff0c8);
  }

  /** Calçadão da baía: coqueiros, quiosques, gente, bicicletas e o trapiche. */
  private buildAvenue(): void {
    const rnd = rng(42), put = this.put.bind(this), [a, b] = AVENUE;
    const palm = (g: Geo) => palmTree(g, rnd, 0x9a7a58, [0x4a9a48, 0x5fae4c], 0x2a6b38);
    const tree = (g: Geo) => leafyTree(g, 5 + rnd() * 2.5, 4 + rnd() * 1.6, LEAVES[Math.floor(rnd() * 4)], 0x6f543c, 1);
    const kiosk = (g: Geo) => {
      g.box(0, -0.3, 0, 4.6, 1.5, 3.2, 0xe8dcc6);
      for (const [x, z] of [[-2.1, 1.4], [2.1, 1.4], [-2.1, -1.4], [2.1, -1.4]]) g.cone(x, 1.2, z, 0.18, 1.6, 0.18, WHITE, { n: 6 });
      g.cone(0, 2.8, 0, 6.6, 1.5, 5.2, 0xc4603c, { tw: 0.6, td: 0.6, n: 10 });
      this.person(g, -1.4, 2.4, rnd); this.person(g, 0.9, 2.6, rnd);
    };
    const bike = (g: Geo) => {
      for (const x of [-0.55, 0.55]) g.cone(x, 0, 0, 0.66, 0.66, 0.07, 0x24262c, { n: 10, sq: 2 });
      g.box(0, 0.5, 0, 1, 0.09, 0.09, 0xe8412f).cone(-0.1, 0.8, 0, 0.36, 0.75, 0.42, 0x2f8fd6, { tx: 0.25, n: 6 }).blob(0.2, 1.5, 0, 0.36, 0.4, 0.36, 0xf2c230, { n: 7 });
    };
    for (let s = a, i = 0; s < b; s += 13, i++) {
      const pit = s > PIT.start - 34 && s < PIT.end + 26;
      if (!pit && Math.abs(s - PIER) > 9) {
        put(s, 19.6 + rnd() * 1.6, i % 6 === 4 ? kiosk : i % 5 === 2 ? tree : palm, 13);
        if (i % 2) put(s + 5, 15.9, (g) => { this.person(g, 0, 0, rnd); if (rnd() < 0.6) this.person(g, 0.8, 0.2, rnd); }, 13);
        else if (i % 3 === 0) put(s + 7, 16.3, bike, 13);
      }
      const k = this.twin(this.track.wrap(s));
      if (k > 0.9) { if (i % 4 === 0) put(s, -15.6, (g) => this.lampPost(g, true), 13); else if (i % 2) put(s, -15.6, palm, 13); }
      put(s + 4, -(31.5 + rnd() * 2), tree, 29);
    }
    // Trapiche: passarela sobre estacas, com cobertura na ponta
    const g = new Geo(this.tone), [px, py, pz] = this.point(PIER, 25), wood = 0xa98a68, len = 62;
    this.track.at(PIER, here);
    g.place(px, 0, pz, -here.tz, here.tx);
    const top = 3; // altura sobre a água
    g.box(0, top, -2, 5, py - top, 6, CONCRETE, { td: 3, tz: -1.5 }).box(0, top - 0.4, len / 2, 4.4, 0.4, len, wood).box(0, top - 0.4, len + 5, 14, 0.4, 11, wood);
    for (let z = 3; z < len + 10; z += 7) for (const q of z > len ? [-6, 6] : [-1.9, 1.9]) g.cone(q, -4, z, 0.5, top + 3.8, 0.5, 0x7a6450, { n: 6 });
    for (const q of [-2.1, 2.1]) { g.box(q, top + 0.95, len / 2, 0.12, 0.12, len, WHITE); for (let z = 1; z < len; z += 4) g.box(q, top, z, 0.12, 1, 0.12, WHITE); }
    for (const [x, z] of [[-4, len + 2], [4, len + 2], [-4, len + 8], [4, len + 8]]) g.box(x, top, z, 0.25, 3, 0.25, WHITE);
    g.box(0, top + 3, len + 5, 11, 1.6, 9, 0xc4603c, { tw: 6, td: 1 });
    g.place(px, top, pz, -here.tz, here.tx);
    for (const [x, z] of [[-3, len + 3], [2.5, len + 7], [3.4, len + 6.4], [1, 22], [-1, 41]]) this.person(g, x, z, rnd);
    this.span(this.add(g, this.solid, 2), PIER, PIER);
  }

  private buildNature(): void {
    const t = this.track, L = t.length, rnd = rng(31), put = this.put.bind(this), leaf = () => LEAVES[Math.floor(rnd() * 4)];
    /** Mata atlântica: copas largas e altas, com palmeiras finas no meio. */
    const wood = (g: Geo) => { if (rnd() < 0.16) palmTree(g, rnd, 0x8f7f68, [0x3f8f45, 0x57a24c], 0x20602f, 1); else leafyTree(g, 7 + rnd() * 6, 6 + rnd() * 3.5, leaf(), 0x6a5038, 2); };
    const tree = (g: Geo) => leafyTree(g, 5 + rnd() * 3, 4 + rnd() * 2, leaf(), 0x6f543c, 2);
    const bush = (g: Geo) => { const w = 1.6 + rnd() * 1.4; g.blob(0, -0.5, 0, w * 1.2, 1.5, w * 1.1, rnd() < 0.6 ? 0x7fa05a : 0x5f8f4c, { lump: 0.09 }); };
    const tuft = (g: Geo) => { for (let k = 0; k < 9; k++) { const a = k * 2.4, r = 0.5 + rnd() * 0.7; g.leaf([Math.cos(a) * 0.15, -0.3, Math.sin(a) * 0.15], [Math.cos(a + 0.5) * 0.25, -0.3, Math.sin(a + 0.5) * 0.25], [Math.cos(a) * r, 0.9 + rnd() * 0.5, Math.sin(a) * r], k & 1 ? 0xa8b468 : 0x86a052); } };
    const board = (g: Geo) => { [0xe8412f, 0x2f8fd6, 0xf2c230].forEach((c, k) => g.cone((k - 1) * 1.1, -0.3, 0, 0.5, 1.6, 0.14, WHITE, { tw: 0.62, n: 10, foot: c }).cone((k - 1) * 1.1, 1.3, 0, 0.62, 0.9, 0.14, c, { tw: 0.04, td: 0.04, n: 10 })); };
    const shade = (g: Geo) => {
      const c = [0xe8412f, 0xf2c230, 0x2f7fd6, 0x46b07f][Math.floor(rnd() * 4)];
      g.cone(0, -0.4, 0, 0.12, 2.6, 0.12, WHITE, { n: 5 }).cone(0, 2.1, 0, 3, 0.8, 3, c, { tw: 0.3, td: 0.3, n: 10 }).box(1.5, -0.1, 0.4, 0.7, 0.45, 1.8, WHITE, { top: c });
    };
    const stop = (g: Geo) => {
      g.box(0, 2.5, 0, 5, 0.2, 2.2, 0x3f7f9a).box(0, 0, -0.9, 5, 2.5, 0.12, 0xa8c4cc).box(0, 0.5, -0.4, 4, 0.12, 0.6, 0xc9a878);
      for (const q of [-2.4, 2.4]) g.box(q, -0.4, 0.8, 0.14, 2.9, 0.14, 0x7d8288);
      this.person(g, -1, 0.4, rnd); this.person(g, 1.2, 0.6, rnd);
    };
    for (let s = 590; s < L - 140; s += 9) {
      if (t.onBridge(s) || Math.abs(s - OVERPASS) < 17) continue;
      const hill = this.within(s, HILLS), dune = this.within(s, DUNES), shop = SHOPS.some((z) => this.within(s, z)), k = this.twin(s);
      if (dune) {
        for (const side of [-1, 1]) {
          const r = rnd();
          put(s + rnd() * 5, side * (16.5 + rnd() * 5), r < 0.5 ? tuft : r < 0.72 ? bush : r < 0.8 ? board : r < 0.9 ? shade : tuft, 14);
          put(s + rnd() * 5, side * (29 + rnd() * 24), rnd() < 0.6 ? bush : shade, 27);
        }
        continue;
      }
      const j = () => rnd() * 5;
      if (hill) {
        put(s + j(), 19 + rnd() * 3, wood, 16);
        put(s + j(), -((k > 0.3 ? 33 : 21) + rnd() * 3), wood, 18);
        for (const side of [-1, 1]) { put(s + j(), side * (40 + rnd() * 9), wood, 30); put(s + j(), side * (54 + rnd() * 30), wood, 36); }
      } else {
        if (!shop) put(s + j(), 18.5 + rnd() * 4, rnd() < 0.7 ? tree : bush, 16);
        if (!shop && rnd() < 0.8) put(s + j(), -((k > 0.3 ? 33 : 20) + rnd() * 4), tree, 18);
        if (rnd() < 0.6) put(s + j(), (rnd() < 0.5 ? -1 : 1) * (56 + rnd() * 24), tree, 44);
      }
      if (k > 0.9 && Math.floor(s / 9) % 5 === 0) put(s, -15.6, (g) => this.lampPost(g, true), 13);
      else if (k > 0.9 && rnd() < 0.5) put(s + 4, -15.6, bush, 13);
    }
    // Encostas verdes do continente, à vista de quem cruza a ponte
    for (let k = 0; k < 70; k++) put(1172 + rnd() * 160, (k & 1 ? -1 : 1) * (48 + rnd() * 75), tree, 40);
    for (const s of [1500, 1630, 2320, 2440]) put(s, 17.6, stop, 14);
    // Casario branco de telha junto à cabeceira da ponte, na ilha
    for (const [s, off] of [[690, -27], [707, -31]]) put(s, off, (g) => {
      g.box(0, -3, 0, 11, 6.4, 6.5, WHITE).box(0, 3.4, 0, 12, 2.3, 7.5, 0xb8573a, { tw: 7, td: 0.5 }).box(0, 0, 3.3, 1.3, 2.3, 0.15, 0x2f6b4a);
      for (const q of [-3.4, 3.4]) g.box(q, 0.9, 3.3, 1.3, 1.4, 0.15, 0x2f6b4a);
    });
  }

  /** Elevado que cruza por cima da rodovia, com carros e um ônibus. */
  private buildOverpass(): void {
    const t = this.track, s = OVERPASS, g = new Geo(this.tone), rnd = rng(3), [x, y, z] = this.point(s, 0);
    t.at(s, here);
    // Local: x é a direita da pista, z é para a frente
    g.place(x, y, z, here.tx, here.tz);
    const up = 7.6;
    g.box(-6, up, 0, 92, 1.5, 11, CONCRETE, { top: 0x5f5f67 });
    for (const q of [-1, 1]) g.box(-6, up + 1.5, q * 5.3, 92, 0.8, 0.35, WHITE);
    for (const X of [-31, -15.6, 16.6]) { for (const Z of [-3.4, 3.4]) g.cone(X, -5, Z, 1.3, up + 4.4, 1.3, CONCRETE, { n: 10 }); g.box(X, up - 1, 0, 1.8, 1, 10.4, mix(CONCRETE, 0, 0.1)); }
    for (const [X, d] of [[-52, -1], [40, 1]]) g.box(X + d * 14, -9, 0, 40, up + 10, 24, GRASS, { tw: 28, td: 11, tx: -d * 6 });
    for (const [X, Z] of [[-22, 2.4], [-6, -2.4], [26, 2.4]]) { g.place(x, y, z, here.tx, here.tz); const p = g.spot([X, up + 1.5, Z]); g.place(...p, here.tx, here.tz); this.parked(g, 0, 0, rnd); }
    g.place(x, y, z, here.tx, here.tz);
    g.box(9, up + 1.9, 2.4, 10.5, 2.7, 2.4, 0x2f7fb8, { top: WHITE }).box(9, up + 3.1, 2.4, 10.1, 0.95, 2.46, 0x2c3a46);
    for (const X of [5.6, 12.4]) g.box(X, up + 1.5, 2.4, 1, 0.8, 2.44, 0x1c1e24);
    this.span(this.add(g, this.solid, 2), s, s);
  }

  /** Veleiros e barcos de pesca na baía e no mar do norte. */
  private buildBoats(): void {
    const rnd = rng(13), sails = [WHITE, 0xffe2b8, 0xe8604a, 0x5cb8c8], hulls = [WHITE, 0x2f7fb8, 0xe0a030, 0xc8402f, 0x4f9a6a];
    const spots: P[] = [[215, 0, -90], [150, 0, 20], [232, 0, 130], [90, 0, 120], [-20, 0, 60], [180, 0, 235], [60, 0, 265], [-90, 0, 220], [-60, 0, -90], [110, 0, -120], [130, 0, 520], [-30, 0, 500], [-150, 0, 540], [-60, 0, -545], [90, 0, -560], [210, 0, -550], [226, 0, 40], [236, 0, 70]];
    const g = new Geo(this.tone);
    spots.forEach(([x, , z], i) => {
      const c = hulls[i % 5];
      g.place(x, 0, z, rnd() - 0.5, rnd() - 0.5);
      g.cone(0, -0.4, 0, 2.4, 1.6, 8, c, { tw: 3.4, td: 10, n: 14, foot: mix(c, 0, 0.35), top: 0xd8c4a0 });
      if (i % 3) {
        g.cone(0, 1, 0.4, 0.22, 12, 0.22, 0xd9d2c4, { n: 5 });
        g.leaf([0, 2, 0.1], [0, 12.4, 0.1], [0, 2, -4.6], sails[i % 4]); g.leaf([0, 1.8, 0.8], [0, 11, 0.6], [0, 1.6, 4.6], WHITE);
      } else g.box(0, 1.1, -1.4, 2, 2, 2.8, WHITE).box(0, 3.1, -1.4, 2.4, 0.2, 3.4, c).box(0, 1.8, -1.4, 2.06, 0.7, 2.86, 0x3a4c58);
    });
    this.add(g, this.thin, 3);
  }

  /** Carros no sentido contrário, na pista ao lado: só paisagem, não chegam à nossa. */
  private buildTraffic(): void {
    const g = new Geo([1.02, 0.95, 0.86]).place(0, 0, 0, 0, -1), black = 0x20242a;
    // A frente do carro é -z do objeto
    g.cone(0, 0.28, 0, 1.75, 0.62, 4.1, WHITE, { tw: 1.7, td: 4, sq: 5, n: 16, foot: 0x8a8680 }).cone(0, 0.88, 0.1, 1.6, 0.56, 2.5, 0x3c4c58, { tw: 1.25, td: 1.6, sq: 4, n: 14, top: WHITE });
    for (const z of [-1.3, 1.3]) g.cone(0, 0, z, 1.82, 0.55, 0.68, black, { sq: 5, n: 10 });
    for (const x of [-0.6, 0.6]) g.box(x, 0.55, 2, 0.4, 0.16, 0.12, 0xfff2c0, { lit: false }).box(x, 0.6, -2.02, 0.4, 0.14, 0.1, 0xc83020, { lit: false });
    const rnd = rng(17), paints = [0xffffff, 0xd8d8d8, 0xc8483c, 0x5078a8, 0x8a9098, 0xe0b850, 0x4a4e56, 0x6a9a7a];
    TWIN.forEach(([a, b]) => { const from = a + 45, to = b - 45, n = Math.round((to - from) / 75); for (let i = 0; i < n; i++) this.drivers.push({ from, to, at: ((i + rnd() * 0.5) / n) * (to - from), lane: i & 1 ? 19.4 : 24.8, v: 17 }); });
    this.traffic = new InstancedMesh(g.build(), new MeshBasicMaterial({ vertexColors: true }), this.drivers.length);
    this.drivers.forEach((_, i) => this.traffic.setColorAt(i, new Color(paints[Math.floor(rnd() * paints.length)])));
    this.traffic.frustumCulled = false;
    this.traffic.renderOrder = 1;
    this.scene.add(this.traffic);
  }
}

const here = newSample(), UP = new Vector3(0, 1, 0), spot = new Vector3(), size = new Vector3(), place = new Matrix4(), turn = new Quaternion();
