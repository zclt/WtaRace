// Os bichos da Noite do Terror: zumbis, vampiros, lobisomens e morcegos. Cada tipo é uma malha só, repetida em todos os lugares.
import { BufferAttribute, type BufferGeometry, DynamicDrawUsage, InstancedMesh, Matrix4, type MeshBasicMaterial, type Scene, type Vector3 } from 'three';
import { Geo, mix, type Round } from './geo.ts';

type P = [number, number, number];
export type Kind = 'man' | 'woman' | 'farmer' | 'vampire' | 'howler' | 'runner' | 'bat';

const ROT = 0x9dbb78, BLOOD = 0x8a1a1c, HAIR = 0x2c261f, PALE = 0xe4e2ea, SUIT = 0x2c2838, FUR = 0x7a5f4a, MANE = 0x4c3a2e, BELLY = 0xa48a6c, CLAW = 0xeae0c8;

/** Construtor econômico: as mesmas peças com menos lados, para quem está longe. */
class Rough extends Geo {
  override cone(x: number, y: number, z: number, w: number, h: number, d: number, color: number, opt: Round = {}): this {
    return super.cone(x, y, z, w, h, d, color, { ...opt, n: Math.min(opt.n ?? 9, 4) });
  }
  override blob(x: number, y: number, z: number, w: number, h: number, d: number, color: number, opt: Parameters<Geo['blob']>[7] = {}): this {
    return super.blob(x, y, z, w, h, d, color, { ...opt, n: Math.max(w, h, d) < 0.25 ? 3 : 5, rings: Math.max(w, h, d) < 0.25 ? 2 : 3 });
  }
}
let rough = false;
const draw = (light: P): Geo => new (rough ? Rough : Geo)(() => light).place(0, 0, 0, 0, 1);

/** Quanto cada ponto se mexe: direção e fase, conforme onde ele fica no corpo. */
function moving(g: Geo, sway: (x: number, y: number, z: number) => [number, number, number, number]): BufferGeometry {
  const geo = g.build(), p = geo.getAttribute('position'), out = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) out.set(sway(p.getX(i), p.getY(i), p.getZ(i)), i * 4);
  geo.setAttribute('aSway', new BufferAttribute(out, 4));
  return geo;
}

/** Olhos que brilham no escuro. */
function eyes(g: Geo, x: number, y: number, z: number, s: number, color: number): void {
  for (const q of [-1, 1]) g.blob(q * x, y, z, s, s, s * 0.7, color, { n: 6, rings: 3, lit: false });
}

