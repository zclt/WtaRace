// Tempo: partículas no ar (neve, poeira, chuva), calculadas no vídeo, e a tempestade.
import { BufferAttribute, BufferGeometry, Color, DoubleSide, type Group, LineSegments, Mesh, MeshBasicMaterial, Points, Scene, ShaderMaterial, Vector3 } from 'three';
import { rng } from './world.ts';

export interface DriftLook {
  n: number;
  /** Velocidade do vento (m/s) e queda extra, que varia de grão para grão. */
  vel: [number, number, number]; fall: number; wobble: number;
  /** Tamanho mínimo e variação, em metros. */
  size: [number, number];
  color: number;
}

/** Uma caixa de grãos que se repete em volta da câmera. */
export class Drift {
  private readonly mat: ShaderMaterial;
  readonly grains: Points;

  constructor(scene: Scene, look: DriftLook) {
    const pos = new Float32Array(look.n * 3), rnd = rng(4);
    for (let i = 0; i < pos.length; i++) pos[i] = rnd();
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    this.mat = new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uEye: { value: new Vector3() }, uH: { value: 540 }, uColor: { value: new Color(look.color) },
        uVel: { value: new Vector3(...look.vel) }, uVary: { value: new Vector3(look.fall, look.wobble, 0) }, uSize: { value: new Vector3(...look.size, 0) },
      },
      vertexShader: `uniform float uTime, uH; uniform vec3 uEye, uVel, uVary, uSize;
        void main() {
          vec3 box = vec3(64., 30., 64.), p = position * box;
          p += uVel * uTime + vec3(sin(uTime + position.y * 30.) * uVary.y, -uTime * position.x * uVary.x, 0.);
          p = mod(p - uEye, box) - box * .5;
          vec4 v = viewMatrix * vec4(p + uEye, 1.);
          gl_Position = projectionMatrix * v;
          gl_PointSize = clamp(uH * (uSize.x + uSize.y * position.z) / max(1., -v.z), 1., uH * .009);
        }`,
      fragmentShader: 'uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, 1.); }',
    });
    const m = (this.grains = new Points(g, this.mat));
    m.frustumCulled = false;
    m.renderOrder = 13;
    m.onBeforeRender = (r) => { this.mat.uniforms.uH.value = r.domElement.height; };
    scene.add(m);
  }

  update(time: number, eye: Vector3): void {
    this.mat.uniforms.uTime.value = time;
    (this.mat.uniforms.uEye.value as Vector3).copy(eye);
  }
}

/** Chuva: riscos que caem em volta da câmera, em um desenho só. */
export class RainFall {
  private readonly mat: ShaderMaterial;

