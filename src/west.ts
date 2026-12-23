// Cenário: Velho Oeste em dia nublado, com estrada de terra, mesetas, uma vila de madeira e tempestade chegando.
import { Fog, Scene } from 'three';
import { onSky } from './city.ts';
import { Geo, mix } from './geo.ts';
import { PIT, Track } from './track.ts';
import { Drift, Storm } from './weather.ts';
import { rng, World, type P } from './world.ts';

const HORIZON = 0xc2ac94, FOG_END = 470;
const CLOUDY: P = [0.92, 0.89, 0.88];
const DIRT = 0xb98452, DRY = 0xc99a62, RED = 0xb5613a, WOOD = [0x9a6a42, 0x85593a, 0xab7a4e, 0x7a5a48];

export class West extends World {
  protected override readonly asphalt: [number, number] = [0xa87547, 0xa06e42];
  protected override readonly rut = 0x86592f;
  protected override readonly block = 200;
  override readonly hiss = 0.03;
  private readonly dust: Drift;
  private readonly storm: Storm;

  constructor(scene: Scene, track: Track) {
    super(scene, track, HORIZON, CLOUDY);
    scene.fog = new Fog(HORIZON, 90, FOG_END);
    this.storm = this.buildSky();
    const rnd = rng(11);
    this.buildHills((a, b, c) => {
      const low = Math.min(a[1], b[1], c[1]), steep = Math.max(a[1], b[1], c[1]) - low, y = (a[1] + b[1] + c[1]) / 3;
      // Paredões em camadas; o chão é seco e claro
      if (steep > 9) return mix(Math.floor(y / 5) % 2 ? RED : 0xcf7f4c, 0x6a3a28, rnd() * 0.25);
      return mix(DRY, 0xa8895a, rnd() * 0.5);
    });
    this.buildRoad();
    this.buildPatches(0x7f8f9a, 0x5c5a58, null, this.warning);
    this.buildShine();
    this.buildScenery();
    this.buildStart();
    this.dust = new Drift(scene, { n: 520, vel: [11, -0.4, 5], fall: 0.8, wobble: 1.8, size: [0.05, 0.07], color: 0xd9b283 });
  }

  protected sides(idx: number, band: number): [number, number] {
    const c = mix(DIRT, DRY, 0.3 + ((idx * 7) % 10) / 20);
    return [c, band ? c : mix(c, 0x000000, 0.05)];
  }

  override update(dist: number, time: number): void {
    this.hideFar(FOG_END);
    this.dust.update(time, this.sky.position);
    const i = this.track.index(dist);
    if (this.storm.update(time, Math.atan2(-this.track.tx[i], -this.track.tz[i]))) this.thunder = true;
  }

  private buildSky(): Storm {
    const g = this.skyDome([[-0.2, HORIZON], [0.04, HORIZON], [0.16, 0x9c948f], [0.4, 0x74757d], [1.57, 0x565a66]]);
    const rnd = rng(8), inside: P = [0, 0, 0];
    // Nuvens carregadas, mais escuras embaixo
    for (let i = 0; i < 30; i++) {
      const az = (i / 30) * 6.283 + rnd() * 0.2, e = 0.17 + rnd() * 0.5, w = 0.2 + rnd() * 0.18, h = 0.04 + rnd() * 0.04;
      const light = mix(0x8a8a92, 0xa9a29d, rnd()), dark = mix(0x50545f, 0x666873, rnd());
      this.puff(g, az, e + 0.012, w, h, 588, dark, light, 0.4);
      this.puff(g, az, e, w * 0.94, h * 0.85, 584, dark, mix(dark, light, 0.75), 0.4);
    }
    // Mesetas no horizonte
    for (let az = 0; az < 6.28;) {
      const w = 0.12 + rnd() * 0.22, h = 0.035 + rnd() * 0.06, k = 0.012 + rnd() * 0.02, p = (a: number, e: number) => onSky(a, e, 592);
      g.quad(p(az, -0.1), p(az + w, -0.1), p(az + w - k, h), p(az + k, h), mix(0xa9795c, HORIZON, 0.35 + rnd() * 0.3), inside, false);
      az += w + rnd() * 0.18;
    }
    return new Storm(this.sky, this.addSky(g));
  }