/** Zumbi que anda de braços esticados, com a roupa rasgada. A frente é +z. */
function zombie(light: P, kind: 'man' | 'woman' | 'farmer'): BufferGeometry {
  const g = draw(light), dress = kind === 'woman';
  const shirt = { man: 0xd6d2c4, woman: 0xb27a9a, farmer: 0xc2523c }[kind], legs = { man: 0x4a5670, woman: ROT, farmer: 0x4f74b0 }[kind], old = (c: number) => mix(c, 0x5a5438, 0.3);
  for (const q of [-1, 1]) {
    g.cone(q * 0.15, 0.08, 0, 0.19, 0.8, 0.21, old(legs), { tw: 0.25, td: 0.27, n: 7 });
    g.blob(q * 0.15, -0.02, 0.07, 0.2, 0.17, 0.36, q > 0 ? 0x33291f : ROT, { n: 7, rings: 3 });
  }
  g.cone(0, 0.82, 0, 0.46, 0.64, 0.3, old(shirt), { tw: 0.58, td: 0.32, tz: 0.08, sq: 2.6, n: 10, foot: mix(old(shirt), BLOOD, 0.45) });
  if (dress) g.cone(0, 0.38, 0, 0.72, 0.52, 0.6, old(shirt), { tw: 0.44, td: 0.3, n: 10, foot: 0x5a4450 });
  if (kind === 'farmer') {
    g.box(0, 0.8, 0.17, 0.36, 0.46, 0.08, old(legs), { tz: 0.06 });
    for (const q of [-0.15, 0.15]) g.box(q, 1.22, 0.23, 0.06, 0.26, 0.05, old(legs), { tz: -0.02 });
  }
  g.blob(0.08, 1.02, 0.17, 0.24, 0.3, 0.1, BLOOD, { n: 6, rings: 3 });
  // Braços esticados, um mais baixo que o outro
  for (const [q, y, dy] of [[-1, 1.33, 0.05], [1, 1.28, -0.22]]) {
    const cuts = 4, at = (u: number): P => [q * (0.33 - 0.05 * u), y + dy * u, 0.1 + 0.72 * u];
    for (let i = 0; i < cuts; i++) {
      const [x, Y, z] = at((i + 0.5) / cuts), w = 0.17 - i * 0.018;
      g.blob(x, Y - w / 2, z, w, w, 0.3, i < 2 ? old(shirt) : ROT, { n: 6, rings: 4 });
    }
    const [x, Y, z] = at(1);
    g.blob(x, Y - 0.06, z + 0.06, 0.15, 0.1, 0.18, ROT, { n: 6, rings: 3 });
    for (const f of [-0.05, 0, 0.05]) g.box(x + f, Y - 0.05, z + 0.12, 0.03, 0.035, 0.16, mix(ROT, 0x3a3a24, 0.25));
  }
  // Cabeça tombada para um lado
  g.cone(0, 1.42, 0.08, 0.17, 0.16, 0.17, ROT, { n: 7, tx: 0.03 });
  g.blob(0.05, 1.5, 0.12, 0.33, 0.4, 0.36, ROT, { n: 9, rings: 6, foot: mix(ROT, 0x3a4a2a, 0.3) });
  g.blob(0.05, 1.53, 0.3, 0.17, 0.11, 0.07, 0x2a1214, { n: 7, rings: 3 });
  g.place(-0.05, 0, 0, 0, 1);
  eyes(g, 0.075, 1.68, 0.27, 0.085, 0xf4ffa0);
  g.place(0, 0, 0, 0, 1);
  if (kind === 'farmer') g.cone(0.05, 1.8, 0.1, 0.66, 0.05, 0.66, 0xb89a50, { n: 11 }).cone(0.05, 1.84, 0.1, 0.36, 0.18, 0.36, 0xc4a65a, { tw: 0.26, td: 0.26, n: 9 });
  else g.blob(0.05, 1.72, 0.08, 0.36, 0.22, 0.38, HAIR, { n: 8, rings: 4, lump: 0.12 });
  if (dress) g.blob(0.04, 1.25, -0.06, 0.36, 0.6, 0.2, HAIR, { n: 7, rings: 4, lump: 0.1 });
  return moving(g, (x, y, z) => {
    if (y < 0.86) { const k = 1 - Math.max(0, y) / 0.86; return dress && y > 0.36 ? [0.04 * k, 0, 0, 1] : [0, 0.05 * k, 0.24 * k, x > 0 ? 0 : Math.PI]; }
    if (z > 0.24 && y < 1.46) return [0.05 * (y - 0.8), 0.13 * (z - 0.2), 0, x > 0 ? 0.6 : 2.2];
    return [0.09 * (y - 0.86), 0, 0.03 * (y - 0.86), 0];
  });
}

