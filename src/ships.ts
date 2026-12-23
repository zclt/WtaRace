// Navios de carga e barcos de pesca. A proa fica para a frente da peça (+z local) e a linha d'água em y = 0.
import { Geo, mix } from './geo.ts';
import { beam } from './rides.ts';

type P = [number, number, number];
const WHITE = 0xf6f7f4, BOOT = 0xa83a30, BOXES = [0xc8452e, 0x2f6fae, 0xe0a030, 0x3f9a6a, 0xd8dcdc, 0x7a4a9a, 0x2a8fa0, 0xb85a2a];

/** Casco: cortes da popa à proa (z, meia largura na água, meia largura no convés, altura do convés). */
function hull(g: Geo, cuts: [number, number, number, number][], color: number, deck: number, red: number): void {
  const w = (x: number, y: number, z: number) => g.spot([x, y, z]);
  const n = cuts.length;
  for (let i = 0; i + 1 < n; i++) {
    const [z, a, b, h] = cuts[i], [Z, A, B, H] = cuts[i + 1], mid = w(0, h * 0.3, (z + Z) / 2), at = (u: number, x: number, X: number) => x + (X - x) * u;
    for (const q of [-1, 1]) {
      const u = red / h, U = red / H;
      g.quad(w(q * a, -1.2, z), w(q * A, -1.2, Z), w(q * at(U, A, B), red, Z), w(q * at(u, a, b), red, z), BOOT, mid);
      g.quad(w(q * at(u, a, b), red, z), w(q * at(U, A, B), red, Z), w(q * B, H, Z), w(q * b, h, z), color, mid);
    }
    g.quad(w(-b, h - 0.3, z), w(b, h - 0.3, z), w(B, H - 0.3, Z), w(-B, H - 0.3, Z), deck, w(0, -9, z));
  }
  const [z, a, b, h] = cuts[0];
  g.quad(w(-a, -1.2, z), w(a, -1.2, z), w(b, h, z), w(-b, h, z), color, w(0, h * 0.4, z + 3));
}
/** Espuma na água: esteira em V atrás do navio e a onda da proa. */
function wake(g: Geo, L: number, W: number): void {
  const w = (x: number, z: number, y = 0.12) => g.spot([x, y, z]), below: P = g.spot([0, -50, 0]);
  g.quad(w(-W * 0.45, -L / 2), w(W * 0.45, -L / 2), w(W * 0.3, -L * 0.95), w(-W * 0.3, -L * 0.95), 0xe8f6f8, below, false);
  for (const q of [-1, 1]) {
    g.quad(w(q * W * 0.1, L * 0.5), w(q * W * 0.75, L * 0.3), w(q * W * 0.62, L * 0.2), w(q * W * 0.4, L * 0.36), 0xffffff, below, false);
    g.quad(w(q * W * 0.5, -L * 0.45), w(q * W * 0.62, -L * 0.45), w(q * W * 1.5, -L * 1.05), w(q * W * 1.3, -L * 1.05), 0xd6eef2, below, false);
  }
}
/** Casa de comando, com janelas em faixa, chaminé e mastro. */
function tower(g: Geo, z: number, y: number, w: number, h: number, d: number, funnel: number): void {
  const floors = Math.round(h / 3);
  g.box(0, y, z, w * 0.86, h, d, WHITE);
  for (let k = 0; k < floors - 1; k++) g.box(0, y + 1.2 + k * 3, z, w * 0.88, 0.9, d + 0.2, 0x4c6476);
  g.box(0, y + h - 2.2, z + 0.4, w * 1.08, 2.4, d, WHITE).box(0, y + h - 1.4, z + 0.5, w * 1.09, 1.1, d + 0.1, 0x24343f);
  g.box(0, y + h, z - d * 0.2, w * 0.3, 3.6, d * 0.4, funnel, { tw: w * 0.24 }).box(0, y + h + 2.4, z - d * 0.2, w * 0.27, 0.7, d * 0.42, WHITE);
  beam(g, g.spot([0, y + h, z + d * 0.3]), g.spot([0, y + h + 5, z + d * 0.3]), 0.35, WHITE);
}

