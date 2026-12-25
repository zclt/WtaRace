// Pista: traçado, amostragem e terreno. Não depende do navegador, então roda nos testes.
import { CatmullRomCurve3, Vector3 } from 'three';

export const ROAD_HALF = 7;
export const CURB = 8;
export const SHOULDER = 14.5;
export const SKIRT = 22;
/** Limite lateral do carro. */
export const WALL = 13;

/** Pit lane logo depois da linha de largada (metros a partir da linha). `lane` é a faixa de passagem e `bay` a das vagas. */
export const PIT = { start: 60, end: 270, box: 170, lane: 9.9, bay: 12.9, inner: 8.2 };
/** Mureta entre a pista e o box, do lado do box: só se entra e sai pelas pontas. */
export const PIT_WALL = { from: 82, to: 248, l: 8.1, r: 8.6 };
/** Uma vaga de abastecimento por carro, em fila. */
export const BAYS = 6;
export const BAY_LEN = 9;
/** Centro da vaga n, em metros a partir da largada. A última é a mais à frente. */
export const bayAt = (n: number) => PIT.box + (n - (BAYS - 1) / 2) * BAY_LEN;

/** Física de curva: empurrão lateral = PUSH * curvatura * v². STEER = velocidade lateral máxima. */
export const PUSH = 0.22;
export const STEER = 11;

type XYZ = [number, number, number];

export interface TrackDef {
  id: string;
  name: string;
  /** Nome curto, para a tabela do campeonato. */
  short?: string;
  theme: 'coast' | 'city' | 'snow' | 'mine' | 'desert' | 'forest' | 'rain' | 'west' | 'dino' | 'ruins' | 'park' | 'island' | 'jungle' | 'ocean' | 'horror' | 'rastro' | 'orbit' | 'skyline';
  /** x (leste), y (altura), z (sul). O primeiro ponto é a linha de largada. */
  points: XYZ[];
  /** Aviso mostrado no menu. */
  note?: string;
  /** Manchas sobre a pista, todas do mesmo piso. */
  patches?: Patch[];
  surface?: Surface;
  /** Áreas de escape com brita, no acostamento: seguram o carro que abriu demais a curva. */
  gravel?: Gravel[];
  /** Fantasmas que atravessam a pista de um lado para o outro. */
  ghosts?: Ghost[];
  /** Túnel que atravessa um morro. */
  tunnel?: [number, number];
  /** Trecho em ponte, que passa por cima de outro trecho ou da água. */
  bridge?: [number, number];
  /** Desmoronamentos: pedras sólidas que fecham meia pista. */
  rocks?: RockFall[];
  /** Obstáculos sólidos: pedras e paredes que deixam uma ou duas passagens. */
  blocks?: Block[];
  /** Buracos no asfalto: dá para desviar; quem cai em um perde velocidade. */
  holes?: Hole[];
  /** Balões gigantes sobre a pista, em fileiras: estouram na batida e tiram velocidade. */
  balloons?: Balloon[];
  /** Curvas inclinadas: o lado de dentro fica mais baixo e segura o carro. */
  banks?: Bank[];
  /** Lombadas de baixa gravidade: metro da crista de cada uma. Quem passa rápido flutua. */
  bumps?: number[];
  /** Trechos sem luminárias, em metros a partir da largada. */
  dark?: [number, number][];
  /** Ritmo dos rivais nesta pista em relação às outras (1 = igual). */
  rivalPace?: number;
  /** Lado do pit lane: 1 é a direita (padrão), -1 a esquerda. */
  pitSide?: 1 | -1;
}

/** Mancha: trecho em metros a partir da largada, centro lateral e meia largura. */
export interface Patch { from: number; to: number; x: number; w: number; }
/** Brita entre a zebra e a mureta: side 1 é o acostamento da direita, -1 o da esquerda. */
export interface Gravel { from: number; to: number; side: 1 | -1; }
/** Pedras do meio da pista até a parede: side 1 fecha a direita, -1 a esquerda. */
export interface RockFall { from: number; to: number; side: 1 | -1; }
/** Obstáculo sólido, do lado l até o lado r da pista. ±EDGE quer dizer até a ruína ao lado, sem passagem. */
export interface Block { from: number; to: number; l: number; r: number; kind: 'rubble' | 'wall' | 'satellite' | 'meteor' | 'works'; }
/** Curva inclinada: `tilt` é quanto a pista sobe por metro para a direita. Entra e sai aos poucos, dentro do trecho. */
export interface Bank { from: number; to: number; tilt: number; }
/** Lombada: meio comprimento e altura da crista. */
export const BUMP = { half: 6, h: 0.6 };
export const EDGE = 15;
/** Buraco: metro da pista, centro lateral e raio. */
export interface Hole { s: number; x: number; r: number; }
/** Balão: metro da pista, centro lateral e raio. Os da mesma fileira têm o mesmo `s`. */
export interface Balloon { s: number; x: number; r: number; }
const row = (s: number, ...xs: number[]): Balloon[] => xs.map((x) => ({ s, x, r: 1.25 }));
/** Passagens livres ao lado de um obstáculo: até onde vai o centro do carro. */
export interface Gate { from: number; to: number; kind: Block['kind'] | 'balloon'; lanes: [number, number][]; }
/** Metade da largura de um carro. */
export const CAR_HALF = 1;
/** Quanto as pedras passam do centro da pista para o lado fechado. */
export const ROCK_EDGE = 0.3;
/** Como cada piso muda o carro. */
export interface Feel {
  /** Quanto da força lateral sobra. */ grip: number;
  /** Tranco lateral na entrada. */ jolt: number;
  /** Quanto a traseira balança. */ sway: number;
  /** Freio extra: fixo e por m/s acima de 12. */ drag: [number, number];
}
export const SURFACES = {
  snow: { grip: 0.6, jolt: 3, sway: 4, drag: [2, 0.13] },
  sand: { grip: 0.86, jolt: 0.6, sway: 1.2, drag: [4, 0.24] },
  water: { grip: 0.5, jolt: 3.4, sway: 5, drag: [3, 0.18] },
  popcorn: { grip: 0.5, jolt: 3.2, sway: 5.5, drag: [2, 0.12] },
  wet: { grip: 0.55, jolt: 2.6, sway: 4.2, drag: [1.5, 0.1] },
  ice: { grip: 0.52, jolt: 2.8, sway: 4.6, drag: [1.2, 0.09] },
  gravel: { grip: 0.85, jolt: 0.8, sway: 1.6, drag: [7, 0.32] },
} satisfies Record<string, Feel>;
export type Surface = keyof typeof SURFACES;

/** Vai e volta entre as duas margens. period em segundos; phase de 0 a 1. */
export interface Ghost { s: number; period: number; phase: number; }
/** Posição lateral do fantasma e o sentido em que anda. */
export function ghostAt(g: Ghost, time: number): { x: number; dir: 1 | -1 } {
  const u = (((time / g.period + g.phase) % 1) + 1) % 1;
  return { x: 14 * (1 - 4 * Math.abs(u - 0.5)), dir: u < 0.5 ? 1 : -1 };
}

/** Bordas esquerda e direita da mancha em s, ou null fora dela. Desenho e física usam a mesma forma. */
export function patchEdges(p: Patch, s: number): [number, number] | null {
  if (s < p.from || s > p.to) return null;
  const end = Math.min(1, Math.min(s - p.from, p.to - s) / 9), w = p.w * Math.sqrt(end);
  return [Math.max(-CURB, p.x - w + 0.5 * Math.sin(s * 0.45)), Math.min(CURB, p.x + w + 0.5 * Math.sin(s * 0.37 + 2))];
}