/** Vampiro de capa aberta, com o forro vermelho para a frente. */
function vampire(light: P): BufferGeometry {
  const g = draw(light), N = 14;
  for (const q of [-1, 1]) {
    g.cone(q * 0.13, 0.05, 0, 0.2, 0.92, 0.22, SUIT, { tw: 0.24, td: 0.25, n: 7 }).blob(q * 0.13, 0, 0.07, 0.18, 0.13, 0.36, 0x18161e, { n: 7, rings: 3 });
    // Braços abertos, que seguram as pontas da capa
    for (let i = 0; i < 4; i++) g.blob(q * (0.34 + i * 0.2), 1.36 + i * 0.045, 0.05 + i * 0.02, 0.32, 0.16 - i * 0.01, 0.17, SUIT, { n: 6, rings: 4 });
    g.blob(q * 1.1, 1.5, 0.12, 0.2, 0.13, 0.13, PALE, { n: 6, rings: 3 });
  }
  g.cone(0, 0.93, 0, 0.44, 0.58, 0.28, SUIT, { tw: 0.6, td: 0.32, sq: 2.6, n: 10 });
  g.box(0, 1, 0.13, 0.12, 0.48, 0.06, 0xf4f2f4, { tw: 0.26 }).box(0, 1.4, 0.18, 0.2, 0.07, 0.04, 0xd2202c).blob(0, 1.22, 0.17, 0.09, 0.1, 0.05, 0xffc83c, { n: 6, rings: 3 });
  // Capa: da mão ao chão, com a barra recortada; gola alta atrás da cabeça
  const cape = (u: number, v: number, back: number): P => {
    const a = u * 2 - 1, top = 1.52 + 0.06 * Math.abs(a), low = 0.1 + 0.26 * Math.abs(Math.sin(u * Math.PI * 4)) + 0.3 * a * a;
    return [a * (1.14 - 0.12 * v), top + (low - top) * v, -0.16 + 0.24 * a * a - 0.3 * v * (1 - a * a) - back + 0.05 * Math.sin(u * Math.PI * 8) * v];
  };
  const W = (p: P): P => g.spot(p), front: P = [0, 1, 9], behind: P = [0, 1, -9];
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) {
    const q = (back: number): [P, P, P, P] => [W(cape(i / N, k / 3, back)), W(cape((i + 1) / N, k / 3, back)), W(cape((i + 1) / N, (k + 1) / 3, back)), W(cape(i / N, (k + 1) / 3, back))];
    g.quad(...q(0), mix(0xe0283a, 0x7a1024, k / 4 + (i % 2) * 0.12), W(behind));
    g.quad(...q(0.05), i % 2 ? 0x2a2436 : 0x352e44, W(front));
  }
  for (const q of [-1, 1]) {
    const r = (x: number, y: number, z: number): P => W([q * x, y, z]);
    g.quad(r(0, 1.45, -0.16), r(0.3, 1.45, 0.02), r(0.42, 1.95, -0.02), r(0.1, 1.72, -0.2), 0xc42236, W(behind));
    g.quad(r(0, 1.45, -0.2), r(0.32, 1.45, -0.02), r(0.44, 1.96, -0.06), r(0.1, 1.72, -0.24), 0x2a2436, W(front));
  }
  g.cone(0, 1.46, 0, 0.16, 0.14, 0.16, PALE, { n: 7 }).blob(0, 1.53, 0.03, 0.31, 0.42, 0.34, PALE, { n: 10, rings: 6, foot: 0xc4c0d0 });
  // Cabelo para trás, com o bico na testa
  g.blob(0, 1.72, -0.03, 0.35, 0.27, 0.38, 0x1c1822, { n: 9, rings: 4 }).box(0, 1.8, 0.16, 0.02, 0.09, 0.04, 0x1c1822, { tw: 0.16 });
  eyes(g, 0.07, 1.73, 0.185, 0.065, 0xff3020);
  g.box(0, 1.61, 0.17, 0.13, 0.025, 0.03, 0x7a1420);
  for (const q of [-0.04, 0.04]) g.box(q, 1.56, 0.185, 0.008, 0.055, 0.01, 0xffffff, { tw: 0.03, td: 0.02 });
  return moving(g, (x, y, z) => {
    const wide = Math.abs(x), k = Math.max(0, 1.4 - y);
    return z < 0.02 && (wide > 0.3 || z < -0.17) ? [0, 0.03 * k, 0.16 * k, wide * 2.4] : [0, 0, 0, 0];
  });
}

