// Cenário: deserto de dunas ao sol do meio da tarde, com pirâmides, ruínas e um oásis.
import { AdditiveBlending, CanvasTexture, Fog, Mesh, MeshBasicMaterial, PlaneGeometry, Scene } from 'three';
import { canvas, onSky } from './city.ts';
import { Geo, mix, type Light } from './geo.ts';
import { OASIS, PIT, Track } from './track.ts';
import { Drift } from './weather.ts';
import { rng, World, type P } from './world.ts';

const HORIZON = 0xffe3b0, FOG_END = 560;
const SUN = { az: -Math.PI / 2 + 0.5, el: 0.44 };
const HOT: Light = { dir: onSky(SUN.az, 0.6, 1), sun: [0.5, 0.44, 0.32], shade: [0.66, 0.6, 0.62] };
const SAND = 0xf3c878, DEEP = 0xe0a655, STONE = 0xdcb27a, DARK_STONE = 0xb98a58;

export class Desert extends World {
  protected override readonly asphalt: [number, number] = [0x6a6468, 0x746e70];
  protected override readonly block = 200;
  override readonly hiss = 0.02;
  private readonly dust: Drift;

  constructor(scene: Scene, track: Track) {
    super(scene, track, HORIZON, HOT);
    scene.fog = new Fog(HORIZON, 150, FOG_END);
    this.buildSky();
    const rnd = rng(11);
    this.buildHills((a, b, c) => {
      // O lado íngreme da duna é mais escuro
      const steep = Math.max(a[1], b[1], c[1]) - Math.min(a[1], b[1], c[1]);
      return mix(SAND, DEEP, Math.min(1, steep / 11) * 0.8 + rnd() * 0.12);
    });
    this.buildRoad();
    this.buildPatches(0xf6cf84, 0xdea858, 0xf8d592, this.warning);
    this.buildLandmarks();
    this.buildScenery();
    this.buildStart();
    this.dust = new Drift(scene, { n: 420, vel: [9, -0.3, 3], fall: 0.6, wobble: 1.5, size: [0.05, 0.05], color: 0xffe9bd });
  }

  protected sides(_: number, band: number): [number, number] {
    return band ? [SAND, SAND] : [0xeec172, 0xe9ba6a];
  }

  override update(_dist: number, time: number): void {
    this.hideFar(FOG_END);
    this.dust.update(time, this.sky.position);
  }

