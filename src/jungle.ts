// Cenário: floresta amazônica de dia. Mata fechada, túnel de árvores, terra indígena à beira do lago, igarapé, garimpo e queimada.
import { BufferAttribute, type BufferGeometry, Color, Fog, Mesh, MeshBasicMaterial, PlaneGeometry, Scene } from 'three';
import { onSky } from './city.ts';
import { swaying } from './dinosaurs.ts';
import { Fires } from './fire.ts';
import { Geo, mix } from './geo.ts';
import { beam } from './rides.ts';
import { jungleWater, PIT, Track, WILDS } from './track.ts';
import { Drift } from './weather.ts';
import { leafyTree, palmTree, rng, rosette, World, type P } from './world.ts';

const HORIZON = 0xc4dccf, SMOKE = 0xd8bc98, CLEAR = 330, THICK = 175;
const LEAVES = [0x2f7d3a, 0x3c9242, 0x24693a, 0x55a03c, 0x2c7550], DEEP = 0x123c24, BARK = [0x8a7a62, 0x75634c, 0x9a8a72, 0x6a5644];
const MUD = [0xc4814a, 0xb56f3c, 0xd29a62], SOIL = 0xb98a5c, ASH = [0x5a524c, 0x4a4340, 0x6c6258], CHAR = 0x27211f, WOOD = 0x9a7650, THATCH = 0xbf9a5c, MURK = 0x86a878;
const CLOTHES = [0xe8412f, 0xf2c230, 0x2f8fd6, 0xffffff, 0x46b07f, 0xe07a3c, 0x7a5ac0], SKIN = [0xa8714a, 0x9a6440, 0xb57f56];

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Quanto o ponto está dentro do trecho, de 0 a 1, com `soft` metros de transição para fora. */
const within = (s: number, [a, b]: [number, number], soft: number) => smooth(a - soft, a, s) * smooth(b + soft, b, s);
const noise = (a: number, b: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };

export class Jungle extends World {
  protected override readonly asphalt: [number, number] = [0x55585a, 0x5e6162];
  protected override readonly block = 130;
  override readonly hiss = 0.012;
  private readonly fires = new Fires();
  private readonly embers: Drift;
  private readonly motes: Drift;
  private readonly clock = { value: 0 };
  private readonly flocks: { mesh: Mesh; at: P; r: number; pace: number; phase: number }[] = [];
  private readonly air: MeshBasicMaterial;
  private readonly rnd = rng(91);
  private song = 0;

  constructor(scene: Scene, track: Track) {
    super(scene, track, HORIZON, [1.04, 1.02, 0.94]);
    scene.fog = new Fog(HORIZON, 30, CLEAR);
    this.air = this.buildSky();
    this.buildGround();
    this.buildRoad();
    this.buildTunnel();
    this.buildBridge();
    this.buildVillage();
    this.buildMine();
    this.buildBurn();
    this.buildForest();
    this.buildAnimals();
    this.cornerSigns();
    this.pitBoxes([WOOD, 0x4f8a5c]);
    this.flush();
    this.buildStart();
    this.buildLilies();
    this.fires.build(scene, SMOKE, THICK, (m) => this.span(m, 0, 0));
    this.embers = new Drift(scene, { n: 130, vel: [-1.8, 1, 0.5], fall: 0.8, wobble: 1.2, size: [0.03, 0.05], color: 0xffa04a });
    this.motes = new Drift(scene, { n: 90, vel: [0.5, 0.1, 0.3], fall: 0.25, wobble: 1.6, size: [0.03, 0.035], color: 0xf4f0b0 });
    this.gantry(WILDS.tunnel[0] - 60, -13.6, 13.6, 8.2, 'TÚNEL DAS ÁRVORES', '#1d4a2a', '#f4f0c8', 13);
    this.gantry(WILDS.village[0] - 25, -13.6, 13.6, 8.2, 'TERRA INDÍGENA  •  ÁREA PROTEGIDA', '#0c6b42', '#ffffff', 13);
    this.gantry(WILDS.mine[0] - 25, -13.6, 13.6, 8.2, '⚠  ÁREA DE GARIMPO', '#7a4a1c', '#ffe2b0', 13);
    this.gantry(WILDS.burn[0] - 40, -13.6, 13.6, 8.2, '⚠  QUEIMADA: FUMAÇA NA PISTA', '#33241f', '#ffb347', 13);
  }

  // As placas são comuns: o sol dá conta, menos na sombra do túnel, que fica fora das curvas fechadas.
  protected override get brightSigns(): boolean { return false; }

  protected sides(idx: number, band: number): [number, number] {
    const s = idx * this.track.ds;
    if (this.track.onBridge(s)) return [WOOD, band ? 0x8a6846 : 0x93704c];
    const c = this.earth(s, mix(0x4c7a38, 0x6d6a3c, ((idx * 7) % 10) / 14), idx * 0.37);
    return [c, band ? c : mix(c, 0x000000, 0.07)];
  }

  /** Cor do chão em cada trecho: mata, terra batida, barro ou cinza. */
  private earth(s: number, green: number, seed: number): number {
    const k = noise(Math.floor(seed * 10), 3);
    let c = mix(green, SOIL, within(s, WILDS.village, 25) * (0.22 + 0.3 * k));
    c = mix(c, MUD[Math.floor(k * 3)], within(s, WILDS.mine, 25));
    return mix(c, ASH[Math.floor(k * 3)], within(s, WILDS.burn, 35));
  }

  /** Sombra do túnel, de 0 a 1. */
  private roof(s: number): number { return within(s, [WILDS.tunnel[0] + 8, WILDS.tunnel[1] - 8], 12); }
  /** Quanto o trecho é de mata fechada. */
  private wild(s: number): number { return 1 - Math.max(within(s, WILDS.village, 20), within(s, WILDS.mine, 20), within(s, WILDS.burn, 20)); }

  /** Sol filtrado pelas copas: manchas de luz no asfalto. */
  protected override light(s: number, off: number): P {
    const t = this.track, i = Math.round((s * Math.round(t.length / 4)) / t.length), n = noise(i, Math.round(off * 3)), k = this.roof(s), open = Math.abs(off) < 14.6 ? 1 : 0.8;
    const pit = s < PIT.end + 20 || s > t.length - 60 ? 0 : 1;
    const shade = 1 - this.wild(s) * pit * 0.26 * smooth(0.45, 0.8, n) * open, dim = n > 0.8 ? 1.02 : 0.42 + 0.2 * n, v = shade + (dim - shade) * k;
    return [v * 1.02, v * (1 + 0.04 * k), v * 0.95];
  }

  override shade(dist: number, x: number): P {
    const s = this.track.wrap(dist), k = this.roof(s), b = within(s, WILDS.burn, 60), v = 1 - k * (0.36 - 0.14 * Math.max(0, Math.sin(s * 0.55 + x)));
    return [v * (1 + 0.02 * b), v * (1 - 0.1 * b), v * (1 - 0.22 * b)];
  }