  /** Placa de poça: gotas. */
  private warning(g: Geo): void {
    g.box(0, 0, 0, 0.16, 1.5, 0.16, 0x7a5a48).box(0, 1.3, 0, 2.2, 2.1, 0.14, 0xff8a1f, { lit: false });
    for (const [x, y] of [[-0.5, 1.7], [0.5, 1.7], [0, 2.3]]) g.box(x, y, 0.1, 0.5, 0.3, 0.08, 0xffffff, { lit: false }).box(x, y + 0.3, 0.1, 0.5, 0.4, 0.08, 0xffffff, { tw: 0.04, lit: false });
  }

  /** Riscos claros do céu refletido nas poças. */
  private buildShine(): void {
    const g = new Geo(), rnd = rng(15), t = this.track;
    for (const p of t.def.patches ?? []) for (let s = p.from + 4; s < p.to - 5; s += 2.2) {
      const x = p.x + (rnd() - 0.5) * Math.min(p.w, 7) * 1.5, w = 0.5 + rnd() * 0.9;
      if (!t.patchAt(s, x - w) || !t.patchAt(s, x + w)) continue;
      g.quad(this.point(s, x - w, 0.09), this.point(s, x + w, 0.09), this.point(s + 0.8, x + w * 0.7, 0.09), this.point(s + 0.8, x - w * 0.7, 0.09), rnd() < 0.5 ? 0xb9c6cf : 0x9fb0bb, [0, -900, 0], false);
    }
    this.add(g, this.solid, 1);
  }