  private buildSky(): void {
    const g = this.skyDome([[-0.2, HORIZON], [0.04, HORIZON], [0.16, 0xffd9a0], [0.34, 0xb9d4d8], [0.7, 0x4fa6dc], [1.57, 0x2b7fc8]]);
    const rnd = rng(5), inside: P = [0, 0, 0];
    // Dunas no horizonte
    for (let az = 0; az < 6.28;) {
      const w = 0.7 + rnd() * 0.5, h = 0.03 + rnd() * 0.035, top = onSky(az + w * 0.62, h, 604);
      g.tri(onSky(az - 0.1, -0.2, 604), onSky(az + w * 0.7, -0.2, 604), top, 0xf7cf90, inside, false);
      g.tri(onSky(az + w * 0.7, -0.2, 604), onSky(az + w * 1.15, -0.2, 604), top, 0xe2ab6c, inside, false);
      az += w * 0.75;
    }
    this.addSky(g);
    const [c, x] = canvas(256, 256), r = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, '#ffffff'); r.addColorStop(0.14, '#fffbe0'); r.addColorStop(0.18, '#80703c');
    r.addColorStop(0.45, '#33270f'); r.addColorStop(1, '#000000');
    x.fillStyle = r; x.fillRect(0, 0, 256, 256);
    const sun = new Mesh(new PlaneGeometry(330, 330), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, blending: AdditiveBlending, fog: false, depthWrite: false }));
    sun.position.set(...onSky(SUN.az, SUN.el, 480));
    sun.lookAt(0, 0, 0);
    sun.renderOrder = 12;
    this.sky.add(sun);
  }

  /** Placa de areia: uma duna. */
  private warning(g: Geo): void {
    g.box(0, 0, 0, 0.16, 1.5, 0.16, 0x7a6a5a).box(0, 1.3, 0, 2.2, 2.1, 0.14, 0xff8a1f, { lit: false });
    g.box(-0.25, 1.6, 0.1, 1.3, 0.95, 0.08, 0xffffff, { tw: 0.05, tx: 0.25, lit: false }).box(0.45, 1.6, 0.12, 0.9, 0.6, 0.08, 0x3a2a1a, { tw: 0.05, tx: 0.1, lit: false });
  }

  private palm(g: Geo, rnd: () => number): void {
    const h = 6 + rnd() * 3.5, lx = (rnd() - 0.5) * 2, lz = rnd() * 1.6, a0 = rnd() * 6, green = rnd() < 0.5 ? 0x4e9a45 : 0x6aa844;
    g.box(0, -0.5, 0, 0.6, h + 0.5, 0.6, 0xa87f54, { tw: 0.3, td: 0.3, tx: lx, tz: lz });
    for (let i = 0; i < 7; i++) {
      const a = a0 + (i / 7) * 6.283, c = Math.cos(a), s = Math.sin(a), r = 2.1, R = 3.9, w = 0.62;
      const L: P = [lx + c * r - s * w, h + 0.55, lz + s * r + c * w], M: P = [lx + c * r + s * w, h + 0.55, lz + s * r - c * w];
      g.leaf([lx, h, lz], L, M, green);
      g.leaf(L, M, [lx + c * R, h - 1.1, lz + s * R], mix(green, 0x3d5a2a, 0.3));
    }
  }

  private buildLandmarks(): void {
    const g = new Geo(this.tone), rnd = rng(77);
    // Pirâmides no miolo do circuito, em degraus
    for (const [x, z, w, h] of [[-60, -290, 150, 92], [-215, -330, 105, 64], [80, -330, 84, 50]]) {
      const steps = 9, y = this.terrain.at(x, z) - 14;
      g.place(x, y, z, 0.5, 1);
      for (let i = 0; i < steps; i++) {
        const a = w * (1 - i / steps), b = w * (1 - (i + 0.82) / steps);
        g.box(0, (i * h) / steps, 0, a, h / steps, a, mix(0xe9bd7c, 0xd49d5c, rnd() * 0.6), { tw: b, td: b });
      }
    }
    this.add(g, this.solid, 3);
    // Oásis
    const y = this.terrain.at(OASIS.x, OASIS.z) + 0.9, w = new Geo(), n = 14;
    const at = (i: number, r: number, up: number): P => {
      const a = (i / n) * 6.283, q = r * (1 + 0.16 * Math.sin(a * 3 + 1));
      return [OASIS.x + Math.cos(a) * q, y + up, OASIS.z + Math.sin(a) * q * OASIS.stretch];
    };
    for (let i = 0; i < n; i++) {
      w.quad(at(i, OASIS.r + 16, -7), at(i + 1, OASIS.r + 16, -7), at(i + 1, OASIS.r, 0.3), at(i, OASIS.r, 0.3), i % 2 ? 0x8db44e : 0x7ba646, [OASIS.x, -900, OASIS.z]);
      w.tri([OASIS.x, y + 0.35, OASIS.z], at(i, OASIS.r, 0.32), at(i + 1, OASIS.r, 0.32), i % 2 ? 0x35b3c4 : 0x3dbccb, [OASIS.x, -900, OASIS.z], false);
    }
    this.add(w, this.solid, 3);
    const p = new Geo(this.tone);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.283 + rnd() * 0.2, r = OASIS.r + 3 + rnd() * 9;
      p.place(OASIS.x + Math.cos(a) * r, y - 1.2, OASIS.z + Math.sin(a) * r * OASIS.stretch, Math.cos(a * 3), Math.sin(a * 3));
      this.palm(p, rnd);
    }
    this.add(p, this.thin, 3);
  }

  private buildScenery(): void {
    const t = this.track, rnd = rng(42), put = this.put.bind(this);
    const rock = (g: Geo) => {
      const w = 2 + rnd() * 3, h = 1.2 + rnd() * 2.4;
      g.box(0, -0.8, 0, w, h * 0.6 + 0.8, w * 0.8, DARK_STONE, { tw: w * 1.08, td: w * 0.85 });
      g.box(0, h * 0.6, 0, w * 1.08, h * 0.5, w * 0.85, STONE, { tw: w * 0.6, td: w * 0.5, tx: rnd() - 0.5 });
    };
    /** Torre de arenito, mais larga em cima. */
    const spire = (g: Geo) => {
      const h = 7 + rnd() * 9, w = 3 + rnd() * 2;
      g.box(0, -2, 0, w * 1.5, h * 0.35 + 2, w * 1.4, 0xc98f5a, { tw: w, td: w });
      g.box(0, h * 0.35, 0, w, h * 0.35, w, 0xd9a06a, { tw: w * 0.75, td: w * 0.75 });
      g.box(0, h * 0.7, 0, w * 1.5, h * 0.3, w * OASIS.stretch, 0xc98f5a, { tw: w * 1.1, td: w });
    };
    const ruin = (g: Geo) => {
      for (const x of [-3.6, 0, 3.6]) {
        const h = 2 + rnd() * 5;
        g.box(x, -0.5, 0, 1.7, 1, 1.7, DARK_STONE).box(x, 0.5, 0, 1.15, h, 1.15, 0xf0d3a0);
        if (h > 4.5) g.box(x, h + 0.5, 0, 1.8, 0.6, 1.8, STONE);
      }
      g.box(1.6, -0.3, 2.4, 4.4, 1.1, 1.1, 0xf0d3a0);
    };
    const tents = [0xe8412f, 0x2f7fd6, 0x7a3f9d, 0xf4f4f0];
    const tent = (g: Geo) => {
      const c = tents[Math.floor(rnd() * 4)], w = 6 + rnd() * 2;
      g.box(0, -1, 0, w, 3.2, w * 0.8, 0xfaf0d8).box(0, 2.2, 0, w + 0.8, 2.6, w * 0.8 + 0.8, c, { tw: 0.4, td: 0.4 });
      g.box(0, 0, w * 0.4, 1.6, 2, 0.12, 0x5a4030).box(0, 4.7, 0, 0.12, 1.4, 0.12, 0x7a5636).box(0.5, 5.5, 0, 0.9, 0.5, 0.06, 0xffd23f);
    };
    const camel = (g: Geo) => {
      const c = 0xc9945a;
      for (const x of [-0.9, 0.9]) for (const z of [-0.3, 0.3]) g.box(x, -0.2, z, 0.24, 1.6, 0.24, c);
      g.box(0, 1.3, 0, 2.6, 0.9, 0.95, c).box(0, 2.15, 0, 1.2, 0.8, 0.8, 0xb57f48, { tw: 0.3, td: 0.4 });
      g.box(1.3, 1.6, 0, 0.45, 1.5, 0.4, c, { tx: 0.6 }).box(2.15, 2.95, 0, 0.9, 0.45, 0.42, c).box(0, 1.5, 0, 0.9, 0.75, 1.05, 0xe8412f);
    };
    const bones = (g: Geo) => {
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) g.box(i * 0.8 - 1.6, -0.1, s * 0.6, 0.16, 1.5 - Math.abs(i - 2) * 0.25, 0.16, 0xfff6e0, { tz: -s * 0.4 });
      g.box(-0.2, 1.1, 0, 4.4, 0.16, 0.2, 0xfff6e0).box(2.6, 0, 0, 1, 0.7, 0.7, 0xfff6e0, { tw: 0.6 });
    };
    const pole = (g: Geo) => {
      g.box(0, 0, 0, 0.16, 0.9, 0.16, 0xffffff, { lit: false }).box(0, 0.9, 0, 0.16, 0.4, 0.16, 0xe8412f, { lit: false });
    };
    for (let s = 0, i = 0; s < t.length - 5; s += 14, i++) {
      const camp = s < 420 || s > t.length - 200;
      for (const side of [-1, 1]) {
        const pit = side === t.pitSide && s > PIT.start - 30 && s < PIT.end + 30, r = rnd(), jitter = rnd() * 7;
        if (!pit && i % 2 === 0) put(s, side * 13.6, pole);
        if (pit) { if (i % 3 === 0) put(s, 40, (g) => this.palm(g, rnd)); continue; }
        if (camp) {
          if (i % 2 === 0) put(s, side * 25, tent, 20);
          else put(s + jitter, side * (18 + rnd() * 3), r < 0.35 ? camel : (g) => this.palm(g, rnd));
        } else if (r < 0.3) put(s + jitter, side * (18.5 + rnd() * 6), rock);
        else if (r < 0.42) put(s + jitter, side * (24 + rnd() * 6), spire, 19);
        else if (r < 0.52) put(s + jitter, side * (21 + rnd() * 4), ruin, 19);
        else if (r < 0.6) put(s + jitter, side * (18 + rnd() * 3), (g) => this.palm(g, rnd));
        else if (r < 0.65) put(s + jitter, side * (19 + rnd() * 5), camel);
        else if (r < 0.7) put(s + jitter, side * 18.5, bones);
        if (rnd() < 0.3) put(s + jitter, side * (42 + rnd() * 40), rnd() < 0.5 ? spire : rock, 30);
      }
    }
    this.cornerSigns();
    this.pitBoxes([0xf4dfb4, 0x5cc8c0]);
    this.flush();
    this.gantry(1000, -13.4, 13.4, 8.2, 'VALE DAS PIRÂMIDES', '#8a4a1c', '#ffe9b0', 13);
  }
}
