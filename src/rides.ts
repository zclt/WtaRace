// Brinquedos do parque: peças que giram, sobem ou abanam no vídeo, lampadinhas que piscam, fogos de artifício e confete.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, type Group, type Mesh, type MeshBasicMaterial, Points, type Scene, ShaderMaterial, Vector3, Vector4 } from 'three';
import { type Geo } from './geo.ts';
import { rng, type P } from './world.ts';

/** Vão de uma viga reta entre dois pontos do mundo. */
export function beam(g: Geo, a: P, b: P, w: number, color: number, lit = true): void {
  const d: P = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, flat = Math.hypot(d[0], d[2]);
  const u: P = flat > 0.001 ? [-d[2] / flat, 0, d[0] / flat] : [1, 0, 0];
  const v: P = [(d[1] * u[2] - d[2] * u[1]) / l, (d[2] * u[0] - d[0] * u[2]) / l, (d[0] * u[1] - d[1] * u[0]) / l], k = w / 2;
  const at = (p: P, i: number, j: number): P => [p[0] + (u[0] * i + v[0] * j) * k, p[1] + (u[1] * i + v[1] * j) * k, p[2] + (u[2] * i + v[2] * j) * k];
  const mid: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < 4; i++) { const [p, q] = c[i], [r, s] = c[(i + 1) % 4]; g.quad(at(a, p, q), at(a, r, s), at(b, r, s), at(b, p, q), color, mid, lit); }
}

/** Como uma peça se mexe. `right` é a direção horizontal do plano em que ela gira. */
export interface Motion {
  /** swing: balança em volta de `pivot`; spin: gira em pé; hang: acompanha a roda sem virar; turn: gira deitada; lift: sobe e desce. */
  kind: 'swing' | 'spin' | 'hang' | 'turn' | 'lift';
  pivot: P; right?: [number, number]; phase?: number; speed: number; amp?: number;
  /** hang: posição na roda, em relação ao eixo. turn: fase do sobe e desce. */
  rim?: [number, number];
}
const KIND = { swing: 1, spin: 2, hang: 3, turn: 4, lift: 5 };

/** Junta peças que se mexem de formas diferentes em uma malha por região. */
export class Rides {
  private readonly clock = { value: 0 };
  private readonly groups = new Map<string, { geo: BufferGeometry; m: Motion; reach: number }[]>();

  /** `reach`: quanto a peça se afasta do lugar, para não sumir na borda da tela. */
  add(group: string, g: Geo, m: Motion, reach = 0): void {
    this.groups.set(group, [...(this.groups.get(group) ?? []), { geo: g.build(), m, reach }]);
  }