  private buildScenery(): void {
    const t = this.track, rnd = rng(42), put = this.put.bind(this), L = t.length;
    const wood = () => WOOD[Math.floor(rnd() * 4)];
    const cactus = (g: Geo) => {
      const h = 3 + rnd() * 2.5, c = rnd() < 0.5 ? 0x4f8a4a : 0x5f9650;
      const light = mix(c, 0xffffff, 0.1);
      g.cone(0, -0.3, 0, 0.8, h, 0.8, light, { tw: 0.72, td: 0.72, foot: c }).blob(0, h - 0.66, 0, 0.72, 0.72, 0.72, light, { foot: light });
      for (const q of [-1, 1]) if (rnd() < 0.85) {
        const y = h * (0.3 + rnd() * 0.25), up = 1 + rnd();
        g.blob(q * 0.65, y - 0.02, 0, 1.3, 0.46, 0.46, c).cone(q * 1.1, y + 0.18, 0, 0.44, up - 0.18, 0.44, light, { tw: 0.38, td: 0.38, foot: c }).blob(q * 1.1, y + up - 0.19, 0, 0.38, 0.38, 0.38, light, { rings: 3, foot: light });
      }
    };
    const rock = (g: Geo) => {
      const w = 1.8 + rnd() * 3, h = 1 + rnd() * 2.4;
      const x = rnd() - 0.5;
      g.blob(0, -h * 0.5, 0, w * 1.2, h * 1.6, w, 0xb06a42, { lump: 0.1, crisp: 0.3, foot: 0x8c4c30, top: 0xc27a4c });
      if (!g.far) g.blob(x - w * 0.45, -h * 0.3, w * 0.25, w * 0.6, h * 0.9, w * 0.55, 0x9c5636, { n: 7, lump: 0.1, crisp: 0.3, top: 0xc27a4c });
    };
    const butte = (g: Geo) => {
      const h = 14 + rnd() * 14, w = 7 + rnd() * 6;
      const q = { n: 14, sq: 2.6, crisp: 0.2 };
      g.cone(0, -4, 0, w * 1.9, h * 0.35 + 4, w * 1.8, 0xb5663e, { tw: w * 1.12, td: w * 1.06, foot: 0x9a5232, ...q });
      for (let k = 0; k < 3; k++) { const W = w * (1.06 - k * 0.05); g.cone(0, h * (0.35 + k * 0.22), 0, W, h * 0.22, W * 0.95, k % 2 ? RED : 0xcf7f4c, { tw: W * 0.95, td: W * 0.9, ...q }); }
    };
    const bush = (g: Geo) => { const w = 0.9 + rnd() * 0.8; g.blob(0, -0.2, 0, w * 1.1, w * 1.05, w * 1.1, 0xa59350, { lump: 0.1, foot: 0x7f7040, top: 0xbba862 }); };
    const names = [0xf0e2c0, 0xe8412f, 0x2f6f8f, 0xd9a441];
    /** Casa com fachada alta, varanda e tábua do letreiro. */
    const shop = (g: Geo) => {
      const w = 8 + rnd() * 3, h = 4.6 + rnd() * 2.4, c = wood();
      g.box(0, -2, -1, w, h + 2, 7, c).box(0, h - 0.6, 2.6, w, 2.8, 0.3, mix(c, 0xffffff, 0.12)).box(0, h + 2.2, 2.6, w * 0.6, 0.8, 0.3, mix(c, 0xffffff, 0.12));
      g.box(0, h + 0.1, 2.8, w * 0.72, 1.2, 0.12, names[Math.floor(rnd() * 4)]);
      for (let k = 0; k < 4; k++) g.box(-w * 0.27 + k * w * 0.18, h + 0.45, 2.9, w * 0.11, 0.5, 0.08, 0x2b2220);
      g.box(0, 3, 3.9, w, 0.22, 3, 0x6d4a34).box(0, -0.4, 3.9, w, 0.7, 3, 0x8d6848);
      for (const q of [-0.46, 0, 0.46]) if (q) g.box(q * w, 0, 5.2, 0.22, 3, 0.22, 0x5f4030);
      g.box(0, 0.3, 2.55, 1.5, 2.1, 0.12, 0x3a2820);
      for (const q of [-1, 1]) g.box(q * w * 0.31, 1, 2.55, 1.5, 1.2, 0.12, 0xffd58a, { lit: false });
    };
    const tower = (g: Geo) => {
      for (const x of [-1.4, 1.4]) for (const z of [-1.4, 1.4]) g.box(x, -0.5, z, 0.3, 6.5, 0.3, 0x6d4a34, { tx: -x * 0.15, tz: -z * 0.15 });
      const n = 14;
      g.cone(0, 5.8, 0, 4, 3, 4, 0x9a6a42, { n }).cone(0, 6.4, 0, 4.12, 0.25, 4.12, 0x55565f, { n }).cone(0, 8, 0, 4.12, 0.25, 4.12, 0x55565f, { n }).cone(0, 8.8, 0, 4.7, 1.6, 4.7, 0x6d4a34, { tw: 0, td: 0, n });
    };
    const mill = (g: Geo) => {
      for (const q of [-1, 1]) g.box(q * 1.1, -0.5, 0, 0.25, 9, 0.25, 0x8a8078, { tx: -q * 0.95 });
      g.box(0, 3, 0, 1.6, 0.16, 0.16, 0x8a8078).box(0, 6, 0, 0.9, 0.16, 0.16, 0x8a8078);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283, b = a + 0.45, r = 2.1; g.leaf([0, 8.6, 0.4], [Math.cos(a) * r, 8.6 + Math.sin(a) * r, 0.4], [Math.cos(b) * r, 8.6 + Math.sin(b) * r, 0.6], k % 2 ? 0xe8e0d0 : 0xb8b0a4); }
    };
    /** Roda de madeira, de frente para a pista. */
    const disc = (g: Geo, x: number, y: number, z: number, r: number) => {
      const n = 12, at = (i: number, k: number): P => { const a = (i / n) * 6.283; return [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, z]; };
      for (let i = 0; i < n; i++) { g.leaf([x, y, z], at(i, 0.8), at(i + 1, 0.8), i % 2 ? 0x7a553c : 0x5f4030); g.leaf(at(i, 0.8), at(i, 1), at(i + 1, 1), 0x4a3024); g.leaf(at(i, 0.8), at(i + 1, 1), at(i + 1, 0.8), 0x4a3024); }
    };
    const wagon = (g: Geo) => {
      g.box(0, 0.7, 0, 4.2, 0.8, 1.9, 0x8d5f3c).box(0, 1.5, 0, 3.8, 0.8, 2, 0xf0e6d0).box(0, 2.3, 0, 3.8, 0.6, 2, 0xf4ebd8, { tw: 3.7, td: 1.3 }).box(0, 2.9, 0, 3.7, 0.25, 1.3, 0xf8f0e0, { tw: 3.6, td: 0.4 });
      for (const x of [-1.4, 1.4]) for (const z of [-1.05, 1.05]) disc(g, x, 0.65, z, 0.68);
    };
    const fence = (g: Geo) => { for (const x of [-2.4, 0, 2.4]) g.box(x, -0.3, 0, 0.2, 1.5, 0.2, 0x7a5a48); for (const y of [0.4, 0.85]) g.box(0, y, 0, 5.4, 0.16, 0.12, 0x9a7a5a); };
    const barrel = (g: Geo) => { g.cone(0, -0.1, 0, 0.85, 0.6, 0.85, 0x8a5a3a, { tw: 1.05, td: 1.05 }).cone(0, 0.5, 0, 1.05, 0.6, 1.05, 0x8a5a3a, { tw: 0.85, td: 0.85, top: 0x4a3024 }); };
    const skull = (g: Geo) => { g.blob(0, -0.1, 0, 0.95, 0.75, 1, 0xf4ead4); for (const q of [-1, 1]) g.box(q * 0.7, 0.35, 0, 0.7, 0.2, 0.2, 0xe4d8bc, { tx: q * 0.3, tw: 0.2, tz: 0.2 }); };

