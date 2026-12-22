// Cenário: campos verdes debaixo de chuva, com a pista em 8 e uma ponte em arco no cruzamento.
import { DoubleSide, Fog, Mesh, MeshBasicMaterial, Scene } from 'three';
import { onSky } from './city.ts';
import { Geo, mix } from './geo.ts';
import { newSample, PIT, Track } from './track.ts';
import { RainFall } from './weather.ts';
import { rng, World, type P } from './world.ts';

const HORIZON = 0x9fb0ba, FOG_END = 480;
const OVERCAST: P = [0.8, 0.87, 0.94];
const STEEL = 0xe8412f, CONCRETE = 0xb9bfc6, LAMP = 0xfff0b8;

export class Rain extends World {
  protected override readonly asphalt: [number, number] = [0x474d5a, 0x515866];
  protected override readonly block = 200;
  override readonly hiss = 0.05;
  private readonly rain: RainFall;

  constructor(scene: Scene, track: Track) {
    super(scene, track, HORIZON, OVERCAST);
    scene.fog = new Fog(HORIZON, 90, FOG_END);
    this.buildSky();
    const rnd = rng(11);
    this.buildHills((a, b, c) => mix(mix(0x5a9a50, 0x3a6f4c, Math.min(1, Math.max(0, ((a[1] + b[1] + c[1]) / 3 - 14) / 34))), 0x2f5240, rnd() * 0.16));
    this.buildRoad();
    this.buildBridge();
    this.buildScenery();
    this.buildStart();
    this.rain = new RainFall(scene, 1100, 0xdde8f0);
  }

  protected sides(idx: number, band: number): [number, number] {
    if (this.track.onBridge(idx * this.track.ds)) return [CONCRETE, band ? 0xa9b0b8 : CONCRETE];
    return band ? [0x5c9c52, 0x62a257] : [0x548f4c, 0x5a974f];
  }

  override update(_dist: number, time: number): void {
    this.hideFar(FOG_END);
    this.rain.update(time, this.sky.position);
  }

  private buildSky(): void {
    const g = this.skyDome([[-0.2, HORIZON], [0.05, HORIZON], [0.2, 0x8b9ba8], [0.5, 0x72818f], [1.57, 0x5d6b7a]]);
    const rnd = rng(8), inside: P = [0, 0, 0];
    // Nuvens baixas e pesadas
    for (let i = 0; i < 26; i++) {
      const az = (i / 26) * 6.283 + rnd() * 0.2, e = 0.14 + rnd() * 0.5, w = 0.18 + rnd() * 0.16, h = 0.03 + rnd() * 0.035, c = mix(0x66747f, 0xa9b6c0, rnd());
      const at = (k: number): P => { const a = (k / 9) * 6.283; return onSky(az + (Math.cos(a) * w) / Math.cos(e), e + Math.sin(a) * h * (Math.sin(a) < 0 ? 0.5 : 1), 585); };
      for (let k = 1; k < 8; k++) g.tri(at(0), at(k), at(k + 1), c, inside, false);
    }
    this.addSky(g);
  }

  /** Na ponte: muretas, laje e a parte de baixo. */
  protected override edge(g: Geo, i: number, s: number, ds: number): void {
    const t = this.track;
    if (!t.onBridge(s)) return;
    const e = s + ds, far = this.point(s, 0, -1);
    for (const q of [-1, 1]) {
      const c = i & 1 ? 0xffffff : STEEL, p = (x: number, y: number, z = s) => this.point(z, q * x, y);
      g.quad(p(13.9, 0), p(13.9, 0, e), p(13.9, 1, e), p(13.9, 1), c, p(30, 0));
      g.quad(p(13.9, 1), p(13.9, 1, e), p(14.5, 1, e), p(14.5, 1), c, p(14, -90));
      g.quad(p(14.5, 1), p(14.5, 1, e), p(14.5, -1.6, e), p(14.5, -1.6), CONCRETE, far);
    }
    g.quad(this.point(s, -14.5, -1.6), this.point(e, -14.5, -1.6), this.point(e, 14.5, -1.6), this.point(s, 14.5, -1.6), 0x7d848c, this.point(s, 0, 50));
  }

