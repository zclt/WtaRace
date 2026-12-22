// Construtor de malhas low poly com a luz já gravada na cor dos vértices.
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

export class Geo {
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

  /** Triângulo no mundo, virado para longe do ponto `inside`. `light` dá a luz de cada vértice, no lugar do tom geral. */
  tri(a: P, b: P, c: P, color: number, inside: P, lit = true, light?: [P, P, P]): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const flip = nx * (a[0] - inside[0]) + ny * (a[1] - inside[1]) + nz * (a[2] - inside[2]) < 0;
    const l = (Math.hypot(nx, ny, nz) || 1) * (flip ? -1 : 1);
    nx /= l; ny /= l; nz /= l;
    const s = lit ? 0.62 + 0.42 * Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) + 0.06 * ny : 1;
    this.pos.push(...a, ...(flip ? c : b), ...(flip ? b : c));
    if (this.lamps) for (const p of [a, flip ? c : b, flip ? b : c]) this.lum.push(...(lit ? this.lamps(p) : WHITE));
    if (this.glow && lit) {
      const { dir, sun, shade } = this.glow, n = Math.max(0, nx * dir[0] + ny * dir[1] + nz * dir[2]), up = 0.94 + 0.06 * ny;
      const rgb = [0, 1, 2].map((q) => Math.min(1, (((color >> (16 - q * 8)) & 255) / 255) * (shade[q] * up + sun[q] * n)));
      this.col.push(...rgb, ...rgb, ...rgb);
      return;
    }
    for (let i = 0; i < 3; i++) {
      const k = light ? light[flip && i ? 3 - i : i] : lit ? this.tone : WHITE;
      for (let c = 0; c < 3; c++) this.col.push(Math.min(1, (((color >> (16 - c * 8)) & 255) / 255) * s * k[c]));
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

  /** Prisma de n lados com eixo lateral (rodas). */
  wheel(x: number, y: number, z: number, r: number, width: number, color: number, hub: number): this {
    const n = 8, inside = this.w([x, y, z]);
    const p = (i: number, side: number, k = 1): P => {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      return this.w([x + (side * width) / 2, y + Math.sin(a) * r * k, z + Math.cos(a) * r * k]);
    };
    for (let i = 0; i < n; i++) {
      this.quad(p(i, -1), p(i + 1, -1), p(i + 1, 1), p(i, 1), color, inside);
      for (const s of [-1, 1]) {
        this.tri(this.w([x + (s * width) / 2, y, z]), p(i, s, 0.55), p(i + 1, s, 0.55), hub, inside);
        this.quad(p(i, s, 0.55), p(i + 1, s, 0.55), p(i + 1, s), p(i, s), color, inside);
      }
    }
    return this;
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    const c = new Uint8Array(this.col.length);
    for (let i = 0; i < c.length; i++) c[i] = Math.round(this.col[i] * 255);
    g.setAttribute('color', new BufferAttribute(c, 3, true));
    if (this.lamps) {
      const l = new Uint8Array(this.lum.length);
      for (let i = 0; i < l.length; i++) l[i] = Math.min(255, Math.round(this.lum[i] * 127.5));
      g.setAttribute('aLight', new BufferAttribute(l, 3, true));
      this.lum = [];
    }
    g.computeBoundingSphere();
    this.pos = []; this.col = [];
    return g;
  }
}