/** Porta-contêineres de 150 m. */
export function containerShip(g: Geo, rnd: () => number, color: number): void {
  const L = 150, W = 23, D = 7.5;
  hull(g, [[-L / 2, W * 0.34, W * 0.46, D], [-L * 0.4, W * 0.48, W / 2, D], [L * 0.28, W * 0.5, W / 2, D], [L * 0.4, W * 0.34, W * 0.44, D + 1], [L * 0.47, W * 0.14, W * 0.27, D + 2.4], [L / 2 + 3, 0.05, 0.5, D + 3.4]], color, 0x7a4a3c, 1.4);
  tower(g, -L * 0.36, D - 0.3, W, 15, 11, color);
  for (let b = 0; b < 8; b++) {
    const z = -L * 0.27 + b * 13.4, across = b === 7 ? 5 : 8;
    for (let x = 0; x < across; x++) {
      const tiers = 2 + Math.floor(rnd() * 2.6);
      for (let k = 0; k < tiers; k++) { const c = BOXES[Math.floor(rnd() * BOXES.length)]; g.box((x - (across - 1) / 2) * 2.7, D - 0.2 + k * 2.65, z, 2.56, 2.55, 12.2, c, { top: mix(c, 0xffffff, 0.12) }); }
    }
  }
  wake(g, L, W);
}
/** Graneleiro de 130 m, com escotilhas e guindastes no convés. */
export function bulkShip(g: Geo, color: number, crane: number): void {
  const L = 130, W = 22, D = 8;
  hull(g, [[-L / 2, W * 0.34, W * 0.46, D], [-L * 0.4, W * 0.48, W / 2, D], [L * 0.3, W * 0.5, W / 2, D], [L * 0.41, W * 0.34, W * 0.43, D + 1], [L * 0.47, W * 0.14, W * 0.25, D + 2], [L / 2 + 2, 0.05, 0.5, D + 2.8]], color, 0x8a5a48, 2.6);
  tower(g, -L * 0.38, D - 0.3, W, 14, 10, crane);
  for (let b = 0; b < 5; b++) {
    const z = -L * 0.24 + b * 17.5;
    g.box(0, D - 0.3, z, 13, 1.9, 12.5, 0xb8776a, { tw: 12, top: 0xc98a7c });
    if (b === 4) continue;
    const m = z + 8.75, a = g.spot([0, D + 9, m]);
    g.cone(0, D - 0.3, m, 1.8, 10, 1.8, crane, { n: 8 }).box(0, D + 8.6, m, 3, 2.6, 3, WHITE);
    beam(g, a, g.spot([1.5, D + 4.5, m + 14]), 0.8, crane); beam(g, g.spot([0, D + 12, m]), g.spot([1.5, D + 4.8, m + 14]), 0.16, 0x4a5058);
  }
  wake(g, L, W);
}
/** Pesqueiro: casco colorido, cabine, tangones abertos, redes e boias. */
export function trawler(g: Geo, color: number, trim: number): void {
  const L = 17, W = 5.6;
  hull(g, [[-L / 2, W * 0.38, W * 0.44, 1.9], [-L * 0.2, W * 0.46, W / 2, 1.8], [L * 0.18, W * 0.42, W / 2, 2.3], [L * 0.38, W * 0.2, W * 0.34, 3], [L / 2 + 0.6, 0.04, 0.24, 3.8]], color, 0xc09a6c, 0.45);
  g.box(0, 1.9, 2.4, 3.6, 2.7, 4.2, WHITE).box(0, 3.3, 2.5, 3.7, 0.95, 4.3, 0x2f4654).box(0, 4.6, 2.4, 4.2, 0.3, 5, trim);
  g.cone(0, 1.6, -0.6, 0.34, 9.4, 0.34, 0xe0c898, { tw: 0.2, td: 0.2, n: 6 });
  for (const q of [-1, 1]) {
    beam(g, g.spot([0, 3, -0.6]), g.spot([q * 7.6, 7.6, -1.2]), 0.2, 0xe8dcc0); beam(g, g.spot([0, 10.6, -0.6]), g.spot([q * 7.6, 7.6, -1.2]), 0.07, 0x5a6068);
    beam(g, g.spot([q * 7.6, 7.6, -1.2]), g.spot([q * 6, 0, -5]), 0.07, 0x5a6068);
    for (let k = 0; k < 3; k++) g.wheel(q * (W / 2 + 0.05), 1.3, -3.4 + k * 2.6, 0.42, 0.25, 0x22262c, 0x3a4048, 0, 8);
  }
  beam(g, g.spot([0, 10.6, -0.6]), g.spot([0, 3.7, L / 2]), 0.07, 0x5a6068);
  // Rede em monte, tambor, caixas de peixe e boias
  g.blob(0, 1.4, -4.6, 3.4, 1.9, 3.2, 0x3a8f7a, { lump: 0.1 }).box(0, 1.7, -7, 3, 1.3, 0.9, 0x7a828a);
  for (const [x, z, c] of [[-1.7, -2.2, 0xf08a24], [1.7, -2.6, 0xe8412f], [1.5, -6, 0xf2c230]]) g.blob(x, 1.7, z, 0.8, 0.8, 0.8, c, { n: 7, rings: 4 });
}
/** Boia de sinalização. */
export function buoy(g: Geo, color: number): void {
  g.cone(0, -0.8, 0, 2.6, 1.6, 2.6, color, { tw: 2.4, td: 2.4, n: 10 }).cone(0, 0.8, 0, 1.6, 3.6, 1.6, color, { tw: 0.5, td: 0.5, n: 6 }).cone(0, 2, 0, 1.24, 0.8, 1.24, WHITE, { tw: 1, td: 1, n: 6 }).blob(0, 4.4, 0, 0.6, 0.7, 0.6, 0xfff2b0, { lit: false, n: 6 });
}