  /** Muda o material para mover os pontos; `mat` já pode ter a luz dos faróis. */
  build(scene: Scene, mat: MeshBasicMaterial, mesh: (g: BufferGeometry, m: MeshBasicMaterial) => Mesh): Mesh[] {
    const light = mat.onBeforeCompile, own = mat.clone();
    own.onBeforeCompile = (s, r) => {
      light.call(mat, s, r);
      s.uniforms.uClock = this.clock;
      s.vertexShader = 'uniform float uClock; attribute vec4 aMove, aPlane; attribute vec3 aPivot;\n' + s.vertexShader.replace('#include <begin_vertex>', `
        vec3 transformed = position, mR = vec3(aPlane.x, 0., aPlane.y), mD = position - aPivot;
        float mK = aMove.x, mA = aMove.y + uClock * aMove.z;
        if (mK < 1.5) mA = aMove.w * sin(mA);
        float mC = cos(mA), mS = sin(mA);
        if (mK < 2.5) { float u = dot(mD, mR), v = mD.y; transformed += mR * (u * mC - v * mS - u) + vec3(0., u * mS + v * mC - v, 0.); }
        else if (mK < 3.5) transformed += mR * (aPlane.z * mC - aPlane.w * mS - aPlane.z) + vec3(0., aPlane.z * mS + aPlane.w * mC - aPlane.w, 0.);
        else if (mK < 4.5) transformed = aPivot + vec3(mD.x * mC - mD.z * mS, mD.y + aMove.w * sin(mA * 5. + aPlane.z), mD.x * mS + mD.z * mC);
        else transformed.y += aMove.w * smoothstep(-.7, .9, sin(mA));`);
    };
    own.customProgramCacheKey = () => 'rides';
    const out: Mesh[] = [];
    for (const list of this.groups.values()) {
      const n = list.reduce((a, p) => a + p.geo.getAttribute('position').count, 0), names = ['position', 'color', 'aLight'].filter((k) => list.some((p) => p.geo.hasAttribute(k)));
      const g = new BufferGeometry(), index: number[] = [], move = new Float32Array(n * 4), plane = new Float32Array(n * 4), pivot = new Float32Array(n * 3);
      const data = names.map((k) => (k === 'position' ? new Float32Array(n * 3) : new Uint8Array(n * 3)));
      let at = 0;
      for (const { geo, m } of list) {
        // Peça sem lâmpadas (acesa por si): luz neutra
        names.forEach((k, i) => { if (geo.hasAttribute(k)) data[i].set(geo.getAttribute(k).array as Uint8Array, at * 3); else data[i].fill(128, at * 3, (at + geo.getAttribute('position').count) * 3); });
        for (const i of geo.index!.array) index.push(i + at);
        const c = geo.getAttribute('position').count, [rx, rz] = m.right ?? [1, 0], [u, v] = m.rim ?? [0, 0];
        for (let i = at; i < at + c; i++) { move.set([KIND[m.kind], m.phase ?? 0, m.speed, m.amp ?? 0], i * 4); plane.set([rx, rz, u, v], i * 4); pivot.set(m.pivot, i * 3); }
        at += c;
      }
      names.forEach((k, i) => g.setAttribute(k, new BufferAttribute(data[i], 3, k !== 'position')));
      g.setAttribute('aMove', new BufferAttribute(move, 4));
      g.setAttribute('aPlane', new BufferAttribute(plane, 4));
      g.setAttribute('aPivot', new BufferAttribute(pivot, 3));
      g.setIndex(index);
      g.computeBoundingSphere();
      g.boundingSphere!.radius += Math.max(...list.map((p) => p.reach));
      const m = mesh(g, own);
      scene.add(m);
      out.push(m);
    }
    this.groups.clear();
    return out;
  }

  update(time: number): void { this.clock.value = time; }
}

/** Lampadinhas coloridas que piscam em sequência, todas em um desenho só. */
export class Bulbs {
  private pos: number[] = []; private col: number[] = []; private seed: number[] = [];
  private readonly u = { uClock: { value: 0 }, uH: { value: 540 }, uFar: { value: 400 } };

  /** `order` define a sequência; `size` em metros. */
  add(p: P, color: number, order: number, size = 0.5): void {
    this.pos.push(...p);
    this.col.push(((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255);
    this.seed.push(order, size);
  }

  build(scene: Scene, far: number): void {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('aHue', new BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute('aSeed', new BufferAttribute(new Float32Array(this.seed), 2));
    this.pos = []; this.col = []; this.seed = [];
    this.u.uFar.value = far;
    const m = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: this.u,
      vertexShader: `uniform float uClock, uH, uFar; attribute vec3 aHue; attribute vec2 aSeed; varying vec3 vC;
        void main() {
          vec4 v = modelViewMatrix * vec4(position, 1.);
          float d = max(1., -v.z), k = .62 + .38 * sin(uClock * 3.2 - aSeed.x * 1.9);
          vC = aHue * k * (1. - smoothstep(uFar * .6, uFar, d));
          gl_Position = d > uFar ? vec4(2., 2., 2., 1.) : projectionMatrix * v;
          gl_PointSize = clamp(uH * .83 * aSeed.y / d, 1.6, uH * .035);
        }`,
      fragmentShader: `varying vec3 vC;
        void main() { float k = 1. - length(gl_PointCoord - .5) * 2.; if (k < 0.) discard; gl_FragColor = vec4(vC * k * 1.5 + vec3(.8) * smoothstep(.55, .9, k) * vC.r, 1.); }`,
    }));
    m.frustumCulled = false;
    m.renderOrder = 14;
    m.onBeforeRender = (r) => { this.u.uH.value = r.domElement.height; };
    scene.add(m);
  }

  update(time: number): void { this.u.uClock.value = time; }
}