// O mar fica a leste, à direita da reta principal.
const COAST_POINTS: XYZ[] = [
  [300, 5, 190], [300, 5, 60], [300, 5, -80], [294, 6, -220], [250, 9, -335], [150, 13, -388],
  [55, 15, -340], [10, 14, -245], [-55, 13, -175], [-150, 15, -190], [-250, 20, -268], [-350, 24, -245],
  [-392, 24, -150], [-340, 20, -50], [-245, 16, 10], [-195, 14, 95], [-240, 13, 190], [-325, 15, 275],
  [-318, 16, 370], [-220, 13, 412], [-115, 9, 365], [-30, 7, 285], [60, 6, 262], [130, 6, 325],
  [205, 5, 398], [280, 5, 370], [300, 5, 285],
];

/** Ruas retas ligadas por esquinas arredondadas. Cada esquina: x, altura, z, raio. */
function streets(start: XYZ, corners: [number, number, number, number][]): XYZ[] {
  const out: XYZ[] = [start], n = corners.length;
  let from = start;
  const line = (to: XYZ) => {
    const parts = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[2] - from[2]) / 20));
    for (let i = 1; i <= parts; i++) {
      const f = i / parts, e = f * f * (3 - 2 * f);
      out.push([from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * e, from[2] + (to[2] - from[2]) * f]);
    }
    from = to;
  };
  for (let c = 0; c < n; c++) {
    const [x, y, z, r] = corners[c], a = c ? corners[c - 1] : start, b = c + 1 < n ? corners[c + 1] : start;
    // Ponto no meio de uma reta: só muda a altura.
    if (!r) { line([x, y, z]); continue; }
    const la = Math.hypot(x - a[0], z - a[2]), lb = Math.hypot(b[0] - x, b[2] - z);
    const ux = (x - a[0]) / la, uz = (z - a[2]) / la, vx = (b[0] - x) / lb, vz = (b[2] - z) / lb;
    const turn = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz), cut = r * Math.tan(Math.abs(turn) / 2), sg = Math.sign(turn);
    line([x - ux * cut, y, z - uz * cut]);
    const cx = from[0] - uz * r * sg, cz = from[2] + ux * r * sg, steps = Math.max(2, Math.round((Math.abs(turn) * r) / 10));
    for (let i = 1; i <= steps; i++) {
      const t = (turn * i) / steps, dx = uz * r * sg, dz = -ux * r * sg;
      out.push([cx + dx * Math.cos(t) - dz * Math.sin(t), y, cz + dx * Math.sin(t) + dz * Math.cos(t)]);
    }
    from = out[out.length - 1];
  }
  line(start);
  out.pop(); // a curva fecha sozinha
  return out;
}

/** Sobe e desce ao longo da volta: metros a partir da largada e a altura em cada um. */
function ripple(points: XYZ[], hills: [number, number][]): XYZ[] {
  let s = 0;
  return points.map(([x, , z], i) => {
    if (i) s += Math.hypot(x - points[i - 1][0], z - points[i - 1][2]);
    const k = hills.findIndex(([at]) => at > s);
    if (k < 1) return [x, hills[hills.length - 1][1], z];
    const [[a, h], [b, H]] = [hills[k - 1], hills[k]], f = (s - a) / (b - a);
    return [x, h + (H - h) * f * f * (3 - 2 * f), z];
  });
}

/** Como `ripple`, mas com ladeiras de inclinação constante, arredondadas só nas pontas. */
function grade(points: XYZ[], hills: [number, number][]): XYZ[] {
  const at = (s: number) => {
    const k = hills.findIndex(([m]) => m > s);
    if (k < 1) return hills[k < 0 ? hills.length - 1 : 0][1];
    const [[a, h], [b, H]] = [hills[k - 1], hills[k]];
    return h + ((H - h) * (s - a)) / (b - a);
  };
  let s = 0;
  return points.map(([x, , z], i) => {
    if (i) s += Math.hypot(x - points[i - 1][0], z - points[i - 1][2]);
    let y = 0;
    for (let q = -5; q <= 5; q++) y += at(s + q * 8) / 11;
    return [x, y, z];
  });
}

