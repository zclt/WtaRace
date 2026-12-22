// Carro esportivo inventado (Sabiá GT). Uma malha por carro, mais freio e chama do nitro.
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial } from 'three';
import { Geo, mix } from './geo.ts';
import type { Car } from './sim.ts';
import { newSample, shoulderDrop, type Track, type TrackDef } from './track.ts';

const paint = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
const red = new MeshBasicMaterial({ color: 0xff2a1a });
const tail = new MeshBasicMaterial({ color: 0xa81510 });
const beam = new MeshBasicMaterial({ vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false, side: DoubleSide });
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
let sprayGeo: BufferGeometry | null = null;
/** Neve levantada pelas rodas de trás. */
function spray(): BufferGeometry {
  const g = new Geo().place(0, 0, 0);
  for (const s of [-1, 1]) for (let i = 0; i < 26; i++) {
    // Pelotas pequenas em leque: quanto mais longe do pneu, mais altas e abertas.
    const f = (i + 1) / 26, a = (i * 0.618) % 1, b = (i * 0.414) % 1, r = 0.09 + 0.13 * ((i * 0.732) % 1);
    g.box(s * (0.9 + (a - 0.35) * f * 1.6), 0.05 + b * f * 1.5, -1.9 - f * 2.6, r, r, r, [0xffffff, 0xe6e4f6, 0xfbe9e4][i % 3], { tw: r * 0.5, td: r * 0.5, lit: false });
  }
  return g.build();
}
let flameGeo: BufferGeometry | null = null;

function body(color: number, night: boolean, snow: boolean): BufferGeometry {
  const g = new Geo(night ? [0.74, 0.76, 0.92] : snow ? [0.98, 0.9, 0.94] : undefined).place(0, 0, 0), dark = mix(color, 0x000000, 0.35), black = 0x1c1e26, glass = 0x27384d;
  // Sombra simples no chão
  g.quad([-1.15, 0.04, -2.35], [1.15, 0.04, -2.35], [1.15, 0.04, 2.35], [-1.15, 0.04, 2.35], night ? 0x0d0e18 : snow ? 0x2c2d42 : 0x24262e, [0, -50, 0], false);
  g.box(0, 0.24, 0, 1.92, 0.3, 4.3, dark, { tw: 1.96, td: 4.4 });
  g.box(0, 0.54, -0.95, 1.94, 0.34, 2.4, color, { tw: 1.76, td: 2.2, tz: 0.05 }); // traseira
  g.box(0, 0.54, 1.2, 1.94, 0.2, 2, color, { tw: 1.7, td: 1.7, tz: -0.15 }); // capô
  g.box(0, 0.74, 0.95, 0.5, 0.1, 1.3, 0xffffff, { tw: 0.36, td: 1 }); // faixa do capô
  g.box(0, 0.8, -0.35, 1.62, 0.46, 2.1, glass, { tw: 1.16, td: 0.95, tz: -0.12, top: color }); // cabine
  g.box(0, 1.26, -0.47, 0.42, 0.02, 0.95, 0xffffff);
  g.box(0, 0.88, -1.62, 1.3, 0.05, 0.75, black); // grade do motor
  for (const s of [-1, 1]) {
    g.box(s * 0.72, 0.86, -1.95, 0.1, 0.32, 0.25, dark);
    g.box(s * 0.62, 0.56, -2.2, 0.55, 0.17, 0.06, 0x8f1a14, { lit: !night }); // lanternas
    g.box(s * 0.66, 0.56, 2.08, 0.42, 0.13, 0.1, 0xfff6cf, { lit: !night }); // faróis
    g.box(s * 0.35, 0.3, -2.24, 0.18, 0.13, 0.12, 0xb8bcc8); // escapes
    g.wheel(s * 0.9, 0.35, 1.35, 0.35, 0.3, black, 0xc9ccd6);
    g.wheel(s * 0.9, 0.38, -1.35, 0.38, 0.36, black, 0xc9ccd6);
  }
  g.box(0, 1.17, -2, 1.9, 0.07, 0.42, color); // aerofólio
  g.box(0, 0.54, -2.18, 0.5, 0.17, 0.05, 0xfaf3e3); // placa
  return g.build();
}

