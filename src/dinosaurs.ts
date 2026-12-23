// Dinossauros da paisagem: corpos lisos em volta de uma espinha, com pescoço, cauda e asas que balançam no vídeo.
import { BufferAttribute, type BufferGeometry, DoubleSide, MeshBasicMaterial } from 'three';
import { Geo, gridNormals, mix, type Tone } from './geo.ts';

type P = [number, number, number];
export type Kind = 'longneck' | 'grazer' | 'hunter' | 'horned' | 'plated';

/** Um bicho no mundo: posição, para onde olha, tamanho e cor. */
export interface Animal { kind: Kind; at: P; face: [number, number]; size: number; skin: number; belly: number; phase: number; }

/** Corte do corpo: posição na espinha (frente, altura), meia largura e meia altura. */
type Ring = [number, number, number, number];
const TAIL: Ring[] = [[-15, 1.5, 0.07, 0.07], [-11.5, 2.5, 0.28, 0.3], [-8, 3.9, 0.7, 0.8], [-5, 5.1, 1.3, 1.5], [-2, 5.8, 1.9, 2.1], [1.2, 5.8, 1.9, 2.05], [3.8, 6.2, 1.3, 1.5]];
const SPINE: Record<Kind, Ring[]> = {
  longneck: [...TAIL, [5.5, 7.6, 0.85, 0.95], [6.8, 9.8, 0.62, 0.68], [7.7, 12, 0.5, 0.54], [8.5, 13.8, 0.42, 0.46], [9.5, 14.5, 0.48, 0.44], [10.6, 14.3, 0.42, 0.34], [11.5, 14, 0.28, 0.2], [11.7, 13.95, 0.05, 0.05]],
  grazer: [...TAIL, [6, 6.6, 0.88, 0.98], [8.4, 6.6, 0.64, 0.7], [10.6, 5.6, 0.52, 0.56], [12.2, 4.1, 0.44, 0.48], [13.2, 3, 0.48, 0.44], [14, 2.1, 0.42, 0.34], [14.6, 1.4, 0.28, 0.2], [14.7, 1.25, 0.05, 0.05]],
  hunter: [[-9, 3.3, 0.06, 0.06], [-6.5, 3.6, 0.27, 0.32], [-4, 3.8, 0.58, 0.75], [-1.8, 3.9, 0.92, 1.2], [0.3, 4.1, 1.08, 1.35], [2, 4.7, 0.86, 1.05], [3.1, 5.6, 0.6, 0.74], [3.9, 6.15, 0.64, 0.68], [4.8, 6.2, 0.68, 0.68], [5.8, 6.05, 0.5, 0.48], [6.9, 5.95, 0.38, 0.32], [7.2, 5.9, 0.08, 0.08]],
  horned: [[-5, 1.2, 0.05, 0.05], [-3.7, 1.7, 0.34, 0.4], [-2.2, 2.3, 1, 1.1], [0, 2.6, 1.45, 1.45], [1.8, 2.45, 1.2, 1.25], [2.8, 2.35, 0.82, 0.88], [3.6, 2.15, 0.76, 0.76], [4.6, 1.8, 0.5, 0.55], [5.3, 1.5, 0.22, 0.32], [5.5, 1.35, 0.04, 0.05]],
  plated: [[-5.6, 1.7, 0.06, 0.06], [-4, 2, 0.34, 0.4], [-2.4, 2.6, 0.8, 1], [-0.5, 3.1, 1.1, 1.4], [1.2, 2.6, 0.95, 1.2], [2.4, 1.9, 0.55, 0.65], [3.3, 1.5, 0.34, 0.36], [4.1, 1.25, 0.27, 0.25], [4.5, 1.2, 0.05, 0.05]],
};
const JAW: Ring[] = [[3.9, 5.6, 0.4, 0.26], [5.2, 5.2, 0.42, 0.18], [6.4, 4.95, 0.3, 0.13], [6.65, 4.95, 0.05, 0.05]];
/** Onde pescoço e cauda começam a balançar, até onde vão, e quanto (metros). */
const SWAY: Record<Kind, { neck: [number, number, number]; tail: [number, number, number] }> = {
  longneck: { neck: [4, 11.7, 1.7], tail: [-4, -15, 2.6] }, grazer: { neck: [4, 14.7, 1.5], tail: [-4, -15, 2.6] },
  hunter: { neck: [2, 7.2, 0.7], tail: [-2, -9, 1.3] }, horned: { neck: [2, 5.5, 0.4], tail: [-2.6, -5, 0.5] }, plated: { neck: [1.8, 4.5, 0.4], tail: [-2, -5.6, 1] },
};
const HORN = 0xeee2c4, NAIL = 0x4a4238, EYE = 0x14120e;