  private buildBridge(): void {
    const t = this.track, [a, b] = t.def.bridge!, mid = (a + b) / 2, g = new Geo(this.tone), q = newSample();
    const at = (s: number, off: number, up: number) => { const p = this.point(s, off, up); t.at(s, q); g.place(p[0], p[1], p[2], q.tx, q.tz); };
    // Pilares, encontros nas duas pontas e luzes embaixo
    for (const s of [mid - 27, mid + 27]) {
      for (const off of [-9.5, 0, 9.5]) { at(s, off, -20); g.box(0, 0, 0, 2.2, 18.5, 2.2, CONCRETE); }
      at(s, 0, -2.9); g.box(0, 0, 0, 26, 1.4, 2.8, mix(CONCRETE, 0, 0.1));
    }
    for (const [s, d] of [[a, -1], [b, 1]]) { at(s + d * 4, 0, -24); g.box(0, 0, 0, 31, 23.6, 9, 0x9aa1a8, { tw: 29.2 }); }
    // Arcos dos dois lados, com tirantes
    const N = 16, R = (b - a) / 2 - 4, h = (u: number) => 13 * (1 - u * u);
    for (const side of [-1, 1]) for (let i = 0; i < N; i++) {
      const u = -1 + (2 * i) / N, v = -1 + (2 * (i + 1)) / N, s = mid + u * R, e = mid + v * R;
      const p = (z: number, w: number, o: number, up: number) => this.point(z, side * (14.9 + o), h(w) + up), core = p((s + e) / 2, (u + v) / 2, 0.4, 0.5);
      for (const [o, y, O, Y] of [[0, 0, 0, 1.1], [0, 1.1, 0.8, 1.1], [0.8, 1.1, 0.8, 0], [0.8, 0, 0, 0]]) {
        g.quad(p(s, u, o, y), p(e, v, o, y), p(e, v, O, Y), p(s, u, O, Y), STEEL, core);
      }
      if (i) { at(s, side * 14.9 + side * 0.4, 0); g.box(0, 0, 0, 0.18, h(u), 0.18, 0xe6e9ec); }
    }
    this.span(this.add(g, this.solid, 2), a, b);
  }