export class CarView {
  readonly root = new Group();
  private readonly brake: Mesh;
  private readonly flame: Mesh;
  private readonly spray: Mesh | null = null;
  private readonly skin: MeshBasicMaterial | null;
  private yaw = 0;

  private readonly night: boolean;

  constructor(color: number, theme: TrackDef['theme'] = 'coast') {
    const mine = theme === 'mine', night = theme === 'city' || mine, snow = theme === 'snow';
    this.night = night;
    if (!brakeGeo) {
      const g = new Geo().place(0, 0, 0);
      for (const s of [-1, 1]) g.box(s * 0.62, 0.55, -2.25, 0.6, 0.2, 0.05, 0xffffff, { lit: false });
      brakeGeo = g.build();
      for (const s of [-1, 1]) {
        g.box(s * 0.35, 0.22, -2.75, 0.02, 0.28, 1, 0xff8a1f, { tw: 0.02, lit: false });
        g.box(s * 0.35, 0.26, -2.6, 0.3, 0.2, 0.7, 0x8fd6ff, { tw: 0.2, lit: false });
        g.box(s * 0.35, 0.3, -3.1, 0.14, 0.12, 0.8, 0xffb02e, { lit: false });
      }
      flameGeo = g.build();
    }
    this.brake = new Mesh(brakeGeo, red);
    this.flame = new Mesh(flameGeo!, paint);
    // Na mina cada carro tem a sua luz, que muda ao passar pelas luminárias.
    this.skin = mine ? paint.clone() : null;
    this.root.add(new Mesh(body(color, night, snow), this.skin ?? paint), this.brake, this.flame);
    if (night) {
      const light = new Mesh(beamGeo ??= headlights(), beam);
      light.renderOrder = 14;
      this.root.add(light);
    }
    if (snow) {
      this.spray = new Mesh(sprayGeo ??= spray(), paint);
      this.root.add(this.spray);
    }
    this.root.rotation.order = 'YXZ';
    this.root.renderOrder = 0;
  }

  /** Luz do lugar por onde o carro passa. */
  tint([r, g, b]: [number, number, number]): void { this.skin?.color.setRGB(r, g, b); }

  update(car: Car, track: Track, time: number): void {
    const p = track.at(car.dist, sample), h = Math.hypot(p.tx, p.tz), r = this.root;
    const shake = car.offroad && car.v > 4 ? Math.sin(time * 55 + car.color) * 0.05 : 0;
    r.position.set(p.x - (p.tz / h) * car.x, p.y + shoulderDrop(car.x) + Math.max(0, shake), p.z + (p.tx / h) * car.x);
    this.yaw += (car.steer * 0.17 * Math.min(1, car.v / 15) - this.yaw) * 0.25;
    r.rotation.set(Math.asin(p.ty), Math.atan2(-p.tx, -p.tz) - this.yaw - car.skid, car.steer * 0.035 + shake * 0.4);
    // À noite as lanternas ficam sempre acesas e brilham mais na freada.
    this.brake.visible = car.braking || this.night;
    this.brake.material = car.braking ? red : tail;
    if (this.spray) {
      this.spray.visible = car.slip > 0.15 && car.v > 6;
      const k = car.slip * Math.min(1, car.v / 30) * (0.85 + 0.25 * Math.sin(time * 47 + car.color));
      this.spray.scale.set(1, k, 0.75 + 0.35 * k);
    }
    this.flame.visible = car.nitroT > 0;
    if (car.nitroT > 0) this.flame.scale.z = 1 + 0.12 * Math.sin(time * 60);
  }
}

const sample = newSample();