/** Curva suave que passa por todos os cortes. */
function refine(r: Ring[], parts: number): Ring[] {
  const out: Ring[] = [];
  for (let i = 0; i + 1 < r.length; i++) for (let p = 0; p < parts; p++) {
    const t = p / parts, a = r[Math.max(0, i - 1)], b = r[i], c = r[i + 1], d = r[Math.min(r.length - 1, i + 2)];
    out.push([0, 1, 2, 3].map((q) => {
      const v = 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3);
      return q > 1 ? Math.max(0.04, v) : v;
    }) as Ring);
  }
  return [...out, r[r.length - 1]];
}

/** Desenha o bicho na malha. Medidas em metros, com a cabeça para +z. */
export function animal(g: Geo, a: Animal): void {
  const { size: k, skin, belly, at, face: [fx, fz] } = a, dark = mix(skin, 0x000000, 0.42);
  const to = ([x, y, z]: P): P => [at[0] + (-fz * x + fx * z) * k, at[1] + y * k, at[2] + (fx * x + fz * z) * k];
  g.place(at[0], at[1], at[2], fx, fz);
  const tube = (rings: Ring[], parts: number, n: number, top: number, low: number, marks: boolean) => {
    const r = refine(rings, parts), rows = r.map(([z, y, w, h], i): P[] => {
      // Cada corte fica de frente para a direção da espinha
      const p = r[Math.max(0, i - 1)], q = r[Math.min(r.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, uz = (q[0] - p[0]) / l, uy = (q[1] - p[1]) / l;
      return Array.from({ length: n + 1 }, (_, j) => {
        const t = -Math.PI / 2 + ((j % n) / n) * Math.PI * 2, s = Math.sin(t) * h;
        return to([Math.cos(t) * w, y + s * uz, z - s * uy]);
      });
    });
    const hue = (i: number, j: number) => {
      const s = Math.sin(-Math.PI / 2 + ((j % n) / n) * Math.PI * 2);
      if (s < -0.35) return low;
      return marks && s > 0.2 && i % 4 < 2 ? mix(top, dark, s > 0.8 ? 0.75 : 0.5) : mix(top, 0xffffff, s < 0.3 ? 0.06 : 0);
    };
    g.sheet(rows, gridNormals(rows), hue, (i) => to([0, (r[i][1] + r[i + 1][1]) / 2, (r[i][0] + r[i + 1][0]) / 2]));
  };
  const cone = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, tw = 0, td = 0, tx = 0, tz = 0, n = 7) =>
    g.cone(x * k, y * k, z * k, w * k, h * k, d * k, c, { tw: tw * k, td: td * k, tx: tx * k, tz: tz * k, n });
  const blob = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, lit = true) => g.blob(x * k, y * k, z * k, w * k, h * k, d * k, c, { n: 7, rings: 4, lit });
  /** Pata grossa de quadrúpede; desce um pouco abaixo do chão, para terrenos inclinados. */
  const leg = (x: number, z: number, hip: number, w: number) => {
    cone(x, -0.8, z, w * 0.86, hip * 0.5 + 0.8, w * 0.9, mix(skin, dark, 0.3), w * 0.72, w * 0.8);
    cone(x, hip * 0.5, z, w * 0.72, hip * 0.5, w * 0.8, skin, w * 1.1, w * 1.5);
    for (const q of [-0.28, 0, 0.28]) blob(x + q * w, 0, z + w * 0.42, w * 0.24, w * 0.24, w * 0.2, NAIL);
  };
  const eyes = (x: number, y: number, z: number, s: number) => { for (const q of [-1, 1]) { blob(q * x, y, z, s * 0.5, s, s, 0xf2c84a, false); blob(q * (x + s * 0.14), y + s * 0.22, z + s * 0.08, s * 0.4, s * 0.55, s * 0.5, EYE, false); } };

  tube(SPINE[a.kind], a.kind === 'longneck' || a.kind === 'grazer' ? 3 : 2, 12, skin, belly, a.kind !== 'horned');
  if (a.kind === 'longneck' || a.kind === 'grazer') {
    for (const x of [-1.15, 1.15]) { leg(x, -3, 5, 1.4); leg(x, 2.4, 5, 1.25); }
    if (a.kind === 'longneck') eyes(0.4, 14.5, 10, 0.26); else eyes(0.4, 2.5, 13.8, 0.26);
  } else if (a.kind === 'hunter') {
    tube(JAW, 2, 9, mix(skin, dark, 0.3), belly, false);
    blob(0, 5.25, 5, 0.6, 0.42, 2.1, 0x8a2f35);
    for (const x of [-0.27, 0.27]) for (let i = 0; i < 5; i++) {
      const z = 5 + i * 0.4;
      cone(x * (1.25 - i * 0.07), 5.72 - 0.32, z, 0.02, 0.32, 0.02, HORN, 0.13, 0.13, 0, 0, 4);
      if (i < 4) cone(x * 1.1, 5.12, z, 0.11, 0.24, 0.11, HORN, 0.01, 0.01, 0, 0, 4);
    }
    eyes(0.6, 6.32, 4.7, 0.25);
    for (const x of [-1, 1]) {
      blob(x * 0.5, 6.62, 4.75, 0.3, 0.3, 0.9, dark);
      const step = x * 0.7; // uma pata à frente da outra
      cone(x * 0.9, 1.9, step + 0.5, 0.66, 2.4, 0.8, skin, 1, 1.8, -x * 0.1, -step - 0.7, 8);
      cone(x * 0.9, 0.35, step - 0.35, 0.38, 1.65, 0.42, mix(skin, dark, 0.3), 0.64, 0.76, 0, 0.85);
      cone(x * 0.9, -0.8, step - 0.35, 0.4, 1.2, 0.42, mix(skin, dark, 0.4), 0.38, 0.4);
      for (const q of [-0.3, 0, 0.3]) blob(x * 0.9 + q, -0.05, step + 0.15, 0.26, 0.3, 0.95, mix(skin, dark, 0.5));
      cone(x * 0.75, 3.45, 2.6, 0.13, 1, 0.15, skin, 0.4, 0.5, -x * 0.15, -0.55, 6);
      cone(x * 0.75, 3.1, 2.8, 0.02, 0.42, 0.02, NAIL, 0.14, 0.14, 0, -0.2, 4);
    }
  } else if (a.kind === 'horned') {
    for (const x of [-0.85, 0.85]) { leg(x, -1.7, 2.2, 0.72); leg(x, 1.6, 2.1, 0.66); }
    // Gola óssea em leque, com manchas na borda
    const rim = (i: number, r: number): P => { const t = -0.5 + (i / 12) * (Math.PI + 1); return [Math.cos(t) * 1.65 * r, 2.45 + Math.sin(t) * 1.8 * r, 2.9 - Math.max(0, Math.sin(t)) * 0.85 * r - 0.1]; };
    const behind = to([0, 2.6, 0]), front = to([0, 2.6, 6]);
    for (let i = 0; i < 12; i++) {
      const c = i % 3 === 1 ? 0xd9683c : mix(skin, 0xffffff, 0.12);
      g.quad(to(rim(i, 0.35)), to(rim(i + 1, 0.35)), to(rim(i + 1, 0.78)), to(rim(i, 0.78)), c, behind);
      g.quad(to(rim(i, 0.78)), to(rim(i + 1, 0.78)), to(rim(i + 1, 1)), to(rim(i, 1)), mix(skin, HORN, 0.45), behind);
      const back = (j: number, r: number): P => { const p = rim(j, r); return to([p[0], p[1], p[2] - 0.14]); };
      g.quad(back(i, 0.35), back(i + 1, 0.35), back(i + 1, 1), back(i, 1), mix(skin, dark, 0.4), front);
    }
    for (const x of [-0.42, 0.42]) cone(x, 2.7, 3.6, 0.3, 1.5, 0.3, HORN, 0.02, 0.02, x * 0.5, 1.15);
    cone(0, 2.15, 4.65, 0.28, 0.7, 0.3, HORN, 0.02, 0.02, 0, 0.22);
    eyes(0.7, 2.3, 3.75, 0.22);
  } else {
    for (const x of [-0.65, 0.65]) { leg(x, -1.4, 2.6, 0.7); leg(x, 1.4, 1.9, 0.55); }
    // Placas alternadas no dorso, maiores no meio
    const back = refine(SPINE.plated, 2);
    for (let i = 3; i < back.length - 4; i++) {
      const [z, y, , h] = back[i], s = 1.25 * Math.exp(-(((z + 0.5) / 2.3) ** 2)) + 0.25, x = i % 2 ? 0.2 : -0.2;
      const f = [x * k, (y + h - 0.12) * k, z * k] as const;
      g.box(f[0], f[1], f[2], 0.14 * k, s * 0.45 * k, s * 0.55 * k, mix(0xd9683c, dark, 0.35), { tw: 0.12 * k, td: s * k });
      g.box(f[0], f[1] + s * 0.45 * k, f[2], 0.12 * k, s * 0.65 * k, s * k, 0xe08a4a, { tw: 0.04 * k, td: 0.06 * k });
    }
    for (const x of [-1, 1]) for (const z of [-5.2, -4.6]) cone(x * 0.12, z < -5 ? 1.75 : 1.95, z, 0.17, 0.75, 0.17, HORN, 0.02, 0.02, x * 0.65, -0.3, 5);
    eyes(0.27, 1.45, 3.7, 0.16);
  }
}

