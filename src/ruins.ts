// Cenário: cidade arrasada ao pôr do sol. Prédios partidos, destroços, fogo, e os obstáculos sólidos da pista.
import { AdditiveBlending, CanvasTexture, Fog, Mesh, MeshBasicMaterial, PlaneGeometry, Scene } from 'three';
import { canvas, onSky } from './city.ts';
import { Fires } from './fire.ts';
import { Geo, mix, type Light } from './geo.ts';
import { EDGE, newSample, PIT, type Block, type Gate, Track } from './track.ts';
import { Drift } from './weather.ts';
import { rng, World, type P } from './world.ts';

const HORIZON = 0xdb8a58, FOG_END = 330;
/** O sol fica quase no fim da reta da largada, que aponta para o oeste. */
const SUN = { az: Math.PI - 0.1, el: 0.115 };
const LOW: Light = { dir: onSky(SUN.az - 0.35, 0.5, 1), sun: [0.72, 0.42, 0.2], shade: [0.5, 0.41, 0.46] };
const CONCRETE = [0xa3968c, 0x8f847e, 0xb0a08f, 0x857a78], BRICK = [0xa8604a, 0x94523f, 0xb0705a], VOID = 0x231c22, CHAR = 0x332b2d;
const RUST = [0x9a5432, 0x84452b, 0xa8683c], STEEL = 0x5a5254, ASH = 0x7d6757, SOOT = 0x5d4e49, ORANGE = 0xff8a1f;
/** Prédios tombados sobre a pista e viaduto partido: metro da pista e lado. */
const LEANING: [number, number][] = [[425, -1], [2160, 1]], BRIDGES = [1868, 2695];

export class Ruins extends World {
  protected override readonly asphalt: [number, number] = [0x57514f, 0x5f5856];
  protected override readonly paint: [number, number, number] = [0xa8483a, 0xc9b8a6, 0xb5a698];
  protected override readonly block = 130;
  override readonly hiss = 0.02;
  private readonly fires = new Fires();
  private readonly embers: Drift;

  constructor(scene: Scene, track: Track) {
    super(scene, track, HORIZON, LOW);
    scene.fog = new Fog(HORIZON, 30, FOG_END);
    this.buildSky();
    const rnd = rng(11);
    this.buildHills((a, b, c) => mix(ASH, SOOT, Math.min(1, (Math.abs(a[1] - b[1]) + Math.abs(a[1] - c[1])) / 6) * 0.7 + rnd() * 0.3));
    this.buildRoad();
    this.buildHoles();
    this.buildGates();
    this.buildLandmarks();
    this.buildScenery();
    this.buildStart();
    this.fires.build(scene, HORIZON, FOG_END, (m) => this.span(m, 0, 0));
    this.embers = new Drift(scene, { n: 170, vel: [-2.6, 1.1, 0.6], fall: 0.9, wobble: 1.3, size: [0.03, 0.05], color: 0xffa04a });
  }

  protected sides(idx: number, band: number): [number, number] {
    const c = mix(ASH, SOOT, ((idx * 7) % 10) / 14);
    return [c, band ? c : mix(c, 0x000000, 0.07)];
  }

  override update(_dist: number, time: number): void {
    this.hideFar(FOG_END);
    this.fires.update(time);
    this.embers.update(time, this.sky.position);
  }