  override update(dist: number, time: number): void {
    const s = this.track.wrap(dist), k = within(s, [WILDS.burn[0] + 20, WILDS.burn[1] - 40], 110), fog = this.scene.fog as Fog;
    fog.color.copy(clean).lerp(smoky, k);
    fog.far = CLEAR + (THICK - CLEAR) * k;
    fog.near = 30 - 22 * k;
    // O céu leva a mesma mudança de cor, para o horizonte continuar emendado na névoa
    this.air.color.setRGB(fog.color.r / clean.r, fog.color.g / clean.g, fog.color.b / clean.b);
    this.hideFar(fog.far);
    this.clock.value = time;
    this.fires.update(time);
    this.embers.grains.visible = k > 0.3;
    this.motes.grains.visible = k <= 0.3;
    (k > 0.3 ? this.embers : this.motes).update(time, this.sky.position);
    for (const { mesh, at, r, pace, phase } of this.flocks) {
      const a = phase + time * pace;
      mesh.visible = Math.hypot(at[0] - this.sky.position.x, at[2] - this.sky.position.z) < fog.far + r;
      if (!mesh.visible) continue;
      mesh.position.set(at[0] + Math.cos(a) * r, at[1] + 2 * Math.sin(time * 0.7 + phase), at[2] + Math.sin(a) * r);
      mesh.rotation.set(0, -a, 0.25, 'YXZ');
    }
    if (time > this.song) { this.song = time + 1.6 + this.rnd() * 4; this.chirp = this.wild(s) > 0.5; }
  }

  private buildSky(): MeshBasicMaterial {
    const g = this.skyDome([[-0.2, HORIZON], [0.04, HORIZON], [0.15, 0xa9d9e6], [0.36, 0x62b8e6], [0.8, 0x338fd6], [1.57, 0x2680cc]]), rnd = rng(3), inside: P = [0, 0, 0];
    this.puff(g, -1.1, 0.62, 0.05, 0.05, 608, 0xfff3c0, 0xfffbe0);
    // Nuvens altas de calor, de base reta
    for (let i = 0; i < 12; i++) {
      const az = (i / 12) * 6.28 + rnd() * 0.3, e = 0.17 + rnd() * 0.24, w = 0.11 + rnd() * 0.07;
      for (const [x, y, k, h, r] of [[-0.45, 0.004, 0.42, 0.4, 604], [0.5, 0.004, 0.45, 0.36, 603], [0.05, 0.016, 0.52, 0.6, 602], [0, 0, 1, 0.17, 600]]) this.puff(g, az + x * w, e + y, w * k, w * h, r, 0xd3e4ea, 0xffffff, 0.4);
    }
    // Linha da floresta no horizonte, com copas mais altas aqui e ali
    for (const [r, tall, c] of [[598, 0.062, 0x9fc4ae], [592, 0.036, 0x7fae90]]) {
      const N = 150, top = (i: number) => { const a = ((i % N) / N) * 6.2832; return tall * (0.72 + 0.16 * Math.sin(a * 9 + r) + 0.12 * Math.sin(a * 23) + 0.22 * noise(i % N, r) ** 3); };
      for (let i = 0; i < N; i++) {
        const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832;
        g.fade(onSky(a, -0.05, r), onSky(b, -0.05, r), onSky(b, top(i + 1), r), onSky(a, top(i), r), [HORIZON, HORIZON, c, c], inside);
      }
    }
    return this.addSky(g);
  }

  /** Metro da pista mais perto de um ponto, e a distância até ela. */
  private closest(x: number, z: number): [number, number] {
    const t = this.track;
    let best = Infinity, at = 0;
    for (let i = 0; i < t.n; i += 4) { const d = (t.px[i] - x) ** 2 + (t.pz[i] - z) ** 2; if (d < best) { best = d; at = i; } }
    return [at * t.ds, Math.sqrt(best)];
  }

  private buildGround(): void {
    const rnd = rng(11);
    this.buildHills((a, b, c) => {
      const x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3, z = (a[2] + b[2] + c[2]) / 3, [s, d] = this.closest(x, z), green = mix(0x3f7a38, 0x2a5f34, rnd());
      if (y < 1.6) return y < 0 ? 0x6a5c3c : 0xa98f5e;
      return mix(this.earth(s, green, x + z), green, smooth(70, 105, d));
    }, 25, -4);
    const river = new Mesh(new PlaneGeometry(1100, 400), new MeshBasicMaterial({ color: 0x3f7468 }));
    river.rotation.x = -Math.PI / 2;
    river.position.set(300, 0, 10);
    river.renderOrder = 6;
    this.scene.add(river);
    // Água barrenta das cavas
    const g = new Geo(this.tone), up: P = [0, 1, 0], n = 18;
    for (const o of this.terrain.digs) {
      const p = (i: number, k: number): P => { const a = ((i % n) / n) * 6.2832; return [o.x + Math.cos(a) * (o.r + 5) * k, o.y - 1.5, o.z + Math.sin(a) * (o.r + 5) * k]; };
      for (let i = 0; i < n; i++) g.soft([[o.x, o.y - 1.5, o.z], p(i, 1), p(i + 1, 1)], [up, up, up], [0x4f9c8c, MURK, MURK], [0, -900, 0], false);
    }
    this.add(g, this.solid, 5);
  }