export const COAST: TrackDef = { id: 'litoral', name: 'Costa do Coqueiral', theme: 'coast', points: COAST_POINTS };
export const CITY: TrackDef = {
  id: 'cidade', name: 'Cidade Lua Cheia', theme: 'city',
  points: streets([300, 4, 180], [
    [300, 6, -300, 55], [110, 9, -300, 42], [110, 6, -120, 40], [-70, 6, -120, 40], [-70, 12, -310, 45],
    [-330, 16, -310, 70], [-330, 9, -20, 85], [-200, 5, 110, 75], [-330, 8, 240, 85], [-330, 6, 390, 50],
    [-60, 4, 390, 120], [40, 4, 330, 120], [300, 4, 330, 55],
  ]),
};
/** Sobe do vale até o passo, a leste, e desce em ondas de volta à vila. */
export const SNOW: TrackDef = {
  id: 'serra', name: 'Serra da Aurora', theme: 'snow', rivalPace: 0.98, pitSide: -1,
  note: 'Cuidado com a neve na pista: o carro derrapa e perde velocidade. Desvie quando houver asfalto livre.',
  points: [
    [-430, 14, -150], [-430, 14, -30], [-430, 15, 90], [-428, 20, 200], [-390, 31, 310], [-290, 40, 370],
    [-185, 52, 340], [-130, 56, 245], [-125, 46, 140], [-65, 53, 55], [35, 67, 45], [110, 80, 115],
    [125, 88, 220], [170, 85, 320], [250, 74, 340], [305, 62, 265], [300, 50, 160], [275, 47, 50],
    [290, 57, -60], [270, 45, -170], [190, 33, -235], [90, 27, -205], [0, 37, -150], [-90, 30, -180],
    [-130, 19, -270], [-210, 13, -345], [-315, 12, -355], [-405, 13, -310], [-430, 14, -235],
  ],
  // Centro 0 cobre a pista toda; ±4 deixa livre o outro lado.
  surface: 'snow',
  patches: [
    { from: 360, to: 415, x: 4, w: 4.2 }, { from: 610, to: 665, x: 0, w: 11 }, { from: 850, to: 900, x: -4, w: 4.2 },
    { from: 1115, to: 1170, x: 4, w: 4.2 }, { from: 1345, to: 1400, x: 0, w: 11 }, { from: 1700, to: 1760, x: 4, w: 4.2 },
    { from: 1890, to: 1940, x: 0, w: 11 }, { from: 2060, to: 2110, x: -4, w: 4.2 }, { from: 2325, to: 2380, x: 4, w: 4.2 },
    { from: 2600, to: 2655, x: -4, w: 4.2 }, { from: 2790, to: 2845, x: 0, w: 11 },
  ],
};
/** Toda dentro da montanha: desce por galerias até o salão mais fundo, a nordeste, e volta a subir. */
export const MINE: TrackDef = {
  id: 'mina', name: 'Mina do Breu', theme: 'mine',
  note: 'Dois desmoronamentos fecham meia pista. As placas mostram o lado livre. Nos trechos escuros, só os faróis iluminam.',
  points: streets([-250, 33, 330], [
    [280, 33, 330, 70], [280, 29, 120, 60], [120, 26, 120, 45], [120, 22.5, -20, 45],
    [300, 17, -60, 70], [300, 10, -300, 80], [60, 6, -330, 90], [-40, 9, -180, 60], [-180, 13, -300, 60],
    [-340, 18, -260, 80], [-380, 24, -60, 90], [-220, 26, 60, 70], [-400, 29.5, 160, 55], [-400, 33, 330, 60],
  ]),
  rocks: [{ from: 372, to: 384, side: -1 }, { from: 1484, to: 1496, side: 1 }],
  dark: [[560, 900], [1400, 1790], [2110, 2520]],
};
/** Quatro retas longas entre dunas, com areia soprada sobre o asfalto. */
export const DESERT: TrackDef = {
  id: 'deserto', name: 'Deserto Escaldante', short: 'Deserto', theme: 'desert', rivalPace: 0.97, surface: 'sand',
  note: 'Retas para acelerar tudo. A areia segura o carro: em 3 pontos ela cobre meia pista e dá para desviar; em 1 ponto cobre a pista toda.',
  points: streets([330, 10, 250], [
    [330, 14, -510, 100], [-470, 18, -510, 100], [-470, 12, -140, 95], [90, 9, 70, 110], [70, 10, 480, 85], [330, 10, 480, 85],
  ]),
  patches: [
    { from: 470, to: 530, x: 4, w: 4.2 }, { from: 1180, to: 1240, x: -4, w: 4.2 }, { from: 1660, to: 1712, x: 0, w: 11 }, { from: 2120, to: 2180, x: 4, w: 4.2 },
  ],
};
/** Sinuosa entre as árvores; os fantasmas ficam no meio da volta, e o túnel atravessa o morro no fim. */
export const FOREST: TrackDef = {
  id: 'floresta', name: 'Floresta Assustadora', short: 'Floresta', theme: 'forest',
  note: 'Noite sem lua. No meio da volta, fantasmas atravessam a pista: quem bate em um deles perde velocidade. Depois vem o túnel.',
  points: streets([280, 10, 300], [
    [280, 12, -110, 70], [120, 16, -110, 45], [120, 20, -290, 50], [-40, 24, -430, 60], [-230, 26, -330, 60], [-430, 28, -430, 60],
    [-450, 22, -130, 80], [-250, 20, -20, 60], [-410, 18, 180, 65], [-330, 14, 430, 85], [280, 10, 430, 70],
  ]),
  ghosts: [
    { s: 1385, period: 11, phase: 0.1 }, { s: 1420, period: 12.5, phase: 0.55 }, { s: 1455, period: 10.5, phase: 0.85 },
    { s: 1490, period: 12, phase: 0.3 }, { s: 1525, period: 11.5, phase: 0.7 }, { s: 1562, period: 10, phase: 0.05 },
    { s: 1600, period: 12, phase: 0.45 }, { s: 1640, period: 11, phase: 0.92 }, { s: 1680, period: 10.5, phase: 0.6 },
  ],
  tunnel: [2370, 2640],
};
/** Um 8: a primeira passagem pelo meio vai por baixo, a segunda volta por cima, na ponte. */
export const INFINITY: TrackDef = {
  id: 'infinito', name: 'O Infinito', short: 'Infinito', theme: 'rain',
  note: 'Pista em forma de 8, debaixo de chuva. No meio, você passa por baixo da ponte e depois volta por cima dela.',
  points: streets([60, 12, -410], [
    [-380, 12, -410, 90], [-400, 7, -190, 110], [220, 7, 190, 110], [200, 10, 410, 95], [-380, 14, 410, 95], [-400, 17.5, 190, 110], [220, 17.5, -190, 110], [200, 13, -410, 90],
  ]),
  bridge: [2585, 2681],
};
/** Estrada de terra entre a vila e as mesetas, com dois trechos de poças. */
export const WEST: TrackDef = {
  id: 'offroad', name: 'Off Road', short: 'Off Road', theme: 'west', surface: 'water',
  note: 'Estrada de terra no Velho Oeste, com muita poeira e tempestade chegando. Em 2 trechos há poças: o carro desliza e perde velocidade.',
  points: streets([-420, 10, 150], [
    [-420, 12, -400, 90], [-200, 16, -430, 80], [-130, 20, -250, 70], [30, 22, -180, 60], [110, 17, -400, 70], [320, 14, -400, 90], [320, 21, -60, 80], [120, 25, 40, 70],
    [260, 18, 220, 70], [200, 12, 425, 80], [-60, 10, 380, 70], [-180, 13, 250, 60], [-300, 11, 430, 60], [-420, 10, 430, 55],
  ]),
  // Dois trechos com três poças cada; a do meio do segundo cobre a estrada toda.
  patches: [
    { from: 1560, to: 1590, x: 4, w: 4.2 }, { from: 1622, to: 1652, x: -4, w: 4.2 }, { from: 1686, to: 1718, x: 4, w: 4.2 },
    { from: 2465, to: 2495, x: -4, w: 4.2 }, { from: 2528, to: 2550, x: 0, w: 11 }, { from: 2582, to: 2612, x: 4, w: 4.2 },
  ],
};
/** Curvas longas por um vale de névoa: campo aberto na largada, bosque de sequoias, e a planície das manadas. */
export const DINO: TrackDef = {
  id: 'dinossauros', name: 'Vale dos Dinossauros', short: 'Dinos', theme: 'dino',
  note: 'Neblina, sequoias gigantes, dinossauros na paisagem e meteoros no céu. No bosque a névoa fecha: siga as placas.',
  points: streets([-120, 8, 450], [
    [310, 10, 450, 90], [310, 14, 200, 80], [90, 18, 140, 75], [60, 22, -60, 80], [300, 20, -150, 80], [260, 14, -430, 95],
    [-60, 10, -440, 90], [-110, 14, -200, 75], [-300, 17, -230, 80], [-470, 11.5, 30, 100], [-220, 10.5, 120, 70], [-420, 8, 300, 65], [-400, 8, 450, 60],
  ]),
};
/** Avenida arrasada ao pôr do sol: a reta da largada aponta para o sol; pedras, paredes e buracos ficam só nas retas. */
export const RUINS: TrackDef = {
  id: 'devastada', name: 'Terra Devastada', short: 'Ruínas', theme: 'ruins', rivalPace: 0.975,
  note: 'Cidade destruída ao pôr do sol. Pedras e paredes caídas fecham parte da pista: as placas mostram por onde passar. Desvie também dos buracos.',
  points: streets([200, 10, 440], [
    [-420, 12, 440, 85], [-420, 16, 150, 70], [-220, 18, 70, 65], [-220, 20, -130, 65], [-420, 21, -210, 65], [-400, 19, -430, 80],
    [60, 14, -440, 90], [110, 13, -210, 70], [330, 13, -170, 80], [270, 10, 130, 130], [350, 9, 440, 80],
  ]),
  blocks: [
    { from: 345, to: 353, l: -EDGE, r: -0.3, kind: 'rubble' }, { from: 470, to: 471.6, l: 0.3, r: EDGE, kind: 'wall' },
    { from: 970, to: 971.6, l: -2.2, r: 2.2, kind: 'wall' }, { from: 1160, to: 1168, l: 0.3, r: EDGE, kind: 'rubble' },
    // Portão: parede dos dois lados, passagem no meio
    { from: 1800, to: 1801.6, l: -EDGE, r: -3.4, kind: 'wall' }, { from: 1800, to: 1801.6, l: 3.4, r: EDGE, kind: 'wall' },
    { from: 1915, to: 1923, l: -EDGE, r: -0.3, kind: 'rubble' }, { from: 2225, to: 2226.6, l: 0.3, r: EDGE, kind: 'wall' },
    { from: 2635, to: 2643, l: -EDGE, r: -0.3, kind: 'rubble' }, { from: 2750, to: 2751.6, l: 0.3, r: EDGE, kind: 'wall' },
    { from: 2895, to: 2903, l: -2, r: 2, kind: 'rubble' },
  ],
  holes: [
    { s: 715, x: -3.4, r: 1.5 }, { s: 742, x: 2.6, r: 1.7 }, { s: 772, x: -1.2, r: 1.4 },
    { s: 1335, x: 3.2, r: 1.6 }, { s: 1362, x: -2.4, r: 1.7 }, { s: 1392, x: 1.4, r: 1.4 },
    { s: 1565, x: 0, r: 1.8 },
    { s: 1985, x: 3.6, r: 1.5 }, { s: 2006, x: -0.8, r: 1.7 }, { s: 2410, x: 1.8, r: 1.7 }, { s: 2432, x: -3, r: 1.5 },
    { s: 2965, x: -3.4, r: 1.6 }, { s: 2990, x: 2.8, r: 1.7 }, { s: 3012, x: -0.6, r: 1.4 },
  ],
};
/** Parque à noite: a reta da largada aponta para a roda-gigante; balões nas retas, pipoca nas curvas e entre elas. */
export const PARK: TrackDef = {
  id: 'parque', name: 'Parque das Luzes', short: 'Parque', theme: 'park', surface: 'popcorn',
  note: 'Parque de diversões à noite, com fogos no céu. Desvie dos balões: eles estouram e tiram velocidade. Na pipoca, o carro derrapa.',
  points: streets([-90, 8, -430], [
    [300, 8, -430, 90], [300, 10, -190, 75], [120, 12, -130, 70], [120, 14, 50, 65], [300, 13, 100, 75], [290, 11, 400, 95],
    [20, 10, 410, 85], [-20, 12, 240, 75], [-240, 13, 300, 80], [-440, 11, 230, 90], [-430, 12, 20, 80], [-250, 13, -60, 75],
    [-270, 10, -230, 65], [-440, 8, -280, 60], [-440, 8, -430, 60],
  ]),
  patches: [
    { from: 640, to: 690, x: 4, w: 4.2 }, { from: 1080, to: 1125, x: -4, w: 4.2 }, { from: 1455, to: 1510, x: 0, w: 11 }, { from: 1600, to: 1650, x: 4, w: 4.2 },
    { from: 2165, to: 2215, x: -4, w: 4.2 }, { from: 2425, to: 2475, x: 4, w: 4.2 }, { from: 2765, to: 2815, x: 0, w: 11 }, { from: 2950, to: 3000, x: -4, w: 4.2 },
  ],
  balloons: [
    ...row(495, -4.6, -1.2), ...row(850, 4.6, 1.2), ...row(1015, 0), ...row(1185, -5, 5), ...row(1285, 4.6, 1.2), ...row(1870, -4.6, -1.2),
    ...row(2055, 0), ...row(2290, 4.6, 1.2), ...row(2640, -5, 5), ...row(3110, -4.6, -1.2), ...row(3210, 4.6, 1.2),
  ],
};
/**
 * Inspirada em Florianópolis: a avenida à beira da baía, a ponte pênsil para o oeste, contra o sol, e a volta pela
 * rodovia entre os morros e as dunas do norte. A baía fica no meio do circuito.
 */
