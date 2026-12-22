// Cenário: montanhas geladas ao amanhecer. O sol baixo pinta de rosa as encostas e deixa a sombra azulada.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, Fog, Mesh, MeshBasicMaterial, PlaneGeometry, Points, Scene, ShaderMaterial, Vector3,
} from 'three';
import { canvas, onSky } from './city.ts';
import { Geo, mix, type Light } from './geo.ts';
import { CURB, PIT, snowEdges, Terrain, Track } from './track.ts';
import { rng, World, type P } from './world.ts';

const HORIZON = 0xf4c3b0;
const FOG_END = 470;
/** À esquerda do fim da reta principal, que aponta para o sul do mapa. */
const SUN = { az: Math.PI / 2 - 0.42, el: 0.15 };
const DAWN: Light = { dir: onSky(SUN.az, 0.42, 1), sun: [0.62, 0.36, 0.12], shade: [0.55, 0.61, 0.83] };
const SNOW = 0xf8faff, ROCK = 0x8d8496, WARM = 0xffd58a;

function sunTexture(): CanvasTexture {
  const [c, x] = canvas(256, 256), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  // Somada ao céu: o preto da borda não aparece.
  g.addColorStop(0, '#ffffd8'); g.addColorStop(0.085, '#ffffc0'); g.addColorStop(0.11, '#7a6a30');
  g.addColorStop(0.3, '#3c2c10'); g.addColorStop(0.6, '#150d04'); g.addColorStop(1, '#000000');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  return new CanvasTexture(c);
}

export class Snow extends World {
  protected override readonly asphalt: [number, number] = [0x555a70, 0x5f647b];
  protected override readonly block = 200;
  private flakes!: ShaderMaterial;

  constructor(scene: Scene, track: Track) {
    super(scene, track, HORIZON, DAWN);
    scene.fog = new Fog(HORIZON, 110, FOG_END);
    this.buildSky();
    this.buildTerrain();
    this.buildRoad();
    this.buildPatches();
    this.buildScenery();
    this.buildStart();
    this.buildFlakes();
  }

  protected sides(_: number, band: number): [number, number] {
    return band ? [SNOW, SNOW] : [0xeff2fc, 0xeaeefa];
  }

  /** O que já sumiu na névoa não é desenhado; o vídeo integrado sente cada malha a mais. */
  override update(_dist: number, time: number): void {
    const eye = this.sky.position;
    for (const { mesh } of this.spans) {
      const b = mesh.geometry.boundingSphere!;
      mesh.visible = b.center.distanceTo(eye) < FOG_END + b.radius;
    }
    this.flakes.uniforms.uTime.value = time;
    (this.flakes.uniforms.uEye.value as Vector3).copy(eye);
  }

  private buildSky(): void {
    const g = this.skyDome([[-0.2, HORIZON], [0.05, HORIZON], [0.17, 0xf0b3b4], [0.34, 0xb79ac6], [0.62, 0x7288c4], [1.57, 0x4865ab]]);
    const rnd = rng(21), inside: P = [0, 0, 0];
    // Duas cordilheiras no horizonte: um lado de cada pico pega sol, o outro fica na sombra.
    for (const [r, low, high, sunny, dark] of [[608, 0.09, 0.09, 0xf6d0cc, 0xcaa3c0], [602, 0.04, 0.09, 0xfde0d2, 0xae95bf]]) {
      for (let az = 0; az < 6.28;) {
        const w = 0.26 + rnd() * 0.24, near = Math.abs(az + w / 2 - SUN.az) < 0.3, h = near ? 0.06 : low + rnd() * high;
        const top = onSky(az + w * (0.4 + rnd() * 0.2), h, r), foot = onSky(az + w * (0.45 + rnd() * 0.3), -0.2, r);
        const left = Math.sin(SUN.az - az) < 0;
        g.tri(onSky(az - w * 0.35, -0.2, r), foot, top, left ? sunny : dark, inside, false);
        g.tri(foot, onSky(az + w * 1.35, -0.2, r), top, left ? dark : sunny, inside, false);
        az += w * 0.8;
      }
    }
    this.addSky(g);
    const sun = new Mesh(new PlaneGeometry(340, 340), new MeshBasicMaterial({ map: sunTexture(), transparent: true, blending: AdditiveBlending, fog: false, depthWrite: false }));
    // Perto o bastante para as pontas não atravessarem o céu
    sun.position.set(...onSky(SUN.az, SUN.el, 480));
    sun.lookAt(0, 0, 0);
    sun.renderOrder = 12;
    this.sky.add(sun);
  }