  /** Copas que se fecham sobre a pista: troncos em arco, uma camada escura com falhas e, por cima, folhas acesas pelo sol. */
  private buildTunnel(): void {
    const [from, to] = WILDS.tunnel, step = 4, n = Math.round((to - from) / step), arcs = 18, rnd = rng(19), part = 16;
    /** Ponto do arco na altura u (0 na margem esquerda, 1 na direita). `k` afasta do centro. */
    const arch = (s: number, u: number, k = 1): P => {
      const a = Math.PI * (1 - u), mid = this.point(s, 0), side = this.point(s, Math.cos(a) * 17.2 * k), up = Math.sin(a);
      return [side[0], mid[1] - 1.6 + (13.6 * k + 1.6) * up ** 0.72, side[2]];
    };
    for (let b = 0; b < n; b += part) {
      const g = new Geo(this.tone), last = Math.min(n, b + part);
      const bump = (i: number, j: number, q: number) => 1 + (noise(i, j + q) - 0.5) * 0.13 + (q ? 0.13 : 0);
      for (const q of [0, 40]) for (let i = b; i < last; i++) for (let j = 0; j < arcs; j++) {
        const s = from + i * step, r = noise(i * 1.7, j * 3.1 + q), core = arch(s + step / 2, 0.5, 0.1);
        if (!q && r > 0.8 && j > 2 && j < arcs - 3) continue; // falha por onde entra a luz
        const p = (I: number, J: number) => arch(from + I * step, J / arcs, bump(I, J, q)), high = Math.sin((j / arcs) * Math.PI);
        const c = q ? mix(0x8fc84a, 0xd8ee8a, r * high) : mix(mix(DEEP, 0x1f5a2c, r), 0x3d8038, high * r * 0.6);
        g.softQuad([p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j)], flat, [c, c, mix(c, 0x000000, 0.12), c], core, false);
      }
      for (let i = b; i < last; i++) {
        const s = from + i * step;
        // Troncos inclinados e galhos que se encontram no alto
        if (i % 3 === 0) for (const side of [0, 1]) {
          const bark = mix(BARK[Math.floor(rnd() * 4)], DEEP, 0.35), lean = (rnd() - 0.5) * 7, u = (k: number) => Math.abs(side - k * 0.5), wide = 1 + rnd() * 0.5;
          for (let k = 0; k < 6; k++) beam(g, arch(s + lean * k / 6, u(k / 6), 0.95), arch(s + (lean * (k + 1)) / 6, u((k + 1) / 6), 0.95), wide * (1 - k * 0.13), mix(bark, 0x2c5a30, k / 9));
          const [x, y, z] = arch(s, side, 0.95);
          for (const a of [0.4, 2.3, 4.2]) beam(g, [x, y + 2.4, z], [x + Math.cos(a) * 1.7, y - 0.4, z + Math.sin(a) * 1.7], 0.42, bark);
        }
        // Cipós e tufos pendurados
        for (let k = 0; k < 2; k++) {
          const u = 0.16 + rnd() * 0.68, [x, y, z] = arch(s + rnd() * step, u, 0.96), l = 1 + rnd() * (Math.abs(u - 0.5) > 0.2 ? 3.4 : 1.8), c = mix(0x3a7a35, 0x7fb04a, rnd());
          g.place(x, y - l, z, rnd() - 0.5, rnd() - 0.5).box(0, 0, 0, 0.05, l, 0.05, 0x4c6a34);
          for (let q = 0; q < 3; q++) g.leaf([-0.35, l * q * 0.3 + 0.5, 0], [0.35, l * q * 0.3 + 0.5, 0], [0, l * q * 0.3 - 0.35, 0.1], c);
        }
        for (const side of [-1, 1]) {
          const [x, y, z] = this.point(s + rnd() * 3, side * (14.8 + rnd()));
          g.place(x, y - 0.1, z);
          rosette(g, rnd, 0, 7, 1.4 + rnd(), 1, 0.36, mix(LEAVES[Math.floor(rnd() * 5)], DEEP, 0.25), DEEP);
        }
      }
      // Bocas do túnel: folhagem em volta do arco
      for (const [end, d] of [[0, -1], [n, 1]]) if (end >= b && end <= last && (end === 0 || last === n)) for (let j = 0; j <= 20; j++) {
        const [x, y, z] = arch(from + end * step + d * rnd() * 2, j / 20, 1.08 + rnd() * 0.08), w = 3.4 + rnd() * 2;
        g.place(x, y - w * 0.4, z).blob(0, 0, 0, w, w * 0.85, w, LEAVES[Math.floor(rnd() * 5)], { lump: 0.1, n: 8, rings: 5 });
      }
      this.span(this.add(g, this.thin, 2), from + b * step, from + last * step);
    }
  }

  /** Ponte de toras sobre o igarapé: tábuas, guarda-corpo e estacas dentro da água. */
  private buildBridge(): void {
    const t = this.track, [from, to] = t.def.bridge!, g = new Geo(this.tone), below: P = [0, -900, 0], n = Math.round((to - from) / 1.5), ds = (to - from) / n;
    const p = (s: number, off: number, up: number): P => this.point(s, off, up - this.drop(off));
    for (let i = 0; i < n; i++) {
      const s = from + i * ds, e = s + ds - 0.12, c = mix(0x9c7850, 0x7e5d3c, noise(i, 5));
      for (const [a, b] of [[-14.4, -7.2], [-7.2, 0], [0, 7.2], [7.2, 14.4]]) g.quad(p(s, a, 0.09), p(s, b, 0.09), p(e, b, 0.09), p(e, a, 0.09), c, below);
      g.quad(p(e, -14.4, 0.08), p(e, 14.4, 0.08), p(s + ds + 0.2, 14.4, 0.08), p(s + ds + 0.2, -14.4, 0.08), 0x3c2c1e, below);
    }
    for (const q of [-7, 7]) for (let s = from; s < to; s += 6) g.quad(p(s, q - 0.13, 0.13), p(s, q + 0.13, 0.13), p(s + 3, q + 0.13, 0.13), p(s + 3, q - 0.13, 0.13), 0xf4f0e0, below);
    for (const q of [-14.3, 14.3]) {
      beam(g, p(from, q, -0.7), p(to, q, -0.7), 1.2, 0x6a4c32);
      for (const y of [0.55, 1.15]) beam(g, p(from, q, y), p(to, q, y), 0.2, 0xb08a5e);
      for (let s = from; s <= to + 0.1; s += 5) beam(g, p(s, q, -0.4), p(s, q, 1.4), 0.34, 0x7a5a3c);
    }
    for (let s = from + 6; s < to; s += 13) {
      beam(g, p(s, -14.8, -1.5), p(s, 14.8, -1.5), 0.9, 0x5e4430);
      for (const q of [-13, -4.5, 4.5, 13]) { const [x, y, z] = p(s, q, -1.4); beam(g, [x, -5, z], [x, y, z], 0.95, 0x6a4c32); }
      for (const q of [-1, 1]) { const a = p(s, q * 13, -2), b = p(s, q * 4.5, 0); beam(g, a, [b[0], 0.3, b[2]], 0.4, 0x5e4430); }
    }
    this.span(this.add(g, this.solid, 2), from, to);
  }

  private person(g: Geo, x: number, z: number, rnd: () => number, h = 1.05, hat?: number): void {
    const pick = (l: number[]) => l[Math.floor(rnd() * l.length)], skin = pick(SKIN), shirt = pick(CLOTHES);
    for (const q of [-0.13, 0.13]) g.cone(x + q * h, 0, z, 0.2 * h, 0.8 * h, 0.22 * h, pick([0x33405e, 0x5a4a3a, 0x2a2c34]), { n: 6 });
    g.cone(x, 0.72 * h, z, 0.5 * h, 0.68 * h, 0.32 * h, shirt, { tw: 0.42 * h, td: 0.28 * h, n: 7 });
    for (const q of [-1, 1]) g.cone(x + q * 0.31 * h, 0.75 * h, z + 0.05, 0.13 * h, 0.6 * h, 0.13 * h, skin, { tx: -q * 0.05 * h, n: 5 });
    g.blob(x, 1.4 * h, z, 0.34 * h, 0.4 * h, 0.35 * h, skin, { n: 8, rings: 5 }).blob(x, 1.52 * h, z - 0.04, 0.38 * h, 0.32 * h, 0.38 * h, hat ?? 0x1c1614, { n: 8, rings: 4 });
  }

  /** Casa comunal de palha: paredes baixas, telhado alto em camadas e as varas da cumeeira aparecendo. */
  private longhouse(g: Geo, w: number, d: number): void {
    g.far = false;
    const h = w * 0.42, q = { sq: 3, n: 20 };
    g.cone(0, -1.5, 0, w, 3.9, d, 0xa8824e, { ...q, foot: 0x7a5c38 });
    for (let k = 0; k < 4; k++) {
      const u = k / 4, v = (k + 1) / 4, W = (f: number) => (w + 2.6) * (1 - f * 0.62), D = (f: number) => (d + 2.6) * (1 - f * 0.96);
      g.cone(0, 2 + h * u, 0, W(u), h / 4 + 0.15, D(u), mix(THATCH, 0xe0c07c, u * 0.5), { tw: W(v) * 0.97, td: D(v) * 0.97, ...q, foot: 0x7f6236 });
    }
    for (const x of [-1, 1]) for (const z of [-1, 1]) beam(g, g.spot([x * w * 0.2, h + 1.6, 0]), g.spot([x * w * 0.23, h + 3, z * 0.9]), 0.16, 0x6a4c30);
    g.box(0, -0.2, d / 2 - 0.1, 1.9, 2.5, 0.4, 0x2e2016).box(-1.1, -0.2, d / 2 + 0.05, 0.2, 2.6, 0.3, 0x6a4c30).box(1.1, -0.2, d / 2 + 0.05, 0.2, 2.6, 0.3, 0x6a4c30);
  }

  private canoe(g: Geo, x: number, y: number, z: number): void {
    g.cone(x, y - 0.1, z, 0.7, 0.62, 5.2, 0x6e4a2c, { tw: 1.15, td: 7, n: 14, top: 0x3a2618, foot: 0x4a3220 });
    for (const q of [-1.4, 0.2, 1.7]) g.box(x, y + 0.42, z + q, 0.95, 0.12, 0.35, 0x9a7650);
  }

  /** Aldeia entre a pista e o lago: casas de palha, roça, escola, redes e o dia a dia de quem mora ali. */
  private buildVillage(): void {
    const rnd = rng(37), put = this.put.bind(this);
    for (const [s, off, w, d] of [[1868, 37, 19, 12], [1796, 38, 13, 9], [1918, 44, 14, 9.5], [1838, -36, 13, 9], [1945, -38, 14, 9]]) put(s, off, (g) => this.longhouse(g, w, d), 24);
    /** Abrigo aberto com redes. */
    const shelter = (g: Geo) => {
      g.far = false;
      for (const x of [-2.6, 2.6]) for (const z of [-1.7, 1.7]) g.cone(x, -0.6, z, 0.24, 3.2, 0.24, 0x7a5a3c, { n: 6 });
      g.cone(0, 2.4, 0, 7.4, 2.2, 5.6, THATCH, { tw: 4.4, td: 0.4, sq: 4, n: 14, foot: 0x7f6236 });
      for (const [z, c] of [[-0.9, 0xd8603c], [0.7, 0x3f8fae]]) for (let k = 0; k < 8; k++) {
        const y = (v: number) => 0.75 + 1.1 * ((v / 4 - 1) ** 2), x = (v: number) => -2.5 + (v * 5) / 8, W = (v: number) => 0.08 + 0.42 * Math.sin((v / 8) * Math.PI);
        g.quad(g.spot([x(k), y(k), z - W(k)]), g.spot([x(k), y(k), z + W(k)]), g.spot([x(k + 1), y(k + 1), z + W(k + 1)]), g.spot([x(k + 1), y(k + 1), z - W(k + 1)]), k % 2 ? c : mix(c, 0xffffff, 0.35), g.spot([0, -9, 0]));
      }
    };
    for (const [s, off] of [[1822, 27], [1900, 29], [1968, -27], [1786, -25]]) put(s, off, shelter, 20);
    // Escola: madeira pintada e placa solar no telhado
    put(1880, -27.5, (g) => {
      g.far = false;
      g.box(0, -2, 0, 11, 5.2, 6, 0xf2efe2).box(0, 0, 3.02, 11, 1, 0.1, 0x2f7fb8).box(0, 3.2, 0, 12.4, 1.7, 7.6, 0xb8573a, { tw: 11.6, td: 0.5 });
      g.box(-3.4, 0, 3.05, 1.2, 2.2, 0.14, 0x2f6b4a);
      for (const x of [-0.6, 1.8, 4]) g.box(x, 1.2, 3.05, 1.4, 1.2, 0.14, 0x35627d);
      g.box(2.6, 3.6, 2.2, 3.4, 1.2, 0.12, 0x1f3a66, { tz: -1.4 });
    }, 21);
    /** Roça: mandioca em fileiras e bananeiras no fundo. */
    const field = (g: Geo) => {
      g.far = true;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { g.cone(i * 2.2 - 3.3, -0.4, j * 1.9 - 2, 1.5, 0.7, 1.3, 0x8a6240, { tw: 0.7, td: 0.6 }).cone(i * 2.2 - 3.3, 0, j * 1.9 - 2, 0.1, 1.5, 0.1, 0x7a5a48, { n: 4 }); g.blob(i * 2.2 - 3.3, 1.1, j * 1.9 - 2, 1.5, 0.9, 1.5, 0x5fa845, { lump: 0.1 }); }
      const o = g.origin;
      for (const x of [-4, 0, 4]) { g.place(...g.spot([x, 0, -5])); this.banana(g, rnd); g.place(...o); }
    };
    for (const [s, off] of [[1782, 24], [1990, -25], [1858, -24], [1948, 26]]) put(s, off, field, 20);
    // Gente: conversa, criança jogando bola, cesto de colheita
    const people = (g: Geo) => { g.far = false; for (let i = 0, n = 2 + Math.floor(rnd() * 2); i < n; i++) this.person(g, i * 0.95 - 0.9, rnd() * 0.8, rnd, 1.08 + rnd() * 0.12); if (rnd() < 0.6) g.cone(1.9, 0, 0.3, 0.55, 0.5, 0.55, 0xc09a5c, { tw: 0.8, td: 0.8, top: 0x7fae3c, n: 9 }); };
    for (const [s, off] of [[1812, 20], [1846, 21], [1893, 19.5], [1932, 22], [1874, -20], [1956, -20], [1828, -20]]) put(s, off, people, 16);
    put(1842, 30, (g) => { g.far = false; for (const [x, z] of [[-3, 0], [-0.5, 2.6], [2.4, 0.6], [1, -2.6]]) this.person(g, x, z, rnd, 0.76); g.blob(-0.4, 0, 0.8, 0.42, 0.42, 0.42, 0xffffff, { n: 8, rings: 5 }); }, 18);
    // Canoas na margem e na água, com remadores
    const g = new Geo(this.tone);
    for (const [x, z, a, crew] of [[152, -42, 0.7, 0], [147, -46, 0.8, 0], [120, -20, 1.9, 2], [70, 5, 0.4, 1], [165, 15, 2.6, 2], [250, 14, 1.4, 1]]) {
      const y = Math.max(0, this.terrain.at(x, z) + 0.1);
      g.place(x, y, z, Math.cos(a), Math.sin(a));
      this.canoe(g, 0, 0, 0);
      for (let i = 0; i < crew; i++) { g.place(x, y - 0.25, z, Math.cos(a), Math.sin(a)); this.person(g, 0, i * 3 - 1.4, rnd, 1); beam(g, g.spot([0.2, 1.3, i * 3 - 1.2]), g.spot([0.95, 0.1, i * 3 - 0.8]), 0.09, 0xb08a5e); }
    }
    this.span(this.add(g, this.thin, 3), 0, 0);
  }

  private banana(g: Geo, rnd: () => number): void {
    const h = 1.6 + rnd() * 1.4, c = mix(0x6ab544, 0x8cc850, rnd());
    g.cone(0, -0.6, 0, 0.5, h + 0.6, 0.5, 0x8a9a4c, { tw: 0.32, td: 0.32, n: 6, foot: 0x6a6a3c });
    rosette(g, rnd, h - 0.2, g.far ? 6 : 8, 2.6 + rnd() * 0.8, 1.5, 0.48, c, DEEP);
  }

  /** Garimpo: barro à mostra, cavas de água turva, máquina, balsa, calha e barracos de lona. */
  private buildMine(): void {
    const rnd = rng(53), put = this.put.bind(this), IRON = 0x4a4a4c, YELLOW = 0xe8a820;
    const digger = (g: Geo) => {
      g.far = false;
      for (const x of [-1.35, 1.35]) g.cone(x, -0.2, 0, 0.8, 1.1, 4.4, 0x2c2a2a, { sq: 5, n: 12 });
      g.box(0, 0.9, -0.3, 3, 1.5, 3.6, YELLOW, { td: 3.4 }).box(-0.8, 2.4, 0.4, 1.3, 1.5, 1.7, 0x35464e, { tw: 1.1, top: YELLOW }).box(0, 1.2, -2.2, 2.8, 1.3, 0.8, 0x2f2c2a);
      const a = g.spot([0.7, 1.9, 1.3]), b = g.spot([0.7, 5.4, 4]), c = g.spot([0.7, 2.6, 7]);
      beam(g, a, b, 0.65, YELLOW); beam(g, b, c, 0.5, YELLOW); beam(g, g.spot([0.7, 2.3, 1.8]), g.spot([0.7, 4.6, 3]), 0.24, 0xc8c8c8);
      g.box(0.7, 1.4, 6.8, 1.3, 1.3, 1.1, IRON, { td: 0.5, tz: 0.3 });
    };
    const spoil = (g: Geo) => { const w = 6 + rnd() * 5; g.cone(0, -1.5, 0, w, 2.4 + rnd() * 2.6 + 1.5, w * 0.85, MUD[Math.floor(rnd() * 3)], { tw: 1, td: 0.8, tx: rnd() - 0.5, n: 10, foot: MUD[1] }).cone(w * 0.4, -1, 1, w * 0.6, 2.6, w * 0.5, MUD[2], { tw: 0.6, td: 0.6, n: 9, foot: MUD[1] }); };
    /** Barraco de lona sobre estacas, com tambores e galões. */
    const tent = (g: Geo) => {
      g.far = false;
      const c = [0x2f6fb0, 0x26282e, 0x3f8fae][Math.floor(rnd() * 3)];
      for (const x of [-2.8, 2.8]) for (const z of [-1.8, 1.8]) g.box(x, -0.6, z, 0.16, 3.1 + (z < 0 ? 0.4 : 0), 0.16, 0x7a5a3c);
      g.cone(0, 2.4, 0, 6.6, 1.1, 4.8, c, { tw: 5.8, td: 0.4, sq: 6, n: 12, foot: mix(c, 0x000000, 0.25) }).box(0, 0.3, -1.6, 5.4, 1.9, 0.1, mix(c, 0xffffff, 0.12));
      for (const [x, z, k] of [[-2, 2.6, 0x3a6ea5], [-1, 2.9, 0xb5472f], [2.4, 2.4, 0x3a6ea5]]) g.cone(x, -0.1, z, 0.7, 1.05, 0.7, k, { n: 10, top: mix(k, 0, 0.3) });
      this.person(g, 0.6, 1.8, rnd, 1.1, 0xf0d048); if (rnd() < 0.6) this.person(g, 1.5, 2.4, rnd, 1.12, 0xf2f2f2);
    };
    /** Calha inclinada por onde a água lava o cascalho. */
    const sluice = (g: Geo) => {
      g.far = false;
      const at = (x: number, y: number, z: number) => g.spot([x, y, z]), under = at(0, -60, 0);
      g.quad(at(-4.5, 3.4, -0.9), at(-4.5, 3.4, 0.9), at(4.5, 0.7, 0.9), at(4.5, 0.7, -0.9), MURK, under);
      for (const z of [-0.95, 0.95]) { beam(g, at(-4.5, 3.6, z), at(4.5, 0.9, z), 0.42, WOOD); for (const [x, h] of [[-4, 3.3], [-1, 2.4], [2, 1.5]]) beam(g, at(x, -0.6, z), at(x, h, z), 0.2, 0x6a4c32); }
      beam(g, at(-4.4, 3.9, 0), at(-8, 0, -1.4), 0.36, 0x2f6fb0);
      this.person(g, 1, 1.9, rnd, 1.1, 0xf2f2f2); this.person(g, -2, 2.1, rnd, 1.1, 0xf0d048);
    };
    const stump = (g: Geo) => { g.cone(0, -0.6, 0, 1.4, 1.3, 1.4, 0x7a5a40, { tw: 0.95, td: 0.95, n: 9, top: 0xcaa070 }); beam(g, g.spot([1.4, 0.1, 0.6]), g.spot([5, 0.4, -0.6]), 0.55, 0x8a7258); };
    const near = (g: Geo) => { const r = rnd(); if (r < 0.45) stump(g); else g.blob(0, -0.6, 0, 2.4 + rnd() * 2, 1.7, 2, MUD[Math.floor(rnd() * 3)], { lump: 0.1, n: 8 }); };
    for (const [s, off, make] of [[2198, 23, digger], [2262, -24.5, tent], [2320, 25, digger], [2345, 24, sluice], [2396, 25, tent], [2240, -25, sluice], [2305, -24, digger], [2450, 25, digger], [2435, -24, tent], [2362, -26, spoil], [2400, -27, tent]] as [number, number, (g: Geo) => void][]) put(s, off, make, 19);
    for (const side of [-1, 1]) for (let s = WILDS.mine[0]; s < WILDS.mine[1]; s += 13) { put(s + rnd() * 6, side * (17 + rnd() * 2), near, 15); if (rnd() < 0.6) put(s + rnd() * 8, side * (30 + rnd() * 5), spoil, 28); }
    // Balsas de sucção: duas nas cavas, uma no igarapé, ao lado da ponte
    const g = new Geo(this.tone), digs = this.terrain.digs;
    for (const [x, y, z, a] of [[digs[0].x, digs[0].y - 1.5, digs[0].z, 0.6], [digs[3].x, digs[3].y - 1.5, digs[3].z, 2.2], [381, 0, 26, 0.2]]) {
      g.place(x, y, z, Math.cos(a), Math.sin(a));
      for (const q of [-1.8, 1.8]) g.cone(q, -0.3, 0, 1, 0.9, 8, 0x3a6ea5, { sq: 4, n: 10 });
      g.box(0, 0.6, 0, 5.4, 0.25, 7.6, WOOD).box(0, 0.85, 1, 1.6, 1.3, 2.4, 0xb5472f).box(0.4, 2.1, 1.2, 0.3, 1.4, 0.3, IRON);
      for (const X of [-2.3, 2.3]) for (const Z of [-3.2, 3.2]) g.box(X, 0.8, Z, 0.16, 2.6, 0.16, 0x6a4c32);
      g.box(0, 3.4, 0, 5.8, 0.2, 7.6, 0x8c9498);
      beam(g, g.spot([0, 1.6, 3]), g.spot([0.6, -0.6, 9]), 0.42, IRON); beam(g, g.spot([-1, 1.4, -3]), g.spot([-3, 0, -11]), 0.42, 0x2f6fb0);
      this.person(g, -1.4, -1.6, rnd, 1.1, 0xf0d048);
    }
    this.span(this.add(g, this.thin, 3), 0, 0);
  }

  /** Queimada: troncos em brasa, cinza, fogo dos dois lados e a brigada trabalhando. */
  private buildBurn(): void {
    const rnd = rng(67), put = this.put.bind(this), [from, to] = WILDS.burn;
    const burn = (g: Geo, x: number, y: number, z: number, size: number) => this.fires.add(g.spot([x, y, z]), size);
    const trunk = (g: Geo, k: number, fire: number) => {
      const h = (5 + rnd() * 7) * k, w = 0.75 * k, lean = (rnd() - 0.5) * 1.6;
      g.cone(0, -0.6, 0, w * 1.3, h * 0.6 + 0.6, w * 1.3, CHAR, { tw: w * 0.75, td: w * 0.75, tx: lean, n: 7, foot: 0x3a2a24 }).cone(lean, h * 0.6, 0, w * 0.75, h * 0.42, w * 0.75, CHAR, { tw: 0.1, td: 0.1, tx: -lean * 1.4, n: 5 });
      for (let i = 0; i < 4; i++) { const a = i * 1.9 + rnd(), y = h * (0.4 + i * 0.12); g.cone(lean * 0.8, y, 0, 0.26 * k, 1.4 * k, 0.26 * k, CHAR, { tw: 0.04, td: 0.04, tx: Math.cos(a) * 2 * k, tz: Math.sin(a) * 2 * k, n: 4 }); }
      if (rnd() < fire) burn(g, 0.3, 0, 0.5, 0.7 + rnd() * 0.6);
    };
    const log = (g: Geo) => {
      beam(g, g.spot([-3.4, 0.3, 0.4]), g.spot([3.2, 0.55, -0.6]), 0.85, CHAR); beam(g, g.spot([0.8, 0.5, -0.2]), g.spot([2, 2, 1]), 0.28, CHAR);
      for (let i = 0; i < 4; i++) g.box(-2.6 + i * 1.5, 0.45, 0.62 - i * 0.24, 0.5, 0.14, 0.1, 0xff7a28, { lit: false });
      if (rnd() < 0.55) burn(g, -0.8, 0.5, 0, 0.8 + rnd() * 0.4);
    };
    const heap = (g: Geo) => { g.blob(0, -0.6, 0, 3 + rnd() * 2, 1.4, 2.4, ASH[Math.floor(rnd() * 3)], { lump: 0.1, n: 8, top: 0x8a807a }); if (rnd() < 0.35) burn(g, 0, 0.4, 0, 0.6); };
    /** Árvore que ainda queima na copa. */
    const torch = (g: Geo) => { trunk(g, 1.5, 0); burn(g, 0, 0, 0, 1.3); burn(g, 0.2, 5.4, 0, 0.9); };
    const brigade = (g: Geo) => {
      g.far = false;
      g.cone(0, 0.5, 0, 7, 1.3, 2.4, 0xd8301f, { sq: 7, n: 14, foot: 0x7a1c14 }).box(-1, 1.7, 0, 4.4, 1.2, 2.2, 0xd8301f, { top: 0xe8e8e8 }).box(2.4, 1.7, 0, 1.9, 1.1, 2.1, 0x35464e, { tw: 1.4, top: 0xd8301f }).box(-1, 2, 1.12, 4.2, 0.35, 0.06, 0xffffff);
      for (const x of [-2.2, 2.2]) g.wheel(x, 0.55, 1.1, 0.6, 0.4, 0x1c1a1a, 0x9a9a9a, 0, 12).wheel(x, 0.55, -1.1, 0.6, 0.4, 0x1c1a1a, 0x9a9a9a, 0, 12);
      for (const [x, z] of [[-4.6, 1.4], [-5.6, 0.2], [0.6, 2.4]]) { this.person(g, x, z, () => 0.2, 1.14, 0xf2c230); }
      beam(g, g.spot([-3.4, 1, 0.6]), g.spot([-4.4, 1.1, 1.5]), 0.14, 0xe8d8a8);
    };
    const truck: [number, number][] = [[2700, 21], [2905, -21]];
    for (const [s, off] of truck) put(s, off, brigade, 18);
    const busy = (s: number, side: number) => truck.some(([a, o]) => Math.sign(o) === side && Math.abs(s - a) < 13);
    for (const side of [-1, 1]) for (let s = from - 25; s < to + 20; s += 8) {
      const at = s + rnd() * 5, r = rnd();
      if (!busy(at, side)) put(at, side * (16.4 + rnd() * 3), r < 0.36 ? (g) => trunk(g, 0.8, 0.12) : r < 0.62 ? log : heap, 15);
      if (!busy(at, side)) put(at + 3, side * (23 + rnd() * 9), rnd() < 0.2 ? torch : (g) => trunk(g, 1.2, 0.22), 20);
      put(at, side * (36 + rnd() * 22), rnd() < 0.16 ? torch : (g) => trunk(g, 1.5, 0.05), 32);
    }
  }

  private buildForest(): void {
    const t = this.track, L = t.length, rnd = rng(42), pick = (l: number[]) => l[Math.floor(rnd() * l.length)], put = this.put.bind(this);
    const fern = (g: Geo) => rosette(g, rnd, -0.1, g.far ? 6 : 9, 1.7 + rnd() * 1.3, 1.1 + rnd() * 0.6, 0.36, pick(LEAVES), DEEP);
    /** Folhas largas com flores vermelhas e amarelas. */
    const flower = (g: Geo) => {
      rosette(g, rnd, 0, 7, 1.5 + rnd() * 0.7, 1.9, 0.46, mix(pick(LEAVES), 0x7ac04a, 0.4), DEEP);
      const c = pick([0xe8362c, 0xf08a24, 0xf2c230, 0xe85a9a]);
      for (let i = 0; i < 4; i++) { const a = i * 1.7; g.cone(Math.cos(a) * 0.5, 0.6, Math.sin(a) * 0.5, 0.1, 1.1 + i * 0.2, 0.1, 0x4c8a3a, { n: 4 }).cone(Math.cos(a) * 0.5, 1.5 + i * 0.2, Math.sin(a) * 0.5, 0.42, 0.75, 0.42, c, { tw: 0.05, td: 0.05, n: 5 }); }
    };
    const bush = (g: Geo) => { const w = 2.4 + rnd() * 1.8, c = pick(LEAVES); g.blob(0, -0.6, 0, w * 1.2, w * 0.95, w, c, { lump: 0.1, n: 8 }).blob(w * 0.4, -0.5, 0.4, w * 0.8, w * 0.7, w * 0.8, mix(c, 0x8cc850, 0.25), { lump: 0.1, n: 7 }); };
    /** Açaizeiros: touceira de troncos finos com a copa pequena. */
    const acai = (g: Geo) => {
      const o = g.origin;
      for (let q = 0, n = g.far ? 2 : 3; q < n; q++) {
        const h = 8 + rnd() * 6, x = (rnd() - 0.5) * 2.4, z = (rnd() - 0.5) * 2;
        g.place(o[0] + x, o[1], o[2] + z).cone(0, -1, 0, 0.36, h + 1, 0.36, 0xa39a84, { tw: 0.22, td: 0.22, n: 5 }).cone(0, h - 0.2, 0, 0.3, 1, 0.3, 0x7ab04a, { tw: 0.2, td: 0.2, n: 5 });
        rosette(g, rnd, h + 0.6, g.far ? 6 : 8, 2.5 + rnd() * 0.6, 0.9, 0.3, 0x4c9a3e, DEEP);
        if (!g.far) g.blob(0.3, h - 0.9, 0.2, 0.55, 0.9, 0.55, 0x3a2348, { n: 6, rings: 3 });
      }
      g.place(...o);
    };
    /** Árvore da mata: tronco liso e alto, copa larga em camadas, com cipós. */
    const tall = (g: Geo) => {
      const h = 11 + rnd() * 7, w = 7.5 + rnd() * 4, bark = pick(BARK), r = rnd(), c = r < 0.05 ? 0xf0c42c : r < 0.09 ? 0xb06ad0 : pick(LEAVES), top = mix(c, 0xd8f08a, 0.24), foot = mix(c, DEEP, 0.6);
      g.cone(0, -1.5, 0, 1.5, 3, 1.5, bark, { tw: 0.85, td: 0.85, n: g.far ? 4 : 7, foot: mix(bark, 0x4c6a34, 0.4) }).cone(0, 1.5, 0, 0.85, h - 1.5, 0.85, bark, { tw: 0.55, td: 0.55, n: g.far ? 4 : 7 });
      g.blob(0, h * 0.72, 0, w, h * 0.42, w, c, { lump: 0.1, top, foot, n: g.far ? 7 : 9 });
      if (g.far) return;
      for (let i = 0; i < 3; i++) { const a = i * 2.1 + rnd(), d = w * 0.36; g.blob(Math.cos(a) * d, h * (0.66 + i * 0.1), Math.sin(a) * d, w * 0.66, h * 0.27, w * 0.66, mix(c, pick(LEAVES), 0.3), { lump: 0.1, top, foot, n: 7 }); }
      for (let i = 0; i < 2; i++) { const a = rnd() * 6.28, d = w * 0.3; g.box(Math.cos(a) * d, h * 0.25, Math.sin(a) * d, 0.09, h * 0.52, 0.09, 0x4c6a34, { tx: (rnd() - 0.5) * 1.2 }); }
    };
    /** Sumaúma: raízes que parecem paredes e a copa em guarda-chuva acima de tudo. */
    const giant = (g: Geo) => {
      g.far = false;
      const h = 27 + rnd() * 9, w = 3 + rnd() * 0.9, bark = 0xaaa08c, c = pick(LEAVES), top = mix(c, 0xd8f08a, 0.25);
      g.cone(0, -2, 0, w, h * 0.8 + 2, w, bark, { tw: w * 0.55, td: w * 0.55, n: 12, foot: 0x74745a });
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + rnd() * 0.3, x = Math.cos(a), z = Math.sin(a), base = g.spot([0, 0, 0]), p = (r: number, y: number, k: number): P => [base[0] + x * r - z * k, base[1] + y, base[2] + z * r + x * k];
        for (const k of [-0.22, 0.22]) g.tri(p(w * 0.35, 7, 0), p(w * 1.5, -1, k), p(w * 0.35, -1, k), mix(bark, 0x6a6a50, k > 0 ? 0.15 : 0.4), p(w, 1, -k * 9)); }
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9, d = i ? w * 2.1 : 0, y = h * (i ? 0.78 : 0.86);
        if (i % 2) beam(g, g.spot([0, h * 0.68, 0]), g.spot([Math.cos(a) * d, y + 1.4, Math.sin(a) * d]), 0.7, bark);
        g.blob(Math.cos(a) * d, y, Math.sin(a) * d, w * 2.9, h * 0.17, w * 2.9, c, { lump: 0.1, top, foot: mix(c, DEEP, 0.6), n: 9 });
      }
    };
    /** Massa de folhas que fecha o fundo da mata. */
    const mass = (g: Geo) => { g.far = true; const h = 9 + rnd() * 6, w = 11 + rnd() * 5, c = mix(pick(LEAVES), DEEP, 0.22); g.blob(0, -3, 0, w, h + 3, w * 0.85, c, { lump: 0.12, n: 7, rings: 4, top: mix(c, 0xb8e070, 0.22), foot: DEEP }); };
    const palm = (g: Geo) => palmTree(g, rnd, 0x8a7458, [0x3f9a42, 0x58ae48], 0x1a5a30, 1);
    /** Mata no ponto onde a peça fica, que pode ser mais perto de outro trecho da pista. */
    const green = (s: number, off: number) => { const p = this.point(t.wrap(s), off), [at, d] = this.closest(p[0], p[2]); const fire = 22 * within(at, WILDS.burn, 20); return Math.max(this.wild(at), smooth(44 + fire, 60 + fire, d)) * (jungleWater(p[0], p[2]) < (this.wild(at) > 0.5 ? -16 : -58) ? 1 : 0); };
    const grow = (s: number, off: number, make: (g: Geo) => void, clear: number) => { if (rnd() < green(s, off)) put(s, off, make, clear); };
    const roofed = (s: number) => s > WILDS.tunnel[0] - 4 && s < WILDS.tunnel[1] + 4;
    for (const side of [-1, 1]) {
      const pit = (s: number) => side === t.pitSide && s > PIT.start - 34 && s < PIT.end + 24;
      for (let s = 0; s < L - 4; s += 5.5) {
        const r = rnd(), at = s + rnd() * 4;
        if (!pit(s) && !roofed(at)) grow(at, side * (15.7 + rnd() * 3), r < 0.36 ? fern : r < 0.55 ? flower : r < 0.7 ? (g) => this.banana(g, rnd) : bush, 14);
      }
      for (let s = 0; s < L - 4; s += 8) {
        const r = rnd(), at = s + rnd() * 6;
        if (!pit(s) && !roofed(at)) grow(at, side * (20.5 + rnd() * 5), r < 0.55 ? tall : r < 0.76 ? acai : r < 0.9 ? palm : bush, 19);
        grow(at, side * (32 + rnd() * 5), mass, 28);
        grow(at + 4, side * (43 + rnd() * 9), rnd() < 0.72 ? tall : mass, 36);
        if (rnd() < 0.6) grow(at, side * (60 + rnd() * 16), tall, 46);
        // Fundo de mata atrás dos trechos abertos
        if (this.wild(s) < 0.5) grow(at, side * (62 + rnd() * 20), rnd() < 0.7 ? mass : tall, 48);
      }
      for (let s = 330 + side * 30; s < L - 40; s += 85) if (!roofed(s)) grow(s + rnd() * 30, side * (27 + rnd() * 3), giant, 25);
      // Aldeia e garimpo: poucas árvores, e a mata recomeça ao fundo
      for (let s = WILDS.village[0]; s < WILDS.village[1]; s += 26) put(s + rnd() * 10, side * (17.5 + rnd() * 3), rnd() < 0.5 ? (g) => leafyTree(g, 5 + rnd() * 2, 5, 0x3f8f45, 0x7a5a3c, 1) : palm, 15.5);
    }
  }

  /** Bichos: araras em voo, onça sobre um tronco, capivaras e jacaré perto da água. */
  private buildAnimals(): void {
    const rnd = rng(83), put = this.put.bind(this);
    const shape = macaws(), wings = swaying(this.clock, 9);
    for (const [s, off, up, r, pace] of [[330, -14, 15, 30, 0.42], [1010, 10, 17, 34, -0.4], [1400, -8, 16, 30, 0.44], [1880, 40, 20, 42, 0.34], [2090, 6, 15, 36, -0.4], [3200, 8, 16, 32, 0.42]]) {
      const mesh = new Mesh(shape, wings);
      mesh.renderOrder = 3;
      mesh.scale.set(1.5, 1.5, pace > 0 ? 1.5 : -1.5);
      this.scene.add(mesh);
      this.flocks.push({ mesh, at: this.point(s, off, up), r, pace, phase: s });
    }
    const jaguar = (g: Geo) => {
      g.far = false;
      beam(g, g.spot([-5, 0.4, -0.4]), g.spot([5, 1.1, 0.2]), 1.5, 0x6a5a40); g.blob(-2, 0.7, -0.1, 4, 0.7, 1.5, 0x5f9a3c, { n: 8 }).blob(3, 1.1, 0.1, 3, 0.7, 1.4, 0x6fa844, { n: 8 });
      const fur = 0xe0a040, y = 1.45, spot = 0x3a2614;
      g.blob(0, y, 0, 2.5, 0.95, 0.85, fur, { n: 10, rings: 6, foot: 0xf0dcb0 }).blob(1.35, y + 0.45, 0.12, 0.85, 0.75, 0.72, fur, { n: 9, rings: 5 }).blob(1.68, y + 0.48, 0.22, 0.42, 0.36, 0.42, 0xf4e2c0, { n: 7 });
      for (const q of [-0.26, 0.26]) g.cone(1.3, y + 1.08, 0.1 + q, 0.24, 0.22, 0.14, fur, { tw: 0.08, td: 0.06, n: 5 }).box(1.72, y + 0.82, 0.12 + q * 0.7, 0.07, 0.09, 0.07, 0x1a1410);
      for (const [x, z] of [[-0.8, 0.36], [0.8, 0.36], [-0.5, -0.3], [1, -0.3]]) g.cone(x, y - 0.5, z, 0.3, 0.8, 0.3, fur, { n: 6, tx: 0.05 });
      beam(g, g.spot([-1.1, y + 0.45, 0]), g.spot([-2.1, y - 0.5, 0.35]), 0.2, fur); beam(g, g.spot([-2.1, y - 0.5, 0.35]), g.spot([-2.6, y - 0.2, 0.4]), 0.18, spot);
      for (let i = 0; i < 16; i++) { const x = -1 + (i % 8) * 0.28, a = i < 8 ? 0.35 : 0.95; g.box(x, y + 0.42 + Math.sin(a) * 0.42 * Math.sqrt(1 - (x / 1.3) ** 2), Math.cos(a) * 0.43 * Math.sqrt(1 - (x / 1.3) ** 2) - 0.03, 0.15, 0.13, 0.08, spot); }
    };
    for (const [s, off] of [[470, -17.6], [1290, 17.6], [3090, -17.6]]) put(s, off, jaguar, 15);
    const capybaras = (g: Geo) => {
      g.far = false;
      for (let i = 0; i < 4; i++) {
        const k = i === 3 ? 0.55 : 0.9 + rnd() * 0.2, x = i * 1.9 - 3, z = (i % 2) * 1.2, c = mix(0x8a5c38, 0xa87448, rnd());
        g.blob(x, 0.32 * k, z, 1.7 * k, 0.95 * k, 0.85 * k, c, { n: 9, rings: 5 }).cone(x + 0.95 * k, 0.75 * k, z, 0.75 * k, 0.5 * k, 0.45 * k, c, { sq: 4, n: 8, tw: 0.62 * k, td: 0.38 * k });
        for (const q of [-1, 1]) { for (const X of [-0.5, 0.5]) g.cone(x + X * k, -0.1, z + q * 0.22 * k, 0.2 * k, 0.55 * k, 0.2 * k, mix(c, 0, 0.3), { n: 5 }); g.box(x + 0.7 * k, 1.2 * k, z + q * 0.16 * k, 0.12 * k, 0.12 * k, 0.08 * k, mix(c, 0, 0.35)); }
      }
    };
    for (const [s, off] of [[2010, 21], [1745, 18], [3270, -18]]) put(s, off, capybaras, 15);
    const caiman = (g: Geo) => {
      g.far = false;
      const c = 0x56603a;
      g.blob(0, 0, 0, 3, 0.6, 0.95, c, { n: 9, foot: 0xb8b080 }).box(2, 0.12, 0, 1.6, 0.32, 0.6, c, { tw: 1.3, td: 0.4 }).cone(-2.5, 0.1, 0, 2.6, 0.35, 0.45, c, { tw: 2, td: 0.12, n: 7 });
      for (const q of [-0.16, 0.16]) g.blob(1.45, 0.4, q, 0.2, 0.2, 0.18, 0xd8c040, { n: 6, rings: 3 });
      for (let i = 0; i < 7; i++) g.box(-2.8 + i * 0.6, 0.45, 0, 0.24, 0.24, 0.18, 0x3c4428, { tw: 0.04 });
    };
    for (const [s, off] of [[2036, 18], [2146, -18], [2142, 19]]) put(s, off, caiman, 15);
  }

  /** Vitórias-régias no lago, com a borda virada para cima. */
  private buildLilies(): void {
    const g = new Geo(this.tone), rnd = rng(29), n = 12;
    for (let i = 0; i < 90; i++) {
      const x = i < 60 ? -50 + rnd() * 230 : 190 + rnd() * 210, z = i < 60 ? -70 + rnd() * 160 : 2 + rnd() * 40, r = 1.2 + rnd() * 1.5, c = mix(0x5fa83c, 0x86c050, rnd());
      if (jungleWater(x, z) < 6) continue;
      const p = (k: number, m: number, y: number): P => { const a = (k / n) * 6.2832; return [x + Math.cos(a) * r * m, y, z + Math.sin(a) * r * m]; }, low: P = [x, -9, z];
      for (let k = 0; k < n; k++) { g.tri([x, 0.1, z], p(k, 1, 0.1), p(k + 1, 1, 0.1), k % 2 ? c : mix(c, 0xffffff, 0.08), low); g.quad(p(k, 1, 0.1), p(k + 1, 1, 0.1), p(k + 1, 1.08, 0.38), p(k, 1.08, 0.38), 0xa8604a, [x, 0.2, z]); }
      if (rnd() < 0.3) g.place(x + r * 1.3, 0, z).cone(0, 0, 0, 0.3, 0.55, 0.3, 0xffe4ee, { tw: 0.9, td: 0.9, n: 8, top: 0xf6b8d0 });
    }
    this.add(g, this.thin, 5);
  }
}

