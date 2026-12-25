// Regras da corrida: física, marchas, nitro, combustível, rivais e classificação.
// Cada carro vive em coordenadas da pista: dist (metros percorridos) e x (posição lateral).
import { BAYS, bayAt, BUMP, CAR_HALF, PIT, PIT_WALL, PUSH, ROAD_HALF, CURB, ghostAt, STEER, SURFACES, Track, WALL, type Surface } from './track.ts';

export const LAPS = 4;
export const NITROS = 3;
export const NITRO_TIME = 2.6;
/** Um tanque dura cerca de 3 voltas; a corrida tem 4, então é preciso parar uma vez. */
const TANK_LAPS = 3.1;
const GEAR_TOP = [18, 31, 44, 57, 70];
const GEAR_ACC = [11, 8.6, 6.6, 5, 3.9];
const DRAG = 0.0006;
const RESERVE_SPEED = 17;
const PIT_SPEED = 22;
/** Metros para sair da faixa de passagem e encostar na vaga, sem tocar em quem está nas vizinhas. */
const PARK_LEN = 7;
/** A partir daqui o carro vai sozinho até a vaga. */
const GUIDE = bayAt(0) - 16;
const CAR_LEN = 4.3;
const CAR_WID = CAR_HALF * 2;

/** Jeito de dirigir de um rival. */
export interface Style {
  name: string;
  color: number;
  /** Personalidade em uma palavra, mostrada no menu. */
  label: string;
  /** Velocidade nas curvas em relação à ideal da pista. */
  corner: number;
  /** Força do motor em relação à da pessoa. */
  engine: number;
  /** Vontade de encostar em quem está ao lado, de 0 a 1. */
  push: number;
  /** Quanto fecha a porta para quem vem atrás, de 0 a 1. */
  block: number;
  /** Erros por minuto: abre a curva e perde ritmo. */
  flaws: number;
  /** Volta a partir da qual usa o nitro, e quantas vezes por segundo pensa nisso na reta. */
  nitro: [number, number];
  /** Só abastece o que falta para terminar. */
  thrifty: boolean;
  lane: number;
  pitLap: number;
}

/** Os rivais, na ordem do grid. A pessoa larga atrás deles. Para mudar a dificuldade de todos, use PACE. */
export const RIVALS: Style[] = [
  { name: 'Bia Maré', color: 0x19b5c9, label: 'técnica', corner: 1.1, engine: 1.07, push: 0, block: 0.15, flaws: 0, nitro: [1, 0.22], thrifty: false, lane: -3.2, pitLap: 3 },
  { name: 'Téo Caju', color: 0xf2c230, label: 'agressivo', corner: 1.06, engine: 1.12, push: 1, block: 0.4, flaws: 0.8, nitro: [1, 0.3], thrifty: false, lane: 3.2, pitLap: 2 },
  { name: 'Nando Brisa', color: 0x8a4fd0, label: 'estrategista', corner: 1.06, engine: 1.07, push: 0, block: 0.15, flaws: 0.2, nitro: [3, 2.5], thrifty: true, lane: 0, pitLap: 3 },
  { name: 'Rita Trovão', color: 0xff7ab8, label: 'arrojada', corner: 1.09, engine: 1.13, push: 0.4, block: 0.1, flaws: 2.4, nitro: [1, 1], thrifty: false, lane: -1.6, pitLap: 2 },
  { name: 'Caio Muralha', color: 0x3fae5a, label: 'defensivo', corner: 1.05, engine: 1.1, push: 0.15, block: 1, flaws: 0.3, nitro: [2, 0.3], thrifty: false, lane: 1.6, pitLap: 3 },
];
/** Ritmo de todos os rivais: aumente para deixar o jogo mais difícil. */
const PACE = 1;

export interface Controls { steer: number; gas: boolean; brake: boolean; }

export interface Car {
  name: string;
  color: number;
  isPlayer: boolean;
  dist: number;
  x: number;
  v: number;
  steer: number;
  gear: number;
  fuel: number;
  nitros: number;
  nitroT: number;
  braking: boolean;
  offroad: boolean;
  /** Neve, areia ou água sob os pneus, de 0 a 1. */
  slip: number;
  /** O último piso escorregadio por onde passou. */
  floor: Surface;
  /** Velocidade lateral, que na mancha demora a obedecer ao volante. */
  vx: number;
  /** Traseira escapando (radianos), para o desenho. */
  skid: number;
  /** Parado no box, abastecendo. */
  refuel: boolean;
  /** Vaga reservada, do início da manobra até voltar à faixa de passagem; -1 fora dela. */
  bay: number;
  /** Já foi atendido nesta passagem pelo pit lane. */
  served: boolean;
  finish: number;
  lapStart: number;
  bestLap: number;
  lapsDone: number;
  bump: number;
  /** Tempo até poder levar outro susto de fantasma. */
  haunt: number;
  /** Altura do voo na baixa gravidade (0 no chão) e a velocidade com que sobe ou desce. */
  air: number;
  rise: number;
  /** Tempo que falta do solavanco de um buraco. */
  hop: number;
  /** Tempo até poder perder velocidade em outro balão. */
  pop: number;
  /** Tempo até uma nova batida entre carros tirar velocidade. */
  hit: number;
  // rivais
  style: Style | null;
  /** Encostando de propósito (positivo) ou esperando para tentar de novo (negativo). */
  raid: number;
  /** Tempo que falta de um erro de pilotagem. */
  flaw: number;
  lane: number;
  pitLap: number;
}