    for (let s = 0, i = 0; s < L - 5; s += 11, i++) {
      const town = s < 430 || s > L - 150;
      for (const side of [-1, 1]) {
        const pit = side === t.pitSide && s > PIT.start - 30 && s < PIT.end + 30, r = rnd(), jitter = rnd() * 6;
        if (pit) { if (i % 3 === 0) put(s, 42, i % 2 ? tower : mill); continue; }
        if (town) {
          if (i % 2 === 0) put(s, side * 25, shop, 20);
          else put(s, side * 17, r < 0.4 ? barrel : r < 0.6 ? wagon : cactus, 14);
          continue;
        }
        if (r < 0.28) put(s + jitter, side * (17.5 + rnd() * 7), cactus);
        else if (r < 0.42) put(s + jitter, side * (17.5 + rnd() * 6), rock);
        else if (r < 0.6) put(s + jitter, side * (15.5 + rnd() * 8), bush, 15);
        else if (r < 0.74) put(s, side * 15.4, fence, 14);
        else if (r < 0.78) put(s, side * 19, wagon);
        else if (r < 0.81) put(s, side * 23, tower, 19);
        else if (r < 0.84) put(s, side * 23, mill, 19);
        else if (r < 0.87) put(s, side * 16, skull, 15);
        if (rnd() < 0.2) {
          // Só no chão plano: em cima de um paredão a coluna ficaria no ar
          const off = side * (44 + rnd() * 34), [x, y, z] = this.point(t.wrap(s + jitter), off);
          if (this.terrain.at(x, z) < y + 12) put(s + jitter, off, butte, 34);
        }
        if (rnd() < 0.4) put(s + jitter, side * (30 + rnd() * 22), rnd() < 0.6 ? cactus : rock, 22);
      }
    }
    this.cornerSigns();
    this.pitBoxes([0xa87c54, 0x7a5a48]);
    this.flush();
    this.gantry(470, -13.6, 13.6, 8.2, 'DESFILADEIRO VERMELHO', '#5a3018', '#ffe2a8', 13);
  }
}