/** Três araras em formação, com o bico para +z e as asas batendo. */
function macaws(): BufferGeometry {
  const g = new Geo(), birds: P[] = [[0, 0, 0], [2.6, 0.7, -2.2], [-2.2, -0.5, -2.8]], below = (y: number): P => [0, y - 60, 0];
  birds.forEach(([x, y, z], i) => {
    const body = i === 1 ? 0x2468c8 : 0xe03426, mid = i === 1 ? 0xf2c230 : 0xf6c62c, tip = i === 1 ? 0x1c4a9a : 0x2468c8;
    g.place(x, y, z, 0, 1).blob(0, -0.15, 0, 0.36, 0.36, 1.1, i === 1 ? 0xf2c230 : body, { n: 7, top: body }).blob(0, 0, 0.55, 0.32, 0.32, 0.4, body, { n: 7 }).cone(0, -0.02, 0.72, 0.16, 0.18, 0.24, 0xf4ecd8, { tz: 0.08, tw: 0.08, n: 5 });
    g.box(0, 0, -1.1, 0.16, 0.06, 1.5, body, { tw: 0.06 });
    for (const q of [-1, 1]) {
      const w = (X: number, Z: number): P => [x - q * X, y + 0.08, z + Z];
      for (const [a, b, c, k] of [[w(0.1, 0.35), w(0.85, 0.45), w(0.1, -0.4), body], [w(0.85, 0.45), w(0.8, -0.4), w(0.1, -0.4), mid], [w(0.85, 0.45), w(1.7, -0.25), w(0.8, -0.4), tip]] as [P, P, P, number][]) g.tri(a, b, c, k, below(y));
    }
  });
  const geo = g.build(), p = geo.getAttribute('position'), out = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    let near = 0, best = Infinity;
    birds.forEach((b, k) => { const d = Math.hypot(p.getX(i) - b[0], p.getZ(i) - b[2]); if (d < best) { best = d; near = k; } });
    const span = Math.abs(p.getX(i) - birds[near][0]);
    out[i * 4 + 1] = 0.75 * (span / 1.7) ** 1.3; out[i * 4 + 3] = near * 1.9;
  }
  geo.setAttribute('aSway', new BufferAttribute(out, 4));
  return geo;
}

const flat: [P, P, P, P] = [[0, 1, 0], [0, 1, 0], [0, 1, 0], [0, 1, 0]], clean = new Color(HORIZON), smoky = new Color(SMOKE);