/** Orelha, focinho e dentes: a cabeça do lobisomem. `up` inclina o focinho para o céu. */
function wolfHead(g: Geo, y: number, z: number, up: number): void {
  const c = Math.cos(up), s = Math.sin(up), at = (h: number, f: number): [number, number] => [y + h * c + f * s, z + f * c - h * s];
  const ball = (x: number, h: number, f: number, w: number, tall: number, long: number, color: number, lit = true) => { const [Y, Z] = at(h, f); g.blob(x, Y - tall / 2, Z, w, tall, long, color, { n: 8, rings: 5, lit }); };
  ball(0, 0, 0, 0.44, 0.44, 0.46, FUR);
  for (let i = 0; i < 4; i++) ball(0, -0.02 - i * 0.012, 0.2 + i * 0.1, 0.25 - i * 0.03, 0.2 - i * 0.022, 0.2, i < 3 ? BELLY : MANE);
  for (let i = 0; i < 3; i++) ball(0, -0.17 - i * 0.05, 0.16 + i * 0.09, 0.19 - i * 0.03, 0.1, 0.17, i ? BELLY : 0x7a1a20);
  ball(0, 0.04, 0.52, 0.1, 0.09, 0.09, 0x17120f);
  for (const q of [-1, 1]) {
    ball(q * 0.115, 0.09, 0.19, 0.085, 0.07, 0.07, 0xffc21a, false);
    for (const f of [0.3, 0.44]) ball(q * 0.07, -0.1, f, 0.035, 0.09, 0.035, CLAW);
    const [Y, Z] = at(0.12, -0.04), [Y1, Z1] = at(0.46, -0.1);
    g.cone(q * 0.15, Y, Z, 0.17, Math.max(0.06, Y1 - Y), 0.12, MANE, { tw: 0.02, td: 0.02, tx: q * 0.05, tz: Z1 - Z, n: 5 });
  }
}

/** Lobisomem de pé, uivando para a lua. */
function howler(light: P): BufferGeometry {
  const g = draw(light);
  for (const q of [-1, 1]) {
    // Pernas de lobo: coxa, canela para trás e pata
    g.cone(q * 0.26, 0.62, 0.12, 0.24, 0.5, 0.28, FUR, { tw: 0.4, td: 0.46, tz: -0.14, n: 8 });
    g.cone(q * 0.27, 0.22, -0.16, 0.15, 0.46, 0.17, MANE, { tw: 0.23, td: 0.26, tz: 0.26, n: 7 });
    g.cone(q * 0.27, 0, -0.1, 0.17, 0.26, 0.17, MANE, { tw: 0.15, td: 0.15, tz: -0.05, n: 7 }).blob(q * 0.27, -0.04, 0.02, 0.24, 0.15, 0.44, FUR, { n: 7, rings: 3 });
    for (const f of [-0.07, 0, 0.07]) g.cone(q * 0.27 + f, 0, 0.2, 0.045, 0.07, 0.06, CLAW, { tw: 0.01, td: 0.01, tz: 0.08, n: 4 });
    // Braços abertos para baixo, com garras
    g.cone(q * 0.68, 1.12, 0.12, 0.2, 0.56, 0.22, FUR, { tw: 0.3, td: 0.32, tx: -q * 0.2, tz: -0.08, n: 8 });
    g.cone(q * 0.74, 0.7, 0.36, 0.19, 0.46, 0.2, MANE, { tw: 0.2, td: 0.22, tx: -q * 0.05, tz: -0.24, n: 7 }).blob(q * 0.74, 0.56, 0.38, 0.22, 0.24, 0.2, MANE, { n: 7, rings: 4 });
    for (const f of [-0.07, 0, 0.07]) g.cone(q * 0.74 + f, 0.4, 0.45, 0.01, 0.2, 0.01, CLAW, { tw: 0.05, td: 0.05, tz: -0.05, n: 4 });
    // Tufos nos ombros
    for (let i = 0; i < 3; i++) g.cone(q * (0.34 + i * 0.09), 1.62 - i * 0.08, -0.04 - i * 0.04, 0.22, 0.26, 0.2, MANE, { tw: 0.02, td: 0.02, tx: q * 0.1, tz: -0.14, n: 5 });
  }
  g.cone(0, 0.98, -0.02, 0.5, 0.44, 0.4, FUR, { tw: 0.66, td: 0.48, n: 10 }).cone(0, 1.4, -0.02, 0.68, 0.4, 0.5, FUR, { tw: 0.62, td: 0.42, n: 10 });
  g.blob(0, 1.02, 0.12, 0.42, 0.74, 0.3, BELLY, { n: 9, rings: 5 });
  g.cone(0, 1.7, -0.02, 0.5, 0.3, 0.44, MANE, { tw: 0.36, td: 0.36, tz: -0.02, n: 8 });
  wolfHead(g, 2.1, 0.06, 0.6);
  for (let i = 0; i < 4; i++) g.blob(0, 0.86 - i * 0.1, -0.3 - i * 0.14, 0.16 + (i % 3) * 0.05, 0.2, 0.26, i < 3 ? FUR : MANE, { n: 6, rings: 4 });
  return moving(g, (_, y, z) => z < -0.26 && y < 1 ? [0.35 * (-0.26 - z), 0, 0, 0] : y > 1.55 ? [0.03 * (y - 1.55), 0, 0.09 * (y - 1.55), 1] : [0, 0, 0, 0]);
}

