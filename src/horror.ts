// Cenário: noite de lua vermelha em campo aberto. Fazenda, milharais, a vila dos mortos, a planície dos lobisomens e o castelo do vampiro.
import { BufferAttribute, type BufferGeometry, CanvasTexture, DoubleSide, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Scene } from 'three';
import { canvas, onSky, stars } from './city.ts';
import { Geo, gridNormals, mix } from './geo.ts';
import { type Kind, type Monster, Monsters } from './monsters.ts';
import { IRON, Night } from './night.ts';
import { beam } from './rides.ts';
import { CASTLE, DREAD, newSample, PIT, Track } from './track.ts';
import { rng, type P } from './world.ts';

const HAZE = 0x2b4442, FOG_END = 345, CROWD = 150, CORN_END = 115, CROP_END = 230, DETAIL_END = 225;
const MOONLIGHT: P = [0.56, 0.6, 0.6];
/** Os monstros recebem mais luz que o chão, para aparecerem de longe. */
const SPOTLIGHT: P = [0.98, 1, 0.94];
const LANTERN: P = [1.15, 0.72, 0.32], PUMPKIN: P = [1, 0.45, 0.1], GHOUL: P = [0.12, 0.85, 0.42], EMBER: P = [1.2, 0.25, 0.12];
const ORANGE = 0xff8a1f, WOOD = 0x8a705a, OLD = 0x6c5a4c, STONE = 0x8d8996, BARN = 0xa8443a, HAY = 0xd8b45c, BONE = 0xe6dfca, WINDOW = 0xffd27a, RED = 0xff4a2c;
const GOLD = [0xc4a552, 0xb39346, 0xd0b466, 0xa58a44], HUSK = 0x3e3a1e;
/** Direção da lua: ao norte, à frente na reta da largada e na estrada do castelo. */
const MOON = { az: -Math.PI / 2 + 0.05, el: 0.235 };

/** Milharais: começo, fim e lados. */
const FIELDS: [number, number, number[]][] = [
  [330, DREAD.corn[0], [-1]], [...DREAD.corn, [-1, 1]], [960, 1130, [-1]], [...DREAD.maize, [-1, 1]], [3080, 3250, [-1]],
];
/** Lampiões da fazenda, na largada. */
const POSTS = Array.from({ length: 11 }, (_, i) => -50 + i * 36);

export class Horror extends Night {
  protected override readonly asphalt: [number, number] = [0x5e6064, 0x686a6e];
  protected override readonly block = 130;
  protected override readonly mist = 0.55;
  override readonly hiss = 0.014;
  private readonly clock = { value: 0 };
  private readonly corn: { mesh: InstancedMesh; at: P; r: number }[] = [];
  /** O topo dos milharais, e o pé de milho visto de perto e de longe. */
  private readonly crops: { mesh: Mesh; at: P; r: number }[] = [];
  private readonly plant = this.clump(false);
  private readonly sprout = this.clump(true);
  private readonly monsters: Monsters;
  private readonly fans: { mesh: Mesh; at: P; face: number }[] = [];
  private readonly rnd = rng(77);
  private voice = 0;

  constructor(scene: Scene, track: Track) {
    super(scene, track, HAZE, MOONLIGHT, 55, FOG_END);
    this.placeLamps();
    this.buildSky();
    this.buildFields();
    this.buildRoad();
    this.buildCorn();
    this.buildCastle();
    this.buildFarm();
    this.buildVillage();
    this.buildPlains();
    this.buildRoadside();
    this.cornerSigns();
    this.pitBoxes([BARN, 0x5c7a72]);
    this.flush();
    this.buildStart();
    this.buildGlow(this.lamps.filter((l) => l.color !== GHOUL && l.color !== EMBER));
    this.monsters = new Monsters(scene, this.cast(), SPOTLIGHT, (speed) => this.living(speed));
    const [corn, village, wolves, castle] = [DREAD.corn[0], DREAD.village[0], DREAD.wolves[0], DREAD.castle[0]];
    this.gantry(corn - 30, -13.6, 13.6, 8, 'MILHARAL MALDITO', '#3a2a10', '#ffd27a', 13);
    this.gantry(village - 20, -13.6, 13.6, 8, 'VILA DOS MORTOS', '#16281c', '#b8f59a', 13);
    this.gantry(wolves - 20, -13.6, 13.6, 8, 'PLANÍCIE DOS LOBISOMENS', '#2a2018', '#ffc21a', 13);
    this.gantry(castle, -13.6, 13.6, 8, 'ESTRADA DO CASTELO', '#3a0c16', '#ffffff', 13);
  }

  /** Material das peças repetidas, que balançam e pegam os faróis. */
  private living(speed: number): MeshBasicMaterial {
    const m = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
    this.headlit(m, { clock: this.clock, speed });
    return m;
  }

  protected sides(idx: number, band: number): [number, number] {
    const c = mix(0x74764c, 0x8a7a50, ((idx * 7) % 10) / 10);
    return [c, band ? c : mix(c, 0x000000, 0.08)];
  }

  override update(dist: number, time: number, x: number): void {
    this.hideFar(FOG_END);
    // Cercas, túmulos e postes somem antes do chão: na névoa já quase não aparecem
    for (const { mesh } of this.spans) {
      const b = mesh.geometry.boundingSphere!;
      if (mesh.renderOrder === 2 && b.center.distanceTo(this.sky.position) > DETAIL_END + b.radius) mesh.visible = false;
    }
    this.aim(dist, x);
    this.clock.value = time;
    const eye = this.sky.position, s = this.track.wrap(dist);
    for (const { mesh, at, r } of this.corn) {
      const d = Math.hypot(at[0] - eye.x, at[2] - eye.z) - r;
      mesh.visible = d < CORN_END;
      mesh.geometry = d < 25 ? this.plant : this.sprout;
    }
    for (const { mesh, at, r } of this.crops) mesh.visible = Math.hypot(at[0] - eye.x, at[2] - eye.z) < CROP_END + r;
    for (const { mesh, at, face } of this.fans) {
      mesh.visible = Math.hypot(at[0] - eye.x, at[2] - eye.z) < DETAIL_END;
      mesh.rotation.set(0, face, time * 0.9, 'YXZ');
    }
    this.monsters.update(time, eye, CROWD);
    if (time > this.voice) {
      this.voice = time + 5 + this.rnd() * 5;
      const wild = s > DREAD.wolves[0] - 120 && s < DREAD.castle[1];
      if (wild || this.rnd() < 0.35) this.howl = true; else this.groan = true;
    }
  }

  /** Chão ao lado da pista, como em `put`. */
  private ground(s: number, off: number): P {
    const [x, y, z] = this.point(this.track.wrap(s), off), h = this.terrain.at(x, z);
    return [x, Math.abs(off) < 22 ? Math.max(h, y) : h, z];
  }