/** Quanto cada ponto da malha balança: direção no mundo e fase. Os bichos ficam longe uns dos outros, então vale o mais perto. */
export function sway(geo: BufferGeometry, herd: Animal[]): void {
  const p = geo.getAttribute('position'), out = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let a = herd[0], best = Infinity;
    for (const b of herd) { const d = Math.hypot(b.at[0] - x, b.at[2] - z); if (d < best) { best = d; a = b; } }
    const [fx, fz] = a.face, s = ((x - a.at[0]) * fx + (z - a.at[2]) * fz) / a.size, { neck, tail } = SWAY[a.kind];
    const part = s > neck[0] ? neck : s < tail[0] ? tail : null;
    if (!part) continue;
    const amp = part[2] * a.size * ((s - part[0]) / (part[1] - part[0])) ** 2;
    out.set([-fz * amp, part === neck ? amp * 0.25 : 0, fx * amp, a.phase + (part === tail ? 2 : 0)], i * 4);
  }
  geo.setAttribute('aSway', new BufferAttribute(out, 4));
}

/** Réptil voador de asas abertas, com o bico para +z e as asas batendo. */
export function flyer(tone: Tone): BufferGeometry {
  const g = new Geo(tone).place(0, 0, 0, 0, 1), skin = 0x8a5a48, web = 0xc98a62, below: P = [0, -60, 0], above: P = [0, 60, 0];
  g.blob(0, -0.4, -0.2, 0.9, 0.85, 2.6, skin).cone(0, 0, 1, 0.42, 0.3, 0.42, skin, { tw: 0.34, td: 0.34, tz: 0.75 });
  g.blob(0, 0.1, 1.5, 0.55, 0.55, 0.95, skin).box(0, 0.28, 2.2, 0.26, 0.2, 1.7, 0xe0b060, { tw: 0.1 }).box(0, 0.5, 1.2, 0.1, 0.6, 1, 0xd9683c, { td: 0.2, tz: -0.75 });
  for (const q of [-1, 1]) {
    const w = (x: number, z: number): P => [q * x, 0.15, z], tips: [P, P, P, number][] = [
      [w(0.3, 0.7), w(2.3, 1.2), w(0.3, -1.2), web], [w(2.3, 1.2), w(2.1, -0.6), w(0.3, -1.2), web], [w(2.3, 1.2), w(3.9, 0.4), w(2.1, -0.6), mix(web, skin, 0.3)], [w(3.9, 0.4), w(5.4, -0.9), w(2.1, -0.6), mix(web, skin, 0.5)],
    ];
    for (const [a, b, c, color] of tips) { g.tri(a, b, c, color, below); const d = (v: P): P => [v[0], v[1] - 0.03, v[2]]; g.tri(d(a), d(b), d(c), mix(color, 0x000000, 0.2), above); }
    g.box(q * 0.3, -0.1, -1.9, 0.14, 0.14, 1.3, skin);
  }
  const geo = g.build(), p = geo.getAttribute('position'), out = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) out[i * 4 + 1] = 1.7 * (Math.abs(p.getX(i)) / 5.4) ** 1.4 - 0.12;
  geo.setAttribute('aSway', new BufferAttribute(out, 4));
  return geo;
}

/** Material que balança cada ponto conforme `aSway`. `speed` em radianos por segundo; `clock` é comum a todos. */
export function swaying(clock: { value: number }, speed: number): MeshBasicMaterial {
  const mat = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), rate = { value: speed };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uClock = clock;
    shader.uniforms.uRate = rate;
    shader.vertexShader = 'uniform float uClock, uRate; attribute vec4 aSway;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + aSway.xyz * sin(uClock * uRate + aSway.w);');
  };
  return mat;
}
