// O que nada em volta do túnel submerso (baleias, tubarões, cardumes) e as gaivotas. O balanço do corpo é calculado no vídeo.
import { BufferAttribute, type BufferGeometry, InstancedMesh, Matrix4, type Material, Quaternion, Vector3, Euler } from 'three';
import { Geo, gridNormals, mix, type Tone } from './geo.ts';

type P = [number, number, number];
/** Corte do corpo, da cauda para a cabeça: z, altura do meio, meia largura e meia altura. */
type Ring = [number, number, number, number];

/** Quanto cada ponto balança, e em que momento: `f` devolve o deslocamento e a fase. */
export function sway(g: BufferGeometry, f: (p: P) => [number, number, number, number]): BufferGeometry {
  const at = g.getAttribute('position'), out = new Float32Array(at.count * 4);
  for (let i = 0; i < at.count; i++) out.set(f([at.getX(i), at.getY(i), at.getZ(i)]), i * 4);
  g.setAttribute('aSway', new BufferAttribute(out, 4));
  return g;
}

/** Corpo liso em volta dos cortes, de barriga clara. */
function body(g: Geo, rings: Ring[], top: number, belly: number, line: number, n = 12): void {
  const rows = rings.map(([z, y, w, h]) => Array.from({ length: n + 1 }, (_, j): P => { const a = ((j % n) / n) * Math.PI * 2 - Math.PI / 2; return [Math.cos(a) * w, y + Math.sin(a) * h, z]; }));
  g.sheet(rows, gridNormals(rows), (i, j) => { const s = Math.sin(((j % n) / n) * Math.PI * 2 - Math.PI / 2); return s < line ? belly : mix(top, 0xffffff, s > 0.6 ? 0.1 : i % 2 ? 0.03 : 0); }, (i) => [0, rings[i][1], rings[i][0] + 0.01]);
}
/** Nadadeira triangular, vista dos dois lados. */
const fin = (g: Geo, a: P, b: P, c: P, color: number) => { g.leaf(a, b, c, color); };

/** Baleia-jubarte de 15 m, de nadadeiras compridas. A cabeça fica para +z. */
export function whale(tone: Tone): BufferGeometry {
  const g = new Geo(tone).place(0, 0, 0, 0, 1), top = 0x3f5a72, pale = 0xe6eeee;
  body(g, [[-7.4, 0.1, 0.1, 0.1], [-6.2, 0.1, 0.28, 0.36], [-4.6, 0.06, 0.6, 0.72], [-2.6, 0, 1.08, 1.16], [-0.4, 0, 1.48, 1.48], [1.8, -0.05, 1.66, 1.6], [3.8, -0.1, 1.52, 1.4], [5.4, -0.12, 1.18, 1.04], [6.6, -0.14, 0.74, 0.6], [7.2, -0.14, 0.3, 0.22], [7.35, -0.14, 0.03, 0.03]], top, pale, -0.3, 16);
  for (const q of [-1, 1]) {
    // Cauda larga, nadadeira comprida e clara, olho e boca
    fin(g, [0, 0.12, -6.8], [q * 2.9, 0.2, -8.6], [0, 0.12, -7.9], top); fin(g, [0, 0.12, -6.3], [q * 1.2, 0.16, -7.1], [q * 2.9, 0.2, -8.6], mix(top, 0xffffff, 0.08));
    fin(g, [q * 1.35, -0.55, 3.5], [q * 3.6, -1.5, 2.2], [q * 1.4, -0.6, 2.2], pale); fin(g, [q * 3.6, -1.5, 2.2], [q * 5, -2.1, 0.4], [q * 1.4, -0.6, 2.2], mix(pale, top, 0.25));
    g.blob(q * 1.22, -0.28, 5, 0.2, 0.2, 0.26, 0x10161c, { n: 6, rings: 3 });
    // Sulcos da garganta
    for (let k = 0; k < 4; k++) g.box(q * (0.2 + k * 0.32), -1.66 + k * 0.1 + k * k * 0.035, 3.3, 0.05, 0.06, 4.2 - k * 0.5, 0xa9bcc4, { tz: 0.2 });
  }
  fin(g, [0, 1.1, -1.6], [0, 1.9, -2.9], [0, 0.95, -3.1], top);
  return sway(g.build(), ([x, , z]) => { const u = Math.max(0, (4 - z) / 12); return [0, 0.95 * u * u - (Math.abs(x) > 2 && z > 0 ? 0.5 * (Math.abs(x) - 2) : 0), 0, z * 0.32]; });
}

/** Tubarão de 5 m. */
export function shark(tone: Tone): BufferGeometry {
  const g = new Geo(tone).place(0, 0, 0, 0, 1), top = 0x587286, pale = 0xeaf0f0;
  body(g, [[-2.35, 0.16, 0.04, 0.09], [-1.7, 0.1, 0.13, 0.2], [-0.8, 0.04, 0.29, 0.4], [0.3, 0, 0.44, 0.54], [1.2, 0, 0.42, 0.48], [2, 0, 0.29, 0.32], [2.55, 0.03, 0.13, 0.13], [2.72, 0.04, 0.02, 0.02]], top, pale, -0.25, 10);
  fin(g, [0, 0.44, 0.75], [0, 1.25, -0.25], [0, 0.42, -0.2], top);
  fin(g, [0, 0.2, -2], [0, 1.2, -3.1], [0, 0.12, -2.45], top); fin(g, [0, 0.12, -2.05], [0, -0.55, -2.75], [0, 0.12, -2.45], top);
  for (const q of [-1, 1]) {
    fin(g, [q * 0.36, -0.18, 1.05], [q * 1.5, -0.55, 0.05], [q * 0.36, -0.2, 0.35], mix(top, 0xffffff, 0.06));
    fin(g, [q * 0.2, -0.2, -0.9], [q * 0.55, -0.4, -1.4], [q * 0.15, -0.15, -1.3], top);
    g.blob(q * 0.3, 0.05, 1.98, 0.09, 0.1, 0.1, 0x0c1014, { n: 5, rings: 3 });
    for (let k = 0; k < 3; k++) g.box(q * 0.43, -0.14, 1.25 + k * 0.13, 0.05, 0.3, 0.035, 0x34485a);
  }
  g.box(0, -0.2, 2.12, 0.36, 0.05, 0.22, 0x5a2f38);
  return sway(g.build(), ([, , z]) => { const u = Math.max(0, (1.6 - z) / 4.4); return [0.55 * u * u, 0, 0, z * 0.9]; });
}