  private buildTerrain(): void {
    const t = this.terrain, C = Terrain.CELL, tile = 25, rnd = rng(11);
    const at = (i: number, j: number): P => [Terrain.MIN_X + i * C, t.h[j * t.nx + i], Terrain.MIN_Z + j * C];
    const paint = (a: P, b: P, c: P) => {
      const steep = Math.max(a[1], b[1], c[1]) - Math.min(a[1], b[1], c[1]);
      return mix(steep > 13.5 + rnd() * 4 ? ROCK : SNOW, 0x8a94c0, rnd() * 0.1);
    };
    for (let tj = 0; tj < t.nz - 1; tj += tile) for (let ti = 0; ti < t.nx - 1; ti += tile) {
      const g = new Geo(this.tone);
      for (let j = tj; j < Math.min(tj + tile, t.nz - 1); j++) for (let i = ti; i < Math.min(ti + tile, t.nx - 1); i++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1), below: P = [a[0], -900, a[2]];
        g.tri(a, b, c, paint(a, b, c), below);
        g.tri(b, d, c, paint(b, d, c), below);
      }
      this.span(this.add(g, this.solid, 4), 0, 0);
    }
  }

  /** Neve empurrada pelo trator, na beira da pista. */
  protected override edge(g: Geo, i: number, s: number, ds: number): void {
    const e = (s + ds) % this.track.length;
    const top = (n: number) => 0.75 + 0.3 * Math.sin(n * 1.7) + 0.2 * Math.sin(n * 0.6), n = Math.round(this.track.length / ds);
    for (const side of [-1, 1]) {
      if (side === this.track.pitSide && s > PIT.start - 14 && s < PIT.end + 14) continue;
      const h = top(i), H = top((i + 1) % n), below = this.point(s, side * 14.6, -50);
      g.quad(this.point(s, side * 13.7), this.point(e, side * 13.7), this.point(e, side * 14.7, H), this.point(s, side * 14.7, h), SNOW, below);
      g.quad(this.point(s, side * 14.7, h), this.point(e, side * 14.7, H), this.point(e, side * 16.6), this.point(s, side * 16.6), 0xeef1fb, below);
    }
  }

  /** Neve sobre o asfalto: as mesmas bordas que a física usa. */
  private buildPatches(): void {
    const t = this.track, ds = t.length / Math.round(t.length / 4), rnd = rng(8), g = new Geo(this.tone);
    for (const p of t.def.snow ?? []) {
      const rows: number[] = [p.from + 0.05];
      for (let s = Math.ceil(p.from / ds) * ds; s < p.to; s += ds) if (s > p.from + 0.3) rows.push(s);
      rows.push(p.to - 0.05);
      for (let r = 0; r + 1 < rows.length; r++) {
        const s = rows[r], e = rows[r + 1], [a, b] = snowEdges(p, s)!, [A, B] = snowEdges(p, e)!, N = 4;
        for (let q = 0; q < N; q++) {
          const x = (k: number) => a + ((b - a) * k) / N, X = (k: number) => A + ((B - A) * k) / N;
          g.quad(this.point(s, x(q), 0.06), this.point(s, x(q + 1), 0.06), this.point(e, X(q + 1), 0.06), this.point(e, X(q), 0.06),
            mix(0xffffff, 0xc4d0f0, rnd() * 0.5), [0, -900, 0]);
        }
        // Montinhos nas bordas, para a mancha aparecer de longe
        for (const [x, side] of [[a, 1], [b, -1]]) {
          if (Math.abs(x) >= CURB || b - a < 2) continue;
          const [px, py, pz] = this.point(s, x + side * 0.4);
          g.place(px, py, pz, rnd() - 0.5, 1).box(0, 0, 0, 1 + rnd(), 0.16 + rnd() * 0.14, 1.6 + rnd() * 1.6, 0xffffff, { tw: 0.4, td: 0.8 });
        }
      }
      for (const side of [-1, 1]) this.put(p.from - 75, side * 13.2, (q) => {
        q.box(0, 0, 0, 0.16, 1.5, 0.16, 0x666a7c).box(0, 1.3, 0, 2.2, 2.1, 0.14, 0xff8a1f, { lit: false });
        // Floco de neve
        q.box(0, 1.55, 0.1, 0.2, 1.6, 0.08, 0xffffff, { lit: false });
        for (const d of [-1, 1]) q.box(-d * 0.62, 1.95, 0.1, 0.22, 0.8, 0.08, 0xffffff, { tx: d * 1.24, lit: false });
      });
    }
    this.add(g, this.solid, 1);
  }

  private buildScenery(): void {
    const t = this.track, rnd = rng(42), put = this.put.bind(this);
    const pine = (g: Geo) => {
      const h = 6 + rnd() * 5, w = 2.6 + rnd() * 1.4, green = [0x2f6b5a, 0x3b7a62, 0x2b5f5c][Math.floor(rnd() * 3)];
      g.box(0, -0.5, 0, 0.5, h * 0.25 + 0.5, 0.5, 0x6d4d3c);
      for (let k = 0; k < 3; k++) {
        const y = h * (0.16 + k * 0.26), W = w * (1 - k * 0.25), hh = h * 0.34;
        g.box(0, y, 0, W, hh * 0.5, W, green, { tw: W * 0.62, td: W * 0.62 });
        g.box(0, y + hh * 0.42, 0, W * 0.76, hh * 0.62, W * 0.76, SNOW, { tw: W * 0.12, td: W * 0.12 });
      }
    };
    const rock = (g: Geo) => {
      const w = 1.8 + rnd() * 2.4, h = 1 + rnd() * 1.8;
      g.box(0, -0.6, 0, w, h + 0.6, w * 0.8, ROCK, { tw: w * 0.6, td: w * 0.5, tx: rnd() - 0.5 });
      g.box(0, h - 0.1, 0, w * 0.8, 0.4, w * 0.66, SNOW, { tw: w * 0.4, td: w * 0.3 });
    };
    const cabin = (g: Geo) => {
      const w = 7 + rnd() * 2.5, wood = [0x9c6242, 0x84503a, 0xb0764a][Math.floor(rnd() * 3)];
      g.box(0, -4, 0, w, 7, 6.5, wood);
      g.box(0, 3, 0, w + 0.6, 3, 7.2, wood, { tw: w + 0.6, td: 0.3 });
      g.box(0, 3.1, 0, w + 1.6, 3.4, 8.8, SNOW, { tw: w + 1.2, td: 0.5 });
      g.box(w * 0.28, 3, -1.6, 0.9, 3.8, 0.9, 0x7c6f78, { top: SNOW });
      g.box(0, 0, 3.25, 1.2, 2.1, 0.16, 0x5b3426);
      for (const s of [-1, 1]) g.box(s * w * 0.3, 1, 3.25, 1.5, 1.2, 0.16, WARM, { lit: false });
    };
    const snowman = (g: Geo) => {
      g.box(0, 0, 0, 1.3, 0.9, 1.3, SNOW, { tw: 1, td: 1 }).box(0, 0.85, 0, 0.95, 0.7, 0.95, SNOW, { tw: 0.7, td: 0.7 });
      g.box(0, 1.5, 0, 0.62, 0.55, 0.62, SNOW).box(0, 1.72, 0.45, 0.12, 0.12, 0.4, 0xff8a1f, { tw: 0.03, td: 0.4 });
      g.box(0, 1.42, 0, 0.8, 0.16, 0.8, 0xe8412f).box(0, 2.05, 0, 0.5, 0.4, 0.5, 0x2b2f3a);
    };
    const pole = (g: Geo) => {
      g.box(0, 0, 0, 0.14, 1.5, 0.14, 0xff6a2b, { lit: false }).box(0, 1.5, 0, 0.14, 0.5, 0.14, 0xffffff, { lit: false });
    };

    for (let s = 0, i = 0; s < t.length - 5; s += 12.5, i++) {
      const village = s < 430 || s > t.length - 330;
      for (const side of [-1, 1]) {
        const pit = side === t.pitSide && s > PIT.start - 30 && s < PIT.end + 30, r = rnd(), jitter = rnd() * 6;
        if (!pit && i % 3 === 0) put(s, side * 13.5, pole);
        if (pit) { if (i % 2) put(s + jitter, 36 + rnd() * 12, pine); continue; }
        if (village && i % 2 === 0) put(s, side * 28, cabin, 22);
        else if (village && r < 0.16) put(s, side * 18.5, snowman);
        else put(s + jitter, side * (19 + rnd() * 5), r < 0.72 ? pine : rock);
        if (r < 0.75) put(s + jitter + 6, side * (30 + rnd() * 26), pine, 19);
      }
    }
    this.cornerSigns();
    this.pitBoxes([0xe6ddea, 0x5cc8c0]);
    this.flush();

    // Portal no ponto mais alto
    let top = 0;
    for (let i = 0; i < t.n; i++) if (t.py[i] > t.py[top]) top = i;
    this.gantry(top * t.ds, -13.2, 13.2, 8, 'PASSO DA AURORA', '#1f4f8a', '#ffffff', 13);
  }

  /** Neve caindo: uma caixa de flocos que se repete em volta da câmera, toda calculada no vídeo. */
  private buildFlakes(): void {
    const n = 700, pos = new Float32Array(n * 3), rnd = rng(4);
    for (let i = 0; i < pos.length; i++) pos[i] = rnd();
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    this.flakes = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uEye: { value: new Vector3() }, uSize: { value: 540 }, uColor: { value: new Color(0xffffff) } },
      vertexShader: `uniform float uTime, uSize; uniform vec3 uEye;
        void main() {
          vec3 box = vec3(64., 30., 64.), p = position * box;
          p += vec3(uTime * 1.6 + sin(uTime + position.y * 30.), -uTime * (3. + position.x * 1.5), uTime * .9);
          p = mod(p - uEye, box) - box * .5;
          vec4 v = viewMatrix * vec4(p + uEye, 1.);
          gl_Position = projectionMatrix * v;
          gl_PointSize = clamp(uSize * (.07 + .05 * position.z) / max(1., -v.z), 1., uSize * .009);
        }`,
      fragmentShader: 'uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 1.); }',
    });
    const m = new Points(g, this.flakes);
    m.frustumCulled = false;
    m.renderOrder = 13;
    m.onBeforeRender = (r) => { this.flakes.uniforms.uSize.value = r.domElement.height; };
    this.scene.add(m);
  }
}