/** Lobisomem correndo de quatro. */
function runner(light: P): BufferGeometry {
  const g = draw(light);
  g.blob(0, 0.86, 0.42, 0.66, 0.66, 0.86, FUR, { n: 9, rings: 6 }).blob(0, 0.88, -0.18, 0.5, 0.5, 0.96, FUR, { n: 9, rings: 6 }).blob(0, 0.84, -0.66, 0.52, 0.54, 0.62, FUR, { n: 9, rings: 5 });
  g.blob(0, 0.78, 0.2, 0.4, 0.4, 1, BELLY, { n: 8, rings: 4 }).blob(0, 1.12, 0.72, 0.5, 0.5, 0.6, MANE, { n: 8, rings: 5 });
  for (let i = 0; i < 6; i++) g.cone(0, 1.42 - i * 0.03 - (i === 0 ? 0.08 : 0), 0.62 - i * 0.22, 0.26, 0.24, 0.24, MANE, { tw: 0.02, td: 0.02, tz: -0.2, n: 5 });
  wolfHead(g, 1.42, 1.06, 0.05);
  for (const q of [-1, 1]) for (const [z, w] of [[0.52, 0.23], [-0.7, 0.28]]) {
    g.cone(q * 0.26, 0.46, z, w * 0.75, 0.56, w * 0.85, FUR, { tw: w * 1.15, td: w * 1.4, n: 7 }).cone(q * 0.26, 0.05, z - 0.02, w * 0.55, 0.45, w * 0.6, MANE, { tw: w * 0.7, td: w * 0.75, n: 6 });
    g.blob(q * 0.26, -0.03, z + 0.09, 0.21, 0.14, 0.34, MANE, { n: 6, rings: 3 });
  }
  for (let i = 0; i < 4; i++) g.blob(0, 1.02 + i * 0.05, -1 - i * 0.17, 0.17 + (i % 3) * 0.05, 0.2, 0.3, i < 3 ? FUR : MANE, { n: 6, rings: 4 });
  return moving(g, (x, y, z) => {
    if (y < 0.8 && Math.abs(x) > 0.1) { const k = (0.8 - y) / 0.8; return [0, 0.1 * k, 0.55 * k, (z > 0 ? 0 : Math.PI * 0.85) + (x > 0 ? 0 : 0.7)]; }
    return [0, 0.09 * (z > 0 ? 1 : -0.6), 0, 1.2];
  });
}

