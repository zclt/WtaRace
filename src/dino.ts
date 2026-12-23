// Cenário: vale pré-histórico no fim da tarde. Névoa, sequoias gigantes, samambaias, dinossauros e meteoros no céu.
import { AdditiveBlending, Fog, Group, Mesh, MeshBasicMaterial, Scene } from 'three';
import { onSky } from './city.ts';
import { type Animal, animal, flyer, type Kind, sway, swaying } from './dinosaurs.ts';
import { Geo, gridNormals, mix, type Light } from './geo.ts';
import { PIT, Track } from './track.ts';
import { Drift } from './weather.ts';
import { palmTree, rng, World, type P } from './world.ts';

const HORIZON = 0xb9c4ae;
/** Fim da visão no campo aberto e no meio do bosque. */
const CLEAR = 250, THICK = 145;
const DUSK: Light = { dir: onSky(-Math.PI / 2 + 0.6, 0.6, 1), sun: [0.44, 0.37, 0.22], shade: [0.6, 0.65, 0.62] };
const MOSS = [0x5f8a45, 0x6d9448, 0x4f7a42], FERN = [0x4f9a3f, 0x6aad45, 0x3f8748], DEEP = 0x1f4a30;
const REDWOOD = [0x96543a, 0x8a4a34, 0xa06044], NEEDLES = [0x3f6b42, 0x4a7747, 0x35603e], STONE = 0x848a7c;

/** Bosques de sequoias: começo, fim e metros de transição. */
const GROVES: [number, number, number][] = [[540, 1230, 90], [2190, 2640, 90]];
/** Bichos: metro da pista, distância lateral, tipo, tamanho e giro em relação ao sentido da corrida (radianos). */
const HERD: [number, number, Kind, number, number][] = [
  [110, -44, 'longneck', 1.38, 2.5], [215, -29, 'horned', 1.32, 2.2], [240, -35, 'horned', 0.96, 2.6], [345, -37, 'longneck', 1.2, -2.3], [390, 27, 'plated', 1.38, 2.4], [470, -31, 'grazer', 1.08, 2.2],
  [700, 22, 'hunter', 1.2, 2.6], [930, -24, 'plated', 1.2, -2.4], [1130, 24, 'hunter', 1.26, -2.6],
  [1310, -35, 'longneck', 1.44, -2.5], [1385, 31, 'grazer', 1.2, 2.4], [1440, -27, 'horned', 1.38, -2.2], [1466, -37, 'horned', 1.2, -2.6], [1488, -26, 'horned', 0.78, -2],
  [1620, 39, 'longneck', 1.56, 2.4], [1690, -27, 'hunter', 1.38, -2.5], [1780, 35, 'grazer', 1.32, 2.6], [1850, -37, 'longneck', 1.26, -2.2], [1960, 24, 'plated', 1.44, 2.3], [1985, 34, 'plated', 1.08, 2.7],
  [2080, -33, 'longneck', 1.32, -2.6], [2330, 22, 'hunter', 1.2, 2.5], [2520, -25, 'horned', 1.2, -2.5],
  [2740, 37, 'longneck', 1.38, 2.4], [2820, -27, 'horned', 1.32, -2.4], [2900, -39, 'grazer', 1.2, -2.2], [3010, -29, 'plated', 1.32, -2.5], [3110, -42, 'longneck', 1.5, -2.4], [3200, 29, 'hunter', 1.32, 2.6],
];
const SKINS: Record<Kind, [number, number][]> = {
  longneck: [[0x7f9a72, 0xd8d6ac], [0x8a8f9e, 0xd6d4c4], [0xa88a62, 0xe6d8b0]], grazer: [[0x6f9284, 0xd4dcc0], [0x9a8660, 0xe2d4ac]],
  hunter: [[0xb0683c, 0xecd2a0], [0x6f7f4a, 0xdcd8a4]], horned: [[0xa07f5c, 0xdcc8a0], [0x7c8878, 0xd0d0b4]], plated: [[0x71854a, 0xd6cf98], [0x857a52, 0xdcd0a0]],
};
/** Quanto o ponto está dentro do bosque, de 0 a 1. */
const grove = (s: number): number => {
  let k = 0;
  for (const [a, b, w] of GROVES) k = Math.max(k, Math.min(1, Math.max(0, (Math.min(s - a, b - s) + w) / w)));
  return k * k * (3 - 2 * k);
};