  private placeLamps(): void {
    const add = (s: number, off: number, up: number, color: P, radius: number) => this.lamps.push({ p: this.point(this.track.wrap(s), off, up), color, radius });
    for (const s of POSTS) { add(s, -13.6, 4.3, LANTERN, 14); add(s + 18, s + 18 > PIT.start - 20 && s + 18 < PIT.end + 10 ? 15 : 13.6, 4.3, LANTERN, 14); }
    for (const [s, off] of this.pumpkins()) add(s, off, 0.9, PUMPKIN, 6);
    // Luz verde entre os túmulos e vermelha na estrada do castelo
    for (const s of [1225, 1290, 1370, 1440, 1520, 1600]) for (const q of [-1, 1]) add(s + q * 14, q * 27, 1, GHOUL, 15);
    for (let s = DREAD.castle[0] + 30; s < DREAD.castle[1]; s += 48) for (const q of [-1, 1]) add(s, q * 14, 3.4, EMBER, 11);
  }
  private pumpkins(): [number, number][] {
    const out: [number, number][] = [];
    for (let s = 372, i = 0; s < this.track.length - 60; s += 88, i++) out.push([s, (i % 2 ? 1 : -1) * 13.7]);
    return out;
  }

  private buildSky(): void {
    const g = this.skyDome([[-0.2, HAZE], [0.03, HAZE], [0.14, 0x213a40], [0.34, 0x14262f], [0.75, 0x0c1722], [1.57, 0x070d16]]), rnd = rng(9), inside: P = [0, 0, 0];
    // Colinas baixas no horizonte, com árvores secas aqui e ali
    for (const [r, tall, c] of [[598, 0.045, 0x24393a], [592, 0.026, 0x1c2f30]]) {
      const N = 120, top = (i: number) => { const a = ((i % N) / N) * 6.2832; return tall * (0.7 + 0.2 * Math.sin(a * 5 + r) + 0.16 * Math.sin(a * 13 + 1)); };
      for (let i = 0; i < N; i++) {
        const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832;
        g.fade(onSky(a, -0.05, r), onSky(b, -0.05, r), onSky(b, top(i + 1), r), onSky(a, top(i), r), [HAZE, HAZE, c, c], inside);
      }
    }
    this.addSky(g);
    stars(this.sky, rnd, 900, 1.7, 0.35, (az, el) => el < 0.34 || Math.hypot(az - MOON.az - 6.283, el - MOON.el) < 0.4, 606);

    const [c, x] = canvas(512, 512), halo = x.createRadialGradient(256, 256, 90, 256, 256, 256);
    halo.addColorStop(0, 'rgba(255,120,60,.6)'); halo.addColorStop(0.3, 'rgba(210,70,40,.24)'); halo.addColorStop(1, 'rgba(120,40,40,0)');
    x.fillStyle = halo; x.fillRect(0, 0, 512, 512);
    x.beginPath(); x.arc(256, 256, 118, 0, 7);
    const face = x.createLinearGradient(0, 138, 0, 374);
    face.addColorStop(0, '#ffc98a'); face.addColorStop(0.5, '#ff9458'); face.addColorStop(1, '#e2502f');
    x.fillStyle = face; x.fill(); x.save(); x.clip();
    for (const [a, b, r] of [[215, 205, 38], [262, 192, 27], [300, 222, 30], [192, 262, 30], [222, 296, 24], [318, 268, 17], [282, 322, 13], [246, 342, 8], [170, 318, 11], [338, 300, 8]]) {
      x.beginPath(); x.ellipse(a, b, r, r * 0.86, a, 0, 7); x.fillStyle = 'rgba(150,50,36,.34)'; x.fill();
    }
    x.restore();
    const moon = new Mesh(new PlaneGeometry(330, 330), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, fog: false, depthWrite: false }));
    moon.position.set(...onSky(MOON.az, MOON.el, 588));
    moon.lookAt(0, 0, 0);
    moon.renderOrder = 12;
    this.sky.add(moon);
    // Nuvens finas, também na frente da lua
    const clouds = new Geo();
    for (let i = 0; i < 16; i++) {
      const front = i < 4, az = front ? MOON.az + [-0.16, 0.13, -0.05, 0.2][i] : rnd() * 6.283, e = front ? MOON.el + [-0.035, 0.012, 0.055, -0.07][i] : 0.12 + rnd() * 0.3, w = 0.12 + rnd() * 0.12;
      this.puff(clouds, az, e, w, 0.008 + rnd() * 0.006, 574, 0x1b2c33, front ? 0x5a3a38 : 0x2c4248);
      this.puff(clouds, az + w * 0.4, e + 0.009, w * 0.55, 0.008, 575, 0x1b2c33, front ? 0x70443c : 0x304850);
    }
    const veil = this.add(clouds, new MeshBasicMaterial({ vertexColors: true, fog: false, side: DoubleSide, transparent: true, opacity: 0.86, depthWrite: false, forceSinglePass: true }), 13, this.sky);
    if (veil) veil.frustumCulled = false;
  }

  /** Planície em retalhos: palha, terra arada e capim. */
  private buildFields(): void {
    const rnd = rng(11), plots = [0x8c8450, 0x6f7a48, 0x6a5a42, 0x9a8a50, 0x647044];
    this.buildHills((a, b, c) => {
      const x = (a[0] + b[0] + c[0]) / 3, z = (a[2] + b[2] + c[2]) / 3, k = Math.abs(Math.floor(x / 112) * 7 + Math.floor(z / 98) * 13) % 5;
      const hill = Math.hypot(x - CASTLE.x, z - CASTLE.z) < CASTLE.r ? 0.75 : 0;
      return mix(mix(plots[k], 0x4c5648, hill), 0x3a3a2a, rnd() * 0.22);
    }, 25);
  }

  /** Milho: pés soltos na beira, que balançam com o vento, e atrás deles o topo da plantação em fileiras. */
  private buildCorn(): void {
    const rnd = rng(31), m = new Matrix4(), L = 80;
    let g = new Geo(this.tone);
    const rows = [16.9, 17.1, ...Array.from({ length: 16 }, (_, i) => 18.2 + i * 1.5), 46, 52, 60, 70];
    for (const [from, to, sides] of FIELDS) for (const side of sides) for (let a = from, part = 0; a < to - 1; a += L, part++) {
      const b = Math.min(to, a + L), n = Math.max(1, Math.round((b - a) / 3.6)), pts: P[][] = [], ok: boolean[][] = [];
      for (let i = 0; i <= n; i++) {
        const s = a + ((b - a) * i) / n;
        pts.push(rows.map((off, j) => { const [x, y, z] = this.ground(s, side * off); return [x, y + (j === 0 ? -0.5 : (j % 2 ? 1.95 : 1.3) + 0.4 * wave(s, j)), z]; }));
        ok.push(rows.map((off) => { const [x, , z] = this.point(this.track.wrap(s), side * off); return this.nearest(x, z) > Math.min(off - 1, 40); }));
      }
      const nor = gridNormals(pts), hue = (i: number, j: number) => j === 0 ? 0x1c1a0e : j % 2 || j > 17 ? mix(GOLD[(i * 3 + j) % 4], HUSK, 0.18 + 0.3 * wave(i * 5, j)) : HUSK;
      for (let i = 0; i < n; i++) for (let j = 0; j + 1 < rows.length; j++) {
        if (!(ok[i][j] && ok[i][j + 1] && ok[i + 1][j] && ok[i + 1][j + 1])) continue;
        const p = pts[i][j];
        g.softQuad([p, pts[i][j + 1], pts[i + 1][j + 1], pts[i + 1][j]], [nor[i][j], nor[i][j + 1], nor[i + 1][j + 1], nor[i + 1][j]],
          [hue(i, j), hue(i, j + 1), hue(i + 1, j + 1), hue(i + 1, j)], [p[0], -900, p[2]]);
      }
      // Cabeceiras do milharal
      for (const [i, out] of [[0, 1], [n, n - 1]]) if ((i === 0 && a === from) || (i === n && b === to)) for (let j = 1; j + 1 < rows.length; j++) {
        if (!ok[i][j] || !ok[i][j + 1]) continue;
        const p = pts[i][j], q = pts[i][j + 1];
        g.quad(p, q, [q[0], q[1] - 3, q[2]], [p[0], p[1] - 3, p[2]], j % 2 ? 0x5a5028 : HUSK, pts[out][j]);
      }
      // O topo vai de dois em dois trechos: menos malhas para desenhar
      if (part % 2 || b === to) {
        const mesh = this.add(g, this.thin, 3), ball = mesh?.geometry.boundingSphere;
        if (mesh && ball) this.crops.push({ mesh, at: [ball.center.x, ball.center.y, ball.center.z], r: ball.radius });
        g = new Geo(this.tone);
      }

      const spots: Matrix4[] = [], mid = this.ground((a + b) / 2, side * 17);
      for (const off of [15.5, 16.6]) for (let s = a + rnd(); s < b; s += 1.3) {
        const o = side * (off + (rnd() - 0.5) * 0.5), p = this.ground(s, o);
        if (this.nearest(p[0], p[2]) < 14.6) continue;
        const k = 0.88 + rnd() * 0.3, t = rnd() * 6.283, c = Math.cos(t) * k, d = Math.sin(t) * k;
        spots.push(m.set(c, 0, d, p[0], 0, k, 0, p[1] - 0.1, -d, 0, c, p[2], 0, 0, 0, 1).clone());
      }
      // Material próprio: dividido com outras malhas, o vídeo o prepararia de novo a cada quadro
      const mesh = new InstancedMesh(this.plant, this.stalks ??= this.living(1.5), spots.length);
      spots.forEach((q, i) => mesh.setMatrixAt(i, q));
      mesh.renderOrder = 2;
      this.scene.add(mesh);
      this.corn.push({ mesh, at: mid, r: L / 2 });
    }
  }
  private stalks?: MeshBasicMaterial;

  /** Três pés de milho seco: caule, folhas caídas, espiga e pendão. `simple`: para longe, com poucos triângulos. */
  private clump(simple: boolean): BufferGeometry {
    const g = new Geo(() => MOONLIGHT).place(0, 0, 0), rnd = rng(5);
    for (const [x, z] of [[-0.3, 0.1], [0.32, 0.22], [0.02, -0.34]]) {
      const h = 2.3 + rnd() * 0.45, c = GOLD[Math.floor(rnd() * 4)], a0 = rnd() * 6;
      if (simple) {
        const a = a0, cx = Math.cos(a), sz = Math.sin(a), at = (r: number, y: number): P => [x + cx * r, y, z + sz * r];
        g.leaf(at(-0.05, 0), at(0.05, 0), at(0, h + 0.25), mix(c, HUSK, 0.25));
        for (const [y, r] of [[0.75, 0.62], [1.25, -0.6], [1.7, 0.5]]) { g.leaf(at(0, y), at(r * 0.55, y + 0.36), at(r * 0.5, y + 0.2), c); g.leaf(at(r * 0.55, y + 0.36), at(r * 0.5, y + 0.2), at(r, y - 0.05), mix(c, 0xffffff, 0.1)); }
        continue;
      }
      g.cone(x, 0, z, 0.09, h, 0.09, mix(c, 0x6a7a3a, 0.35), { tw: 0.05, td: 0.05, n: 3, foot: HUSK });
      for (let i = 0; i < 4; i++) {
        const a = a0 + i * 2.4, y = h * (0.28 + i * 0.16), l = 0.62 - i * 0.05, cx = Math.cos(a), sz = Math.sin(a), at = (r: number, up: number, w: number): P => [x + cx * r * l - sz * w, y + up, z + sz * r * l + cx * w];
        g.frond([[at(0, 0, 0.02), at(0, 0, -0.02)], [at(0.55, 0.32, 0.07), at(0.55, 0.32, -0.07)], [at(1.1, 0.02, 0), at(1.1, 0.02, 0)]], mix(c, i < 2 ? HUSK : 0x8a9a4a, 0.3), mix(c, 0xffffff, 0.12));
      }
      g.cone(x + 0.06, h * 0.5, z, 0.11, 0.3, 0.11, 0xe2b83e, { tw: 0.03, td: 0.03, tx: 0.07, n: 4 });
      for (let i = 0; i < 3; i++) { const a = a0 + i * 2.1; g.leaf([x - 0.025, h - 0.04, z], [x + 0.025, h - 0.04, z], [x + Math.cos(a) * 0.17, h + 0.34, z + Math.sin(a) * 0.17], 0xe0c888); }
    }
    const geo = g.build(), p = geo.getAttribute('position'), out = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { const k = (Math.max(0, p.getY(i)) / 2.6) ** 2; out.set([0.13 * k, 0, 0.08 * k, 0], i * 4); }
    geo.setAttribute('aSway', new BufferAttribute(out, 4));
    return geo;
  }

  /** Castelo no alto do morro: muralha, torres de telhado em ponta e janelas vermelhas. */
  private buildCastle(): void {
    const g = new Geo(this.tone), { x, z } = CASTLE, y = this.terrain.at(x, z) - 2, rnd = rng(21), ROOF = 0x4a3a52;
    g.place(x, y, z, 0.35, 1);
    const window = (px: number, py: number, pz: number, w = 1.3) => g.box(px, py, pz, w, 2.6, 0.5, RED, { lit: false }).box(px, py + 2.6, pz, w, 1, 0.5, RED, { tw: 0.1, lit: false });
    const tower = (tx: number, tz: number, w: number, h: number, roof: number) => {
      g.cone(tx, -8, tz, w * 1.12, h + 8, w * 1.12, STONE, { tw: w, td: w, n: 12, foot: 0x5a5866 }).cone(tx, h, tz, w * 1.02, 1.6, w * 1.02, 0x777384, { tw: w * 1.3, td: w * 1.3, n: 12 }).cone(tx, h + 1.6, tz, w * 1.36, roof, w * 1.36, ROOF, { tw: 0, td: 0, n: 12, foot: 0x33283c });
      g.box(tx, h + roof + 1, tz, 0.25, 4, 0.25, 0x2a2430);
      for (let k = 0; k < 2; k++) for (const [a, b] of [[0, 1], [0, -1]]) window(tx + a, h - 5 - k * 9, tz + b * w * 0.5, 1.2);
      for (const q of [-1, 1]) g.box(tx + q * w * 0.5, h - 6, tz, 0.5, 3, 1.2, RED, { lit: false });
    };
    const wall = (ax: number, az: number, w: number, d: number, h: number) => {
      g.box(ax, -8, az, w, h + 8, d, 0x7f7b8a);
      const n = Math.max(2, Math.round(Math.max(w, d) / 3.4));
      for (let i = 0; i < n; i++) { const u = (i + 0.5) / n - 0.5; for (const q of [-1, 1]) g.box(ax + (w > d ? u * w : (q * w) / 2), h, az + (w > d ? (q * d) / 2 : u * d), 1.7, 1.6, 1.7, 0x8d8996); }
    };
    wall(0, 21, 44, 2.6, 11); wall(0, -21, 44, 2.6, 11); wall(22, 0, 2.6, 42, 11); wall(-22, 0, 2.6, 42, 11);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) tower(a * 22, b * 21, 8, 17, 12);
    // Portão
    g.box(0, -1, 22.4, 7, 8, 0.8, 0x241a1c).box(0, 7, 22.4, 7, 2.4, 0.8, 0x241a1c, { tw: 2 });
    for (const q of [-7, 7]) g.blob(q, 4, 23, 1.3, 1.6, 1.3, ORANGE, { lit: false });
    // Palácio e a torre mais alta
    wall(0, -2, 24, 18, 21);
    g.box(0, 21, -2, 23, 10, 17, ROOF, { tw: 14, td: 0.6 });
    for (const q of [-1, 1]) for (let k = 0; k < 5; k++) for (let f = 0; f < 2; f++) if (rnd() < 0.8) window(-8.6 + k * 4.3, 8 + f * 6.4, -2 + q * 9.1);
    tower(-13, -6, 8.5, 33, 17); tower(12.5, 3, 7, 26, 14); tower(3, -13, 6, 40, 16);
    // A névoa pesa menos nele, para o castelo aparecer de longe
    const m = new MeshBasicMaterial({ vertexColors: true });
    this.headlit(m);
    const base = m.onBeforeCompile;
    m.customProgramCacheKey = () => 'castelo';
    m.onBeforeCompile = (shader, r) => { base.call(m, shader, r); shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvFogDepth *= .55;'); };
    this.add(g, m, 3);
  }

  private deadTree = (g: Geo): void => {
    const rnd = this.rnd, h = 7 + rnd() * 4, c = mix(0x7a6a60, 0x5a4c46, rnd()), lean = (rnd() - 0.5) * 2;
    g.cone(0, -1, 0, 1.5, 2, 1.4, c, { tw: 0.95, td: 0.9, n: 6 }).cone(0, 1, 0, 0.95, h * 0.5 - 1, 0.9, c, { tw: 0.7, td: 0.7, tx: lean, n: 6 }).cone(lean, h * 0.5, 0, 0.7, h * 0.5, 0.7, c, { tw: 0.12, td: 0.12, tx: -lean * 1.4, tz: 1, n: 6 });
    for (let k = 0; k < 6; k++) {
      const a = k * 2.2 + rnd(), y = h * (0.36 + k * 0.08), r = 1.7 + rnd() * 1.5, dx = Math.cos(a) * r, dz = Math.sin(a) * r;
      beam(g, g.spot([lean * 0.8, y, 0]), g.spot([lean * 0.8 + dx, y + 1.3, dz]), 0.32, c);
      for (const t of [-0.5, 0.6]) beam(g, g.spot([lean * 0.8 + dx, y + 1.3, dz]), g.spot([lean * 0.8 + dx * 1.5 - dz * t, y + 2.6 + t, dz * 1.5 + dx * t]), 0.14, c);
    }
  };

  private scarecrow = (g: Geo): void => {
    const lean = (this.rnd() - 0.5) * 0.5, shirt = [0xb0503c, 0x5a78a0, 0x8a8a4a][Math.floor(this.rnd() * 3)];
    g.box(0, -0.4, 0, 0.16, 2.6, 0.16, WOOD, { tx: lean * 0.4 }).box(0, 2, 0, 2.7, 0.13, 0.13, WOOD);
    g.cone(0, 1.05, 0, 0.8, 1.1, 0.42, shirt, { tw: 0.6, td: 0.36, n: 8, foot: mix(shirt, HUSK, 0.5) }).cone(0, 0.65, 0, 0.9, 0.5, 0.5, 0x4a4a5c, { tw: 0.6, td: 0.4, n: 7 });
    for (const q of [-1, 1]) {
      g.box(q * 0.75, 1.86, 0, 0.95, 0.32, 0.3, shirt).box(q * 1.3, 1.82, 0, 0.3, 0.3, 0.2, HAY);
      for (let k = 0; k < 3; k++) g.leaf([q * 1.3, 1.95 - k * 0.07, 0.05], [q * 1.3, 1.85 - k * 0.07, 0.05], [q * 1.65, 1.6 + k * 0.14, 0.1], HAY);
      g.box(q * 0.12, 2.5, 0.26, 0.13, 0.13, 0.08, 0xffb43a, { tw: 0.03, lit: false });
    }
    g.blob(0, 2.18, 0, 0.6, 0.62, 0.56, 0xd2b27a, { n: 9, rings: 5 }).box(0, 2.32, 0.27, 0.32, 0.06, 0.06, 0xffb43a, { lit: false });
    g.cone(0, 2.62, 0, 1.15, 0.07, 1.15, 0x4a3a2c, { n: 10 }).cone(0, 2.68, 0, 0.62, 0.62, 0.62, 0x4a3a2c, { tw: 0.08, td: 0.08, tx: 0.22, n: 8 });
  };

  private pumpkin(g: Geo, k = 1, lit = true): void {
    g.blob(0, -0.12 * k, 0, 1.35 * k, 1.15 * k, 1.25 * k, ORANGE, { n: lit ? 11 : 7, rings: lit ? 6 : 4 }).cone(0, 0.92 * k, 0, 0.2 * k, 0.3 * k, 0.2 * k, 0x4a6a3a, { tw: 0.1, td: 0.1, tx: 0.07, n: 5 });
    if (!lit) return;
    for (const q of [-0.29, 0.29]) g.box(q * k, 0.5 * k, 0.58 * k, 0.27 * k, 0.25 * k, 0.1, 0xffe98a, { tw: 0.05, lit: false });
    g.box(0, 0.17 * k, 0.58 * k, 0.74 * k, 0.17 * k, 0.1, 0xffe98a, { lit: false });
  }

  /** Casa de madeira. `boarded`: abandonada, com tábuas nas janelas. */
  private house = (g: Geo, w: number, color: number, boarded: boolean): void => {
    const h = 4.4, sag = boarded ? 0.5 : 0;
    g.box(0, -2, 0, w, h + 2, 7, color, { tx: sag }).box(sag, h, 0, w + 1.3, 3.6, 8.4, 0x4c4248, { tw: w + 0.7, td: 0.5, tx: sag * 0.4 });
    g.box(sag + w * 0.28, h + 1, -1.4, 1.1, 4, 1.1, 0x7a5a50).box(0, 0, 3.52, 1.4, 2.5, 0.16, boarded ? 0x15110f : 0x5a3c2c);
    for (const q of [-1, 1]) {
      g.box(q * w * 0.32, 1.2, 3.52, 1.6, 1.5, 0.18, boarded ? 0x15181a : WINDOW, { lit: boarded });
      if (boarded) for (const y of [1.35, 2]) g.box(q * w * 0.32, y, 3.66, 2.1, 0.26, 0.1, WOOD, { tx: q * 0.1 });
      else g.box(q * w * 0.32, 1.2, 3.62, 0.1, 1.5, 0.1, 0x4a3a30).box(q * w * 0.32, 1.9, 3.62, 1.6, 0.1, 0.1, 0x4a3a30);
    }
    g.box(0, 2.9, 4.4, w, 0.2, 2.2, 0x4c4248);
    for (const x of [-0.46, 0.46]) g.box(x * w, -1, 5.3, 0.2, 4, 0.2, WOOD);
  };

  /** Fazenda na largada: celeiro, silos, casa, catavento, trator e abóboras. */
  private buildFarm(): void {
    const put = this.put.bind(this), rnd = rng(37);
    const barn = (g: Geo) => {
      g.far = false;
      g.box(0, -2, 0, 14, 8, 20, BARN).box(0, 6, 0, 15, 3.2, 21, 0x5a4a50, { tw: 9.5, td: 21 }).box(0, 9.2, 0, 9.5, 2, 21, 0x5a4a50, { tw: 0.4, td: 21 });
      g.box(0, 6, 0.1, 13.8, 3, 20.1, BARN, { tw: 9 }).box(0, 0, 10, 5, 4.8, 0.3, 0x3a1c1a).box(0, 6.3, 10.1, 2.2, 1.9, 0.3, WINDOW, { lit: false });
      for (const q of [-1, 1]) { beam(g, g.spot([-2.5 * q, 0.1, 10.25]), g.spot([2.5 * q, 4.7, 10.25]), 0.32, BONE); g.box(q * 2.6, 0, 10.2, 0.32, 4.9, 0.3, BONE).box(q * 6.9, -1, 10.1, 0.4, 7, 0.3, BONE); }
      g.box(0, 4.8, 10.2, 5.6, 0.32, 0.3, BONE);
    };
    const silo = (g: Geo) => { g.far = false; g.cone(0, -2, 0, 5.4, 15, 5.4, 0x9aa4a6, { n: 14 }).blob(0, 10.6, 0, 5.5, 4.6, 5.5, 0x7c878c, { n: 14, rings: 6 }); for (let y = 1; y < 13; y += 2.4) g.cone(0, y, 0, 5.6, 0.25, 5.6, 0x7c878c, { n: 14 }); };
    put(96, -44, barn, 28); put(68, -38, silo, 28); put(60, -47, silo, 28);
    put(160, -36, (g) => { g.far = false; this.house(g, 11, 0xc8c0ae, false); }, 26);
    put(215, -40, barn, 28);
    const bale = (g: Geo) => { const w = 1.9; g.wheel(0, w / 2 - 0.1, 0, w / 2, 1.5, HAY, 0xb8944a, 0, 12); };
    for (const [s, off] of [[20, -22], [28, -24], [128, -23], [186, -21], [250, -22], [258, -25], [3300, -22], [3290, 22], [3320, 24]]) put(s, off, bale, 15);
    // Trator parado
    put(134, -30, (g) => {
      g.far = false;
      g.box(0, 0.8, 0.9, 1.1, 1, 2.6, 0xc23a2c).box(0, 1, -1.1, 1.7, 0.7, 1.8, 0xc23a2c).box(0, 1.7, -1.3, 0.8, 0.8, 0.3, 0x2a2628).cone(0.3, 1.8, 1.5, 0.14, 1.2, 0.14, 0x2a2628, { n: 6 });
      for (const q of [-1, 1]) g.wheel(q * 1.15, 0.85, -1.2, 0.95, 0.5, 0x24222a, 0xe0b23c).wheel(q * 0.75, 0.45, 1.7, 0.5, 0.35, 0x24222a, 0xe0b23c);
    }, 18);
    // Abóboras na plantação e montes delas perto da largada
    for (let i = 0; i < 70; i++) { const s = i < 40 ? 3170 + rnd() * 130 : 270 + rnd() * 55, off = (i < 40 && i % 2 ? 1 : -1) * (15.6 + rnd() * 14); put(s, off, (g) => this.pumpkin(g, 0.5 + rnd() * 0.5, rnd() < 0.15), 15); }
    for (const s of [44, 118, 200]) put(s, -15.4, (g) => { this.pumpkin(g, 1.1); const o = g.origin; for (const [x, z] of [[1.2, -0.3], [-1.1, -0.4]]) { g.place(o[0] + x, o[1], o[2] + z); this.pumpkin(g, 0.6, false); } }, 14);
    // Cataventos: a torre fica no bloco; as pás giram à parte
    const vanes = new Geo(() => MOONLIGHT).place(0, 0, 0, 0, 1);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283, p = (r: number, d: number, zz: number): P => [Math.cos(a + d) * r, Math.sin(a + d) * r, zz];
      vanes.quad(p(0.5, -0.1, 0), p(2.5, -0.1, 0), p(2.5, 0.1, 0.25), p(0.5, 0.1, 0.25), i % 2 ? 0xb8c0c2 : 0x98a2a6, [0, 0, -9]);
    }
    vanes.blob(0, -0.25, 0.1, 0.5, 0.5, 0.5, IRON);
    const geo = vanes.build();
    for (const [s, off] of [[182, -30], [1835, -34], [2660, 32]]) {
      const at = this.ground(s, off);
      put(s, off, (g) => {
        g.far = false;
        for (const x of [-1, 1]) for (const z of [-1, 1]) beam(g, g.spot([x * 1.4, -0.5, z * 1.4]), g.spot([x * 0.25, 10, z * 0.25]), 0.2, 0x8a8f94);
        for (const y of [2.6, 5.2, 7.6]) { const k = 1.4 - y * 0.115; for (const q of [-1, 1]) { beam(g, g.spot([-k, y, q * k]), g.spot([k, y, q * k]), 0.12, 0x8a8f94); beam(g, g.spot([q * k, y, -k]), g.spot([q * k, y, k]), 0.12, 0x8a8f94); } }
        g.box(0, 9.8, -1.6, 0.12, 0.9, 1.8, 0xb04a3a);
      }, 18);
      const p = this.track.at(s, newSample()), side = Math.sign(off), face = Math.atan2(side * p.tz, -side * p.tx), m = new Mesh(geo, this.solid);
      m.position.set(at[0] + Math.sin(face) * 0.6, at[1] + 10, at[2] + Math.cos(face) * 0.6);
      m.renderOrder = 2;
      this.scene.add(m);
      this.fans.push({ mesh: m, at, face });
    }
  }

  /** Vila dos mortos: igreja, casas abandonadas, cemitério dos dois lados e carros largados. */
  private buildVillage(): void {
    const put = this.put.bind(this), rnd = rng(43), [from, to] = DREAD.village;
    const grave = (g: Geo) => {
      const c = mix(0xa6a8b0, 0x7c8a7c, rnd()), lean = (rnd() - 0.5) * 0.4, r = rnd();
      if (r < 0.3) g.box(0, -0.2, 0, 0.32, 2.2, 0.26, c, { tx: lean }).box(lean * 0.6, 1.15, 0, 1.25, 0.32, 0.26, c);
      else if (r < 0.85) g.box(0, -0.2, 0, 1.15, 1.35, 0.32, c, { tx: lean }).box(lean, 1.15, 0, 1.15, 0.24, 0.32, c, { tw: 0.96 }).box(lean, 1.39, 0, 0.96, 0.2, 0.32, c, { tw: 0.5 });
      else g.box(0, -0.2, 0, 1.2, 0.8, 1.2, c).cone(0, 0.6, 0, 0.7, 2.6, 0.7, c, { tw: 0.4, td: 0.4, n: 4 }).cone(0, 3.2, 0, 0.4, 0.5, 0.4, c, { tw: 0, td: 0, n: 4 });
      // Cova: algumas foram abertas por dentro
      if (rnd() < 0.35) g.cone(0, -0.05, 1.5, 1.3, 0.25, 2.2, 0x5a4836, { n: 9, top: 0x0e0b0a }).blob(1, -0.1, 1.6, 0.8, 0.6, 1.4, 0x5a4836, { lump: 0.1 });
      else g.blob(0, -0.2, 1.4, 1.2, 0.5, 2, 0x5a4a36, { rings: 4 });
    };
    for (let s = from + 25; s < to - 60; s += 5.2) for (const side of [-1, 1]) for (const [near, deep] of [[17, 3], [22, 4], [28, 6]]) if (rnd() < 0.62) put(s + rnd() * 3, side * (near + rnd() * deep), grave, 15.5);
    for (const s of [1225, 1290, 1370, 1440, 1520, 1600]) for (const q of [-1, 1]) this.put(s + q * 14, q * 27, (g) => { g.blob(0, 0.5, 0, 0.55, 0.8, 0.55, 0x7dffb0, { lit: false, n: 7, rings: 4 }).cone(0, -0.2, 0, 0.5, 0.75, 0.5, 0x4a4c50, { tw: 0.7, td: 0.7, n: 6 }); }, 15);
    // Igreja com a torre torta
    put(1262, 46, (g) => {
      g.far = false;
      const c = 0xb2b0a6;
      g.box(0, -2, -6, 11, 10, 18, c).box(0, 8, -6, 12.4, 6, 19, 0x4c4248, { tw: 0.5 }).box(0, -2, 5, 6, 16, 6, mix(c, 0xffffff, 0.08), { tx: 0.7 }).cone(0.7, 14, 5, 8.6, 11, 8.6, 0x4c4248, { tw: 0.2, td: 0.2, tx: 1.2, n: 4 });
      g.box(1.9, 24.6, 5, 0.22, 3, 0.22, 0x2a2628).box(1.9, 26, 5, 1.5, 0.22, 0.22, 0x2a2628);
      g.box(0, -0.2, 8.02, 2.4, 3.6, 0.2, 0x1a1414).box(0, 3.4, 8.02, 2.4, 1.1, 0.2, 0x1a1414, { tw: 0.4 }).cone(0.4, 6.8, 8.02, 2, 0.01, 0.1, 0x9affb8, { lit: false }).box(0.4, 6, 8.05, 1.6, 2.2, 0.2, 0x8affa8, { lit: false, tw: 0.8 }).box(0.6, 10.6, 8.1, 1.8, 2, 0.2, 0x17120f);
      for (const q of [-1, 1]) for (let k = 0; k < 3; k++) g.box(q * 5.5, 2, -1.6 - k * 4.4, 0.2, 3.2, 1.3, 0x8affa8, { lit: false });
    }, 30);
    for (const [s, off, w] of [[1348, -42, 10], [1418, -40, 9], [1476, 42, 11], [1535, 40, 9], [1580, -41, 12], [1622, 39, 10]]) put(s, off, (g) => { g.far = false; this.house(g, w, mix(0x9a9488, 0x6c7670, rnd()), true); }, 28);
    // Cripta
    put(1318, 24, (g) => { g.far = false; g.box(0, -1, -2, 5, 4.4, 5, 0x9a9aa4).box(0, 3.4, -2, 6, 1.8, 6, 0x7c7c88, { tw: 0.4 }).box(0, 0, 0.55, 1.9, 2.7, 0.2, 0x100c0e); for (const q of [-1, 1]) g.cone(q * 1.8, -0.4, 1, 0.55, 3.8, 0.55, 0xb0b0b8, { n: 8 }); }, 17);
    // Carros abandonados, com a porta aberta e ferrugem
    const wreck = (g: Geo) => {
      g.far = false;
      const c = [0x6a8a9a, 0xa87a4a, 0x8a9a6a, 0xb0a89a][Math.floor(rnd() * 4)];
      g.box(0, 0.35, 0, 4.3, 0.65, 1.8, mix(c, 0x8a4a2a, 0.3), { top: c }).box(-0.2, 1, 0, 2.6, 0.7, 1.7, 0x20282c, { tw: 1.7, td: 1.4, top: c }).box(0.3, 0.45, 1.25, 1, 0.75, 0.1, c);
      for (const x of [-1.35, 1.35]) for (const z of [-0.85, 0.85]) g.cone(x, -0.05, z, 0.75, 0.7, 0.25, 0x1e1c22, { sq: 3, n: 8 });
      g.blob(2.1, 0.6, 0.55, 0.16, 0.22, 0.3, 0xfff0b0, { lit: false, n: 6, rings: 3 });
    };
    for (const [s, off] of [[1212, -18.5], [1404, 18], [1500, -18.5], [1566, 18.5], [1638, -18]]) put(s, off, wreck, 15.5);
    for (const s of [1240, 1395, 1455, 1555, 1610]) put(s, (s % 2 ? 1 : -1) * 33, this.deadTree, 22);
  }

  /** Planície e estrada do castelo: feno, pedras para uivar, grades de ferro, caixões e tochas. */
  private buildPlains(): void {
    const put = this.put.bind(this), rnd = rng(59), t = this.track, [a, b] = DREAD.castle;
    const bale = (g: Geo) => { g.wheel(0, 0.95, 0, 1.05, 1.7, HAY, 0xb8944a, 0, 12); };
    for (let s = 1700; s < 2260; s += 34) for (const side of [-1, 1]) put(s + rnd() * 25, side * (24 + rnd() * 50), bale, 20);
    for (const [s, off] of ROCKS) put(s, off, (g) => { g.far = false; g.blob(0, -1.4, 0, 5.6, 3.4, 4.6, STONE, { lump: 0.1, crisp: 0.5, n: 9, rings: 5, top: 0xa09ca8 }).blob(2.6, -0.9, 0.8, 2.6, 2, 2.2, 0x7c7884, { lump: 0.12, crisp: 0.5 }); }, 16);
    for (let s = 900; s < t.length - 200; s += 47) for (const side of [-1, 1]) if (rnd() < 0.55) put(s + rnd() * 30, side * (38 + rnd() * 60), this.deadTree, 34);
    // Grade de ferro com pontas dos dois lados da estrada do castelo
    for (let s = a + 18; s < b - 8; s += 4) for (const side of [-1, 1]) {
      const p = (d: number, up: number): P => { const q = this.ground(s + d, side * 15.6); return [q[0], q[1] + up, q[2]]; };
      put(s, side * 15.6, (g) => {
        for (const up of [0.45, 1.75]) beam(g, p(0, up), p(4, up), 0.09, 0x5c5a68);
        for (let k = 0; k < 5; k++) { beam(g, p(k * 0.8, 0), p(k * 0.8, 2.1), 0.07, 0x5c5a68); }
        if ((s / 4) % 4 < 1) g.box(0, -0.2, 0, 0.7, 2.7, 0.7, 0x86828e).cone(0, 2.5, 0, 0.95, 0.6, 0.95, 0x9a96a4, { tw: 0, td: 0, n: 4 });
      }, 14);
    }
    for (let s = a + 30; s < b; s += 48) for (const q of [-1, 1]) this.set(s, q * 14, (g) => {
      g.cone(0, -0.3, 0, 0.26, 3.2, 0.26, 0x3a3640, { n: 6 }).cone(0, 2.8, 0, 0.4, 0.4, 0.4, 0x3a3640, { tw: 0.8, td: 0.8, n: 8 });
      g.cone(0, 3.15, 0, 0.62, 0.4, 0.62, 0xffb43a, { tw: 0.7, td: 0.7, lit: false, n: 7 }).cone(0, 3.55, 0, 0.7, 0.9, 0.7, RED, { tw: 0, td: 0, foot: 0xffb43a, lit: false, n: 7 });
    });
    // Caixões em pé, abertos, com forro vermelho
    for (const [s, off] of COFFINS) put(s, off, (g) => {
      g.far = false;
      g.box(0, -0.2, -0.3, 0.9, 1.7, 0.7, 0x5a3c30, { tw: 1.45 }).box(0, 1.5, -0.3, 1.45, 1, 0.7, 0x5a3c30, { tw: 0.8 }).box(0, -0.05, 0.08, 0.7, 1.5, 0.06, 0xb0182c, { tw: 1.2 }).box(0, 1.45, 0.08, 1.2, 0.85, 0.06, 0xb0182c, { tw: 0.6 });
      g.box(1.35, -0.2, 0.3, 0.2, 1.7, 0.9, 0x6c4a3a, { td: 1.45 }).box(1.35, 1.5, 0.3, 0.2, 1, 1.45, 0x6c4a3a, { td: 0.8 });
    }, 15.5);
  }

  /** Postes tortos com fios, cercas, espantalhos, abóboras acesas, lampiões e refletores. */
  private buildRoadside(): void {
    const t = this.track, L = t.length, rnd = rng(67), put = this.put.bind(this), n = Math.round(L / 40), gap = L / n;
    const top = (i: number, q: number): P => { const s = t.wrap(i * gap), p = this.ground(s, -16.4 + q * 0.95); return [p[0] + 0.5 * wave(i, 3) - 0.25, p[1] + 7.3, p[2]]; };
    for (let i = 0; i < n; i++) put(i * gap, -16.4, (g) => {
      const o = this.ground(t.wrap(i * gap), -16.4), h = top(i, 0);
      beam(g, [o[0], o[1] - 0.5, o[2]], [h[0], h[1] + 0.5, h[2]], 0.3, OLD);
      beam(g, top(i, -1.15), top(i, 1.15), 0.17, OLD);
      for (const q of [-1, 1]) {
        const a = top(i, q), b = top(i + 1, q), at = (u: number): P => [a[0] + (b[0] - a[0]) * u, a[1] + 0.15 + (b[1] - a[1]) * u - 4.4 * u * (1 - u), a[2] + (b[2] - a[2]) * u];
        for (let k = 0; k < 4; k++) beam(g, at(k / 4), at((k + 1) / 4), 0.07, 0x262c30);
      }
    }, 0);
    // Cerca de madeira nos trechos abertos, com tábuas caídas
    const open = (s: number, side: number) => !FIELDS.some(([a, b, sides]) => sides.includes(side) && s > a - 5 && s < b + 1) && !(s > DREAD.castle[0] + 12 && s < DREAD.castle[1]) && !(side > 0 && s < PIT.end + 40);
    for (let i = 0; i < Math.floor(L / 4); i++) for (const side of [-1, 1]) {
      const s = i * 4;
      if (!open(s, side)) continue;
      const p = (d: number, up: number): P => { const q = this.ground(s + d, side * 15); return [q[0], q[1] + up, q[2]]; };
      put(s, side * 15, (g) => {
        g.box(0, -0.4, 0, 0.2, 1.65, 0.2, WOOD, { tx: (rnd() - 0.5) * 0.2 });
        for (const up of [0.5, 0.98]) { const r = rnd(); if (r > 0.12) beam(g, p(0, up), p(4, r < 0.22 ? 0.05 : up + (rnd() - 0.5) * 0.12), 0.15, mix(WOOD, OLD, rnd())); }
      }, 14);
    }
    for (const [a, b, sides] of FIELDS) for (const side of sides) for (let s = a + 25; s < b - 10; s += 62) put(s + rnd() * 20, side * 14.9, this.scarecrow, 14);
    for (const [s, off] of this.pumpkins()) this.set(s, off, (g) => this.pumpkin(g), true);
    for (const s of POSTS) for (const [at, off] of [[s, -13.6], [s + 18, s + 18 > PIT.start - 20 && s + 18 < PIT.end + 10 ? 15 : 13.6]]) this.set(at, off, (g) => {
      const q = -Math.sign(off);
      g.box(0, -0.4, 0, 0.24, 5.4, 0.24, OLD).box(q * 0.5, 4.75, 0, 1.2, 0.16, 0.16, OLD);
      this.lantern(g, q * 0.95, 4.3);
    });
    for (let s = 6; s < L - 6; s += 19) for (const side of [-1, 1]) {
      if (side === t.pitSide && s > PIT.start - 14 && s < PIT.end + 14) continue;
      this.set(s, side * 13.1, (g) => g.box(0, 0, 0, 0.12, 0.8, 0.12, IRON).box(0, 0.75, 0, 0.34, 0.3, 0.14, side > 0 ? 0xffffff : 0xff5a3c));
    }
  }

  /** Todos os monstros, com o caminho de cada um. Ninguém entra na pista: ficam sempre a 14,2 m ou mais do meio dela. */
  private cast(): Monster[] {
    const out: Monster[] = [], rnd = rng(101), t = this.track, dead: Kind[] = ['man', 'woman', 'farmer', 'man'];
    const free = (p: P) => this.nearest(p[0], p[2]) > 14.2;
    /** Zumbi que vai e volta devagar entre dois pontos. */
    const walk = (s: number, off: number, s2: number, off2: number) => {
      const a = this.ground(s, off), b = this.ground(s2, off2), len = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      if (!free(a) || !free(b)) return;
      const mid = this.ground((s + s2) / 2, (off + off2) / 2), face = Math.atan2(b[0] - a[0], b[2] - a[2]), v = (0.55 + rnd() * 0.5) / len, ph = rnd() * 2, soft = Math.min(0.3, 0.6 / len);
      out.push({
        kind: dead[Math.floor(rnd() * 4)], size: 1.5 + rnd() * 0.3, near: a, reach: len, at: (time) => {
          const u = (time * v + ph) % 2, q = u < 0.5 ? u + 2 : u, k = u < 1 ? u : 2 - u, turn = ease(1 - soft, 1 + soft, q) + ease(2 - soft, 2 + soft, q);
          const y = k < 0.5 ? a[1] + (mid[1] - a[1]) * k * 2 : mid[1] + (b[1] - mid[1]) * (k * 2 - 1);
          return [a[0] + (b[0] - a[0]) * k, y, a[2] + (b[2] - a[2]) * k, face + Math.PI * turn];
        },
      });
    };
    // No milharal eles saem do meio das plantas até a beira da pista
    for (const [a, b, sides] of FIELDS) for (const side of sides) for (let s = a + 10; s < b - 4; s += 11) walk(s + rnd() * 8, side * (17 + rnd() * 3), s + rnd() * 10, side * (14.4 + rnd() * 0.5));
    // Na vila, a multidão
    for (let s = DREAD.village[0] + 20; s < DREAD.village[1] + 20; s += 8) for (const side of [-1, 1]) {
      const near = 15 + rnd() * 3;
      walk(s, side * near, s + 4 + rnd() * 10, side * (near + rnd() * 5));
      if (rnd() < 0.4) walk(s + 3, side * (24 + rnd() * 6), s - 4 - rnd() * 6, side * (20 + rnd() * 12));
    }
    for (const s of [985, 1035, 1085, 2640, 3060, 3130, 3200, 330, 300]) walk(s, -17, s + 8, -15);

    /** Parado, virado para quem passa. `float`: flutua. */
    const stand = (kind: Kind, s: number, off: number, size: number, up = 0, float = 0, toMoon = false) => {
      const p = this.ground(s, off), ph = rnd() * 6;
      if (free(p)) out.push({ kind, size, near: p, reach: 0, at: (time, eye) => [p[0], p[1] + up + float * (1 + Math.sin(time * 1.3 + ph)), p[2], toMoon ? Math.PI - 0.05 + ((ph % 1) - 0.5) : Math.atan2(eye.x - p[0], eye.z - p[2])] });
    };
    for (const [s, off] of COFFINS) stand('vampire', s + 3.2, off - Math.sign(off) * 0.8, 1.65 + rnd() * 0.15, 0.1, 0.12);
    for (const [s, off] of [[2318, -21], [2372, 23], [2428, -22], [2470, -25], [2522, -21], [2590, 21]]) stand('vampire', s, off, 1.9, 1.6, 0.7);
    for (const [s, off] of ROCKS) stand('howler', s, off, 2.1, 1.8, 0, true);
    for (const [s, off] of [[1762, 17], [1905, -17], [1990, 16.5], [2085, -17], [2168, 17], [2248, -17]]) stand('howler', s, off, 1.9);

    /** Alcateia: corre em volta de um laço comprido, com um lado junto à pista. */
    const pack = (s0: number, off: number, long: number, wide: number, count: number, v: number, sense: number) => {
      const N = 48, loop = Array.from({ length: N }, (_, i) => { const a = (i / N) * 6.2832; return this.ground(s0 + Math.cos(a) * long, off + Math.sin(a) * wide); });
      if (!loop.every((p) => this.nearest(p[0], p[2]) > 14.8)) return;
      const c = this.ground(s0, off);
      for (let i = 0; i < count; i++) {
        const lag = i * 0.055 + rnd() * 0.02, size = 1.75 + rnd() * 0.3;
        out.push({ kind: 'runner', size, near: c, reach: long, at: (time) => {
          const u = ((((time * v) / (long * 4.2) - lag) * sense % 1) + 1) % 1 * N, j = Math.floor(u) % N, a = loop[j], b = loop[(j + 1) % N], f = u - Math.floor(u);
          return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, Math.atan2((b[0] - a[0]) * sense, (b[2] - a[2]) * sense)];
        } });
      }
    };
    pack(1790, -26, 60, 9.5, 4, 17, 1); pack(1850, 29, 55, 12, 4, 16, -1); pack(1965, -30, 45, 12, 3, 15, 1); pack(2170, -29, 38, 11, 3, 15, 1); pack(1700, 40, 45, 20, 3, 14, -1); pack(1760, 24, 48, 7.5, 4, 17, 1); pack(1930, 32, 40, 14, 3, 15, -1); pack(2235, -28, 34, 11, 3, 15, 1);

    /** Morcegos em círculo; `s` é o metro da pista por cima da qual passam. */
    const flock = (c: P, r: number, count: number, size: number) => {
      for (let i = 0; i < count; i++) {
        const ph = rnd() * 6.283, k = 0.6 + rnd() * 0.5, up = rnd() * 6, v = (7 + rnd() * 3) / r;
        out.push({ kind: 'bat', size: size * (0.8 + rnd() * 0.5), near: c, reach: r, at: (time) => { const a = ph + time * v; return [c[0] + Math.cos(a) * r * k, c[1] + up + 1.2 * Math.sin(time * 1.7 + ph), c[2] + Math.sin(a) * r * k, -a]; } });
      }
    };
    for (const [s, off] of [[640, 0], [1290, 14], [2360, 0], [2480, 6], [2570, 0], [2840, 0]]) { const [x, y, z] = this.point(t.wrap(s), off); flock([x, y + 7, z], 24, 8, 1.6); }
    flock([CASTLE.x, this.terrain.at(CASTLE.x, CASTLE.z) + 34, CASTLE.z], 45, 22, 3.4);
    return out;
  }
}

/** Pedras de onde os lobisomens uivam e caixões da estrada do castelo: metro da pista e distância lateral. */
const ROCKS: [number, number][] = [[1735, -21], [1822, 20], [1888, 21], [1935, -22], [2040, -21], [2120, 21], [2205, -21], [2262, 20.5]];
const COFFINS: [number, number][] = [[2335, 18], [2352, -18], [2398, 18], [2412, -18], [2450, 18.5], [2500, -18], [2535, 18.5], [2556, -18], [2600, -18]];
const wave = (a: number, b: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
const ease = (a: number, b: number, v: number) => { const u = Math.min(1, Math.max(0, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