  private buildScenery(): void {
    const t = this.track, rnd = rng(42), put = this.put.bind(this);
    const pine = (g: Geo) => {
      const h = 7 + rnd() * 6, w = 3.4 + rnd() * 1.6, green = [0x2f6b4a, 0x37784f, 0x2a5f4c][Math.floor(rnd() * 3)];
      g.box(0, -0.6, 0, 0.6, h * 0.3 + 0.6, 0.6, 0x6a4f3c);
      for (let k = 0; k < 3; k++) { const W = w * (1 - k * 0.27); g.box(0, h * (0.17 + k * 0.26), 0, W, h * 0.34, W, mix(green, 0xffffff, k * 0.05), { tw: W * 0.2, td: W * 0.2 }); }
    };
    const tree = (g: Geo) => {
      const h = 5 + rnd() * 3, w = 3.6 + rnd() * 1.8, green = [0x3b8048, 0x4a8f4e, 0x5a9a4a][Math.floor(rnd() * 3)];
      g.box(0, -0.5, 0, 0.6, h * 0.45 + 0.5, 0.6, 0x6a4f3c).box(0, h * 0.35, 0, w * 0.7, h * 0.32, w * 0.7, green, { tw: w, td: w }).box(0, h * 0.67, 0, w, h * 0.42, w, mix(green, 0xffffff, 0.07), { tw: w * 0.4, td: w * 0.4 });
    };
    const bush = (g: Geo) => { const w = 1.6 + rnd(); g.box(0, -0.2, 0, w, 1.1, w, 0x4a8f4e, { tw: w * 0.6, td: w * 0.6 }); };
    const post = (g: Geo) => {
      g.box(0, -0.3, 0, 0.3, 8, 0.3, 0x7f8790, { tw: 0.2, td: 0.2 }).box(0, 7.6, 1.3, 0.16, 0.16, 2.8, 0x7f8790).box(0, 7.4, 2.6, 0.6, 0.18, 1.2, LAMP, { lit: false });
    };
    const shades = [0xe8412f, 0xffd23f, 0x2f7fd6, 0x46b07f, 0xf27ba5, 0xffffff];
    /** Arquibancada com a torcida de guarda-chuva. */
    const stand = (g: Geo) => {
      for (let r = 0; r < 4; r++) {
        g.box(0, -2, 1.5 - r * 1.7, 13, 2.6 + r * 1, 1.7, r % 2 ? 0x8d96a0 : 0xa2abb4);
        for (let k = 0; k < 8; k++) if (rnd() < 0.8) {
          const x = -5.7 + k * 1.63, y = 0.6 + r, z = 1.5 - r * 1.7, c = shades[Math.floor(rnd() * 6)];
          g.box(x, y, z, 0.5, 0.9, 0.4, shades[Math.floor(rnd() * 6)]).box(x, y + 1.3, z, 1.35, 0.45, 1.35, c, { tw: 0.1, td: 0.1 });
        }
      }
    };
    const board = (g: Geo) => {
      const c = shades[Math.floor(rnd() * 4)];
      g.box(-2.6, -1, 0, 0.25, 2.4, 0.25, 0x666a72).box(2.6, -1, 0, 0.25, 2.4, 0.25, 0x666a72).box(0, 1.2, 0, 7, 2.4, 0.2, c);
      // O 8 deitado
      for (const q of [-1, 1]) g.box(q * 0.95, 1.65, 0.12, 1.7, 0.3, 0.1, 0xffffff).box(q * 0.95, 2.85, 0.12, 1.7, 0.3, 0.1, 0xffffff).box(q * 1.65, 1.65, 0.12, 0.3, 1.5, 0.1, 0xffffff).box(q * 0.12, 1.65, 0.12, 0.3, 1.5, 0.1, 0xffffff);
    };
    for (let s = 0, i = 0; s < t.length - 5; s += 11, i++) {
      const fans = s < 420 || s > t.length - 60;
      for (const side of [-1, 1]) {
        const pit = side === t.pitSide && s > PIT.start - 30 && s < PIT.end + 30, r = rnd(), jitter = rnd() * 5;
        if (!pit && i % 4 === (side > 0 ? 0 : 2)) put(s, side * 14.6, post, 13);
        if (pit) { if (i % 2) put(s + jitter, 36 + rnd() * 12, pine); continue; }
        if (fans && i % 2 === 0) { put(s, side * 25, stand, 21); continue; }
        if (!fans) {
          if (r < 0.1) put(s, side * 20, board, 18);
          else put(s + jitter, side * (18.5 + rnd() * 6), r < 0.5 ? pine : r < 0.85 ? tree : bush);
        }
        if (r < 0.8) put(s + jitter + 5, side * (33 + rnd() * 30), rnd() < 0.6 ? pine : tree, 20);
      }
    }
    this.cornerSigns();
    this.pitBoxes([0xd9dfe6, 0x5cc8c0]);
    this.flush();
    this.gantry(t.length * 0.21, -14.2, 14.2, 8.2, 'O INFINITO', '#1f4f8a', '#ffffff', 13);
    // Brilho do asfalto molhado: é só desenho, não muda o carro
    const wet = new Geo();
    for (let s = 20; s < t.length - 10; s += 9) {
      const x = -6 + rnd() * 12, w = 0.15 + rnd() * 0.35, l = 3 + rnd() * 5;
      wet.quad(this.point(s, x - w, 0.03), this.point(s, x + w, 0.03), this.point(s + l, x + w * 0.4, 0.03), this.point(s + l, x - w * 0.4, 0.03), 0x8d9dac, [0, -900, 0], false);
    }
    const m = new Mesh(wet.build(), new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.35, side: DoubleSide, depthWrite: false }));
    m.renderOrder = 7;
    this.scene.add(m);
  }
}
