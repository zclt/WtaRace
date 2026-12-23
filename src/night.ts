// Pistas escuras (mina, floresta, parque e terror): lâmpadas gravadas nos vértices e só os faróis da pessoa somados pelo vídeo, vértice a vértice.
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, Fog, type MeshBasicMaterial, Points, PointsMaterial, Scene, Vector3 } from 'three';
import { canvas } from './city.ts';
import { type Geo, type Lamps } from './geo.ts';
import { newSample, type Track } from './track.ts';
import { World, type P } from './world.ts';

export const IRON = 0x7d7f8a;
const FLAME = 0xffe2a0;

export interface Lamp { p: P; color: P; radius: number; }

/** Luz de todas as lâmpadas próximas de um ponto, com busca por quadrados do mapa. */
function lighting(lamps: Lamp[], ambient: P): Lamps {
  const CELL = 30, cells = new Map<string, Lamp[]>();
  return ([x, y, z]) => {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL), key = i + ',' + j;
    let near = cells.get(key);
    if (!near) {
      near = lamps.filter((l) => {
        const dx = Math.max(i * CELL - l.p[0], 0, l.p[0] - (i + 1) * CELL), dz = Math.max(j * CELL - l.p[2], 0, l.p[2] - (j + 1) * CELL);
        return Math.hypot(dx, dz) < l.radius * 2.3;
      });
      cells.set(key, near);
    }
    let [r, g, b] = ambient;
    for (const { p, color, radius } of near) {
      const k = Math.exp(-((x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2) / (radius * radius));
      r += color[0] * k; g += color[1] * k; b += color[2] * k;
    }
    return [r, g, b];
  };
}

export abstract class Night extends World {
  protected readonly lamps: Lamp[];
  protected readonly lit: Lamps;
  private readonly car = { uCar: { value: new Vector3() }, uDir: { value: new Vector3(0, 0, 1) } };
  protected playerAt = 0;

  /** `ambient` é a claridade mínima; a névoa vai de `near` a `far` metros. */
  constructor(scene: Scene, track: Track, dark: number, ambient: P, near: number, far: number) {
    const lamps: Lamp[] = [], lit = lighting(lamps, ambient);
    super(scene, track, dark, lit);
    this.lamps = lamps;
    this.lit = lit;
    scene.background = new Color(dark);
    scene.fog = new Fog(dark, near, far);
    for (const m of [this.solid, this.thin]) this.headlit(m);
  }

  /** Névoa rasteira, de 0 (sem) para cima: o chão some antes do que está de pé nele. */
  protected readonly mist: number = 0;

  /** Faróis somados à luz gravada. `move` desloca cada ponto conforme `aSway`, também nas peças repetidas. */
  protected headlit(m: MeshBasicMaterial, move?: { clock: { value: number }; speed: number }): void {
    const at = move ? '(instanceMatrix * vec4(position, 1.)).xyz' : 'position', rate = { value: move?.speed ?? 0 };
    m.customProgramCacheKey = () => `noite ${!!move} ${this.mist}`;
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.car);
      if (move) {
        shader.uniforms.uClock = move.clock;
        shader.uniforms.uRate = rate;
        shader.vertexShader = 'uniform float uClock, uRate; attribute vec4 aSway;\n' + shader.vertexShader.replace('#include <begin_vertex>',
          'vec3 transformed = position + aSway.xyz * sin(uClock * uRate + aSway.w + (instanceMatrix[3].x + instanceMatrix[3].z) * .3);');
      }
      if (this.mist) shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
        vFogDepth *= 1. + ${this.mist.toFixed(2)} * (1. - smoothstep(-1.5, 3.5, ${at}.y - uCar.y));`);
      shader.vertexShader = 'attribute vec3 aLight; uniform vec3 uCar, uDir;\n' + shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
        vec3 toV = ${at} - uCar, lum = aLight * 2.;
        float ahead = dot(toV, uDir), wide = length(toV - uDir * ahead);
        float beam = smoothstep(-1., 7., ahead) * (1. - smoothstep(35., 115., ahead)) * (1. - smoothstep(.3, 1., wide / (5. + max(ahead, 0.) * .32)));
        vColor.rgb *= max(lum, min(lum + vec3(1., .92, .74) * beam, vec3(1.15)));`);
    };
  }

  protected override get brightSigns(): boolean { return true; }

  /** Aponta os faróis para onde a pessoa está. */
  protected aim(dist: number, x: number): void {
    const t = this.track, s = t.wrap(dist);
    this.playerAt = dist;
    t.at(s, sample);
    this.car.uCar.value.set(...this.point(s, x, 0.8));
    this.car.uDir.value.set(sample.tx, sample.ty, sample.tz).normalize();
  }

  override shade(dist: number, x: number): P {
    const L = this.track.length, [r, g, b] = this.lit(this.point(this.track.wrap(dist), x, 1));
    let gap = dist - this.playerAt;
    gap -= Math.round(gap / L) * L;
    // Quem está à frente aparece nos faróis da pessoa; o próprio carro nunca some.
    const k = gap > 2 ? 0.75 * Math.max(0, 1 - gap / 100) : 0.3;
    return [Math.min(1.2, r + k), Math.min(1.2, g + k), Math.min(1.2, b + k)];
  }

  /** Peça com x para a direita e z para a frente de quem corre (ou de frente para quem vem). */
  protected set(s: number, off: number, make: (g: Geo) => void, facing = false): void {
    s = this.track.wrap(s);
    this.put(s, Math.abs(off) < 0.01 ? 0.01 : off, (g) => {
      const [x, y, z] = this.point(s, off);
      this.track.at(s, sample);
      const d = facing ? -1 : 1;
      g.place(x, y, z, sample.tx * d, sample.tz * d);
      make(g);
    }, 0);
  }

  protected lantern(g: Geo, x: number, y: number, z = 0): void {
    g.blob(x, y - 0.4, z, 0.46, 0.62, 0.46, FLAME, { n: 8, rings: 4, lit: false }).cone(x, y + 0.15, z, 0.64, 0.2, 0.64, IRON, { tw: 0.16, td: 0.16, n: 8 }).cone(x, y - 0.45, z, 0.56, 0.1, 0.56, IRON, { n: 8 });
  }

  /** Halo de todas as luminárias, em um desenho só. */
  protected buildGlow(lamps = this.lamps): void {
    const [c, x] = canvas(64, 64), g = x.createRadialGradient(32, 32, 1, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,220,150,.85)'); g.addColorStop(0.25, 'rgba(255,175,80,.3)'); g.addColorStop(1, 'rgba(255,140,50,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    const b = new BufferGeometry();
    b.setAttribute('position', new BufferAttribute(new Float32Array(lamps.flatMap((l) => [l.p[0], l.p[1] - 0.1, l.p[2]])), 3));
    const m = new Points(b, new PointsMaterial({ map: new CanvasTexture(c), size: 3.6, transparent: true, blending: AdditiveBlending, depthWrite: false }));
    m.renderOrder = 13;
    this.scene.add(m);
  }
}

const sample = newSample();