  private buildSky(): void {
    const g = this.skyDome([[-0.2, HORIZON], [0.03, HORIZON], [0.11, 0xf08a4a], [0.22, 0xd2604a], [0.38, 0x8e4458], [0.65, 0x51345c], [1.57, 0x2c2648]]);
    const rnd = rng(5), inside: P = [0, 0, 0];
    // Nuvens compridas, acesas por baixo
    for (let i = 0; i < 22; i++) {
      const az = (i / 22) * 6.283 + rnd() * 0.25, e = 0.14 + rnd() * 0.36, w = 0.16 + rnd() * 0.2, near = Math.abs(Math.atan2(Math.sin(az - SUN.az), Math.cos(az - SUN.az))) / Math.PI;
      const low = mix(0xffb264, 0xc05c58, Math.min(1, near * 1.3 + e * 0.5)), high = mix(0xa84f58, 0x5c3a5a, Math.min(1, near + e));
      this.puff(g, az, e + 0.01, w * 0.7, 0.018 + rnd() * 0.012, 606, low, high, 0.6);
      this.puff(g, az + 0.05, e, w, 0.012 + rnd() * 0.01, 604, low, high, 0.6);
    }
    // Colunas de fumaça ao longe, levadas pelo vento
    for (const [az, tall] of [[2.5, 0.3], [3.75, 0.36], [4.6, 0.3], [5.7, 0.38], [0.5, 0.32], [1.5, 0.36]]) for (let k = 0; k < 9; k++) {
      const u = k / 8;
      this.puff(g, az + u * u * 0.22 + Math.sin(k * 2.1) * 0.008, 0.03 + tall * u, 0.016 + u * 0.055, 0.03 + u * 0.022, 602 - k * 0.3, mix(0x6a3a38, 0x84505a, u), mix(0x66383a, 0x804c5a, u));
    }
    // Cidade destruída no horizonte: telhados quebrados, a fileira de trás mais apagada
    for (const [r, tall, c] of [[598, 0.13, 0xb8664c], [592, 0.085, 0x8e4a42]]) for (let az = 0; az < 6.283;) {
      const w = 0.025 + rnd() * 0.05, h = tall * (0.3 + rnd() * 0.75), slant = h * (0.55 + rnd() * 0.5), cut = 0.3 + rnd() * 0.4, foot = mix(c, HORIZON, 0.75);
      const p = (a: number, e: number) => onSky(a, e, r);
      g.fade(p(az, -0.05), p(az + w * cut, -0.05), p(az + w * cut, slant), p(az, h), [foot, foot, c, c], inside);
      g.fade(p(az + w * cut, -0.05), p(az + w, -0.05), p(az + w, h * 0.6), p(az + w * cut, slant * 0.8), [foot, foot, c, c], inside);
      az += w + (rnd() < 0.3 ? rnd() * 0.05 : 0);
    }
    this.addSky(g);
    const [c, x] = canvas(256, 256), r = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, '#fff2c0'); r.addColorStop(0.2, '#ffe08a'); r.addColorStop(0.225, '#8a4a1c'); r.addColorStop(0.5, '#3c1a0a'); r.addColorStop(1, '#000000');
    x.fillStyle = r; x.fillRect(0, 0, 256, 256);
    const sun = new Mesh(new PlaneGeometry(330, 330), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, blending: AdditiveBlending, fog: false, depthWrite: false }));
    sun.position.set(...onSky(SUN.az, SUN.el, 480));
    sun.lookAt(0, 0, 0);
    sun.renderOrder = 12;
    this.sky.add(sun);
  }

  /** Fogo em um ponto da peça que está sendo montada. */
  private burn(g: Geo, x: number, y: number, z: number, size: number): void { this.fires.add(g.spot([x, y, z]), size); }

  /** Rachaduras finas no asfalto. Nada escuro e largo, para não parecer buraco. */
  protected override edge(g: Geo, i: number, s: number, ds: number): void {
    const rnd = rng(i * 31 + 7), flat: P = [0, -900, 0], q = (x: number, w: number, z: number, X: number, W: number, Z: number, c: number) =>
      g.quad(this.point(s + z, x - w, 0.025), this.point(s + z, x + w, 0.025), this.point(s + Z, X + W, 0.025), this.point(s + Z, X - W, 0.025), c, flat);
    if (rnd() < 0.5) {
      let x = -6 + rnd() * 12;
      for (let k = 0; k < 3; k++) { const X = x + (rnd() - 0.5) * 2.4; q(x, k ? 0.07 : 0.02, (k * ds) / 3, X, k < 2 ? 0.07 : 0.02, ((k + 1) * ds) / 3, 0x2e2a2b); x = X; }
    }
  }

  /** Buracos: borda quebrada mais alta, parede que escurece e fundo preto. */
  private buildHoles(): void {
    const g = new Geo(this.tone), rnd = rng(23), n = 13, up: P = [0, 1, 0], flat: P = [0, -900, 0];
    for (const o of this.track.def.holes ?? []) {
      const rough = Array.from({ length: n }, () => 0.88 + rnd() * 0.24);
      const at = (i: number, k: number, h: number, shift = 0): P => { const a = ((i % n) / n) * 6.2832, r = o.r * k * rough[i % n]; return this.point(o.s + Math.sin(a) * r * 1.25 + shift, o.x + Math.cos(a) * r, h); };
      const ring = (k: number, h: number, K: number, H: number, c: number, C: number, s = 0, S = 0) => {
        for (let i = 0; i < n; i++) g.softQuad([at(i, k, h, s), at(i + 1, k, h, s), at(i + 1, K, H, S), at(i, K, H, S)], [up, up, up, up], [c, c, C, C], flat, false);
      };
      ring(1.32, 0.03, 1.1, 0.13, 0x57504e, 0x8d7f76);
      ring(1.1, 0.13, 0.98, 0.1, 0x8d7f76, 0x6b4c3c);
      // A parede do fundo aparece mais: o preto fica puxado para perto de quem chega
      ring(0.98, 0.1, 0.66, 0.08, 0x5a3f34, 0x1c1618, 0, -o.r * 0.12);
      for (let i = 0; i < n; i++) g.soft([at(i, 0.66, 0.08, -o.r * 0.12), at(i + 1, 0.66, 0.08, -o.r * 0.12), this.point(o.s, o.x, 0.08)], [up, up, up], [0x1c1618, 0x1c1618, 0x0d0a0c], flat, false);
      for (let i = 0; i < 7; i++) {
        const a = rnd() * 6.28, d = o.r * (1.25 + rnd() * 0.5), w = 0.18 + rnd() * 0.3, [x, y, z] = this.point(o.s + Math.sin(a) * d * 1.2, o.x + Math.cos(a) * d);
        g.place(x, y, z, Math.cos(a), Math.sin(a)).box(0, -0.05, 0, w, 0.12 + w * 0.4, w * 1.3, 0x6e6562, { tw: w * 0.6, tx: 0.05 });
      }
      for (let i = 0; i < 5; i++) {
        const a = i * 1.257 + rnd(), p = (k: number, w: number): P => this.point(o.s + (Math.sin(a) * k + Math.cos(a) * w) * o.r * 1.2, o.x + (Math.cos(a) * k - Math.sin(a) * w) * o.r, 0.04), far = 1.8 + rnd() * 0.6;
        g.tri(p(1.2, 0.07), p(1.2, -0.07), p(far, 0.02), 0x2a2627, flat, false);
      }
    }
    this.add(g, this.thin, 1);
  }

  /** Paredes e pedras sobre a pista, com placas antes de cada uma. */
  private buildGates(): void {
    const t = this.track, rnd = rng(57);
    for (const gate of t.gates) {
      const g = new Geo(this.tone);
      for (const b of t.blocks) if (b.from === gate.from) (b.kind === 'wall' ? this.wall : this.pile).call(this, g, b, rnd);
      for (const back of [90, 48]) for (const q of [-1, 1]) this.arrowSign(g, gate, gate.from - back, q);
      this.span(this.add(g, this.thin, 2), gate.from, gate.to);
    }
    this.gantry(300, -13.6, 13.6, 8.2, 'DESTROÇOS NA PISTA', '#33241f', '#ffb347', 13);
    this.gantry(1690, -13.6, 13.6, 8.2, '▶  PASSE PELO MEIO  ◀', '#33241f', '#ffb347', 13);
  }

  /** Peças daqui em diante: x para a direita da pista, z para a frente. */
  private face(g: Geo, s: number, off = 0): void {
    const p = this.point(s, off);
    this.track.at(s, sample);
    g.place(p[0], p[1], p[2], sample.tx, sample.tz);
  }

  /** Seta de duas peças, virada para quem chega. `d` é o lado para onde aponta. */
  private chevron(g: Geo, x: number, y: number, z: number, d: number, k: number, color: number): void {
    const o = x - d * 0.25 * k;
    g.box(o, y, z, 0.38 * k, 0.6 * k, 0.06, color, { tx: 0.45 * k * d, lit: false }).box(o + 0.45 * k * d, y + 0.6 * k, z, 0.38 * k, 0.6 * k, 0.06, color, { tx: -0.45 * k * d, lit: false });
  }

  private arrowSign(g: Geo, { lanes }: Gate, s: number, q: number): void {
    this.face(g, s, q * 12.4);
    g.box(-0.7, -0.2, 0, 0.15, 1.3, 0.15, STEEL).box(0.7, -0.2, 0, 0.15, 1.3, 0.15, STEEL);
    g.box(0, 1, 0, 3, 1.8, 0.14, 0x2a2220, { lit: false }).box(0, 1.1, -0.06, 2.8, 1.6, 0.1, ORANGE, { lit: false });
    // Um lado livre: setas para ele. Obstáculo no meio: para fora. Passagem no meio: para dentro.
    const one = lanes.length === 1 ? Math.sign(Math.round(lanes[0][0] + lanes[0][1])) : 0;
    for (const x of [-0.65, 0.65]) this.chevron(g, x, 1.3, -0.16, one || Math.sign(x) * (lanes.length > 1 ? 1 : -1), 1, 0x1c1618);
  }

  /** Parede de prédio que ficou de pé atravessada na pista. */
  private wall(g: Geo, { from, to, l, r }: Block, rnd: () => number): void {
    this.face(g, from);
    const a = Math.max(l, -16.5), b = Math.min(r, 16.5), deep = to - from, n = Math.round((b - a) / 1.5), w = (b - a) / n, open = [l > -EDGE, r < EDGE], c = CONCRETE[Math.floor(rnd() * 4)], brick = BRICK[Math.floor(rnd() * 3)];
    const mid = (a + b) / 2, both = open[0] && open[1];
    for (let i = 0; i < n; i++) {
      const x = a + (i + 0.5) * w, edge = Math.min(open[0] ? i : 9, open[1] ? n - 1 - i : 9), h = (both ? 2.1 : 2.6) + Math.min(edge, 5) * 0.45 + rnd() * 1.1, skew = (rnd() - 0.5) * 0.4;
      g.box(x, -0.5, deep / 2, w + 0.02, 2.2, deep, mix(c, 0x3a2c2a, 0.12));
      // Vãos de janela na parte alta, longe da ponta livre
      if (edge > 3 && i % 3 === 1) g.box(x, 1.7, deep / 2, w, 0.25, deep * 1.15, mix(c, 0xffffff, 0.12)).box(x, 3.5, deep / 2, w, h - 2.8, deep, c, { tw: w * 0.8, tx: skew });
      else g.box(x, 1.7, deep / 2, w + 0.02, h - 1.2, deep, i % 4 === 2 ? brick : c, { tw: w * (0.55 + rnd() * 0.4), td: deep * 0.8, tx: skew, top: mix(c, 0xffffff, 0.15) });
      if (rnd() < 0.5) g.box(x + skew, h + 0.2, deep / 2, 0.07, 0.9 + rnd(), 0.07, RUST[1], { tx: rnd() - 0.5, tz: (rnd() - 0.5) * 0.6 });
    }
    // Setas pintadas à mão e a ponta listrada, que brilham mesmo contra o sol
    for (const side of [-1, 1]) if (open[side > 0 ? 1 : 0]) {
      const end = side > 0 ? b : a;
      for (let k = 0; k < 5; k++) g.box(end - side * 0.22, k * 0.5, -0.08, 0.44, 0.5, 0.12, k % 2 ? 0xfff2dc : ORANGE, { lit: false });
      for (let x = 1.35; x < (both ? 2 : 7); x += 1.5) this.chevron(g, end - side * x, 0.5, -0.09, side, 1, 0xffd23f);
    }
    for (let i = 0; i < n; i++) {
      const x = a + 0.7 + rnd() * (b - a - 1.4), k = 0.35 + rnd() * 0.45;
      g.blob(x, -0.15, -0.35 - rnd() * 0.5, k * 1.5, k, k * 1.2, mix(c, brick, rnd()), { n: 6, rings: 3, lump: 0.1, crisp: 0.5 });
    }
    if (!both) this.burn(g, open[1] ? -10.5 : 10.5, 0, -1.6, 0.9);
    else this.burn(g, mid, 0.1, deep + 0.7, 0.55);
  }

  /** Pedras e lajes amontoadas. */
  private pile(g: Geo, { from, to, l, r }: Block, rnd: () => number): void {
    const a = Math.max(l, -14.6), b = Math.min(r, 14.6), len = to - from, tint = () => mix(CONCRETE[Math.floor(rnd() * 4)], BRICK[Math.floor(rnd() * 3)], rnd() < 0.3 ? 0.5 : 0.08);
    const tall = (x: number) => 1 + Math.min(l > -EDGE ? x - a : 9, r < EDGE ? b - x : 9) * 0.24;
    for (let z = 1; z < len; z += 1.9) for (let x = a; x < b - 0.7;) {
      const w = Math.min(1.5 + rnd() * 1.4, b - x), h = tall(x + w / 2) * (0.8 + rnd() * 0.5);
      this.face(g, from + z + rnd() * 0.5, x + w / 2);
      g.blob(0, -h * 0.35, 0, w * 1.08, h * 1.38, w * 1.15, tint(), { n: 7, lump: 0.08, crisp: 0.45 });
      x += w * 0.84;
    }
    // Lajes tombadas por cima
    for (let i = 0, n = Math.round((b - a) / 3); i < n; i++) {
      const x = a + 1.7 + rnd() * Math.max(0.1, b - a - 3.4), h = tall(x);
      this.face(g, from + 1.5 + rnd() * (len - 3), x);
      g.box(0, h * 0.5, 0, 2.2, 0.35, 1.6, tint(), { tx: 0.1 }).box(-0.5, h * 0.5 + 0.35, 0.2, 1.3, 0.9 + rnd(), 0.35, tint(), { tx: 0.5, tz: 0.5 });
      for (let k = 0; k < 3; k++) g.box(k * 0.4 - 0.4, h * 0.6, -0.4, 0.06, 1.1 + rnd(), 0.06, RUST[1], { tx: rnd() - 0.4, tz: -rnd() * 0.7 });
    }
    this.face(g, from);
    // Cavaletes listrados na frente
    for (let x = a + 1.4; x < b - 1; x += 3.4) {
      for (let k = 0; k < 4; k++) g.box(x - 1.05 + k * 0.7, 0.75, -0.3, 0.7, 0.34, 0.1, k % 2 ? 0xfff2dc : ORANGE, { lit: false });
      for (const q of [-1, 1]) g.box(x + q, -0.1, -0.2, 0.12, 1.3, 0.12, STEEL);
    }
    if (l <= -EDGE || r >= EDGE) this.burn(g, l <= -EDGE ? -11 : 11, 1.6, len / 2, 1.1);
  }

  /** Prédio partido: módulos de alturas diferentes, janelas vazias e lajes à mostra no alto. */
  private tower(g: Geo, rnd: () => number, w: number, floors: number, tz = 0): void {
    const bays = g.far ? 3 : 4, F = 3.4, W = w / bays, d = 9, c = rnd() < 0.35 ? BRICK[Math.floor(rnd() * 3)] : CONCRETE[Math.floor(rnd() * 4)], trim = mix(c, 0xffffff, 0.14), peak = rnd() * (bays - 1), all = floors * F, lean = (y: number) => (tz * y) / all;
    /** Janela: só a face que aparece, um palmo à frente da parede. */
    const pane = (x: number, y: number, z: number, wide: number) => { const q = lean(1.6); g.quad(g.spot([x - wide / 2, y, z]), g.spot([x + wide / 2, y, z]), g.spot([x + wide / 2, y + 1.6, z + q]), g.spot([x - wide / 2, y + 1.6, z + q]), VOID, g.spot([x, y + 0.8, z - 9])); };
    const side = (q: number, y: number) => { const x = (q * w) / 2 + q * 0.06, z = lean(y), Z = lean(y + 1.6); g.quad(g.spot([x, y, z - d * 0.3]), g.spot([x, y, z + d * 0.3]), g.spot([x, y + 1.6, Z + d * 0.3]), g.spot([x, y + 1.6, Z - d * 0.3]), VOID, g.spot([0, y + 0.8, z])); };
    for (let b = 0; b < bays; b++) {
      const x = (b + 0.5) * W - w / 2, top = Math.max(1, Math.round(floors * (1 - (Math.abs(b - peak) / bays) * (0.5 + rnd() * 0.5)))), h = top * F;
      g.box(x, -3, 0, W, h + 3, d, c, { tz: lean(h), top: SOOT });
      for (let f = 0; f < top; f++) {
        const y = f * F, z = d / 2 + lean(y);
        if (rnd() < 0.09) g.box(x, y + 0.3, z - 0.3, W * 0.98, F * 1.05, 0.42, CHAR, { tz: lean(F) }); // rombo queimado
        else if (g.far) pane(x, y + 1, z + lean(1) + 0.06, W * 0.7);
        else for (const q of [-0.24, 0.24]) pane(x + q * W, y + 1, z + lean(1) + 0.06, W * 0.3);
        if (!g.far && f) g.box(x, y, z, W, 0.22, 0.2, trim);
        for (const q of [-1, 1]) if (b === (q < 0 ? 0 : bays - 1)) side(q, y + 1);
      }
      // Andar de cima sem paredes: laje, pilares e vergalhões
      const z = lean(h), e = 0.5 + rnd() * 0.4;
      for (const q of [-1, 1]) g.box(x + q * W * 0.42, h, z - d * 0.3, 0.35, 1 + rnd() * 2.4, 0.35, trim).box(x + q * W * 0.4, h, z + d * 0.42, 0.35, 0.5 + rnd() * 2, 0.35, trim);
      g.box(x, h, z - d * 0.32, W * e, 1.2 + rnd() * 1.8, 0.4, c, { tw: W * e * 0.4, tx: rnd() - 0.5 });
      if (!g.far) for (let k = 0; k < 3; k++) g.box(x - W * 0.3 + k * W * 0.3, h, z + d * 0.45, 0.07, 1.2 + rnd() * 1.4, 0.07, RUST[0], { tx: rnd() - 0.5, tz: rnd() * 0.6 });
    }
  }

  private buildLandmarks(): void {
    const rnd = rng(77);
    for (const [s, side] of LEANING) {
      this.put(s, side * 34, (g) => {
        g.far = false;
        this.tower(g, rnd, 15, 17, 46);
        for (let i = 0; i < 9; i++) g.blob(-10 + i * 2.5, -1, 5.5 + rnd() * 2, 3 + rnd() * 2.5, 2 + rnd() * 2.6, 3, CONCRETE[i % 4], { n: 7, lump: 0.1, crisp: 0.5 });
        this.burn(g, -5, 0.6, 9, 1.4); this.burn(g, 3, 24.5, 24, 1.3);
      }, 20);
    }
    // Viaduto partido: as duas metades param antes do meio da pista
    for (const s of BRIDGES) {
      const g = new Geo(this.tone);
      this.face(g, s);
      const base = g.origin[1];
      for (const q of [-1, 1]) {
        const end = q > 0 ? 3.4 : 1.6, dip = q > 0 ? 1.5 : 0.4;
        g.box(q * (end + 29), 8.6, 0, 58, 1.3, 10, CONCRETE[1], { top: 0x5a5452 });
        g.box(q * (end - 0.6), 8.6 - dip * 0.3, 0, 3.4, 1.1, 9, CONCRETE[3], { tw: 2.2 });
        for (const z of [-4.8, 4.8]) for (let x = 3; x < 56; x += 5.4) g.box(q * (end + x), 9.9, z, x % 3 < 1.6 ? 4.6 : 3, 0.9, 0.3, CONCRETE[2]);
        for (let k = 0; k < 9; k++) g.box(q * (end - 1.6), 8.7 + (k % 2) * 0.6, -4 + k, 0.08, 0.08 + rnd() * 0.3, 0.08, RUST[0], { tx: -q * (0.8 + rnd()), tw: 0.05 });
        for (const x of [16.6, 38]) {
          const p = g.spot([q * x, 0, 0]), low = Math.min(-0.5, this.terrain.at(p[0], p[2]) - base - 1);
          for (const z of [-3, 3]) g.cone(q * x, low, z, 1.6, 8.7 - low, 1.6, CONCRETE[0], { n: 10, foot: SOOT });
          g.box(q * x, 7.7, 0, 2, 0.95, 9, CONCRETE[2]);
        }
        // Pedaço de pista que caiu ao lado
        g.box(q * 19.5, -1.2, -9, 6, 1, 7, CONCRETE[1], { tx: q * 0.8, tz: 1.4, top: 0x5a5452 });
      }
      // Carro parado na beirada
      this.wreck(g, rnd, 8.5, 9.9, -1);
      this.burn(g, 8.5, 10.6, -1, 0.7);
      this.span(this.add(g, this.thin, 3), s - 20, s + 20);
    }
  }

  /** Carro queimado, sem rodas. */
  private wreck(g: Geo, rnd: () => number, x = 0, y = 0, z = 0): void {
    const c = mix(RUST[Math.floor(rnd() * 3)], CHAR, rnd() * 0.6), q = { sq: 5, n: 12 };
    g.cone(x, y - 0.1, z, 4.3, 0.75, 1.9, c, { tw: 4.1, td: 1.75, foot: CHAR, ...q }).cone(x - 0.2, y + 0.65, z, 2.5, 0.65, 1.6, VOID, { tw: 1.7, td: 1.35, top: c, ...q });
    for (const k of [-1.35, 1.35]) g.box(x + k, y, z, 0.7, 0.45, 1.96, VOID);
    g.box(x + 1.5, y + 0.62, z + 0.2, 1.2, 0.08, 1.5, mix(c, 0xffffff, 0.1), { tx: -0.1 });
  }

  private buildScenery(): void {
    const t = this.track, rnd = rng(42), L = t.length, put = this.put.bind(this), pick = (l: number[]) => l[Math.floor(rnd() * l.length)];
    const rubble = (g: Geo) => {
      const n = g.far ? 3 : 6, w = 1.6 + rnd() * 1.2;
      for (let i = 0; i < n; i++) g.blob((rnd() - 0.5) * w * 2.4, -0.5, (rnd() - 0.5) * w * 1.2, w * (0.7 + rnd() * 0.7), w * (0.6 + rnd() * 0.6), w, mix(pick(CONCRETE), pick(BRICK), rnd() < 0.35 ? 0.7 : 0), { n: 7, lump: 0.1, crisp: 0.5 });
      g.box(0.5, 0.2, 0.3, 2.6, 0.3, 1.5, pick(CONCRETE), { tx: 0.5, tz: 0.5 });
      if (!g.far) for (let i = 0; i < 4; i++) g.box(-1 + i * 0.6, 0.3, 0, 0.07, 1.4 + rnd(), 0.07, RUST[1], { tx: rnd() - 0.5, tz: rnd() - 0.5 });
    };
    /** Fachada que sobrou de uma casa: a luz passa pelas janelas. */
    const facade = (g: Geo) => {
      const n = 3 + Math.floor(rnd() * 2), W = 2.6, c = rnd() < 0.55 ? pick(BRICK) : pick(CONCRETE), floors = rnd() < 0.5 ? 2 : 1;
      for (let i = 0; i <= n; i++) {
        const x = (i - n / 2) * W, h = 3.2 * floors * (0.45 + rnd() * 0.65);
        g.box(x, -2, 0, 1.15, h + 2, 0.6, c, { tw: 0.8, tx: (rnd() - 0.5) * 0.3 });
        if (i < n) { g.box(x + W / 2, -2, 0, W, 3, 0.6, c); if (rnd() < 0.6 && h > 2.6) g.box(x + W / 2, 2.5, 0, W, 0.6 + rnd() * 0.6, 0.6, c, { tw: W * 0.7 }); }
      }
      g.blob(1, -0.6, 1, 3.4, 1.4, 1.8, c, { n: 7, lump: 0.1, crisp: 0.5 });
    };
    const car = (g: Geo) => { this.wreck(g, rnd); if (rnd() < 0.45) this.burn(g, 0.9, 0.7, 0, 0.7); };
    const bus = (g: Geo) => {
      const c = pick([0xb0803a, 0x7a8a8a, 0xa05238]);
      // Tombado de lado: o teto olha para a pista
      g.cone(0, -0.2, 0, 10, 2.6, 2.9, c, { sq: 8, n: 16, foot: CHAR, top: mix(c, CHAR, 0.35) });
      for (let k = 0; k < 6; k++) g.box(-3.9 + k * 1.55, 2.38, 0.3, 1.15, 0.08, 1.2, VOID);
      for (const x of [-3, 3]) g.wheel(x, 1.2, -1.5, 0.55, 0.4, VOID, STEEL, 0, 10);
      this.burn(g, -4.2, 2, 0, 0.9);
    };
    const tree = (g: Geo) => {
      const h = 4 + rnd() * 3.5;
      g.cone(0, -0.5, 0, 0.7, h * 0.6 + 0.5, 0.7, CHAR, { tw: 0.4, td: 0.4, tx: 0.3, n: 6 }).cone(0.3, h * 0.6, 0, 0.4, h * 0.45, 0.4, CHAR, { tw: 0.08, td: 0.08, tx: -0.7, n: 5 });
      for (let i = 0; i < (g.far ? 2 : 4); i++) { const a = i * 1.9 + rnd(), y = h * (0.35 + i * 0.1); g.cone(0.2, y, 0, 0.24, 1.2 + rnd(), 0.24, CHAR, { tw: 0.04, td: 0.04, tx: Math.cos(a) * 1.8, tz: Math.sin(a) * 1.8, n: 4 }); }
    };
    const lamp = (g: Geo) => {
      const k = (rnd() - 0.5) * 4, h = 6.5;
      g.cone(0, -0.3, 0, 0.26, h, 0.26, STEEL, { tw: 0.16, td: 0.16, tx: k, tz: 1.2 + rnd() * 1.6, n: 6 }).box(k, h - 0.5, 2.3, 0.3, 0.16, 1.8, STEEL, { tz: -0.4 });
    };
    const pole = (g: Geo) => {
      const k = (rnd() - 0.5) * 3, h = 8.5;
      g.cone(0, -0.5, 0, 0.42, h, 0.42, 0x5a4238, { tw: 0.3, td: 0.3, tx: k, n: 6 }).box(k * 0.92, h - 1.6, 0, 3, 0.2, 0.2, 0x5a4238, { tz: 0.3 });
      // Fio arrebentado
      g.box(k * 0.92 + 1.3, 0.2, 0.5, 0.06, h - 1.8, 0.06, VOID, { tx: -0.2, tz: -0.4 });
    };
    const drum = (g: Geo) => { g.cone(0, -0.1, 0, 0.85, 1.15, 0.85, RUST[0], { n: 10, top: VOID }).cone(1.1, -0.1, 0.3, 0.85, 1.1, 0.85, RUST[1], { n: 10 }); this.burn(g, 0, 1, 0, 0.42); };
    const crater = (g: Geo) => {
      const o = g.origin, n = 12, r = 3 + rnd() * 1.5, p = (i: number, k: number, y: number): P => { const a = ((i % n) / n) * 6.2832, m = r * k * (0.92 + 0.16 * ((i % n * 0.618) % 1)); return [o[0] + Math.cos(a) * m, o[1] + y, o[2] + Math.sin(a) * m]; }, flat: P = [o[0], o[1] - 99, o[2]];
      for (let i = 0; i < n; i++) { g.quad(p(i, 1.5, -0.3), p(i + 1, 1.5, -0.3), p(i + 1, 1, 0.75), p(i, 1, 0.75), SOOT, flat); g.quad(p(i, 1, 0.75), p(i + 1, 1, 0.75), p(i + 1, 0.5, 0.25), p(i, 0.5, 0.25), CHAR, flat); g.tri(p(i, 0.5, 0.25), p(i + 1, 0.5, 0.25), [o[0], o[1] + 0.25, o[2]], VOID, flat); }
      if (rnd() < 0.5) this.burn(g, 0, 0.3, 0, 0.9);
    };
    const blaze = (g: Geo) => { rubble(g); this.burn(g, 0, 0.9, 0.4, 1.1 + rnd() * 0.5); };
    const board = (g: Geo) => {
      for (const x of [-2.6, 2.6]) g.box(x, -1, 0, 0.3, 6, 0.3, STEEL, { tx: 0.5 });
      const c = pick([0xb8583c, 0x5a7a80, 0xb89a50]);
      g.box(-1.4, 4.4, 0.1, 4, 3, 0.2, c, { tx: 0.3 }).box(2.1, 4.4, 0.1, 2.4, 1.5, 0.2, mix(c, CHAR, 0.4), { tw: 0.9, tx: -0.5 }).box(-1.6, 5.2, 0.24, 2.6, 0.5, 0.06, 0xe6d6bc);
    };
    const busy = (s: number, side: number) => LEANING.some(([a, q]) => q === side && Math.abs(s - a) < 17) || BRIDGES.some((b) => Math.abs(s - b) < 13);
    for (const side of [-1, 1]) {
      const pit = (s: number) => side === t.pitSide && s > PIT.start - 34 && s < PIT.end + 26;
      // Beira da pista: destroços baixos
      for (let s = 3; s < L - 4; s += 9.5) {
        const r = rnd(), at = s + rnd() * 5;
        if (pit(s) || busy(at, side)) continue;
        const near = side * (16.6 + rnd() * 2.4);
        if (r < 0.26) put(at, near, rubble, 15.5);
        else if (r < 0.4) put(at, side * (17 + rnd() * 2), car, 16);
        else if (r < 0.52) put(at, near, tree, 15);
        else if (r < 0.64) put(at, side * 15.4, lamp, 14);
        else if (r < 0.71) put(at, side * 15.6, drum, 14);
        else if (r < 0.77) put(at, side * 17.5, pole, 15);
        else if (r < 0.82) put(at, side * 19.5, crater, 18);
        else if (r < 0.86) put(at, side * 18.4, blaze, 16);
      }
      // Quarteirão da frente e o de trás
      for (let s = 8; s < L - 8; s += 17) {
        const r = rnd(), at = s + rnd() * 3;
        if (!pit(s) && !busy(at, side)) {
          if (r < 0.42) put(at, side * 28, (g) => { this.tower(g, rnd, 12 + rnd() * 3, 3 + Math.floor(rnd() * 5)); if (rnd() < 0.3) this.burn(g, (rnd() - 0.5) * 6, 4.1, 4.2, 1); }, 23);
          else if (r < 0.74) put(at, side * 24, facade, 20);
          else if (r < 0.8) put(at, side * 23, bus, 20);
          else if (r < 0.86) put(at, side * 22, board, 19);
        }
        if (rnd() < 0.62 && !busy(at, side)) put(at, side * (47 + rnd() * 16), (g) => { this.tower(g, rnd, 14 + rnd() * 5, 6 + Math.floor(rnd() * 11)); if (rnd() < 0.16) this.burn(g, 0, 14, 4, 1.7); }, 38);
      }
    }
    this.cornerSigns();
    this.pitBoxes([0x9a8a78, 0x7a706c]);
    this.flush();
  }
}

const sample = newSample();