const SHELLS = 7, RAYS = 64, TRAIL = 5;
const FIRE = [0xff5a6e, 0xffc94a, 0x5ad8ff, 0x8dff7a, 0xff7ae0, 0xb08cff, 0xfff0c0, 0xff9340];

/** Fogos no céu: cada um sobe, abre em bola ou anel e cai devagar. A cena não pisca: só as faíscas brilham. */
export class Fireworks {
  private readonly at = Array.from({ length: SHELLS }, () => new Vector4(0, 0, 0, 9));
  private readonly hue = Array.from({ length: SHELLS }, () => new Color());
  private readonly tip = Array.from({ length: SHELLS }, () => new Color());
  /** Raio e forma: 0 é bola, 1 é anel, 2 é chorão. */
  private readonly look = Array.from({ length: SHELLS }, () => new Vector3(60, 0, 0));
  private readonly born: number[] = [];
  private readonly rnd = rng(31);
  private next = 0;
  private quiet = 0;
  private readonly uH = { value: 540 };

  constructor(sky: Group) {
    const dir: number[] = [], seed: number[] = [], rnd = rng(12);
    for (let s = 0; s < SHELLS; s++) for (let i = 0; i < RAYS; i++) {
      // Direções espalhadas por igual na esfera
      const y = 1 - (2 * (i + 0.5)) / RAYS, a = i * 2.39996, r = Math.sqrt(1 - y * y), v = 0.86 + rnd() * 0.2;
      for (let t = 0; t < TRAIL; t++) { dir.push(Math.cos(a) * r * v, y * v, Math.sin(a) * r * v); seed.push(s, t / TRAIL, i / RAYS); }
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(dir), 3));
    g.setAttribute('aSeed', new BufferAttribute(new Float32Array(seed), 3));
    const m = new Points(g, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { uAt: { value: this.at }, uHue: { value: this.hue }, uTip: { value: this.tip }, uLook: { value: this.look }, uH: this.uH },
      vertexShader: `uniform vec4 uAt[${SHELLS}]; uniform vec3 uHue[${SHELLS}], uTip[${SHELLS}], uLook[${SHELLS}]; uniform float uH; attribute vec3 aSeed; varying vec3 vC;
        void main() {
          int n = int(aSeed.x + .5); vec4 at = uAt[n]; vec3 look = uLook[n], c = at.xyz, d = position;
          float t = at.w, big = 1.;
          if (t < 0.) {
            // Subida: um risco que perde força
            float u = clamp(1. + t / .9 - aSeed.y * .16 - aSeed.z * .05, 0., 1.);
            c.y -= (1. - u) * (1. - u) * at.y * .8; c.x += sin(u * 9.) * 1.5;
            vC = vec3(1., .75, .4) * (1. - aSeed.y) * (aSeed.z < .08 ? 1. : 0.);
          } else {
            float late = max(0., t - aSeed.y * .3), weep = step(1.5, look.y), k = 1. - exp(-late * (2.6 - weep));
            if (look.y > .5 && look.y < 1.5) { float a = aSeed.z * 6.2832; d = vec3(cos(a), sin(a) * .5 + cos(a) * look.z, sin(a)); }
            c += d * look.x * k; c.y -= late * late * (5. + weep * 9.);
            float life = 1. - smoothstep(1. + weep * .5, 2.3 + weep * .7, t);
            vC = mix(uHue[n], uTip[n], smoothstep(.3, 1.4, t)) * life * (1. - aSeed.y * .85) * (t > 1.1 ? .65 + .35 * sin(t * 24. + aSeed.z * 90.) : 1.);
            big = 1.25 - aSeed.y * .6;
          }
          gl_Position = projectionMatrix * modelViewMatrix * vec4(c, 1.);
          gl_PointSize = max(1.5, uH * .0095 * big);
          if (vC.r + vC.g + vC.b < .02) gl_Position = vec4(2., 2., 2., 1.);
        }`,
      fragmentShader: 'varying vec3 vC; void main() { float k = 1. - length(gl_PointCoord - .5) * 2.; if (k < 0.) discard; gl_FragColor = vec4(vC * min(1., k * 2.2), 1.); }',
    }));
    m.frustumCulled = false;
    m.renderOrder = 12;
    m.onBeforeRender = (r) => { this.uH.value = r.domElement.height; };
    sky.add(m);
  }

  /** `heading` é para onde a pessoa olha. Devolve true quando um fogo próximo abre. */
  update(time: number, heading: number): boolean {
    let bang = false;
    const r = this.rnd;
    for (let i = 0; i < SHELLS; i++) {
      const old = this.at[i].w, age = this.born[i] === undefined ? 9 : time - this.born[i];
      this.at[i].w = age;
      if (old < 0 && age >= 0 && time > this.quiet) { bang = true; this.quiet = time + 1.6; }
      if (age < 3 || time < this.next) continue;
      // Um de cada vez, em ritmo irregular
      this.next = time + 0.35 + r() * 0.75;
      const az = heading + (r() - 0.5) * 1.7, el = 0.17 + r() * 0.2, D = 480, a = Math.floor(r() * FIRE.length), kind = r();
      this.born[i] = time + 0.9;
      this.at[i].set(Math.cos(az) * Math.cos(el) * D, Math.sin(el) * D, Math.sin(az) * Math.cos(el) * D, -0.9);
      this.hue[i].set(FIRE[a]);
      this.tip[i].set(FIRE[(a + 1 + Math.floor(r() * (FIRE.length - 1))) % FIRE.length]);
      this.look[i].set(58 + r() * 48, kind < 0.6 ? 0 : kind < 0.78 ? 1 : 2, (r() - 0.5) * 1.2);
      if (this.look[i].y === 2) { this.hue[i].set(0xffd27a); this.tip[i].set(0xffa040); }
    }
    return bang;
  }
}