export class Dino extends World {
  protected override readonly asphalt: [number, number] = [0x5a5f60, 0x646968];
  protected override readonly block = 130;
  override readonly hiss = 0.014;
  private readonly motes: Drift;
  private readonly meteors: Meteors;
  private readonly clock = { value: 0 };
  private readonly flocks: { mesh: Mesh; at: P; r: number; pace: number; phase: number }[] = [];
  private readonly herd: (Animal & { s: number })[] = [];

  constructor(scene: Scene, track: Track) {
    super(scene, track, HORIZON, DUSK);
    scene.fog = new Fog(HORIZON, 8, CLEAR);
    this.buildSky();
    const rnd = rng(11);
    this.buildHills((a, b, c) => mix(MOSS[Math.floor(rnd() * 3)], 0x7a7a4e, Math.min(0.7, Math.abs(a[1] - b[1] + a[1] - c[1]) / 14) + rnd() * 0.15), 25);
    this.buildRoad();
    this.buildAnimals();
    this.buildScenery();
    this.buildFallen();
    this.buildStart();
    this.motes = new Drift(scene, { n: 150, vel: [1.4, 0.25, 0.8], fall: 0.4, wobble: 1.2, size: [0.03, 0.04], color: 0xb4c09a });
    this.meteors = new Meteors(this.sky);
  }

  protected sides(idx: number, band: number): [number, number] {
    const c = mix(0x66803f, 0x7c7048, ((idx * 7) % 10) / 12);
    return [c, band ? c : mix(c, 0x000000, 0.08)];
  }

  override update(dist: number, time: number): void {
    const t = this.track, k = grove(t.wrap(dist)), fog = this.scene.fog as Fog;
    fog.far = CLEAR + (THICK - CLEAR) * k;
    fog.near = 8 - 6 * k;
    this.hideFar(fog.far);
    this.clock.value = time;
    this.motes.update(time, this.sky.position);
    const i = t.index(dist + 40);
    this.meteors.update(time, Math.atan2(-t.tx[i], -t.tz[i]));
    for (const { mesh, at, r, pace, phase } of this.flocks) {
      const a = phase + time * pace;
      mesh.visible = Math.hypot(at[0] - this.sky.position.x, at[2] - this.sky.position.z) < fog.far + r;
      if (!mesh.visible) continue;
      mesh.position.set(at[0] + Math.cos(a) * r, at[1] + 2.5 * Math.sin(time * 0.6 + phase), at[2] + Math.sin(a) * r);
      // Inclinado para dentro da volta
      mesh.rotation.set(0, -a, 0.3, 'YXZ');
    }
  }

  private buildSky(): void {
    const g = this.skyDome([[-0.2, HORIZON], [0.05, HORIZON], [0.13, 0xa8b7ac], [0.24, 0x7d98a0], [0.42, 0x4a6c86], [0.8, 0x2c4866], [1.57, 0x213a58]]);
    const rnd = rng(5), inside: P = [0, 0, 0];
    // Serras apagadas pela névoa, a de trás mais clara
    for (const [r, tall, c] of [[606, 0.11, 0xa9b7a9], [600, 0.07, 0x9cad9e]]) for (let az = 0; az < 6.28;) {
      const w = 0.16 + rnd() * 0.22, h = tall * (0.55 + rnd() * 0.6);
      g.fade(onSky(az - w * 0.5, -0.05, r), onSky(az + w * 1.5, -0.05, r), onSky(az + w * 0.62, h, r), onSky(az + w * 0.4, h * 0.96, r), [HORIZON, HORIZON, c, c], inside);
      az += w * 0.8;
    }
    this.addSky(g);
  }

