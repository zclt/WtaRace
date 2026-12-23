// Construtor de malhas com a luz já gravada na cor dos vértices.
// Sem cálculo de luz por quadro: é o que deixa o jogo leve em vídeo integrado.
import { BufferAttribute, BufferGeometry } from 'three';

type P = [number, number, number];
const SUN: P = [0.45, 0.8, 0.4];
const WHITE: P = [1, 1, 1];
/** Luz com cor própria no sol e na sombra (amanhecer). dir aponta para o sol. */
export interface Light { dir: P; sun: P; shade: P; }
/** Tom único que multiplica as cores, ou luz com direção. */
export type Tone = P | Light | Lamps;
/** Luz em cada ponto do mundo (0 a 2). Vai em um atributo separado, para os faróis poderem somar. */
export type Lamps = (p: P) => P;

export const mix = (a: number, b: number, t: number): number => {
  const c = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s;
  return c(16) | c(8) | c(0);
};

const unit = (n: P): P => { const l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };
const cross = (a: P, b: P, c: P): P => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
};

/** Direção média da superfície em cada ponto de uma malha em grade. `loop`: a última fileira encosta na primeira. */
export function gridNormals(rows: P[][], loop = false): P[][] {
  const out = rows.map((r) => r.map((): P => [0, 0, 0])), n = rows.length;
  for (let i = 0; i < (loop ? n : n - 1); i++) for (let j = 0; j + 1 < rows[i].length; j++) {
    const k = (i + 1) % n, f = cross(rows[i][j], rows[i][j + 1], rows[k][j]), g = cross(rows[i][j + 1], rows[k][j + 1], rows[k][j]);
    for (const o of [out[i][j], out[i][j + 1], out[k][j], out[k][j + 1]]) for (let q = 0; q < 3; q++) o[q] += f[q] + g[q];
  }
  return out.map((r) => r.map(unit));
}

/** Peças redondas: topo (tw,td) deslocável, como em `box`. */
export interface Round {
  tw?: number; td?: number; tx?: number; tz?: number; lit?: boolean;
  /** Lados. Sem valor, depende da distância até a pista. */ n?: number;
  /** Cor da tampa e cor da borda de baixo. */ top?: number; foot?: number;
  /** 2 é uma elipse; 4 ou mais, um retângulo de cantos redondos. */ sq?: number;
  /** De 0 (liso) a 1 (facetado). */ crisp?: number;
}

export class Geo {
  /** Peças longe da pista usam menos lados. */
  far = false;
  /** Brilho de pintura, de 0 a 1. */
  gloss = 0;
  private pos: number[] = [];
  private col: number[] = [];
  private o: P = [0, 0, 0];
  private f: [number, number] = [0, -1];
  private readonly tone: P;
  private readonly glow: Light | null;
  private readonly lamps: Lamps | null;
  private lum: number[] = [];

  /** `tone` multiplica as cores iluminadas: branco de dia, azulado à noite. */
  constructor(tone: Tone = WHITE) {
    this.lamps = typeof tone === 'function' ? tone : null;
    this.glow = Array.isArray(tone) || typeof tone === 'function' ? null : tone;
    this.tone = Array.isArray(tone) ? tone : WHITE;
  }

  get empty(): boolean { return this.pos.length === 0; }

  /** Onde fica a peça que está sendo montada, para malhas feitas em coordenadas do mundo. */
  get origin(): P { return this.o; }

  /** Origem e direção "para frente" das próximas peças. */
  place(x: number, y: number, z: number, fx = 0, fz = -1): this {
    const l = Math.hypot(fx, fz) || 1;
    this.o = [x, y, z];
    this.f = [fx / l, fz / l];
    return this;
  }

  /** Coordenadas locais (direita, cima, frente) para o mundo. */
  private w(p: P): P {
    const [fx, fz] = this.f;
    return [this.o[0] - fz * p[0] + fx * p[2], this.o[1] + p[1], this.o[2] + fx * p[0] + fz * p[2]];
  }