/** Pedacinhos de papel quando um balão estoura. */
export class Confetti {
  private readonly at = Array.from({ length: 4 }, () => new Vector4(0, -999, 0, 9));
  private readonly hue = Array.from({ length: 4 }, () => new Color());
  private readonly born = [-9, -9, -9, -9];
  private readonly uH = { value: 540 };
  private turn = 0;
  private readonly points: Points;

  constructor(scene: Scene) {
    const pos: number[] = [], seed: number[] = [], rnd = rng(3);
    for (let s = 0; s < 4; s++) for (let i = 0; i < 44; i++) { pos.push((rnd() - 0.5) * 9, rnd() * 5.5 - 0.6, (rnd() - 0.5) * 9); seed.push(s, rnd()); }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('aSeed', new BufferAttribute(new Float32Array(seed), 2));
    const m = this.points = new Points(g, new ShaderMaterial({
      side: DoubleSide, uniforms: { uAt: { value: this.at }, uHue: { value: this.hue }, uH: this.uH },
      vertexShader: `uniform vec4 uAt[4]; uniform vec3 uHue[4]; uniform float uH; attribute vec2 aSeed; varying vec3 vC;
        void main() {
          int n = int(aSeed.x + .5); float t = uAt[n].w, r = aSeed.y;
          vec3 p = uAt[n].xyz + position * (1. - exp(-t * 3.4)); p.y -= t * t * 2.4;
          vC = r < .55 ? uHue[n] : r < .7 ? vec3(1., .85, .25) : r < .85 ? vec3(.35, .85, 1.) : vec3(1.);
          vec4 v = viewMatrix * vec4(p, 1.);
          gl_Position = t > 1.3 ? vec4(2., 2., 2., 1.) : projectionMatrix * v;
          gl_PointSize = clamp(uH * (.09 + .08 * abs(sin(t * 11. + r * 30.))) / max(1., -v.z), 1., uH * .02);
        }`,
      fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.); }',
    }));
    m.frustumCulled = false;
    m.renderOrder = 3;
    m.onBeforeRender = (r) => { this.uH.value = r.domElement.height; };
    m.visible = false;
    scene.add(m);
  }

  burst(p: P, color: number, time: number): void {
    const i = (this.turn = (this.turn + 1) % 4);
    this.born[i] = time;
    this.at[i].set(...p, 0);
    this.hue[i].set(color);
  }

  update(time: number): void {
    this.points.visible = false;
    for (let i = 0; i < 4; i++) { const t = (this.at[i].w = time - this.born[i]); if (t >= 0 && t < 1.3) this.points.visible = true; else this.at[i].w = 9; }
  }
}