  private buildAnimals(): void {
    const t = this.track, blocks: { geo: Geo; list: Animal[] }[] = [], skin = swaying(this.clock, 0.9);
    HERD.forEach(([s, off, kind, size, turn], i) => {
      const at = this.point(s, off), k = t.index(s), a = Math.atan2(t.tz[k], t.tx[k]) + turn;
      at[1] = this.terrain.at(at[0], at[2]) - 0.1;
      const [color, belly] = SKINS[kind][i % SKINS[kind].length];
      const one = { s, kind, at, face: [Math.cos(a), Math.sin(a)] as [number, number], size, skin: color, belly, phase: i * 1.7 };
      this.herd.push(one);
      const b = blocks[Math.floor(s / this.block)] ??= { geo: new Geo(this.tone), list: [] };
      animal(b.geo, one);
      b.list.push(one);
    });
    blocks.forEach(({ geo, list }, i) => {
      const m = this.add(geo, skin, 2)!;
      sway(m.geometry, list);
      this.span(m, i * this.block, (i + 1) * this.block);
    });
    // Voadores em círculo sobre o campo aberto
    const shape = flyer(this.tone), wings = swaying(this.clock, 4.2);
    for (const [s, off, up, r, pace] of [[330, -40, 27, 34, 0.32], [420, -30, 34, 46, -0.26], [1560, 30, 28, 40, 0.3], [1700, -30, 24, 30, -0.36], [2850, 20, 30, 42, 0.28]]) {
      const mesh = new Mesh(shape, wings), at = this.point(s, off, up);
      mesh.renderOrder = 3;
      // O bico aponta para onde a volta leva
      mesh.scale.set(1.15, 1.15, pace > 0 ? 1.15 : -1.15);
      this.scene.add(mesh);
      this.flocks.push({ mesh, at, r, pace, phase: s });
    }
  }