/** Morcego de asas abertas. */
function bat(light: P): BufferGeometry {
  const g = draw(light), dark = 0x3a3044, web = 0x5c4660, below: P = [0, -50, 0];
  g.blob(0, -0.12, 0, 0.2, 0.24, 0.42, dark, { n: 7, rings: 4 }).blob(0, 0, 0.2, 0.19, 0.18, 0.19, dark, { n: 7, rings: 4 });
  for (const q of [-1, 1]) {
    g.cone(q * 0.06, 0.13, 0.2, 0.07, 0.14, 0.05, dark, { tw: 0.01, td: 0.01, n: 4 });
    const w = (x: number, z: number): P => g.spot([q * x, 0.02, z]);
    for (const [a, b, c, k] of [[w(0.05, 0.14), w(0.6, 0.3), w(0.07, -0.16), web], [w(0.6, 0.3), w(0.5, -0.2), w(0.07, -0.16), web], [w(0.6, 0.3), w(1.2, 0.05), w(0.5, -0.2), dark], [w(1.2, 0.05), w(0.95, -0.26), w(0.5, -0.2), dark]] as [P, P, P, number][]) g.tri(a, b, c, k, below);
  }
  eyes(g, 0.045, 0.07, 0.29, 0.04, 0xff4a30);
  return moving(g, (x) => [0, 0.55 * (Math.abs(x) / 1.2) ** 1.3 - 0.05, 0, 0]);
}

const MAKE: Record<Kind, (light: P) => BufferGeometry> = {
  man: (l) => zombie(l, 'man'), woman: (l) => zombie(l, 'woman'), farmer: (l) => zombie(l, 'farmer'), vampire, howler, runner, bat,
};
/** Ritmo do balanço de cada tipo, em radianos por segundo. */
const PACE: Record<Kind, number> = { man: 3, woman: 2.7, farmer: 3.3, vampire: 1.9, howler: 1.6, runner: 11, bat: 15 };

/** Um bicho: tamanho e, para cada instante, onde está e para onde olha (radianos; 0 é +z). */
export interface Monster { kind: Kind; size: number; near: P; reach: number; at: (time: number, eye: Vector3) => [number, number, number, number]; }

/** Até onde vale a malha completa, em metros. */
const CLOSE = 38;

export class Monsters {
  /** Cada tipo tem uma malha para perto e outra, mais simples, para longe. */
  private readonly sets: { near: InstancedMesh; far: InstancedMesh; list: Monster[] }[] = [];

  /** `dress` prepara o material de cada tipo: luz do lugar, faróis e balanço. */
  constructor(scene: Scene, list: Monster[], light: P, dress: (speed: number) => MeshBasicMaterial) {
    for (const kind of Object.keys(MAKE) as Kind[]) {
      const own = list.filter((m) => m.kind === kind);
      if (!own.length) continue;
      const material = dress(PACE[kind]), [near, far] = [false, true].map((simple) => {
        rough = simple;
        const mesh = new InstancedMesh(MAKE[kind](light), material, own.length);
        mesh.instanceMatrix.setUsage(DynamicDrawUsage);
        mesh.frustumCulled = false; // andam pelo mapa
        mesh.renderOrder = 2;
        scene.add(mesh);
        return mesh;
      });
      this.sets.push({ near, far, list: own });
    }
    rough = false;
  }

  /** Só entram no desenho os que estão a menos de `far` metros. */
  update(time: number, eye: Vector3, far: number): void {
    for (const { near, far: small, list } of this.sets) {
      let n = 0, f = 0;
      for (const m of list) {
        if (Math.hypot(m.near[0] - eye.x, m.near[2] - eye.z) > far + m.reach) continue;
        const [x, y, z, a] = m.at(time, eye), c = Math.cos(a) * m.size, s = Math.sin(a) * m.size;
        const close = Math.hypot(x - eye.x, z - eye.z) < CLOSE;
        (close ? near : small).setMatrixAt(close ? n++ : f++, spot.set(c, 0, s, x, 0, m.size, 0, y, -s, 0, c, z, 0, 0, 0, 1));
      }
      for (const [mesh, count] of [[near, n], [small, f]] as const) {
        mesh.count = count;
        mesh.visible = count > 0;
        if (count) mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }
}
const spot = new Matrix4();