export const ISLAND: TrackDef = {
  id: 'floripa', name: 'Ilha da Magia', short: 'Floripa', theme: 'island',
  note: 'Fim de tarde em Florianópolis: Beira-Mar Norte, ponte Hercílio Luz e SC-403, até as dunas dos Ingleses. Sem obstáculos: é só acelerar.',
  points: streets([330, 5, -260], [
    [330, 5.5, 100, 0], [330, 14, 400, 85], [20, 23, 400, 0], [-400, 14, 400, 80], [-400, 15, 215, 70], [-255, 20, 90, 70], [-400, 25, -60, 75],
    [-330, 25, -270, 80], [-420, 22, -440, 75], [-130, 13, -440, 70], [20, 9, -310, 75], [170, 6, -440, 70], [330, 5, -440, 70],
  ]),
  bridge: [719, 1165],
};
/** Onde a água entra no mapa da ilha: metros para dentro da margem (negativo em terra). */
export function islandWater(x: number, z: number): number {
  const east = 300 - 66 * smooth(290, 350, z) + 4 * Math.sin(z * 0.03), west = -196 + 8 * Math.sin(z * 0.021 + 1), north = -232 + 6 * Math.sin(x * 0.03);
  return Math.max(Math.min(east - x, x - west, z - north), z - 484 + 5 * Math.sin(x * 0.024), -500 - z + 7 * Math.sin(x * 0.02));
}
/**
 * Floresta amazônica de dia, em ondas: mata fechada e túnel de árvores ao norte, terra indígena à beira do lago,
 * ponte de madeira sobre o igarapé, garimpo e queimada ao sul, e a mata de novo.
 */
export const JUNGLE: TrackDef = {
  id: 'amazonia', name: 'Coração da Amazônia', short: 'Amazônia', theme: 'jungle',
  note: 'Mata fechada, muitas curvas, subidas e descidas. No caminho: túnel de árvores, terra indígena, garimpo e queimada. Sem obstáculos, mas a fumaça da queimada encurta a visão.',
  points: ripple(streets([-420, 0, 310], [
    [-420, 0, -100, 55], [-290, 0, -170, 50], [-310, 0, -400, 60], [-180, 0, -440, 55], [-130, 0, -250, 55], [20, 0, -230, 60], [60, 0, -420, 60],
    [230, 0, -440, 60], [330, 0, -300, 60], [215, 0, -150, 55], [330, 0, -70, 50], [330, 0, 200, 55], [180, 0, 190, 50],
    [200, 0, 360, 55], [60, 0, 440, 60], [-20, 0, 320, 55], [-150, 0, 240, 55], [-180, 0, 430, 60], [-300, 0, 380, 60], [-420, 0, 450, 50],
  ]), [
    [0, 9], [260, 9], [390, 18], [500, 13], [650, 24], [760, 18], [910, 28], [1050, 19], [1160, 25], [1300, 16], [1440, 25], [1580, 15], [1720, 10], [1960, 8],
    [2020, 9], [2160, 9], [2300, 19], [2410, 14], [2560, 25], [2680, 19], [2820, 29], [2970, 19], [3070, 24], [3230, 13], [3350, 9],
  ]),
  bridge: [2045, 2135],
};
/** Trechos da Amazônia, em metros a partir da largada. */
export const WILDS = { tunnel: [600, 850], village: [1765, 2030], mine: [2190, 2480], burn: [2600, 3000] } satisfies Record<string, [number, number]>;
/** Cavas do garimpo: metro da pista, distância lateral e raio. */
const DIGS: [number, number, number][] = [[2215, -42, 15], [2282, -44, 17], [2365, 43, 16], [2425, 45, 18]];
/** O lago da Amazônia, no meio da volta, com uma enseada em frente à aldeia. Positivo dentro da água. */
const jungleLake = (x: number, z: number): number =>
  Math.max((1 - Math.hypot((x - 60) / 125, (z - 10) / 85)) * 85, 50 - Math.hypot(x - 150, z + 48)) + 4 * Math.sin(x * 0.05 + z * 0.03);
/** Onde há água na Amazônia (positivo): o lago e o igarapé que sai dele e passa sob a ponte. */
export function jungleWater(x: number, z: number): number {
  return Math.max(jungleLake(x, z), x > 110 ? 26 - Math.abs(z - 22 - 5 * Math.sin((x - 330) * 0.03)) : -Infinity);
}
/**
 * Alto-mar: só a largada fica em terra, em uma ilha pequena. O resto é uma ponte contínua, com um vão estaiado por onde
 * passam navios, e um túnel que desce ao fundo, com as paredes de vidro na parte mais funda.
 */
export const OCEAN: TrackDef = {
  id: 'oceano', name: 'Travessia Oceânica', short: 'Oceano', theme: 'ocean',
  note: 'Dia de sol em alto-mar: uma ponte sem fim, com largada em uma pequena ilha. No meio da volta, o túnel submerso com paredes de vidro, entre baleias e tubarões. Sem obstáculos.',
  points: ripple(streets([250, 0, 150], [
    [250, 0, -330, 90], [70, 0, -470, 80], [-420, 0, -470, 100], [-420, 0, 110, 150], [-150, 0, 440, 85], [-30, 0, 220, 70], [95, 0, 330, 60], [110, 0, 490, 65], [250, 0, 490, 65],
  ]), [
    [0, 7], [345, 7], [480, 9], [560, 9], [890, 30], [960, 30], [1290, 8], [1330, 4.5], [1350, 4], [1650, -18], [2060, -18], [2360, 4], [2380, 4.5], [2460, 9], [2700, 10], [2900, 7], [3100, 7],
  ]),
  bridge: [345, 2868], tunnel: [1350, 2360],
};
/** Onde a ilha da largada fica fora da água: metros para dentro da praia (negativo no mar). */
export function oceanLand(x: number, z: number): number {
  const v = Math.max(0, Math.abs(z - 62) - 208);
  return 78 + 7 * Math.sin(z * 0.031) + 5 * Math.sin(z * 0.067 + 1) - Math.hypot(x - 256, v * 1.05);
}
/**
 * Noite de lua vermelha em campo aberto, com o castelo no meio: fazenda na largada, milharal ao norte, a vila dos mortos
 * a leste, a planície dos lobisomens ao sul, a estrada do castelo, e mais milho até a fazenda.
 */