  constructor(scene: Scene, n: number, color: number) {
    const pos = new Float32Array(n * 6), end = new Float32Array(n * 2), rnd = rng(4);
    for (let i = 0; i < n; i++) {
      for (let q = 0; q < 3; q++) pos[i * 6 + q] = pos[i * 6 + 3 + q] = rnd();
      end[i * 2 + 1] = 1;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aEnd', new BufferAttribute(end, 1));
    this.mat = new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uEye: { value: new Vector3() }, uColor: { value: new Color(color) } },
      vertexShader: `uniform float uTime; uniform vec3 uEye; attribute float aEnd; varying float vA;
        void main() {
          vec3 box = vec3(44., 22., 44.), fall = vec3(3., -26. - 6. * fract(position.x * 7.), 1.5);
          vec3 p = mod(position * box + fall * uTime - uEye, box) - box * .5 - fall * aEnd * .035;
          vec4 v = viewMatrix * vec4(p + uEye, 1.);
          vA = (1. - aEnd) * smoothstep(1.5, 4., -v.z) * (1. - smoothstep(14., 24., -v.z)) * .6;
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: 'uniform vec3 uColor; varying float vA; void main() { gl_FragColor = vec4(uColor, vA); }',
    });
    const m = new LineSegments(g, this.mat);
    m.frustumCulled = false;
    m.renderOrder = 17;
    scene.add(m);
  }

  update(time: number, eye: Vector3): void {
    this.mat.uniforms.uTime.value = time;
    (this.mat.uniforms.uEye.value as Vector3).copy(eye);
  }
}

/** Tempestade ao longe: um raio no horizonte com um clarão suave no céu, e o trovão que chega depois. */
export class Storm {
  private readonly bolts: Mesh[] = [];
  private readonly sky: MeshBasicMaterial;
  private readonly glow = new MeshBasicMaterial({ color: 0xf4f0ff, transparent: true, fog: false, side: DoubleSide, depthWrite: false });
  private readonly rnd = rng(23);
  private next = 0;
  private sound = Infinity;
  private struck = -9;

  constructor(parent: Group, sky: MeshBasicMaterial) {
    this.sky = sky;
    for (let b = 0; b < 3; b++) {
      // Vértices na direção -z; a malha gira para o lado em que a pessoa olha.
      const pos: number[] = [], path = (x: number, y: number, end: number, w: number) => {
        while (y > end) {
          const X = x + (this.rnd() - 0.5) * 46, Y = Math.max(end, y - 18 - this.rnd() * 16), W = w * 0.86;
          pos.push(x - w, y, -578, x + w, y, -578, X + W, Y, -578, x - w, y, -578, X + W, Y, -578, X - W, Y, -578);
          if (w > 2 && this.rnd() < 0.3) path(X, Y, Y - 60, w * 0.45);
          x = X; y = Y; w = W;
        }
      };
      path(0, 210, 4, 3.4);
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
      const m = new Mesh(g, this.glow);
      m.renderOrder = 12; m.frustumCulled = false; m.visible = false;
      parent.add(m);
      this.bolts.push(m);
    }
  }

  /** `heading` é para onde a pessoa olha. Devolve true quando o trovão chega. */
  update(time: number, heading: number): boolean {
    if (!this.next) this.next = time + 4;
    if (time > this.next) {
      // Espaçados de propósito: nunca dois clarões seguidos.
      this.next = time + 8 + this.rnd() * 7;
      this.sound = time + 0.9 + this.rnd() * 1.6;
      this.struck = time;
      const n = Math.floor(this.rnd() * 3);
      this.bolts.forEach((m, i) => { m.visible = i === n; });
      this.bolts[n].rotation.y = heading + (this.rnd() - 0.5) * 0.9;
    }
    const t = time - this.struck, k = t < 0.9 ? Math.min(1, t / 0.12) * (1 - Math.max(0, t - 0.12) / 0.78) : 0;
    this.sky.color.setScalar(1 + 0.22 * k);
    this.glow.opacity = Math.min(1, k * 1.3);
    if (!k && t > 0.1) for (const m of this.bolts) m.visible = false;
    if (time < this.sound) return false;
    this.sound = Infinity;
    return true;
  }
}

/** Nuvem de poeira atrás de um carro, em um desenho só. */
export function dustTrail(color: number): Points {
  const n = 16, pos = new Float32Array(n * 3), rnd = rng(6);
  for (let i = 0; i < n; i++) { pos[i * 3] = rnd(); pos[i * 3 + 1] = rnd(); pos[i * 3 + 2] = i / n; }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  const mat = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uLen: { value: 10 }, uK: { value: 0 }, uH: { value: 540 }, uColor: { value: new Color(color) } },
    vertexShader: `uniform float uTime, uLen, uK, uH; varying float vA;
      void main() {
        float age = fract(position.z + uTime * 1.3);
        vec3 p = vec3((position.x - .5) * (1.8 + age * 2.6), .35 + age * (.5 + position.y * 1.3), 2. + age * uLen);
        vec4 v = modelViewMatrix * vec4(p, 1.);
        vA = uK * smoothstep(0., .12, age) * (1. - age) * .5 * smoothstep(1.5, 4., -v.z);
        gl_Position = projectionMatrix * v;
        gl_PointSize = min(uH * .3, uH * (.7 + age * 1.5) / max(1., -v.z));
      }`,
    fragmentShader: `uniform vec3 uColor; varying float vA;
      void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(uColor, vA * (1. - smoothstep(.35, 1., d))); }`,
  });
  const m = new Points(g, mat);
  m.frustumCulled = false;
  m.renderOrder = 14;
  m.onBeforeRender = (r) => { mat.uniforms.uH.value = r.domElement.height; };
  return m;
}