/** Cardume em uma malha só. */
export function school(tone: Tone, rnd: () => number, n: number, colors: number[], long: number): BufferGeometry {
  const g = new Geo(tone);
  for (let i = 0; i < n; i++) {
    const a = rnd() * 6.283, r = Math.sqrt(rnd()), l = long * (0.8 + rnd() * 0.4), c = colors[i % colors.length], dark = mix(c, 0x1a3a58, 0.45);
    g.place(Math.cos(a) * r * 3.4, (rnd() - 0.5) * 4.4 * Math.sqrt(1 - r * r * 0.7), (rnd() - 0.5) * 11, (rnd() - 0.5) * 0.24, 1);
    const nose: P = g.spot([0, 0, l / 2]), end: P = g.spot([0, 0, -l * 0.34]), up = g.spot([0, l * 0.2, 0.05]), low = g.spot([0, -l * 0.2, 0.05]), sides = [g.spot([l * 0.09, 0, 0.05]), g.spot([-l * 0.09, 0, 0.05])], mid = g.spot([0, 0, 0]);
    for (const s of sides) { g.tri(nose, up, s, dark, mid); g.tri(nose, low, s, c, mid); g.tri(end, up, s, dark, mid); g.tri(end, low, s, c, mid); }
    g.leaf([0, 0, -l * 0.3], [0, l * 0.2, -l * 0.58], [0, -l * 0.2, -l * 0.58], c);
  }
  return sway(g.build(), ([x, y, z]) => [0.1, 0, 0, z * 1.4 + x + y]);
}

/** Raia que bate as asas. */
export function ray(tone: Tone): BufferGeometry {
  const g = new Geo(tone).place(0, 0, 0, 0, 1), top = 0x2f4458, pale = 0xdfe8ea;
  for (const q of [-1, 1]) {
    g.leaf([0, 0.16, 1.5], [q * 1.4, 0.05, 0.5], [0, 0.2, -1.3], top); g.leaf([q * 1.4, 0.05, 0.5], [q * 2.9, 0, -0.7], [0, 0.2, -1.3], mix(top, 0xffffff, 0.08));
    g.leaf([0, -0.12, 1.5], [q * 1.4, 0, 0.5], [0, -0.12, -1.3], pale); g.leaf([q * 1.4, 0, 0.5], [q * 2.9, -0.03, -0.7], [0, -0.12, -1.3], pale);
    g.leaf([q * 0.25, 0, 1.4], [q * 0.5, -0.05, 2.1], [q * 0.6, 0, 1.2], top);
  }
  g.box(0, 0, -2.5, 0.06, 0.06, 2.6, top);
  return sway(g.build(), ([x]) => [0, 0.32 * Math.abs(x) ** 1.3, 0, -Math.abs(x) * 0.5]);
}

/** Gaivota de asas abertas. */
export function gull(tone: Tone): BufferGeometry {
  const g = new Geo(tone).place(0, 0, 0, 0, 1), white = 0xfafcfc, grey = 0xaeb9c2;
  g.blob(0, -0.12, 0, 0.26, 0.26, 0.95, white, { n: 6, rings: 4 }).cone(0, -0.04, 0.5, 0.07, 0.07, 0.2, 0xf0a030, { n: 4 });
  for (const q of [-1, 1]) { g.leaf([0, 0.05, 0.22], [q * 0.8, 0.16, 0.12], [0, 0.05, -0.2], grey); g.leaf([q * 0.8, 0.16, 0.12], [q * 1.6, 0.05, -0.22], [0, 0.05, -0.2], mix(grey, 0x20242a, 0.25)); }
  g.leaf([0, 0, -0.35], [0.2, 0, -0.72], [-0.2, 0, -0.72], white);
  return sway(g.build(), ([x]) => [0, 0.34 * Math.abs(x), 0, 0]);
}

/** Vários bichos iguais em um desenho só, cada um com a sua posição. */
export class Shoal {
  readonly mesh: InstancedMesh;
  constructor(geo: BufferGeometry, mat: Material, n: number) {
    this.mesh = new InstancedMesh(geo, mat, n);
    this.mesh.frustumCulled = false; // eles se espalham em volta da pista
    this.mesh.renderOrder = 3;
  }
  /** `dir` é a direção em que nada; `roll` inclina para o lado. */
  put(i: number, at: P, dir: P, size: number, roll = 0): void {
    turn.setFromEuler(tilt.set(-Math.atan2(dir[1], Math.hypot(dir[0], dir[2])), Math.atan2(dir[0], dir[2]), roll, 'YXZ'));
    this.mesh.setMatrixAt(i, place.compose(spot.set(...at), turn, scale.setScalar(size)));
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const place = new Matrix4(), turn = new Quaternion(), spot = new Vector3(), scale = new Vector3(), tilt = new Euler();