export const HORROR: TrackDef = {
  id: 'terror', name: 'Noite do Terror', short: 'Terror', theme: 'horror',
  note: 'Noite de lua vermelha em campo aberto. Zumbis saem do milharal, lobisomens correm pela planície e vampiros vigiam a estrada do castelo. Sem obstáculos: eles só assustam.',
  points: streets([-390, 9, 190], [
    [-390, 12, -430, 105], [20, 15, -430, 100], [50, 13, -170, 80], [320, 12, -200, 95], [340, 9, 430, 105], [100, 9, 430, 85],
    [60, 12, 130, 85], [-170, 13, 150, 75], [-200, 9, 440, 80], [-390, 9, 440, 80],
  ]),
};
/** Trechos da Noite do Terror, em metros a partir da largada. */
export const DREAD = { corn: [480, 900], village: [1170, 1640], wolves: [1720, 2230], castle: [2290, 2610], maize: [2690, 3010] } satisfies Record<string, [number, number]>;
/** Morro do castelo, visto de quase toda a volta. */
export const CASTLE = { x: -165, z: -25, r: 95, h: 24 };
/**
 * Inspirada na serra catarinense: largada nos campos do alto, mirante, descida em zigue-zague pelo paredão, neblina,
 * cachoeiras, a vila no vale, a ponte sobre o rio, e a subida com o túnel que volta aos campos.
 */
export const RASTRO: TrackDef = {
  id: 'rastro', name: 'Serra do Rio do Rastro', short: 'Rastro', theme: 'rastro', surface: 'wet',
  note: 'Fim de tarde na serra catarinense: descida em zigue-zague, com neblina e cachoeiras que molham o asfalto. Pedras caídas fecham meia pista em 3 pontos, e a brita das curvas segura quem abre demais.',
  points: grade(streets([-360, 0, 90], [
    [-360, 0, -340, 72], [-190, 0, -340, 60], [-190, 0, -110, 39], [-108, 0, -110, 39], [-108, 0, -340, 39], [-26, 0, -340, 39], [-26, 0, -110, 39], [56, 0, -110, 39],
    [56, 0, -340, 39], [138, 0, -340, 39], [138, 0, -30, 60], [320, 0, -30, 65], [320, 0, 350, 78], [-360, 0, 350, 78],
  ]), [[0, 106], [530, 105], [1640, 12], [1720, 9], [2275, 9], [3290, 106], [3400, 106]]),
  rocks: [{ from: 950, to: 960, side: -1 }, { from: 1510, to: 1520, side: -1 }, { from: 2606, to: 2616, side: 1 }],
  patches: [{ from: 1198, to: 1244, x: 4, w: 4.2 }, { from: 1772, to: 1814, x: 4, w: 4.2 }, { from: 1850, to: 1892, x: 0, w: 11 }],
  gravel: [{ from: 760, to: 882, side: 1 }, { from: 1040, to: 1162, side: -1 }, { from: 1318, to: 1442, side: 1 }, { from: 1598, to: 1720, side: -1 }, { from: 1935, to: 2025, side: 1 }],
  bridge: [2190, 2272], tunnel: [2690, 2960],
};
/** Trechos da serra, em metros a partir da largada. */
export const DESCENT = { lookout: [470, 640], mist: [1070, 1340], falls: [1770, 1995], village: [2000, 2180] } satisfies Record<string, [number, number]>;
/** Beira do planalto: até que x ele vai em cada z. Entre um valor e outro, a borda passa em curva. */
const RIM: [number, number][] = [[-616, 40], [-545, 90], [-440, -310], [-380, -290], [-335, -165], [-120, -165], [-80, -120], [-22, 92], [60, 100], [172, 196], [240, 70], [270, 120], [350, 135], [440, 120], [616, 60]];
/** A serra sem a estrada: campos no alto, a oeste, paredões cortados por cânions, e o vale a leste. */
export function rastroLand(x: number, z: number): number {
  const i = Math.max(1, RIM.findIndex(([a]) => a >= z)), [[a, p], [b, q]] = [RIM[i - 1], RIM[i]];
  const edge = p + (q - p) * smooth(a, b, z) + 9 * Math.sin(z * 0.06) + 5 * Math.sin(z * 0.13 + 1), roll = Math.sin(x * 0.017 + z * 0.009) * Math.sin(z * 0.014 - x * 0.006);
  // Do outro lado do vale, a encosta sobe de novo
  return 6 + (99 + 5 * roll) * smooth(edge + 42, edge - 22, x) + 5 * smooth(edge + 130, edge + 30, x) + 62 * smooth(352, 420, x) * (0.75 + 0.25 * Math.sin(z * 0.02));
}
/** O rio nasce na cachoeira do paredão e passa sob a ponte. Metros para dentro da margem (negativo em terra). */
export function rastroWater(x: number, z: number): number {
  const mid = riverAt(x);
  return x > RIVER_HEAD ? 15 - Math.abs(z - mid) : 15 - Math.hypot(x - RIVER_HEAD, z - mid);
}
/** Onde a cascata grande cai e o rio começa. */
export const RIVER_HEAD = 222;
export const riverAt = (x: number): number => 100 + 74 * smooth(308, 224, x) + 9 * Math.sin((x - 320) * 0.03);
/**
 * Estação espacial na borda do espaço: doca, anel inclinado em volta do núcleo, túnel de vidro, estufa, painéis solares,
 * o trecho de baixa gravidade, o mergulho até as nuvens e a subida ao lado do elevador espacial.
 */
export const ORBITAL: TrackDef = {
  id: 'orbital', name: 'Estação Orbital', short: 'Orbital', theme: 'orbit', surface: 'ice',
  note: 'Pista suspensa na borda do espaço, com a Terra lá embaixo. Destroços e meteoros fecham meia pista, as placas de gelo fazem derrapar e, na baixa gravidade, as lombadas fazem o carro flutuar.',
  points: grade(streets([330, 0, 175], [
    [330, 0, -270, 120], [90, 0, -270, 120], [90, 0, 165, 70], [-60, 0, 165, 70], [-60, 0, -170, 60], [-190, 0, -170, 60], [-215, 0, -330, 65], [-370, 0, -330, 70],
    [-370, 0, 370, 85], [330, 0, 370, 85],
  ]), [[0, 90], [330, 90], [700, 97], [940, 88], [1190, 91], [1380, 91], [1510, 97], [1660, 90], [1800, 97], [1960, 92], [2190, 92], [2690, 38], [2760, 38], [3255, 90], [3400, 90]]),
  banks: [{ from: 296, to: 738, tilt: 0.2 }],
  bumps: [1990, 2080, 2170],
  blocks: [
    { from: 850, to: 857, l: -EDGE, r: -0.3, kind: 'satellite' }, { from: 2345, to: 2353, l: 0.3, r: EDGE, kind: 'meteor' },
    { from: 2740, to: 2747, l: 0.3, r: EDGE, kind: 'satellite' }, { from: 2985, to: 2993, l: -EDGE, r: -0.3, kind: 'meteor' },
  ],
  patches: [{ from: 1285, to: 1330, x: -4, w: 4.2 }, { from: 1896, to: 1938, x: 4, w: 4.2 }, { from: 2580, to: 2625, x: 4, w: 4.2 }, { from: 2835, to: 2875, x: 0, w: 11 }],
  bridge: [300, 3275],
};
/** Trechos da estação, em metros a partir da largada. */
export const ORBIT = { ring: [324, 708], glass: [728, 936], garden: [1196, 1366], solar: [1376, 1880], float: [1950, 2300], dive: [2200, 2690], lift: [2760, 3230] } satisfies Record<string, [number, number]>;
/**
 * Inspirada em Balneário Camboriú: a avenida da praia sob a parede de arranha-céus, a roda-gigante na Barra Norte, o centro
 * em esquinas de 90 graus, a alça que sobe até a BR-101, o túnel em curva dentro do morro, e a descida pela mata até o molhe.
 */