/** Duração do solavanco de um buraco, em segundos. */
export const HOP = 0.6;
/** Voo na baixa gravidade: gravidade, impulso por m/s na lombada, impulso máximo e velocidade mínima para decolar. */
const FLOAT = { g: 4.5, kick: 0.055, max: 3.6, from: 18 };
/** Quanto o volante obedece no ar. */
const AIR_GRIP = 0.45;
/** Segundos entre uma perda de velocidade e outra quando dois carros se tocam. */
const HIT = 1.2;
/** Segundos até um balão estourado voltar, já cheio. */
export const REFILL = 9;

export type RaceEvent = 'lap' | 'lastLap' | 'finish' | 'nitro' | 'bump' | 'pitIn' | 'pitOut' | 'count' | 'go' | 'shift' | 'ghost' | 'hole' | 'pop' | 'jump' | 'land';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export class Race {
  readonly cars: Car[] = [];
  readonly player: Car;
  readonly events: RaceEvent[] = [];
  /** Negativo durante a contagem regressiva. */
  time = -3.6;
  autoGear = true;
  /** O computador dirige o carro da pessoa (demonstração e testes). */
  demo = false;
  readonly controls: Controls = { steer: 0, gas: false, brake: false };
  /** Instante em que cada balão da pista estourou pela última vez. */
  readonly popped: number[];
  private gasWas = false;
  private seed: number;
  private readonly luck: number;
  readonly track: Track;
  private readonly pace: number;

  /** Cada semente dá uma corrida um pouco diferente. */
  constructor(track: Track, seed = 7) {
    this.track = track;
    this.seed = this.luck = seed;
    this.pace = track.def.rivalPace ?? 1;
    this.popped = (track.def.balloons ?? []).map(() => -Infinity);
    const you = { name: 'Você', color: 0xe8412f, lane: 2.6, pitLap: 3 };
    [...RIVALS, null].forEach((style, slot) => {
      const { name, color, lane, pitLap } = style ?? you;
      this.cars.push({
        name, color, lane, pitLap, style, isPlayer: !style,
        dist: -8 - slot * 9, x: slot % 2 ? 3 : -3, v: 0, steer: 0, gear: 1, fuel: 1, nitros: NITROS, nitroT: 0,
        braking: false, offroad: false, slip: 0, floor: track.def.surface ?? 'snow', vx: 0, skid: 0, refuel: false, bay: -1, served: false, finish: 0, lapStart: 0, bestLap: 0, lapsDone: 0, bump: 0, haunt: 0, air: 0, rise: 0, hop: 0, pop: 0, hit: 0, raid: 0, flaw: 0,
      });
    });
    this.player = this.cars[RIVALS.length];
  }

  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  lap(c: Car): number { return clamp(Math.floor(c.dist / this.track.length) + 1, 1, LAPS); }

  ranking(): Car[] {
    return [...this.cars].sort((a, b) =>
      a.finish && b.finish ? a.finish - b.finish : a.finish ? -1 : b.finish ? 1 : b.dist - a.dist);
  }

  position(c: Car): number {
    let p = 1;
    for (const o of this.cars) {
      if (o === c) continue;
      if (o.finish ? !c.finish || o.finish < c.finish : !c.finish && o.dist > c.dist) p++;
    }
    return p;
  }

  /** Classificação final: corre à parte o que falta para os outros carros, sem mexer nesta corrida. */
  outcome(): Car[] {
    const r: Race = Object.assign(Object.create(Race.prototype), this, { cars: this.cars.map((c) => ({ ...c })), popped: [...this.popped], events: [], demo: true });
    Object.assign(r, { player: r.cars[this.cars.indexOf(this.player)] });
    for (let i = 0; i < 18000 && r.cars.some((c) => !c.finish); i++) r.step(1 / 60);
    return r.ranking();
  }

  inPit(c: Car): boolean {
    const s = this.track.wrap(c.dist);
    return s > PIT.start && s < PIT.end && c.x * this.track.pitSide > PIT.inner && c.dist > 0;
  }

  rpm(c: Car): number { return clamp(c.v / GEAR_TOP[c.gear - 1], 0, 1.15); }

  useNitro(c: Car = this.player): boolean {
    if (this.time < 0 || c.nitros <= 0 || c.nitroT > 0 || c.bay >= 0 || c.fuel <= 0 || c.finish || this.inPit(c)) return false;
    c.nitros--;
    c.nitroT = NITRO_TIME;
    if (c.isPlayer) this.events.push('nitro');
    return true;
  }

  shift(dir: 1 | -1): void {
    const g = clamp(this.player.gear + dir, 1, 5);
    if (this.autoGear || g === this.player.gear) return;
    this.player.gear = g;
    this.events.push('shift');
  }

  /** Avança o tempo; divide em passos curtos para a física não depender do FPS. */
  update(dt: number): void {
    const steps = Math.max(1, Math.ceil(dt * 60 - 0.01));
    for (let i = 0; i < steps; i++) this.step(dt / steps);
  }

  private step(h: number): void {
    const before = this.time;
    this.time += h;
    if (this.time < 0) {
      if (before < -3 !== this.time < -3 || before < -2 !== this.time < -2 || before < -1 !== this.time < -1) this.events.push('count');
      this.gasWas = this.controls.gas;
      return;
    }
    if (before < 0) this.events.push('go');
    for (const c of this.cars) {
      const auto = !c.isPlayer || this.demo || c.finish > 0;
      this.move(c, auto ? this.think(c, h) : this.controls, auto || this.autoGear, h);
    }
    this.gasWas = this.controls.gas;
    this.collide();
  }

  private readonly ai: Controls = { steer: 0, gas: false, brake: false };

  private think(c: Car, h: number): Controls {
    const t = this.track, s = t.wrap(c.dist), i = t.index(s), pitLane = PIT.lane * t.pitSide;
    const look = t.k[t.index(s + 25)];
    let target = c.lane + clamp(look * 260, -3, 3);
    const style = c.style, corner = style ? style.corner * PACE * this.pace * (1 + 0.02 * this.chase(c)) : 0.985;
    let vmax = t.ideal[t.index(s + c.v * 0.1)] * corner;
    vmax = Math.min(vmax, c.finish ? 40 : style ? 73 * (1 + 0.04 * this.chase(c)) : 69);

    // Erro de pilotagem: abre a trajetória e tira o pé por um instante.
    c.flaw = Math.max(0, c.flaw - h);
    if (style && !c.flaw && c.v > 30 && this.rnd() < (h * style.flaws) / 60) c.flaw = 1.1;
    if (c.flaw) { vmax *= 0.88; target -= Math.sign(look) * 4; }

    // Pit stop: na volta planejada, ou antes se faltar combustível.
    const lap = Math.floor(c.dist / t.length) + 1;
    const wants = !c.finish && c.dist > 0 && !c.served && lap <= LAPS &&
      ((lap === c.pitLap && c.fuel < 0.8) || c.fuel < 1.04 / TANK_LAPS);
    const inside = c.x * t.pitSide > PIT_WALL.r;
    if (wants && s > PIT.start - 55 && s < (inside ? PIT.box : PIT_WALL.from)) {
      target = pitLane;
      vmax = Math.min(vmax, Math.sqrt(PIT_SPEED ** 2 + 2 * 14 * Math.max(0, PIT.start + 10 - s)));
      // Ainda fora da faixa: chega devagar à ponta da mureta
      if (c.x * t.pitSide < PIT_WALL.r + CAR_HALF) vmax = Math.min(vmax, Math.sqrt(64 + 2 * 14 * Math.max(0, PIT_WALL.from - 6 - s)));
      vmax = Math.min(vmax, this.queue(c));
    } else if (inside && s > PIT.start && s < PIT_WALL.to + CAR_LEN / 2) {
      target = pitLane;
      vmax = Math.min(vmax, this.queue(c));
    }

    // Mancha que cobre só um lado: passa pelo asfalto livre. Às vezes o piloto não vê a tempo.
    const patches = t.def.patches ?? [];
    let patchAhead = false;
    for (let n = 0; n < patches.length; n++) {
      const p = patches[n], ahead = t.wrap(p.from - s);
      if (ahead > 25 + c.v * 1.3 && (s < p.from || s > p.to)) continue;
      patchAhead = true;
      if (p.x === 0 || target === pitLane || this.miss(c, n, lap, 6)) break;
      const lane = p.x - Math.sign(p.x) * (p.w + 1.9);
      target = p.x > 0 ? Math.min(target, lane) : Math.max(target, lane);
      break; // uma mancha de cada vez: a seguinte pode pedir o outro lado
    }

    // Buraco: passa ao lado. Às vezes o piloto não vê a tempo.
    const holes = t.def.holes ?? [];
    for (let n = 0; n < holes.length; n++) {
      const o = holes[n], ahead = t.wrap(o.s - s);
      if (ahead > 15 + c.v * 1.1) continue;
      patchAhead = true;
      if (this.miss(c, n, lap, 7)) break;
      const room = o.r + 1.5;
      if (Math.abs(o.x - target) < room) {
        target = o.x + (target >= o.x ? room : -room);
        if (Math.abs(target) > 5.6) target = o.x - Math.sign(target) * room;
      }
      break;
    }

    // Pedras e paredes: vai com antecedência para a passagem livre mais perto. Folga maior do lado sólido.
    const next = t.gates.findIndex((g) => t.wrap(g.from - s) <= 30 + c.v * 2.4 || (s >= g.from && s <= g.to + CAR_LEN)), found = t.gates[next];
    // Dos balões, às vezes o piloto só desvia tarde demais.
    const late = found?.kind === 'balloon' && this.miss(c, next, lap, 7), gate = late ? undefined : found;
    if (late) patchAhead = true;
    let lo = -5.4, hi = 5.4;
    if (gate) {
      const away = ([a, b]: [number, number]) => Math.max(0, a - c.x, c.x - b) - (a + b > 0 === c.lane > 0 ? 0.5 : 0);
      const [a, b] = gate.lanes.reduce((m, l) => (away(l) < away(m) ? l : m)), half = (b - a) / 2;
      const room = (edge: number, solid: number) => Math.min(half, Math.abs(edge) === ROAD_HALF ? 1.6 : solid);
      target = clamp(target, a + room(a, 3.1), b - room(b, 3.1));
      lo = a + room(a, 1.9); hi = b - room(b, 1.9);
    }

    // Fantasma: mira atrás de quem atravessa. Às vezes o piloto se distrai.
    const ghosts = t.def.ghosts ?? [];
    for (let n = 0; n < ghosts.length; n++) {
      const ahead = t.wrap(ghosts[n].s - s);
      if (ahead > 10 + c.v * 1.2) continue;
      patchAhead = true;
      if (this.miss(c, n, lap, 6)) break;
      const g = ghostAt(ghosts[n], this.time + ahead / Math.max(10, c.v));
      if (Math.abs(g.x - target) < 3.4) {
        target = g.x - g.dir * 3.8;
        if (Math.abs(target) > 5.4) target = g.x + g.dir * 3.8;
      }
      break;
    }

    const free = !patchAhead && !gate && !wants && !c.finish && Math.abs(target) < ROAD_HALF;
    if (style && free) target = this.duel(c, style, target, h);

    // Desvia de quem está logo à frente.
    if (Math.abs(target) < ROAD_HALF) {
      for (const o of this.cars) {
        const gap = o.dist - c.dist;
        if (o === c || gap < (c.raid > 0 ? 5 : 0) || gap > 8 + c.v * 0.5 || Math.abs(o.x - c.x) > 2.7 || o.v > c.v + 2) continue;
        // Passa pelo lado livre: o que não tem outro carro e cabe na pista
        const side = (d: number) => {
          const x = o.x + d * 3.4;
          let cost = Math.abs(x - c.x) + (x < lo || x > hi ? 20 : 0);
          for (const q of this.cars) if (q !== c && q !== o && Math.abs(q.dist - o.dist) < 14 && Math.abs(q.x - x) < 2.4) cost += 10;
          return cost;
        };
        const l = side(-1), r = side(1);
        target = o.x + (l < r ? -3.4 : 3.4);
        // Sem espaço dos dois lados, ou já colado: acompanha o ritmo do carro da frente
        if ((gap < 7 && Math.abs(o.x - c.x) < 2.1) || (Math.min(l, r) >= 10 && gap < 14)) vmax = Math.min(vmax, o.v - (gap < 6 ? 1 : 0));
      }
      // Não fecha quem está ao lado, a não ser de propósito.
      if (c.raid <= 0) for (const o of this.cars) {
        if (o === c || Math.abs(o.dist - c.dist) > CAR_LEN + 1.5) continue;
        if (o.x >= c.x) target = Math.min(target, o.x - 2.5); else target = Math.max(target, o.x + 2.5);
      }
      target = clamp(target, lo, hi);
    }

    // Compensa o empurrão da curva e corrige até o alvo.
    const hold = (PUSH * t.pull[i] * c.v * c.v) / (STEER * this.grip(c));
    this.ai.steer = clamp(hold + (target - c.x) * 0.22, -1, 1);
    this.ai.gas = c.v < vmax;
    this.ai.brake = c.v > vmax + 2.5;

    const straight = t.ideal[t.index(s + 220)] > 78 && t.ideal[t.index(s + 90)] > 78;
    const [from, rate] = style?.nitro ?? [1, 0.22];
    if (straight && !wants && !patchAhead && !gate && c.v > 50 && lap >= from && this.rnd() < h * rate) this.useNitro(c);
    return this.ai;
  }

  /** Distância de `c` até `o`, à frente (positiva) ou atrás, sem contar voltas. */
  private gap(c: Car, o: Car): number {
    const d = o.dist - c.dist;
    return d - Math.round(d / this.track.length) * this.track.length;
  }

  /** Velocidade que ainda permite parar atrás de quem está na mesma faixa do box. */
  private queue(c: Car): number {
    let v = Infinity;
    for (const o of this.cars) {
      const gap = this.gap(c, o);
      if (o === c || gap <= 0 || gap > 40 || Math.abs(o.x - c.x) > CAR_WID + 0.1 || !this.inPit(o)) continue;
      v = Math.min(v, Math.sqrt(o.v ** 2 + 2 * 12 * Math.max(0, gap - CAR_LEN - 1.2)));
    }
    return v;
  }

  /** Manobra no box: encosta na vaga, abastece e volta para a faixa de passagem. */
  private park(c: Car, ctl: Controls, h: number): void {
    const t = this.track, d = bayAt(c.bay) - t.wrap(c.dist);
    c.slip = c.skid = c.vx = c.nitroT = 0;
    c.offroad = false;
    if (c.refuel) {
      c.v = 0; c.steer = 0; c.braking = true;
      c.fuel = Math.min(1, c.fuel + 0.2 * h);
      // Sai com o tanque cheio, ou antes se a pessoa apertar o acelerador de novo.
      const early = c.isPlayer && !this.demo && ctl.gas && !this.gasWas && c.fuel > 0.15;
      const enough = c.style?.thrifty && c.fuel > ((LAPS - c.dist / t.length) / TANK_LAPS) * 1.12 + 0.03;
      if (c.fuel < 1 && !early && !enough) return;
      c.refuel = false;
      if (c.isPlayer) this.events.push('pitOut');
    }
    let vmax: number;
    if (!c.served) vmax = Math.min(PIT_SPEED, Math.sqrt(2 * 14 * Math.max(0, d)) + 0.4);
    else {
      vmax = Math.min(PIT_SPEED, this.queue(c));
      // Antes de sair da vaga, espera quem vem passando.
      if (d > -0.5) for (const o of this.cars) {
        const gap = this.gap(c, o);
        if (o !== c && this.inPit(o) && Math.abs(o.x) < PIT.bay - CAR_WID && gap < CAR_LEN + 1 && gap > -CAR_LEN - 1 - o.v * 0.9 && (o.v > 1 || gap > -CAR_LEN - 1)) vmax = 0;
      }
    }
    if (!c.served) vmax = Math.min(vmax, Math.max(this.queue(c), d < PARK_LEN ? 1 : 0));
    c.braking = c.v > vmax;
    c.v = c.v > vmax ? Math.max(vmax, c.v - 30 * h) : Math.min(vmax, c.v + 10 * h);
    c.gear = c.v > GEAR_TOP[0] * 0.95 ? 2 : 1;
    const step = c.served ? c.v * h : Math.min(c.v * h, Math.max(0, d));
    c.dist += step;
    c.fuel = Math.max(0, c.fuel - step / (t.length * TANK_LAPS));

    const left = d - step, u = clamp(Math.abs(left) / PARK_LEN, 0, 1);
    const x = (PIT.bay + (PIT.lane - PIT.bay) * u * u * (3 - 2 * u)) * t.pitSide, was = c.x;
    c.x += clamp(x - c.x, -9 * h, 9 * h);
    c.steer += (clamp((c.x - was) / h / 5, -1, 1) - c.steer) * Math.min(1, h * 9);
    if (!c.served && left < 0.05) {
      c.refuel = c.served = true;
      c.v = 0;
      if (c.isPlayer) this.events.push('pitIn');
    } else if (c.served && left < -PARK_LEN) c.bay = -1;
  }

  /** Mureta do box: de frente o carro para e escorrega para o lado mais perto; de lado, raspa e perde velocidade aos poucos. */
  private hitPitWall(c: Car, old: number, h: number): void {
    const side = this.track.pitSide, s = this.track.wrap(old), step = c.dist - old, face = PIT_WALL.from - CAR_LEN / 2;
    if (s + step < face || s > PIT_WALL.to + CAR_LEN / 2) return;
    const x = c.x * side, out = x - (PIT_WALL.l - CAR_HALF), into = PIT_WALL.r + CAR_HALF - x;
    if (out <= 0 || into <= 0) return;
    const dir = (out <= into ? -1 : 1) * side, depth = Math.min(out, into), hard = c.v > 12;
    if (s <= face + 0.5 && depth > 0.6) {
      c.dist = old + Math.max(0, face - s);
      c.v = Math.min(c.v, 4);
      c.nitroT = 0;
      c.x += dir * Math.min(depth, 7 * h);
    } else {
      const press = -c.vx * dir;
      if (press > 1) c.v = Math.max(Math.min(c.v, 8), c.v - 12 * h);
      c.x += dir * depth;
      if (press <= 1) { c.vx = 0; return; }
    }
    c.vx = 0;
    if (hard && c.isPlayer && c.bump <= 0) { c.bump = 0.35; this.events.push('bump'); }
  }

  /** Uma vez em cada `m`, o piloto não vê a tempo o obstáculo `n`. Muda de corrida para corrida, mas não durante a passagem. */
  private miss(c: Car, n: number, lap: number, m: number): boolean {
    const v = Math.sin(this.luck * 0.137 + n * 12.9898 + lap * 78.233 + this.cars.indexOf(c) * 37.719) * 43758.5453;
    return v - Math.floor(v) < 1 / m;
  }

  /** De -0,8 (rival bem à frente da pessoa) a 1 (bem atrás): quem fica para trás aperta o ritmo. */
  private chase(c: Car): number { return clamp((this.player.dist - c.dist) / 120, -0.8, 1); }

  /** Aderência nas curvas: quem dirige pelo computador não corta a curva como a pessoa, então segura mais. */
  private grip(c: Car): number { return c.style ? Math.max(1, (c.style.corner * PACE * 1.02) ** 2 * 0.9) : 1; }

  /** Disputa com quem está perto: encostar em quem está ao lado e fechar a porta para quem vem atrás. */
  private duel(c: Car, style: Style, target: number, h: number): number {
    c.raid = c.raid > 0 ? Math.max(0, c.raid - h) || -6 : Math.min(0, c.raid + h);
    for (const o of this.cars) {
      const gap = o.dist - c.dist, dx = Math.abs(o.x - c.x);
      if (o === c || o.finish || this.inPit(o)) continue;
      if (Math.abs(gap) < 5 && dx < 5.5 && c.v > 25) {
        if (!c.raid && this.rnd() < h * style.push * 0.8) c.raid = 1.1;
        if (c.raid > 0) return clamp(o.x, -5.4, 5.4);
      }
      // Só acompanha até certo ponto, para sobrar um lado por onde passar
      if (gap < -5 && gap > -26 && o.v > c.v - 2 && Math.abs(this.track.k[this.track.index(c.dist)]) < 1 / 150) target += (clamp(o.x, -3.6, 3.6) - target) * style.block;
    }
    if (c.raid > 0) c.raid = -2;
    return target;
  }

  private move(c: Car, ctl: Controls, autoGear: boolean, h: number): void {
    const t = this.track, i = t.index(c.dist), k = t.k[i], s = t.wrap(c.dist), flying = c.air > 0;
    c.bump = Math.max(0, c.bump - h);
    c.haunt = Math.max(0, c.haunt - h);
    c.hit = Math.max(0, c.hit - h);
    c.hop = Math.max(0, c.hop - h);
    c.pop = Math.max(0, c.pop - h);
    const pit = this.inPit(c);
    if (!pit && (s > PIT.end || s < PIT.start)) c.served = false;

    if (c.bay < 0 && pit && !c.served && !c.finish && s > GUIDE && s < PIT.box && c.fuel < 0.95) {
      // A vaga livre mais à frente, que ainda dê para alcançar
      for (let n = BAYS - 1; n >= 0 && c.bay < 0; n--) if (bayAt(n) - s > PARK_LEN && this.cars.every((o) => o.bay !== n)) c.bay = n;
    }
    if (c.bay >= 0) { this.park(c, ctl, h); return; }

    c.nitroT = Math.max(0, c.nitroT - h);
    const nitro = c.nitroT > 0;
    // No ar as rodas não empurram nem freiam; o nitro sim.
    const gas = ((ctl.gas && !flying) || nitro) && !ctl.brake;
    c.braking = ctl.brake;

    if (autoGear) {
      if (c.gear < 5 && c.v > GEAR_TOP[c.gear - 1] * 0.95) c.gear++;
      else if (c.gear > 1 && c.v < GEAR_TOP[c.gear - 2] * 0.78) c.gear--;
    }

    // Mancha: entra rápido, com um tranco para o lado, e os pneus demoram um pouco a limpar.
    const on = pit || flying ? null : t.surfaceAt(s, c.x);
    if (on) c.floor = on;
    const feel = SURFACES[c.floor];
    if (on && c.slip === 0) c.vx += (c.steer > 0.1 ? 1 : c.steer < -0.1 ? -1 : c.x > 0 ? -1 : 1) * feel.jolt * Math.min(1, c.v / 45);
    c.slip += ((on ? 1 : 0) - c.slip) * Math.min(1, h * (on ? 9 : 3.5));
    if (!on && c.slip < 0.04) c.slip = 0;

    const rpm = c.v / GEAR_TOP[c.gear - 1];
    let a = -DRAG * c.v * c.v;
    if (gas && (c.fuel > 0 || c.v < RESERVE_SPEED)) {
      const low = c.gear === 1 ? 1 : 0.3 + rpm;
      const curve = rpm < 0.7 ? Math.min(1, low) : rpm < 1 ? 1 - (rpm - 0.7) * 0.9 : Math.max(0, 0.73 - (rpm - 1) * 18);
      a += GEAR_ACC[c.gear - 1] * curve * (c.style ? c.style.engine * PACE * this.pace * (1 + 0.06 * this.chase(c)) : 1) * (1 - 0.6 * c.slip);
      if (nitro) a += Math.max(0, 13 * (1 - c.v / 90)) * (1 - 0.6 * c.slip);
    } else if (!flying) a -= 2.2;
    if (rpm > 1.05 && !nitro) a -= 7;
    if (ctl.brake && !flying) a -= 22 * (1 - 0.5 * c.slip);
    if (c.v > 12) a -= c.slip * (feel.drag[0] + (c.v - 12) * feel.drag[1]);

    c.offroad = !pit && !flying && Math.abs(c.x) > CURB;
    if (c.offroad && c.v > 20) a -= 6 + (c.v - 20) * 0.45;
    if (pit && c.v > PIT_SPEED) a -= 30;
    if (c.fuel <= 0 && c.v > RESERVE_SPEED) a -= 6;
    // Subidas e descidas.
    a -= t.ty[i] * 9;

    c.v = Math.max(0, c.v + a * h);
    if (c.fuel > 0 && !c.finish) {
      const burn = (gas ? 1 : 0.25) * (nitro ? 1.6 : 1);
      c.fuel = Math.max(0, c.fuel - (burn * c.v * h) / (t.length * TANK_LAPS));
    }

    c.steer += (clamp(ctl.steer, -1, 1) - c.steer) * Math.min(1, h * 9);
    const grip = Math.min(1, c.v / 16);
    const want = c.steer * STEER * this.grip(c) * grip * (1 - (1 - feel.grip) * c.slip) - PUSH * t.pull[i] * c.v * c.v;
    if (flying) {
      // Flutuando, o carro segue para onde já ia e quase não vira.
      c.vx += (want * AIR_GRIP - c.vx) * Math.min(1, h * 2);
      c.skid = 0;
    } else if (c.slip > 0) {
      // A traseira balança e o carro continua escorregando para onde já ia.
      const sway = Math.sin(this.time * 3.4 + c.lane) * Math.min(1, c.v / 45);
      c.vx += (want + sway * feel.sway * c.slip - c.vx) * Math.min(1, (h * 2.6) / c.slip);
      c.skid = c.slip * clamp((want - c.vx) * 0.045 + sway * 0.04 * feel.sway, -0.5, 0.5);
    } else { c.vx = want; c.skid = 0; }
    c.x += c.vx * h;
    if (Math.abs(c.x) > WALL) {
      c.x = Math.sign(c.x) * WALL;
      c.vx = 0;
      c.v = Math.max(Math.min(c.v, 8), c.v - 18 * h);
    }

    const old = c.dist;
    c.dist += (c.v * h) / clamp(1 - k * c.x, 0.6, 1.5);
    this.float(c, old, h);
    this.hitBlocks(c, old, h);
    this.hitPitWall(c, old, h);
    this.hitHoles(c);
    this.hitBalloons(c);
    this.hitGhosts(c);
    const L = t.length;
    if (c.dist >= L * (c.lapsDone + 1) && !c.finish) {
      // Instante exato em que cruzou a linha.
      const at = this.time - h * ((c.dist - L * (c.lapsDone + 1)) / (c.dist - old));
      const lapTime = at - c.lapStart;
      if (!c.bestLap || lapTime < c.bestLap) c.bestLap = lapTime;
      c.lapStart = at;
      c.lapsDone++;
      if (c.lapsDone === LAPS) c.finish = at;
      if (c.isPlayer) this.events.push(c.finish ? 'finish' : c.lapsDone === LAPS - 1 ? 'lastLap' : 'lap');
    }
  }

  /** Baixa gravidade: a lombada lança o carro, que flutua e desce devagar. */
  private float(c: Car, old: number, h: number): void {
    const bumps = this.track.def.bumps;
    if (!bumps) return;
    const s = this.track.wrap(old), e = s + c.dist - old;
    if (c.air > 0) {
      c.rise -= FLOAT.g * h;
      c.air += c.rise * h;
      if (c.air > this.track.bumpAt(e) || c.rise > 0) return;
      c.air = c.rise = 0;
      if (c.isPlayer) this.events.push('land');
    } else if (c.v > FLOAT.from && bumps.some((b) => s < b && e >= b)) {
      c.air = BUMP.h;
      c.rise = Math.min(FLOAT.max, c.v * FLOAT.kick);
      if (c.isPlayer) this.events.push('jump');
    }
  }

  /** Pedras e paredes: de frente o carro para e escorrega para o lado livre mais perto; de lado, raspa. */
  private hitBlocks(c: Car, old: number, h: number): void {
    const s = this.track.wrap(old), step = c.dist - old;
    for (const r of this.track.blocks) {
      const face = r.from - CAR_LEN / 2;
      if (s + step < face || s > r.to + CAR_LEN / 2) continue;
      // Quanto falta para sair por cada lado; pelo lado encostado na ruína não dá
      const left = r.l - CAR_HALF > -WALL ? c.x - (r.l - CAR_HALF) : Infinity, right = r.r + CAR_HALF < WALL ? r.r + CAR_HALF - c.x : Infinity;
      const depth = Math.min(left, right), side = left <= right ? 1 : -1;
      if (depth <= 0) continue;
      const hard = c.v > 12;
      if (s <= face + 0.5 && depth > 0.8) {
        c.dist = old + Math.max(0, face - s);
        c.v = Math.min(c.v, 4);
        c.nitroT = 0;
        c.x -= side * Math.min(depth, 7 * h);
      } else {
        if (c.vx * side > 1) c.v *= 0.9;
        c.x -= side * depth;
      }
      c.vx = 0;
      if (hard && c.isPlayer && c.bump <= 0) { c.bump = 0.35; this.events.push('bump'); }
    }
  }

  /** Buraco: um solavanco tira cerca de um quarto da velocidade e puxa o volante. */
  private hitHoles(c: Car): void {
    if (c.hop > 0 || c.finish) return;
    for (const o of this.track.def.holes ?? []) {
      if (Math.abs(this.track.wrap(c.dist) - o.s) > o.r + 1.3 || Math.abs(c.x - o.x) > o.r + 0.7) continue;
      c.hop = HOP;
      if (c.v < 10) return;
      c.v *= 0.74;
      c.steer = clamp(c.steer + (c.x >= o.x ? 0.45 : -0.45), -1, 1);
      if (c.isPlayer) this.events.push('hole');
      return;
    }
  }

  /** Balão: estoura na batida e tira quase um terço da velocidade. Dois juntos contam como um. */
  private hitBalloons(c: Car): void {
    if (c.finish) return;
    const list = this.track.def.balloons ?? [], s = this.track.wrap(c.dist);
    for (let n = 0; n < list.length; n++) {
      const o = list[n];
      if (Math.abs(s - o.s) > o.r + 1.6 || Math.abs(c.x - o.x) > o.r + 0.7 || this.time - this.popped[n] < REFILL) continue;
      this.popped[n] = this.time;
      if (c.isPlayer) this.events.push('pop');
      if (c.pop > 0) continue;
      c.pop = 1;
      c.nitroT = 0;
      if (c.v < 10) continue;
      c.v *= 0.7;
      c.steer = clamp(c.steer + (c.x >= o.x ? 0.4 : -0.4), -1, 1);
    }
  }

  /** Fantasma: o carro passa através dele, mas perde quase metade da velocidade. */
  private hitGhosts(c: Car): void {
    if (c.haunt > 0 || c.finish) return;
    for (const g of this.track.def.ghosts ?? []) {
      let gap = this.track.wrap(c.dist) - g.s;
      gap -= Math.round(gap / this.track.length) * this.track.length;
      if (Math.abs(gap) > CAR_LEN / 2 + 0.7 || Math.abs(c.x - ghostAt(g, this.time).x) > CAR_WID / 2 + 0.7) continue;
      c.v *= 0.55;
      c.haunt = 1.5;
      if (c.isPlayer) this.events.push('ghost');
      return;
    }
  }

  /** Batida entre carros: perde parte da velocidade e o nitro, uma vez por toque. */
  private slow(c: Car, keep: number): void {
    if (c.hit > 0) return;
    c.hit = HIT;
    c.nitroT = 0;
    if (c.v > 12) c.v = Math.max(12, c.v * keep);
  }

  private collide(): void {
    const L = this.track.length;
    for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) {
      const a = this.cars[i], b = this.cars[j];
      let gap = b.dist - a.dist;
      gap -= Math.round(gap / L) * L; // retardatários também colidem
      const dx = b.x - a.x;
      const oy = CAR_LEN - Math.abs(gap), ox = CAR_WID - Math.abs(dx);
      // Na baixa gravidade, um pode passar por cima do outro
      if (oy <= 0 || ox <= 0 || Math.abs(a.air - b.air) > 1.1) continue;
      // Quem está manobrando na vaga não é empurrado: o outro é que para ou se afasta.
      if (a.bay >= 0 || b.bay >= 0) {
        if (a.bay >= 0 && b.bay >= 0) continue;
        const free = a.bay >= 0 ? b : a, dir = a.bay >= 0 ? 1 : -1; // sentido do carro parado para o livre
        if (ox < oy * 0.6) free.x += ox * (dx >= 0 ? 1 : -1) * dir;
        else if (gap * dir < 0) { free.dist -= oy; free.v = Math.min(free.v, Math.max(0, (free === a ? b : a).v - 1)); }
        else free.dist += oy;
        continue;
      }
      // No box e depois da chegada, encostar só separa os carros.
      const calm = this.inPit(a) || this.inPit(b) || a.finish > 0 || b.finish > 0;
      if (ox < oy * 0.6) {
        const push = (ox / 2) * (dx >= 0 ? 1 : -1);
        a.x -= push; b.x += push;
        // Lado a lado: os dois perdem velocidade
        if (!calm) for (const c of [a, b]) this.slow(c, 0.88);
      } else {
        const front = gap >= 0 ? b : a, back = gap >= 0 ? a : b;
        back.dist -= oy;
        if (back.v > front.v) {
          // Traseira: quem bate perde mais, e quanto mais forte, pior para os dois
          const force = clamp((back.v - front.v) / 25, 0, 1), was = front.v;
          if (!calm) this.slow(front, 0.95 - 0.1 * force);
          if (!calm && back.hit <= 0) { back.v = Math.max(3, Math.min(back.v, was) * (0.88 - 0.2 * force)); back.hit = HIT; back.nitroT = 0; }
          else back.v = Math.max(0, Math.min(back.v, front.v - 1));
        }
      }
      if ((a.isPlayer || b.isPlayer) && this.player.bump <= 0) {
        this.player.bump = 0.35;
        this.events.push('bump');
      }
    }
  }
}
