// Carro esportivo inventado (Sabiá GT). Uma malha por carro; lanternas, faróis e poeira de todos saem juntos, para desenhar menos vezes.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, type Points, type Scene, type ShaderMaterial } from 'three';
import { Geo, gridNormals, mix } from './geo.ts';
import { HOP, type Car } from './sim.ts';
import { newSample, shoulderDrop, type Track, type TrackDef } from './track.ts';
import { dustTrail } from './weather.ts';

const paint = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
const dark = new MeshBasicMaterial({ vertexColors: true });
const lamp = new MeshBasicMaterial();
const RED = new Color(0xff2a1a), TAIL = new Color(0xa81510);
const beam = new MeshBasicMaterial({ vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false, side: DoubleSide, forceSinglePass: true });
let beamGeo: BufferGeometry | null = null;

/** Mancha de luz dos faróis no chão, que some com a distância. */
function headlights(): BufferGeometry {
  const pos: number[] = [], col: number[] = [], rows = [[2.2, 0.9, 0.55], [7, 1.9, 0.42], [14, 3, 0.18], [24, 4.2, 0]];
  const v = (r: number, x: number) => {
    const [z, w, k] = rows[r], q = Math.abs(x) === 1 ? 0 : k;
    pos.push(x * w, 0.07 + z * 0.008, -z); col.push(q, q * 0.92, q * 0.7);
  };
  for (let r = 0; r < 3; r++) for (const [a, b] of [[-1, -0.45], [-0.45, 0.45], [0.45, 1]]) { v(r, a); v(r, b); v(r + 1, a); v(r + 1, a); v(r, b); v(r + 1, b); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  return g;
}
let brakeGeo: BufferGeometry | null = null;
type Theme = TrackDef['theme'];
/** O que as rodas levantam em cada pista. `always`: mesmo fora das manchas. */
const SPRAY: Partial<Record<Theme, { colors: number[]; always?: number }>> = {
  snow: { colors: [0xffffff, 0xe6e4f6, 0xfbe9e4] },
  desert: { colors: [0xf6cf84, 0xe8b868, 0xffe2a8] },
  rain: { colors: [0xc8d4de, 0xe4ecf2, 0xaebdca], always: 0.36 },
  west: { colors: [0x9a7a5a, 0xb9c6cf, 0x7a6048] },
  park: { colors: [0xfff6da, 0xffe29a, 0xffffff] },
  rastro: { colors: [0xc8d4de, 0xcbb994, 0xe4ecf2] },
  orbit: { colors: [0xe8f8ff, 0xa9dcf5, 0xffffff] },
  skyline: { colors: [0xf3dca6, 0xe2c488, 0xfff0cc] },
};
const sprayGeo = new Map<Theme, BufferGeometry>();
/** Pelotas levantadas pelas rodas de trás. */
function spray(colors: number[]): BufferGeometry {
  const g = new Geo().place(0, 0, 0);
  for (const s of [-1, 1]) for (let i = 0; i < 26; i++) {
    // Pelotas pequenas em leque: quanto mais longe do pneu, mais altas e abertas.
    const f = (i + 1) / 26, a = (i * 0.618) % 1, b = (i * 0.414) % 1, r = 0.09 + 0.13 * ((i * 0.732) % 1);
    g.blob(s * (0.9 + (a - 0.35) * f * 1.6), 0.05 + b * f * 1.5, -1.9 - f * 2.6, r, r, r, colors[i % colors.length], { n: 6, rings: 3, lit: false });
  }
  return g.build();
}
let flameGeo: BufferGeometry | null = null;

const TONE: Partial<Record<Theme, [number, number, number]>> = { snow: [0.98, 0.9, 0.94], desert: [1.02, 0.97, 0.86], rain: [0.84, 0.9, 0.97], west: [0.95, 0.92, 0.9], dino: [0.94, 0.95, 0.88], ruins: [1.04, 0.9, 0.8], island: [1.03, 0.95, 0.86], jungle: [1, 1, 0.94], rastro: [1.03, 0.94, 0.86], orbit: [1.02, 0.99, 1.04], skyline: [1.03, 1, 0.95] };
const SHADOW: Partial<Record<Theme, number>> = { snow: 0x2c2d42, desert: 0x3c3632, rain: 0x272b34, west: 0x5a3f28, dino: 0x323a36, ruins: 0x352d2d, island: 0x37363c, jungle: 0x2c3230, ocean: 0x363b46, rastro: 0x36343c, skyline: 0x2b2f3a };

type P = [number, number, number];
/** Cortes da carroceria, da frente para trás: z, meia largura e altura da soleira, da cintura, do ombro, da borda de cima e altura no meio. */
const HULL = [
  [2.16, 0.66, 0.3, 0.74, 0.4, 0.72, 0.5, 0.58, 0.56, 0.58],
  [2.02, 0.82, 0.26, 0.9, 0.4, 0.88, 0.54, 0.74, 0.62, 0.65],
  [1.6, 0.88, 0.24, 0.98, 0.44, 0.96, 0.62, 0.82, 0.71, 0.74],
  [1, 0.9, 0.24, 0.96, 0.46, 0.95, 0.68, 0.84, 0.77, 0.81],
  [0.2, 0.9, 0.24, 0.94, 0.46, 0.94, 0.72, 0.84, 0.81, 0.85],
  [-0.7, 0.9, 0.24, 0.96, 0.46, 0.96, 0.76, 0.86, 0.85, 0.88],
  [-1.4, 0.92, 0.24, 1, 0.48, 1, 0.78, 0.88, 0.88, 0.91],
  [-2, 0.9, 0.26, 0.97, 0.5, 0.97, 0.76, 0.86, 0.87, 0.9],
  [-2.18, 0.84, 0.3, 0.92, 0.5, 0.92, 0.74, 0.82, 0.83, 0.86],
];

/** Carroceria em uma casca só, de cantos arredondados. */
function hull(g: Geo, color: number, dark: number): void {
  const rows = HULL.map(([z, a, ya, b, yb, c, yc, d, yd, top]): P[] => {
    const half: [number, number][] = [[a, ya], [b, yb], [c, yc], [d, yd], [d * 0.5, (yd + top * 3) / 4]];
    return [...half.map(([x, y]): P => [-x, y, -z]), [0, top, -z], ...half.reverse().map(([x, y]): P => [x, y, -z])];
  });
  const low = mix(color, dark, 0.75);
  g.sheet(rows, gridNormals(rows), (_, q) => (q === 0 || q === 10 ? dark : q === 1 || q === 9 ? low : color), () => [0, 0.45, 0], 0, rows.length - 1, 0.12);
  // Frente e traseira
  for (const [k, out] of [[0, -1], [rows.length - 1, 1]]) {
    const r = rows[k], mid: P = [0, 0.5, r[0][2] + out * 0.04], n: P = [0, 0.15, out];
    for (let q = 0; q < r.length; q++) {
      const a = r[q], b = r[(q + 1) % r.length], c = (p: P) => (p[1] < 0.42 ? dark : low);
      g.soft([mid, a, b], [n, n, n], [low, c(a), c(b)], [0, 0.45, 0]);
    }
  }
}

function body(color: number, night: boolean, theme: Theme): BufferGeometry {
  const g = new Geo(night ? [0.74, 0.76, 0.92] : TONE[theme]).place(0, 0, 0), dark = mix(color, 0x000000, 0.45), black = 0x1c1e26, glass = 0x27384d;
  // Sombra simples no chão. Onde o carro voa, ela vai em uma malha à parte
  if (theme !== 'orbit') g.cone(0, 0.03, 0, 2.3, 0.01, 4.7, 0, { top: night ? 0x0d0e18 : SHADOW[theme] ?? 0x24262e, sq: 5, n: 20, lit: false });
  g.gloss = night ? 0.12 : 0.3;
  hull(g, color, dark);
  g.cone(0, 0.8, 1.05, 0.5, 0.045, 1.55, 0xffffff, { tw: 0.44, td: 1.5, sq: 6, n: 12 }); // faixa do capô
  // Cabine: vidro, teto pintado e faixa
  const roof = { sq: 3.4, n: 20 };
  g.cone(0, 0.78, -0.35, 1.68, 0.4, 2.3, glass, { tw: 1.3, td: 1.3, tz: -0.1, foot: 0x1b2839, ...roof });
  g.cone(0, 1.18, -0.45, 1.3, 0.07, 1.3, color, { tw: 1.12, td: 1.06, tz: -0.01, ...roof });
  g.cone(0, 1.25, -0.46, 1.12, 0.03, 1.06, color, { tw: 0.84, td: 0.78, ...roof });
  g.cone(0, 1.27, -0.46, 0.4, 0.025, 0.84, 0xffffff, { sq: 6, n: 12 });
  g.cone(0, 0.87, -1.62, 1.24, 0.05, 0.62, black, { sq: 6, n: 12 }); // grade do motor
  g.gloss = 0;
  for (const s of [-1, 1]) {
    g.cone(s * 0.72, 0.84, -1.95, 0.12, 0.34, 0.28, dark, { tw: 0.09, td: 0.22, n: 6 });
    g.box(s * 0.62, 0.56, -2.19, 0.55, 0.17, 0.08, 0x8f1a14, { lit: !night }); // lanternas
    g.blob(s * 0.6, 0.5, 2.02, 0.36, 0.13, 0.26, 0xfff6cf, { n: 8, rings: 3, foot: 0xfff6cf, lit: !night }); // faróis
    g.wheel(s * 0.35, 0.36, -2.22, 0.08, 0.16, 0xb8bcc8, 0x2a2c34, 0, 8); // escapes
    g.wheel(s * 0.9, 0.35, 1.35, 0.35, 0.3, black, 0xc9ccd6, s);
    g.wheel(s * 0.9, 0.38, -1.35, 0.38, 0.36, black, 0xc9ccd6, s);
    g.blob(s * 0.98, 0.84, 0.5, 0.26, 0.16, 0.2, color, { n: 6, rings: 3 }); // retrovisores
  }
  g.gloss = night ? 0.1 : 0.25;
  g.cone(0, 1.17, -2, 1.94, 0.07, 0.46, color, { tw: 1.9, td: 0.38, sq: 7, n: 16, foot: dark }); // aerofólio
  g.gloss = 0;
  g.box(0, 0.54, -2.19, 0.5, 0.17, 0.08, 0xfaf3e3); // placa
  return g.build();
}

/** Pistas em que cada carro muda de cor com a luz do lugar. */
const OWN: Theme[] = ['mine', 'forest', 'park', 'horror'];
/** De dia, mas com trechos de sombra: muda de cor sem acender os faróis. */
const SHADED: Theme[] = [...OWN, 'jungle', 'ocean', 'rastro', 'skyline'];

/** Todos os carros da corrida. */
export class Fleet {
  readonly views: CarView[];
  private readonly lamps: InstancedMesh;
  private readonly beams: InstancedMesh | null = null;
  private readonly spray: InstancedMesh | null = null;
  /** Sombras que ficam no chão quando o carro flutua. */
  private readonly shade: InstancedMesh | null = null;
  private readonly always: number;

  constructor(cars: Car[], theme: Theme, scene: Scene) {
    this.views = cars.map((c) => new CarView(c.color, theme));
    for (const v of this.views) scene.add(v.root);
    const batch = (geo: BufferGeometry, mat: MeshBasicMaterial) => {
      const m = new InstancedMesh(geo, mat, cars.length);
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.frustumCulled = false; // os carros se espalham pela pista
      scene.add(m);
      return m;
    };
    this.lamps = batch(brakeGeo!, lamp);
    cars.forEach((_, i) => this.lamps.setColorAt(i, TAIL));
    if (theme === 'city' || OWN.includes(theme)) {
      this.beams = batch(beamGeo ??= headlights(), beam);
      this.beams.renderOrder = 14;
    }
    if (theme === 'orbit') this.shade = batch(new Geo().place(0, 0, 0).cone(0, 0.03, 0, 2.3, 0.01, 4.7, 0, { top: 0x232738, sq: 5, n: 20, lit: false }).build(), dark);
    const dirt = SPRAY[theme];
    this.always = dirt?.always ?? 0;
    if (dirt) {
      if (!sprayGeo.has(theme)) sprayGeo.set(theme, spray(dirt.colors));
      this.spray = batch(sprayGeo.get(theme)!, paint);
    }
  }

  update(cars: Car[], track: Track, time: number): void {
    let lamps = 0, spray = 0;
    cars.forEach((car, i) => {
      const { root } = this.views[i];
      this.views[i].update(car, track, time);
      root.updateMatrix();
      // À noite as lanternas ficam sempre acesas e brilham mais na freada.
      if (car.braking || this.beams) {
        this.lamps.setColorAt(lamps, car.braking ? RED : TAIL);
        this.lamps.setMatrixAt(lamps++, root.matrix);
      }
      this.beams?.setMatrixAt(i, root.matrix);
      if (this.shade) {
        size.copy(root.matrix).elements[13] -= this.views[i].lift;
        this.shade.setMatrixAt(i, size);
      }
      const lift = Math.max(this.always, car.slip);
      if (this.spray && lift > 0.15 && car.v > 6) {
        const k = lift * Math.min(1, car.v / 30) * (0.85 + 0.25 * Math.sin(time * 47 + car.color));
        this.spray.setMatrixAt(spray++, size.makeScale(1, k, 0.75 + 0.35 * k).premultiply(root.matrix));
      }
    });
    this.lamps.count = lamps;
    this.lamps.visible = lamps > 0;
    this.lamps.instanceMatrix.needsUpdate = this.lamps.instanceColor!.needsUpdate = true;
    if (this.shade) this.shade.instanceMatrix.needsUpdate = true;
    if (this.beams) this.beams.instanceMatrix.needsUpdate = true;
    if (this.spray) {
      this.spray.count = spray;
      this.spray.visible = spray > 0;
      this.spray.instanceMatrix.needsUpdate = true;
    }
  }
}
const size = new Matrix4();

class CarView {
  readonly root = new Group();
  private readonly flame: Mesh;
  private readonly trail: Points | null = null;
  private readonly skin: MeshBasicMaterial | null;
  private yaw = 0;
  /** Altura do voo na baixa gravidade. */
  lift = 0;

  constructor(color: number, theme: Theme) {
    const own = OWN.includes(theme);
    if (!brakeGeo) {
      const g = new Geo().place(0, 0, 0);
      for (const s of [-1, 1]) g.box(s * 0.62, 0.55, -2.25, 0.6, 0.2, 0.05, 0xffffff, { lit: false });
      brakeGeo = g.build();
      for (const s of [-1, 1]) {
        g.blob(s * 0.35, 0.24, -2.95, 0.24, 0.24, 1.4, 0xffa02a, { n: 8, rings: 5, lit: false });
        g.blob(s * 0.35, 0.21, -2.6, 0.32, 0.3, 0.8, 0x8fd6ff, { n: 8, rings: 5, lit: false });
      }
      flameGeo = g.build();
    }
    this.flame = new Mesh(flameGeo!, paint);
    // Nas pistas escuras cada carro tem a sua luz, que muda ao passar pelas luminárias.
    this.skin = SHADED.includes(theme) ? paint.clone() : null;
    this.root.add(new Mesh(body(color, own || theme === 'city', theme), this.skin ?? paint), this.flame);
    if (theme === 'west') this.root.add((this.trail = dustTrail(0xcfa878)));
    this.root.rotation.order = 'YXZ';
    this.root.renderOrder = 0;
  }

  /** Luz do lugar por onde o carro passa. */
  tint([r, g, b]: [number, number, number]): void { this.skin?.color.setRGB(r, g, b); }

  update(car: Car, track: Track, time: number): void {
    const p = track.at(car.dist, sample), h = Math.hypot(p.tx, p.tz), r = this.root;
    const tilt = track.tiltAt(track.wrap(car.dist)), ramp = track.bumpAt(track.wrap(car.dist));
    const shake = car.offroad && car.v > 4 ? Math.sin(time * 55 + car.color) * 0.05 : 0;
    r.position.set(p.x - (p.tz / h) * car.x, p.y + shoulderDrop(car.x) + car.x * tilt + Math.max(0, shake), p.z + (p.tx / h) * car.x);
    this.yaw += (car.steer * 0.17 * Math.min(1, car.v / 15) - this.yaw) * 0.25;
    r.rotation.set(Math.asin(p.ty), Math.atan2(-p.tx, -p.tz) - this.yaw - car.skid, car.steer * 0.035 + shake * 0.4 + Math.atan(tilt));
    // Lombada: sobe a rampa, decola com o nariz para cima e desce flutuando
    this.lift = Math.max(0, car.air - ramp);
    if (car.air > 0 || ramp > 0) { r.position.y += Math.max(car.air, ramp); r.rotation.x += car.rise * 0.03; r.rotation.z += 0.05 * Math.sin(time * 2.2 + car.color) * Math.min(1, this.lift); }
    // Buraco: a frente afunda, depois o carro pula
    if (car.hop > 0) { const u = 1 - car.hop / HOP, k = Math.min(1, car.v / 25) * (1 - u); r.position.y += Math.max(-0.1, 0.42 * Math.sin(u * 7 - 0.7)) * k; r.rotation.x += 0.13 * Math.sin(u * 9 + 3.4) * k; }
    if (this.trail) {
      const u = (this.trail.material as ShaderMaterial).uniforms;
      this.trail.visible = car.v > 5;
      u.uTime.value = time + car.lane;
      // Atrás da pessoa a nuvem é curta, para não cobrir a câmera.
      u.uLen.value = car.isPlayer ? 3.2 : 13;
      u.uK.value = Math.min(1, car.v / 28) * (1 - 0.8 * car.slip);
    }
    this.flame.visible = car.nitroT > 0;
    if (car.nitroT > 0) this.flame.scale.z = 1 + 0.12 * Math.sin(time * 60);
  }
}

const sample = newSample();