export const SKYLINE: TrackDef = {
  id: 'camboriu', name: 'Costa dos Arranha-Céus', short: 'Camboriú', theme: 'skyline', surface: 'sand',
  note: 'Tarde de sol em uma metrópole à beira-mar, inspirada em Balneário Camboriú. Na orla, a areia segura o carro. No centro, obras fecham meia pista em 3 pontos. Na BR-101, a reta pede nitro.',
  points: grade(streets([300, 0, 200], [
    [300, 0, -420, 110], [130, 0, -420, 55], [130, 0, -230, 42], [20, 0, -230, 42], [20, 0, -90, 42], [-95, 0, -90, 42], [-95, 0, -420, 95], [-290, 0, -420, 95],
    [-290, 0, 380, 140], [-20, 0, 380, 70], [40, 0, 270, 70], [300, 0, 440, 80],
  ]), [[0, 5], [520, 5], [800, 6], [1290, 7], [1760, 28], [2340, 28], [2560, 26], [2960, 5], [3400, 5]]),
  // Obras: meia pista fechada, sempre nas retas do centro
  blocks: [
    { from: 826, to: 836, l: 0.3, r: EDGE, kind: 'works' }, { from: 1296, to: 1306, l: -EDGE, r: -0.3, kind: 'works' }, { from: 1404, to: 1414, l: 0.3, r: EDGE, kind: 'works' },
  ],
  patches: [{ from: 380, to: 430, x: 4, w: 4.2 }, { from: 590, to: 630, x: 0, w: 11 }, { from: 2985, to: 3035, x: 4, w: 4.2 }],
  tunnel: [2310, 2545],
};
/** Trechos da Costa dos Arranha-Céus, em metros a partir da largada. */
export const SHORE = { north: [518, 730], center: [780, 1430], ramp: [1430, 1738], highway: [1738, 2300], woods: [2560, 2900], jetty: [2902, 3072] } satisfies Record<string, [number, number]>;
/** Onde fica o mar: metros para dentro da água (negativo na areia). A leste, a praia; ao norte e ao sul, as barras. */
export function skylineWater(x: number, z: number): number {
  return Math.max(x - 374 - 4 * Math.sin(z * 0.022), Math.min(-486 - z, x - 50), Math.min(z - 436, x - 120));
}
/** Altura da areia, que desce devagar até a água. */
export const skylineSand = (wet: number): number => Math.min(4.1, -0.078 * wet);
export const TRACKS: TrackDef[] = [COAST, CITY, SNOW, MINE, DESERT, FOREST, INFINITY, WEST, DINO, RUINS, PARK, ISLAND, JUNGLE, OCEAN, HORROR, RASTRO, ORBITAL, SKYLINE];

const STEP = 2;

export interface Sample { x: number; y: number; z: number; tx: number; ty: number; tz: number; k: number; }

export class Track {
  readonly length: number;
  readonly n: number;
  readonly ds: number;
  readonly px: Float32Array; readonly py: Float32Array; readonly pz: Float32Array;
  readonly tx: Float32Array; readonly ty: Float32Array; readonly tz: Float32Array;
  /** Curvatura com sinal: positivo vira para a direita. */
  readonly k: Float32Array;
  /** Curvatura que empurra o carro: menor onde a pista é inclinada. */
  readonly pull: Float32Array;
  /** Velocidade ideal em cada ponto, já contando a distância de frenagem. */
  readonly ideal: Float32Array;

  readonly def: TrackDef;
  readonly pitSide: 1 | -1;
  readonly feel: Feel;
  /** Tudo o que é sólido na pista, e as passagens livres de cada ponto. Em ordem de distância. */
  readonly blocks: Block[];
  readonly gates: Gate[];

  constructor(def: TrackDef = COAST) {
    this.def = def;
    this.pitSide = def.pitSide ?? 1;
    this.feel = SURFACES[def.surface ?? 'snow'];
    this.blocks = [
      ...(def.rocks ?? []).map(({ from, to, side }): Block => ({ from, to, kind: 'rubble', l: side > 0 ? ROCK_EDGE : -EDGE, r: side > 0 ? EDGE : -ROCK_EDGE })),
      ...(def.blocks ?? []),
    ].sort((a, b) => a.from - b.from);
    this.gates = [];
    for (const b of this.blocks) {
      let g = this.gates[this.gates.length - 1];
      if (!g || g.from !== b.from) this.gates.push((g = { from: b.from, to: b.to, kind: b.kind, lanes: [[-ROAD_HALF, ROAD_HALF]] }));
      g.lanes = g.lanes.flatMap(([lo, hi]): [number, number][] => [[lo, Math.min(hi, b.l - CAR_HALF)], [Math.max(lo, b.r + CAR_HALF), hi]]).filter(([lo, hi]) => hi - lo > 0.5);
    }
    // Balões não são sólidos, mas quem dirige procura a passagem do mesmo jeito.
    for (const o of def.balloons ?? []) {
      let g = this.gates.find((q) => q.kind === 'balloon' && q.from === o.s - 1);
      if (!g) this.gates.push((g = { from: o.s - 1, to: o.s + 1, kind: 'balloon', lanes: [[-ROAD_HALF, ROAD_HALF]] }));
      const w = o.r + CAR_HALF;
      g.lanes = g.lanes.flatMap(([lo, hi]): [number, number][] => [[lo, Math.min(hi, o.x - w)], [Math.max(lo, o.x + w), hi]]).filter(([lo, hi]) => hi - lo > 2);
    }
    this.gates.sort((a, b) => a.from - b.from);
    const curve = new CatmullRomCurve3(def.points.map((p) => new Vector3(...p)), true, 'centripetal');
    curve.arcLengthDivisions = 3000;
    this.length = curve.getLength();
    const n = (this.n = Math.round(this.length / STEP));
    this.ds = this.length / n;
    const f = () => new Float32Array(n);
    this.px = f(); this.py = f(); this.pz = f();
    this.tx = f(); this.ty = f(); this.tz = f();
    this.k = f(); this.pull = f(); this.ideal = f();

    const v = new Vector3();
    for (let i = 0; i < n; i++) {
      curve.getPointAt(i / n, v);
      this.px[i] = v.x; this.py[i] = v.y; this.pz[i] = v.z;
    }
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n, b = (i + 1) % n;
      v.set(this.px[b] - this.px[a], this.py[b] - this.py[a], this.pz[b] - this.pz[a]).normalize();
      this.tx[i] = v.x; this.ty[i] = v.y; this.tz[i] = v.z;
    }
    const raw = f();
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n, b = (i + 1) % n;
      // direita = tangente x cima = (-tz, 0, tx)
      raw[i] = ((this.tx[b] - this.tx[a]) * -this.tz[i] + (this.tz[b] - this.tz[a]) * this.tx[i]) / (2 * this.ds);
    }
    const w = 8;
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = -w; j <= w; j++) sum += raw[(i + j + n) % n];
      this.k[i] = sum / (2 * w + 1);
      this.pull[i] = this.k[i] * (1 - 1.6 * Math.abs(this.tiltAt(i * this.ds)));
    }
    for (let i = 0; i < n; i++) {
      // Curva quase toda coberta pede entrada mais lenta.
      const grip = [-5, 0, 5].filter((x) => this.patchAt(i * this.ds, x)).length > 1 ? this.feel.grip : 1;
      this.ideal[i] = Math.min(100, Math.sqrt((STEER * 0.86 * grip) / (PUSH * Math.max(1e-5, Math.abs(this.pull[i])))));
    }
    // Duas passagens de trás para frente, frenando a 14 m/s².
    for (let i = 2 * n - 1; i >= 0; i--) {
      const a = i % n, b = (i + 1) % n;
      this.ideal[a] = Math.min(this.ideal[a], Math.sqrt(this.ideal[b] ** 2 + 2 * 14 * this.ds));
    }
  }

  wrap(s: number): number {
    const m = s % this.length;
    return m < 0 ? m + this.length : m;
  }

  /** Há mancha sobre a pista neste ponto? */
  patchAt(s: number, x: number): boolean {
    for (const p of this.def.patches ?? []) {
      const e = patchEdges(p, s);
      if (e) return x > e[0] && x < e[1];
    }
    return false;
  }

  /** O que há sob os pneus neste ponto, além do asfalto. */
  surfaceAt(s: number, x: number): Surface | null {
    if (this.patchAt(s, x)) return this.def.surface ?? 'snow';
    return this.def.gravel?.some((g) => s > g.from && s < g.to && x * g.side > CURB) ? 'gravel' : null;
  }

  /** Inclinação lateral: quanto a pista sobe por metro para a direita. */
  tiltAt(s: number): number {
    for (const b of this.def.banks ?? []) if (s > b.from && s < b.to) return b.tilt * smooth(0, 55, Math.min(s - b.from, b.to - s));
    return 0;
  }

  /** Altura da lombada neste ponto. */
  bumpAt(s: number): number {
    for (const b of this.def.bumps ?? []) if (Math.abs(s - b) < BUMP.half) return BUMP.h * Math.cos(((s - b) / BUMP.half) * Math.PI / 2) ** 2;
    return 0;
  }

  /** Este ponto fica sobre a ponte? */
  onBridge(s: number): boolean {
    const b = this.def.bridge;
    return !!b && s >= b[0] && s <= b[1];
  }

  index(s: number): number {
    return Math.floor(this.wrap(s) / this.ds) % this.n;
  }

  /** Centro da pista em s, interpolado. */
  at(s: number, out: Sample): Sample {
    const u = this.wrap(s) / this.ds;
    const i = Math.floor(u) % this.n, j = (i + 1) % this.n, f = u - Math.floor(u), g = 1 - f;
    out.x = this.px[i] * g + this.px[j] * f;
    out.y = this.py[i] * g + this.py[j] * f;
    out.z = this.pz[i] * g + this.pz[j] * f;
    out.tx = this.tx[i] * g + this.tx[j] * f;
    out.ty = this.ty[i] * g + this.ty[j] * f;
    out.tz = this.tz[i] * g + this.tz[j] * f;
    out.k = this.k[i] * g + this.k[j] * f;
    return out;
  }
}