  private buildScenery(): void {
    const t = this.track, rnd = rng(42), L = t.length, pick = (list: number[]) => list[Math.floor(rnd() * list.length)];
    /** Ninguém planta em cima de um bicho, nem na frente dele. */
    const put = (s: number, off: number, make: (g: Geo) => void, clear = 17, room = 1) => {
      const p = this.point(t.wrap(s), off);
      for (const a of this.herd) {
        const long = a.kind === 'longneck' || a.kind === 'grazer' ? 12 : 7, d = Math.hypot(a.at[0] - p[0], a.at[2] - p[2]);
        if (d < long * a.size * room) return;
        // Corredor livre entre a pista e o bicho, no lado de quem chega
        const ahead = a.s - t.wrap(s);
        if (room >= 1 && ahead > -6 && ahead < 60 && Math.sign(off) === Math.sign(HERD[this.herd.indexOf(a)][1]) && Math.abs(off) < Math.abs(HERD[this.herd.indexOf(a)][1])) return;
      }
      this.put(s, off, make, clear);
    };
    /** Folhas em roseta: samambaias e cicas. */
    const rosette = (g: Geo, y: number, n: number, long: number, rise: number, wide: number, color: number) => {
      const a0 = rnd() * 6;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * 6.283, c = Math.cos(a), s = Math.sin(a), l = long * (0.85 + 0.3 * ((i * 0.618) % 1));
        const at = (r: number, h: number, w: number): P => [c * r * l - s * w, y + h * rise, s * r * l + c * w];
        const cuts: [number, number, number][] = g.far ? [[0, 0, 0.05], [0.5, 1, wide], [1, 0.2, 0]] : [[0, 0, 0.06], [0.3, 0.8, wide], [0.65, 0.95, wide * 0.8], [1, 0.1, 0]];
        g.frond(cuts.map(([r, h, w]): [P, P] => [at(r, h, w), at(r, h, -w)]), mix(color, DEEP, 0.35), mix(color, 0xffffff, 0.08));
      }
    };
    const fern = (g: Geo) => rosette(g, -0.1, g.far ? 6 : 9, 1.9 + rnd() * 1.4, 1.1 + rnd() * 0.6, 0.34, pick(FERN));
    const cycad = (g: Geo) => {
      const h = 0.9 + rnd() * 1.3;
      g.cone(0, -0.6, 0, 1.15, h * 0.6 + 0.6, 1.15, 0x7a5c40, { tw: 1.35, td: 1.35, foot: 0x5a4430 }).cone(0, h * 0.6, 0, 1.35, h * 0.4, 1.35, 0x8a6a48, { tw: 0.8, td: 0.8 });
      rosette(g, h - 0.1, g.far ? 7 : 12, 2.3 + rnd() * 0.7, 0.95, 0.24, mix(pick(FERN), 0x7d9a3a, 0.4));
      if (!g.far) g.cone(0, h - 0.1, 0, 0.5, 0.9, 0.5, 0xd98a3c, { tw: 0.15, td: 0.15, foot: 0xa8602c });
    };
    const treeFern = (g: Geo) => palmTree(g, rnd, 0x6a4c38, [FERN[0], FERN[1]], DEEP, 0.8);
    /** Cavalinhas gigantes: canas em gomos, com um anel de folhas em cada nó. */
    const horsetail = (g: Geo) => {
      for (let q = 0, n = g.far ? 3 : 5; q < n; q++) {
        const x = (rnd() - 0.5) * 2.6, z = (rnd() - 0.5) * 2.2, h = 3.4 + rnd() * 3.6, c = mix(0x5f9a4a, 0x8ab05a, rnd()), parts = g.far ? 3 : 5;
        for (let i = 0; i < parts; i++) {
          const y = (i * h) / parts, w = 0.26 * (1 - (i / parts) * 0.6);
          g.cone(x, y - (i ? 0 : 0.5), z, w, h / parts + (i ? 0 : 0.5), w, c, { tw: w * 0.85, td: w * 0.85, n: 5, foot: mix(c, 0x2a3a20, 0.55) });
          if (i) g.cone(x, y - 0.1, z, 0.2, 0.55, 0.2, mix(c, DEEP, 0.25), { tw: 1.5 - i * 0.2, td: 1.5 - i * 0.2, n: 6, top: mix(c, DEEP, 0.4) });
        }
        g.cone(x, h, z, 0.24, 0.6, 0.24, 0xb0935a, { tw: 0.05, td: 0.05, n: 5 });
      }
    };
    /** Sequoia gigante: tronco avermelhado com sulcos, base larga e copa só lá no alto. */
    const sequoia = (g: Geo) => {
      const h = 40 + rnd() * 18, w = 3.6 + rnd() * 2.2, bark = pick(REDWOOD), green = pick(NEEDLES), n = g.far ? 9 : 14, cuts: [number, number][] = [[-2, 1.75], [0.6, 1.45], [3, 1.1], [9, 0.94], [h * 0.6, 0.62], [h, 0.12]];
      const o = g.origin, rows = cuts.map(([y, r]): P[] => Array.from({ length: n + 1 }, (_, i) => {
        const a = ((i % n) / n) * 6.2832, m = (w / 2) * r * (1 + (i % n % 2 ? 0.09 : -0.09) * (y < 4 ? 1.7 : 1));
        return [o[0] + Math.cos(a) * m, o[1] + y, o[2] + Math.sin(a) * m];
      }));
      g.sheet(rows, gridNormals(rows), (i, j) => mix(j % n % 2 ? mix(bark, 0xffffff, 0.1) : mix(bark, 0x2c1a14, 0.42), 0x5f7a3a, i < 2 ? 0.35 : 0), (i) => [o[0], (rows[i][0][1] + rows[i + 1][0][1]) / 2, o[2]], 0, rows.length - 1, 0.25);
      for (let i = 0, c = g.far ? 5 : 8; i < c; i++) {
        const u = i / (c - 1), y = h * (0.4 + 0.55 * u), W = w * (2.5 - 1.5 * u), a = i * 2.4, r = w * (0.95 - 0.8 * u);
        g.blob(Math.cos(a) * r, y - h * 0.045, Math.sin(a) * r, W, h * 0.13, W, green, { lump: 0.09, n: 7, rings: 4, foot: mix(green, DEEP, 0.6), top: mix(green, 0xc8d890, 0.2) });
      }
    };
    const rock = (g: Geo) => {
      const w = 1.6 + rnd() * 2.6, h = 1 + rnd() * 1.6;
      g.blob(0, -h * 0.5, 0, w * 1.2, h * 1.6, w, STONE, { lump: 0.1, crisp: 0.3, foot: 0x5c6458, top: 0x7d9a58 });
    };
    const nest = (g: Geo) => {
      g.cone(0, -0.4, 0, 3.4, 1, 3.4, 0x7a6040, { tw: 2.7, td: 2.7, top: 0x57432e, n: 12 });
      for (let i = 0; i < 5; i++) g.blob(Math.cos(i * 1.257) * 0.7, 0.35, Math.sin(i * 1.257) * 0.7, 0.62, 0.95, 0.62, i % 2 ? 0xf0e6cc : 0xdfe6d4, { n: 7 });
    };
    // Mata: fileira baixa perto do asfalto, árvores atrás e sequoias nos bosques
    for (const side of [-1, 1]) {
      const pit = (s: number) => side === t.pitSide && s > PIT.start - 34 && s < PIT.end + 24;
      for (let s = 0; s < L - 4; s += 6.5) {
        if (pit(s)) continue;
        const r = rnd(), at = s + rnd() * 5;
        put(at, side * (15.6 + rnd() * 3.4), r < 0.5 ? fern : r < 0.68 ? cycad : r < 0.84 ? horsetail : r < 0.93 ? rock : fern, 14, 0.6);
      }
      for (let s = 0; s < L - 4; s += 11) {
        const k = grove(s), r = rnd(), at = s + rnd() * 8, near = side * (21 + rnd() * 9);
        if (!pit(s)) put(at, near, r < k * 0.72 ? sequoia : r < 0.7 ? treeFern : r < 0.85 ? horsetail : cycad, r < k * 0.72 ? 19.5 : 17);
        if (rnd() < 0.35 + k * 0.5) put(at + 5, side * (33 + rnd() * 24), rnd() < 0.3 + k * 0.6 ? sequoia : treeFern, 28);
      }
    }
    for (const [s, off] of [[205, -23], [1452, -24], [1965, 22], [2806, -24], [3090, -24]]) this.put(s, off, nest);
    this.cornerSigns();
    // Placas com uma pegada de três dedos, na entrada da planície e no fim do bosque
    for (const s of [500, 1290, 2700]) for (const side of [-1, 1]) this.put(s, side * 13.2, (g) => {
      g.box(0, 0, 0, 0.16, 1.5, 0.16, 0x6a5a44).box(0, 1.3, 0, 2.2, 2.1, 0.14, 0xf2b632, { lit: false });
      g.cone(0, 1.55, 0.1, 0.62, 0.62, 0.06, 0x2a2418, { lit: false, n: 8 });
      for (const q of [-1, 0, 1]) g.box(q * 0.24, 2.05, 0.1, 0.24, q ? 0.72 : 0.95, 0.06, 0x2a2418, { tw: 0.05, tx: q * 0.42, lit: false });
    });
    this.pitBoxes([0x8f7a58, 0x5c8a6a]);
    this.flush();
    this.gantry(560, -13.2, 13.2, 8, 'BOSQUE DAS SEQUOIAS', '#3a2418', '#f4e2b8', 13);
    this.gantry(1350, -13.2, 13.2, 8, 'PLANÍCIE DAS MANADAS', '#2f4a2c', '#f4f0c8', 13);
  }

  /** Sequoia caída de um lado ao outro, alta o bastante para passar por baixo. */
  private buildFallen(): void {
    for (const s of [860, 2420]) {
      const g = new Geo(this.tone), a = this.point(s, -37), b = this.point(s + 5, 37), road = this.point(s, 0)[1], n = 14, cuts = 9, rnd = rng(s);
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]), ux = (b[0] - a[0]) / l, uz = (b[2] - a[2]) / l;
      const mid = (i: number): P => { const u = i / cuts; return [a[0] + (b[0] - a[0]) * u, road + 11.6 + 1.4 * u, a[2] + (b[2] - a[2]) * u]; };
      const rows = Array.from({ length: cuts + 1 }, (_, i): P[] => {
        const c = mid(i), r = 2.7 - 0.09 * i;
        return Array.from({ length: n + 1 }, (_, j) => {
          const t = ((j % n) / n) * 6.2832, m = r * (j % n % 2 ? 1.07 : 0.93);
          return [c[0] - uz * Math.cos(t) * m, c[1] + Math.sin(t) * m, c[2] + ux * Math.cos(t) * m];
        });
      });
      // Musgo em cima, casca embaixo
      g.sheet(rows, gridNormals(rows), (_, j) => { const up = Math.sin(((j % n) / n) * 6.2832); return up > 0.55 ? mix(0x6d9448, 0x4f7a42, rnd()) : j % n % 2 ? 0xa06044 : 0x5e3426; }, (i) => { const p = mid(i), q = mid(i + 1); return [(p[0] + q[0]) / 2, p[1], (p[2] + q[2]) / 2]; }, 0, cuts, 0.25);
      for (const i of [0, cuts]) for (let j = 0; j < n; j++) g.tri(mid(i), rows[i][j], rows[i][j + 1], 0xd9a878, mid(i ? cuts - 1 : 1));
      // Pedras que seguram as pontas
      for (const p of [a, b]) { const y = this.terrain.at(p[0], p[2]); const h = road + 12.6 - y, look = { lump: 0.09, crisp: 0.35, n: 10, rings: 5, foot: 0x5c6458, top: 0x7d9a58 }, q = p === a ? 1 : -1;
        g.place(p[0] + ux * 4 * q, y, p[2] + uz * 4 * q, ux, uz).blob(0, -h * 0.35, 0, 17, h * 1.35, 14, STONE, look).blob(7, -h * 0.3, -2, 11, h * 0.95, 11, mix(STONE, 0x5c6458, 0.4), look); }
      // Cipós
      for (let i = 0; i < 7; i++) { const u = 0.2 + i * 0.1, h = 1 + rnd() * 2; g.place(a[0] + (b[0] - a[0]) * u, road + 9.4 + 1.4 * u - h, a[2] + (b[2] - a[2]) * u, ux, uz).cone(0, 0, 0, 0.05, h + 0.6, 0.05, 0x4f7a42, { tw: 0.22, td: 0.22, n: 5 }); }
      this.span(this.add(g, this.thin, 3), s - 20, s + 20);
    }
  }
}