  /** Ponto local da peça que está sendo montada, em coordenadas do mundo. */
  spot(p: P): P { return this.w(p); }

  /** Triângulo no mundo, virado para longe do ponto `inside`. `light` dá a luz de cada vértice, no lugar do tom geral. */
  tri(a: P, b: P, c: P, color: number, inside: P, lit = true, light?: [P, P, P]): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const flip = nx * (a[0] - inside[0]) + ny * (a[1] - inside[1]) + nz * (a[2] - inside[2]) < 0;
    const l = (Math.hypot(nx, ny, nz) || 1) * (flip ? -1 : 1);
    nx /= l; ny /= l; nz /= l;
    const n: P = [nx, ny, nz];
    this.vertex(a, n, color, lit, light?.[0]);
    this.vertex(flip ? c : b, n, color, lit, light?.[flip ? 2 : 1]);
    this.vertex(flip ? b : c, n, color, lit, light?.[flip ? 1 : 2]);
  }

  /** Um vértice, com a luz já calculada para a direção `n` da superfície. */
  private vertex(p: P, n: P, color: number, lit: boolean, k: P = lit ? this.tone : WHITE): void {
    this.pos.push(p[0], p[1], p[2]);
    if (this.lamps) { const l = lit ? this.lamps(p) : WHITE; this.lum.push(l[0], l[1], l[2]); }
    const glow = lit ? this.glow : null, dir = glow?.dir ?? SUN, sun = Math.max(0, n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2]);
    const s = lit ? 0.62 + 0.42 * sun + 0.06 * n[1] : 1, up = 0.94 + 0.06 * n[1];
    // Reflexo do céu, visto de trás e de cima
    const shine = this.gloss && lit ? this.gloss * Math.max(0, 0.25 * n[0] + 0.86 * n[1] + 0.44 * n[2]) ** 14 : 0;
    for (let q = 0; q < 3; q++) {
      const c = ((color >> (16 - q * 8)) & 255) / 255;
      this.col.push(Math.min(1, glow ? c * (glow.shade[q] * up + glow.sun[q] * sun) : (c * s + shine) * k[q]));
    }
  }

  /** Triângulo com direção e cor próprias em cada ponta: o tom muda aos poucos, sem quinas. `inside` como em `tri`. */
  soft(p: [P, P, P], n: [P, P, P], color: [number, number, number], inside: P, lit = true, crisp = 0): void {
    let f = unit(cross(...p));
    const flip = f[0] * (p[0][0] - inside[0]) + f[1] * (p[0][1] - inside[1]) + f[2] * (p[0][2] - inside[2]) < 0;
    if (flip) f = [-f[0], -f[1], -f[2]];
    for (const i of flip ? [0, 2, 1] : [0, 1, 2]) {
      const m = n[i], d = (m[0] * f[0] + m[1] * f[1] + m[2] * f[2] < 0 ? -1 : 1) * (1 - crisp);
      this.vertex(p[i], crisp ? unit([m[0] * d + f[0] * crisp, m[1] * d + f[1] * crisp, m[2] * d + f[2] * crisp]) : [m[0] * d, m[1] * d, m[2] * d], color[i], lit);
    }
  }

  softQuad(p: [P, P, P, P], n: [P, P, P, P], c: [number, number, number, number], inside: P, lit = true, crisp = 0): void {
    this.soft([p[0], p[1], p[2]], [n[0], n[1], n[2]], [c[0], c[1], c[2]], inside, lit, crisp);
    this.soft([p[0], p[2], p[3]], [n[0], n[2], n[3]], [c[0], c[2], c[3]], inside, lit, crisp);
  }

  /** Quadrilátero sem luz, com uma cor em cada ponta (céu, brilhos). */
  fade(a: P, b: P, c: P, d: P, color: [number, number, number, number], inside: P): void {
    this.softQuad([a, b, c, d], [WHITE, WHITE, WHITE, WHITE], color, inside, false);
  }

  /** Fileiras i0 até i1 de uma malha em grade, com as direções de `gridNormals`. */
  sheet(rows: P[][], normals: P[][], color: (i: number, j: number) => number, inside: (i: number, j: number) => P, i0 = 0, i1 = rows.length - 1, crisp = 0): void {
    for (let i = i0; i < i1; i++) {
      const k = (i + 1) % rows.length;
      for (let j = 0; j + 1 < rows[i].length; j++) {
        this.softQuad([rows[i][j], rows[i][j + 1], rows[k][j + 1], rows[k][j]], [normals[i][j], normals[i][j + 1], normals[k][j + 1], normals[k][j]],
          [color(i, j), color(i, j + 1), color(k, j + 1), color(k, j)], inside(i, j), true, crisp);
      }
    }
  }

  quad(a: P, b: P, c: P, d: P, color: number, inside: P, lit = true, light?: [P, P, P, P]): void {
    this.tri(a, b, c, color, inside, lit, light && [light[0], light[1], light[2]]);
    this.tri(a, c, d, color, inside, lit, light && [light[0], light[2], light[3]]);
  }

  /** Triângulo solto em coordenadas locais (folhas, bandeiras). */
  leaf(a: P, b: P, c: P, color: number): void {
    const A = this.w(a);
    this.tri(A, this.w(b), this.w(c), color, [A[0], A[1] - 50, A[2]]);
  }

  /** Folha comprida em coordenadas locais: pares de pontos da base até a ponta, com a cor mudando aos poucos. */
  frond(pairs: [P, P][], color: number, tip: number): void {
    const n = pairs.length - 1, up: P = [0, 1, 0], w = pairs.map(([a, b]): [P, P] => [this.w(a), this.w(b)]), c = (i: number) => mix(color, tip, i / n);
    for (let i = 0; i < n; i++) {
      const [a, b] = w[i], [d, e] = w[i + 1], inside: P = [a[0], a[1] - 50, a[2]];
      if (i > 0 || pairs[0][0].some((v, q) => v !== pairs[0][1][q])) this.soft([a, b, e], [up, up, up], [c(i), c(i), c(i + 1)], inside);
      if (i < n - 1 || pairs[n][0].some((v, q) => v !== pairs[n][1][q])) this.soft([a, e, d], [up, up, up], [c(i), c(i + 1), c(i + 1)], inside);
    }
  }

  /** Tronco de pirâmide: base (w,d) em y, topo (tw,td) em y+h, deslocável em x e z. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number,
    opt: { tw?: number; td?: number; tx?: number; tz?: number; top?: number; lit?: boolean } = {}): this {
    const { tw = w, td = d, tx = 0, tz = 0, top = color, lit = true } = opt;
    const p = (sx: number, sz: number, up: boolean): P => this.w(up
      ? [x + tx + (sx * tw) / 2, y + h, z + tz + (sz * td) / 2]
      : [x + (sx * w) / 2, y, z + (sz * d) / 2]);
    const inside = this.w([x + tx / 2, y + h / 2, z + tz / 2]);
    const c: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) {
      const [a, b] = c[i], [e, f] = c[(i + 1) % 4];
      this.quad(p(a, b, false), p(e, f, false), p(e, f, true), p(a, b, true), color, inside, lit);
    }
    if (tw > 0.01 && td > 0.01) this.quad(p(-1, -1, true), p(1, -1, true), p(1, 1, true), p(-1, 1, true), top, inside, lit);
    return this;
  }

  /** Direção local para o mundo. */
  private turn(n: P): P {
    const [fx, fz] = this.f;
    return unit([-fz * n[0] + fx * n[2], n[1], fx * n[0] + fz * n[2]]);
  }

  /** Tronco de cone liso: as mesmas medidas de `box`, com a base e o topo redondos. */
  cone(x: number, y: number, z: number, w: number, h: number, d: number, color: number, opt: Round = {}): this {
    const { tw = w, td = d, tx = 0, tz = 0, top = color, foot = color, lit = true, sq = 2, crisp = 0, n = this.far ? 6 : 9 } = opt;
    const inside = this.w([x + tx / 2, y + h / 2, z + tz / 2]), e = 2 / sq, slope = (w - tw + d - td) / 4 / h, tip = tw < 0.03;
    const pow = (v: number, k: number) => Math.sign(v) * Math.abs(v) ** k;
    const low: P[] = [], high: P[] = [], out: P[] = [];
    for (let i = 0; i <= n; i++) {
      const a = (((i % n) + 0.5) / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), u = pow(c, e) / 2, v = pow(s, e) / 2;
      low.push(this.w([x + u * w, y, z + v * d]));
      high.push(this.w([x + tx + u * tw, y + h, z + tz + v * td]));
      const [nx, , nz] = unit([pow(c, 2 - e) / Math.max(0.02, w + tw), 0, pow(s, 2 - e) / Math.max(0.02, d + td)]);
      out.push(this.turn([nx, slope, nz]));
    }
    for (let i = 0; i < n; i++) {
      const j = i + 1;
      if (tip) this.soft([low[i], low[j], high[i]], [out[i], out[j], out[i]], [foot, foot, color], inside, lit, crisp);
      else this.softQuad([low[i], low[j], high[j], high[i]], [out[i], out[j], out[j], out[i]], [foot, foot, color, color], inside, lit, crisp);
      if (!tip && i > 0 && i < n - 1) this.tri(high[0], high[i], high[j], top, inside, lit);
    }
    return this;
  }

  /** Bola achatada de base em y: copas, arbustos, pedras. `lump` deixa a forma irregular. */
  blob(x: number, y: number, z: number, w: number, h: number, d: number, color: number,
    opt: { n?: number; rings?: number; lump?: number; top?: number; foot?: number; lit?: boolean; crisp?: number } = {}): this {
    const { lump = 0, lit = true, crisp = 0, top = lit ? mix(color, 0xffffff, 0.07) : color, foot = lit ? mix(color, 0x000000, 0.25) : color, n = this.far ? 6 : 8, rings = this.far ? 3 : 4 } = opt;
    const inside = this.w([x, y + h / 2, z]), pos: P[][] = [], nor: P[][] = [], col: number[] = [];
    for (let k = 0; k <= rings; k++) {
      const v = (k / rings) * Math.PI, r = Math.sin(v), up = -Math.cos(v), row: P[] = [], dir: P[] = [];
      for (let i = 0; i <= n; i++) {
        const q = i % n, a = ((q + k / 2) / n) * Math.PI * 2, m = 1 + lump * Math.sin(q * 2.4 + k * 1.9 + this.o[0] + x * 3);
        row.push(this.w([x + (Math.cos(a) * r * w * m) / 2, y + (h * (1 + up * (r < 0.01 ? 1 : m))) / 2, z + (Math.sin(a) * r * d * m) / 2]));
        dir.push(this.turn([(Math.cos(a) * r) / w, up / h, (Math.sin(a) * r) / d]));
      }
      const t = (1 + up) / 2;
      pos.push(row); nor.push(dir); col.push(t < 0.5 ? mix(foot, color, t * 2) : mix(color, top, t * 2 - 1));
    }
    for (let k = 0; k < rings; k++) for (let i = 0; i < n; i++) {
      const j = i + 1, K = k + 1;
      // Nos polos cada fatia é um triângulo só.
      if (K < rings) this.soft([pos[K][i], pos[K][j], pos[k][j]], [nor[K][i], nor[K][j], nor[k][j]], [col[K], col[K], col[k]], inside, lit, crisp);
      if (k > 0) this.soft([pos[k][i], pos[k][j], pos[K][i]], [nor[k][i], nor[k][j], nor[K][i]], [col[k], col[k], col[K]], inside, lit, crisp);
    }
    return this;
  }

  /** Roda com eixo lateral. `out`: lado que aparece (0 desenha os dois). */
  wheel(x: number, y: number, z: number, r: number, width: number, color: number, hub: number, out = 0, n = 14): this {
    const inside = this.w([x, y, z]), dir = (i: number): P => { const a = ((i + 0.5) / n) * Math.PI * 2; return this.turn([0, Math.sin(a), Math.cos(a)]); };
    const p = (i: number, side: number, k = 1): P => {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      return this.w([x + (side * width) / 2, y + Math.sin(a) * r * k, z + Math.cos(a) * r * k]);
    };
    for (let i = 0; i < n; i++) {
      const a = dir(i), b = dir(i + 1);
      this.softQuad([p(i, -1), p(i + 1, -1), p(i + 1, 1), p(i, 1)], [a, b, b, a], [color, color, color, color], inside);
      for (const s of out ? [out] : [-1, 1]) {
        this.tri(this.w([x + (s * width) / 2, y, z]), p(i, s, 0.55), p(i + 1, s, 0.55), hub, inside);
        this.quad(p(i, s, 0.55), p(i + 1, s, 0.55), p(i + 1, s), p(i, s), color, inside);
      }
    }
    return this;
  }

  build(): BufferGeometry {
    const g = new BufferGeometry(), pos = new Float32Array(this.pos), n = pos.length / 3;
    const c = new Uint8Array(this.col.length), l = new Uint8Array(this.lum.length);
    for (let i = 0; i < c.length; i++) c[i] = Math.round(this.col[i] * 255);
    for (let i = 0; i < l.length; i++) l[i] = Math.min(255, Math.round(this.lum[i] * 127.5));
    // Pontos iguais viram um só: o vídeo calcula cada um uma vez, em vez de uma vez por triângulo.
    let size = 16;
    while (size < n * 2) size *= 2;
    const bits = new Uint32Array(pos.buffer), slots = new Int32Array(size).fill(-1), index = new Uint32Array(n);
    const rgb = (a: Uint8Array, i: number) => (a[i * 3] << 16) | (a[i * 3 + 1] << 8) | a[i * 3 + 2], lit = l.length > 0;
    let used = 0;
    for (let i = 0; i < n; i++) {
      const x = bits[i * 3], y = bits[i * 3 + 1], z = bits[i * 3 + 2], k = rgb(c, i), m = lit ? rgb(l, i) : 0;
      let h = Math.imul(x ^ Math.imul(y, 0x9e3779b1) ^ Math.imul(z, 0x85ebca6b) ^ Math.imul(k, 0xc2b2ae35) ^ Math.imul(m, 0x27d4eb2f), 0x165667b1);
      h = (h ^ (h >>> 15)) & (size - 1);
      for (let o = slots[h]; ; h = (h + 1) & (size - 1), o = slots[h]) {
        if (o < 0) {
          // Os que ficam vão para o começo das próprias listas
          for (let q = 0; q < 3; q++) { bits[used * 3 + q] = bits[i * 3 + q]; c[used * 3 + q] = c[i * 3 + q]; if (lit) l[used * 3 + q] = l[i * 3 + q]; }
          slots[h] = o = used++;
        } else if (bits[o * 3] !== x || bits[o * 3 + 1] !== y || bits[o * 3 + 2] !== z || rgb(c, o) !== k || (lit && rgb(l, o) !== m)) continue;
        index[i] = o;
        break;
      }
    }
    g.setAttribute('position', new BufferAttribute(pos.slice(0, used * 3), 3));
    g.setAttribute('color', new BufferAttribute(c.slice(0, used * 3), 3, true));
    if (this.lamps) g.setAttribute('aLight', new BufferAttribute(l.slice(0, used * 3), 3, true));
    g.setIndex(new BufferAttribute(used < 65536 ? new Uint16Array(index) : index, 1));
    this.lum = [];
    g.computeBoundingSphere();
    this.pos = []; this.col = [];
    return g;
  }
}