export const newSample = (): Sample => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 1, k: 0 });

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Baixada do oásis, no deserto. */
export const OASIS = { x: 205, z: 255, r: 42, stretch: 1.35 };

/** Terreno em grade, que acompanha a altura da pista. No litoral tem morros e desce para o mar a leste. */
export class Terrain {
  static readonly CELL = 14;
  static readonly MIN_X = -602; static readonly MIN_Z = -616;
  readonly nx = 74; readonly nz = 89; // vértices
  readonly h: Float32Array;
  /** Cavas do garimpo, com a altura da borda. */
  readonly digs: { x: number; y: number; z: number; r: number }[] = [];

  constructor(track: Track) {
    if (track.def.theme === 'jungle') for (const [s, off, r] of DIGS) {
      const p = track.at(s, newSample()), l = Math.hypot(p.tx, p.tz);
      this.digs.push({ x: p.x - (p.tz / l) * off, y: p.y - 1.9, z: p.z + (p.tx / l) * off, r });
    }
    this.h = new Float32Array(this.nx * this.nz);
    // No espaço não há chão: só o vazio, bem abaixo da pista
    if (track.def.theme === 'orbit') { this.h.fill(-60); return; }
    const every = 5;
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const x = Terrain.MIN_X + i * Terrain.CELL, z = Terrain.MIN_Z + j * Terrain.CELL;
      let sw = 0, sy = 0, best = Infinity, near = 0;
      for (let t = 0; t < track.n; t += every) {
        if (track.onBridge(t * track.ds)) continue; // sob a ponte vale a altura de quem passa embaixo
        const dx = track.px[t] - x, dz = track.pz[t] - z, d2 = dx * dx + dz * dz;
        if (d2 < best) { best = d2; near = t * track.ds; }
        const w = 1 / (d2 + 20) ** 2;
        sw += w; sy += w * track.py[t];
      }
      const d = Math.sqrt(best);
      let h = sy / sw - 1.9;
      if (track.def.theme === 'city' || track.def.theme === 'mine') { this.h[j * this.nx + i] = h; continue; }
      if (track.def.theme === 'snow') {
        // Montanhas com cristas agudas
        const ridge = 1 - Math.abs(Math.sin(x * 0.013 + 1.3 * Math.sin(z * 0.011))), bump = Math.sin(x * 0.05 + z * 0.031) * Math.sin(z * 0.047);
        this.h[j * this.nx + i] = h + smooth(26, 170, d) * (12 + 78 * ridge + 9 * bump);
        continue;
      }
      if (track.def.theme === 'desert') {
        // Dunas: um lado longo e suave, o outro curto
        const u = (x * 0.0075 + z * 0.0035 + 0.35 * Math.sin(z * 0.011)) % 1, w = u < 0 ? u + 1 : u;
        const dune = w < 0.72 ? smooth(0, 0.72, w) : 1 - smooth(0.72, 1, w);
        const flat = smooth(OASIS.r + 8, OASIS.r + 60, Math.hypot(x - OASIS.x, (z - OASIS.z) / OASIS.stretch));
        this.h[j * this.nx + i] = h + flat * smooth(26, 150, d) * (3 + 30 * dune * (0.65 + 0.35 * Math.sin(z * 0.014 + x * 0.006)));
        continue;
      }
      if (track.def.theme === 'forest') {
        // Colinas baixas e o morro do túnel, que sobe só longe do asfalto
        const [a, b] = track.def.tunnel!;
        let hill = Infinity;
        for (let s = a; s <= b; s += 20) hill = Math.min(hill, Math.hypot(track.px[track.index(s)] - x, track.pz[track.index(s)] - z));
        const bump = 0.5 + 0.3 * Math.sin(x * 0.03 + z * 0.012) + 0.2 * Math.sin(z * 0.035 - x * 0.02);
        this.h[j * this.nx + i] = h + smooth(24, 90, d) * (3 + 13 * bump) + smooth(60, 95, d) * smooth(170, 90, hill) * 16;
        continue;
      }
      if (track.def.theme === 'rain') {
        const roll = 0.5 + 0.3 * Math.sin(x * 0.018 + z * 0.01) + 0.2 * Math.sin(z * 0.026 - x * 0.012 + 1);
        this.h[j * this.nx + i] = h + smooth(28, 170, d) * (3 + 40 * roll * roll);
        continue;
      }
      if (track.def.theme === 'dino') {
        // Planície perto da pista, onde ficam os bichos; morros arredondados só ao longe
        const roll = 0.5 + 0.3 * Math.sin(x * 0.016 - z * 0.009) + 0.2 * Math.sin(z * 0.024 + x * 0.013 + 2);
        this.h[j * this.nx + i] = h + smooth(28, 80, d) * 2.5 * roll + smooth(70, 200, d) * 42 * roll * roll;
        continue;
      }
      if (track.def.theme === 'ruins') {
        // Chão plano para os prédios, com montes de entulho; morros baixos só ao longe
        const heap = Math.sin(x * 0.043 + 1.5 * Math.sin(z * 0.03)) * Math.sin(z * 0.051 - x * 0.012), roll = 0.5 + 0.5 * Math.sin(x * 0.014 + z * 0.011);
        this.h[j * this.nx + i] = h + smooth(30, 70, d) * 3 * heap * heap + smooth(90, 210, d) * 20 * roll;
        continue;
      }
      if (track.def.theme === 'park') {
        // Gramado quase plano para os brinquedos; morros só ao longe
        const roll = 0.5 + 0.5 * Math.sin(x * 0.015 - z * 0.012);
        this.h[j * this.nx + i] = h + smooth(30, 90, d) * 1.6 * roll + smooth(120, 230, d) * 16 * roll;
        continue;
      }
      if (track.def.theme === 'island') {
        // Morros de mata a oeste e noroeste; terreno plano na avenida; dunas ao norte; e a baía no meio
        const roll = 0.5 + 0.3 * Math.sin(x * 0.019 + z * 0.011) + 0.2 * Math.sin(z * 0.027 - x * 0.012 + 1), west = smooth(-90, -230, x);
        const dune = smooth(-190, -110, x) * smooth(300, 230, x) * smooth(-250, -330, z);
        h += west * smooth(38, 160, d) * (10 + 58 * roll * roll) + dune * smooth(26, 60, d) * (1 + 9 * smooth(-490, -400, z) * Math.abs(Math.sin(x * 0.028 + z * 0.017)));
        h += (-7 - h) * smooth(-8, 24, islandWater(x, z));
        this.h[j * this.nx + i] = h;
        continue;
      }
      if (track.def.theme === 'jungle') {
        // Ondas de mata; quase plano na aldeia e no garimpo, com as cavas, o lago e o igarapé
        const roll = 0.5 + 0.3 * Math.sin(x * 0.021 + z * 0.012) + 0.2 * Math.sin(z * 0.029 - x * 0.016 + 1);
        const { village, mine } = WILDS, open = Math.max(...[village, mine].map(([a, b]) => smooth(a - 40, a, near) * smooth(b + 40, b, near)));
        h += smooth(24, 80, d) * 6 * roll * (1 - 0.8 * open) + smooth(70, 200, d) * 26 * roll * roll;
        for (const o of this.digs) {
          const far = Math.hypot(x - o.x, z - o.z);
          h += (o.y - h) * smooth(o.r + 30, o.r + 8, far) - 5 * smooth(o.r + 7, o.r - 5, far);
        }
        // A margem do lago desce devagar, para a água aparecer da pista
        h += (1 - h) * smooth(-52, -8, jungleLake(x, z)) * smooth(26, 44, d);
        h += (-5 - h) * smooth(-14, 8, jungleWater(x, z));
        this.h[j * this.nx + i] = h;
        continue;
      }
      if (track.def.theme === 'ocean') {
        // Ilha baixa de praia larga, com um morrinho a oeste; em volta, o fundo do mar
        const land = oceanLand(x, z), floor = -26.5 + 2 * Math.sin(x * 0.031 + 1.7 * Math.sin(z * 0.017)) + 1.5 * Math.sin(z * 0.043);
        h += smooth(28, 52, d) * smooth(8, 40, land) * (x < 250 ? 7 : 2) - (h + 5) * smooth(26, -10, land);
        this.h[j * this.nx + i] = h + (floor - h) * smooth(-8, -70, land);
        continue;
      }
      if (track.def.theme === 'horror') {
        // Planície aberta, com ondas baixas; só o morro do castelo se destaca
        const roll = 0.5 + 0.3 * Math.sin(x * 0.017 + z * 0.008) + 0.2 * Math.sin(z * 0.023 - x * 0.011 + 1);
        h += smooth(28, 110, d) * 4 * roll + smooth(170, 300, d) * 12 * roll;
        this.h[j * this.nx + i] = h + CASTLE.h * smooth(CASTLE.r, 26, Math.hypot(x - CASTLE.x, z - CASTLE.z)) * smooth(40, 90, d);
        continue;
      }
      if (track.def.theme === 'rastro') {
        // Perto da pista vale a altura dela; longe, a serra. Nenhum barranco avança sobre o trecho de baixo
        h += (rastroLand(x, z) - h) * smooth(30, 84, d);
        for (let t = 0; t < track.n; t += every) {
          if (track.onBridge(t * track.ds)) continue;
          h = Math.min(h, track.py[t] - 1.9 + 1.7 * Math.max(0, Math.hypot(track.px[t] - x, track.pz[t] - z) - 28));
        }
        // Margens baixas, para o rio e a cascata aparecerem de quem chega à ponte
        const wet = rastroWater(x, z), bank = Math.max(0, -wet - 12);
        h += (Math.min(h, 1.2 + 0.12 * bank + 0.004 * bank * bank) - h) * smooth(RIVER_HEAD - 4, RIVER_HEAD + 12, x) * smooth(24, 50, d);
        this.h[j * this.nx + i] = h + (-4 - h) * smooth(-17, 4, wet);
        continue;
      }
      if (track.def.theme === 'skyline') {
        // Cidade plana até a areia; morros de mata a oeste da rodovia e em volta do túnel e da descida
        const roll = 0.5 + 0.3 * Math.sin(x * 0.02 + z * 0.012) + 0.2 * Math.sin(z * 0.028 - x * 0.015 + 1);
        h += smooth(-315, -440, x) * smooth(34, 150, d) * (14 + 56 * roll * roll) + smooth(250, 340, z) * smooth(130, 30, x) * smooth(28, 100, d) * (18 + 30 * roll);
        const wet = skylineWater(x, z);
        h += (-7 - h) * smooth(-10, 14, wet);
        this.h[j * this.nx + i] = wet > -70 ? Math.min(h, skylineSand(wet) - 0.9) : h;
        continue;
      }
      if (track.def.theme === 'west') {
        // Mesetas: paredões com topo plano
        const n = 0.5 + 0.27 * Math.sin(x * 0.019 + 1.4 * Math.sin(z * 0.009)) + 0.23 * Math.sin(z * 0.022 + x * 0.007 + 2);
        this.h[j * this.nx + i] = h + smooth(26, 90, d) * (2 + 7 * n) + smooth(48, 80, d) * (smooth(0.52, 0.6, n) * 26 + smooth(0.68, 0.74, n) * 22);
        continue;
      }
      const noise = 0.5 + 0.28 * Math.sin(x * 0.021 + z * 0.009) + 0.22 * Math.sin(z * 0.027 - x * 0.013 + 1.7);
      h += smooth(30, 190, d) * (8 + 62 * noise * noise);
      const coast = 345 + 9 * Math.sin(z * 0.017);
      h += (-9 - h) * smooth(coast - 18, coast + 45, x);
      this.h[j * this.nx + i] = h;
    }
  }

  /** Mesma triangulação usada na malha. */
  at(x: number, z: number): number {
    const u = Math.min(this.nx - 1.001, Math.max(0, (x - Terrain.MIN_X) / Terrain.CELL));
    const v = Math.min(this.nz - 1.001, Math.max(0, (z - Terrain.MIN_Z) / Terrain.CELL));
    const i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j, o = j * this.nx + i;
    const a = this.h[o], b = this.h[o + 1], c = this.h[o + this.nx], d = this.h[o + this.nx + 1];
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }
}

/** Altura do acostamento em relação ao centro da pista. */
export function shoulderDrop(off: number): number {
  const a = Math.abs(off);
  if (a <= CURB) return 0;
  if (a <= SHOULDER) return (-0.25 * (a - CURB)) / (SHOULDER - CURB);
  return -0.25 - (3.75 * (a - SHOULDER)) / (SKIRT - SHOULDER);
}