/** Meteoros: riscos de fogo que cruzam o céu à frente de quem dirige. */
class Meteors {
  private readonly list: { pivot: Group; mesh: Mesh; mat: MeshBasicMaterial; born: number; life: number; from: P; go: P }[] = [];
  private readonly rnd = rng(31);
  private next = 0;

  constructor(sky: Group) {
    const g = new Geo(), behind: P = [0, 0, -9999], R = 590;
    // Cauda em três faixas, da brasa ao nada; o clarão da cabeça por cima
    const cuts: [number, number, number, number][] = [[0, 3.6, 0xffe2a0, 0x7a2c08], [26, 3, 0xff9a3c, 0x521a04], [74, 1.8, 0x9a3a10, 0x240a02], [150, 0.4, 0x000000, 0x000000]];
    for (let i = 0; i < 3; i++) for (const q of [-1, 1]) {
      const [x, w, c, e] = cuts[i], [X, W, C, E] = cuts[i + 1];
      g.fade([x, 0, -R], [X, 0, -R], [X, q * W, -R], [x, q * w, -R], [c, C, E, e], behind);
    }
    const n = 14, disc = (r: number, inner: number, outer: number) => {
      const p = (i: number): P => { const a = (i / n) * 6.2832; return [Math.cos(a) * r, Math.sin(a) * r, -R + 1]; }, up: P = [0, 1, 0];
      for (let i = 0; i < n; i++) g.soft([[0, 0, -R + 1], p(i), p(i + 1)], [up, up, up], [inner, outer, outer], behind, false);
    };
    disc(11, 0xb05a20, 0x000000); disc(3.8, 0xffffff, 0xffb050);
    const geo = g.build();
    for (let i = 0; i < 5; i++) {
      const mat = new MeshBasicMaterial({ vertexColors: true, blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false });
      const pivot = new Group(), mesh = new Mesh(geo, mat);
      mesh.renderOrder = 12; mesh.frustumCulled = false; pivot.visible = false;
      pivot.add(mesh);
      sky.add(pivot);
      this.list.push({ pivot, mesh, mat, born: 0, life: 1, from: [0, 0, 0], go: [0, 0, 0] });
    }
  }

  /** `heading` é para onde a pessoa olha. */
  update(time: number, heading: number): void {
    if (time > this.next) {
      this.next = time + 0.5 + this.rnd() * 1.3;
      const m = this.list.find((q) => !q.pivot.visible), r = this.rnd;
      if (m) {
        const dir = r() < 0.5 ? -1 : 1, fall = 0.28 + r() * 0.35, speed = 120 + r() * 110;
        m.born = time; m.life = 1.8 + r() * 1.4;
        m.from = [-dir * (60 + r() * 240), 105 + r() * 120, 0];
        m.go = [dir * speed * Math.cos(fall), -speed * Math.sin(fall), 0];
        m.pivot.rotation.y = heading + (r() - 0.5) * 0.7;
        // A cauda fica para trás do movimento
        m.mesh.rotation.z = Math.atan2(-m.go[1], -m.go[0]);
        m.mesh.scale.set(1, 1, 1).multiplyScalar(0.8 + r()).setZ(1);
        m.pivot.visible = true;
      }
    }
    for (const m of this.list) {
      if (!m.pivot.visible) continue;
      const t = time - m.born, u = t / m.life;
      if (u >= 1 || t < 0) { m.pivot.visible = false; continue; }
      m.mesh.position.set(m.from[0] + m.go[0] * t, m.from[1] + m.go[1] * t, 0);
      m.mat.color.setScalar(Math.min(1, u * 6, (1 - u) * 3));
    }
  }
}
