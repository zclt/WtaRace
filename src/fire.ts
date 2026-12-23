// Fogo: labaredas que tremem no vídeo, e um desenho só para clarões, fumaça e fagulhas de todos os focos.
import { BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, Mesh, MeshBasicMaterial, OneFactor, OneMinusSrcAlphaFactor, Points, type Scene, ShaderMaterial } from 'three';
import { rng, type P } from './world.ts';

const HEAT: P[] = [[1, 0.95, 0.66], [1, 0.8, 0.3], [1, 0.52, 0.12], [0.86, 0.24, 0.08], [0.55, 0.12, 0.07]];
/** Perfil de uma labareda: altura e largura. */
const TONGUE: [number, number][] = [[0, 0.62], [0.22, 1], [0.52, 0.72], [0.8, 0.32], [1, 0]];

export class Fires {
  private readonly clock = { value: 0 };
  private readonly spots: { p: P; size: number }[] = [];
  private cloud: ShaderMaterial | null = null;

  /** Foco de fogo; `size` é a meia largura, em metros. */
  add(p: P, size: number): void { this.spots.push({ p, size }); }

  /** Monta as malhas: uma por região, para esconder as que estão longe. */
  build(scene: Scene, fogColor: number, far: number, keep: (m: Mesh) => void): void {
    const mat = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uClock = this.clock;
      s.vertexShader = 'uniform float uClock; attribute vec4 aFlame;\n' + s.vertexShader.replace('#include <begin_vertex>', `
        // aFlame: altura sobre a base, altura de 0 a 1, fase e tamanho
        float ft = uClock * 6. + aFlame.z;
        vec3 transformed = position;
        transformed.y += aFlame.x * (.24 * sin(ft * 1.3) + .13 * sin(ft * 2.9 + 1.));
        transformed.xz += aFlame.w * aFlame.y * aFlame.y * .42 * vec2(sin(ft + aFlame.y * 3.), cos(ft * .83 + aFlame.y * 2.4));`);
    };
    const cells = new Map<string, { p: P; size: number }[]>();
    for (const f of this.spots) {
      const k = `${Math.floor(f.p[0] / 170)},${Math.floor(f.p[2] / 170)}`;
      cells.set(k, [...(cells.get(k) ?? []), f]);
    }
    const rnd = rng(71), n = 6;
    for (const list of cells.values()) {
      const pos: number[] = [], col: number[] = [], wave: number[] = [], index: number[] = [];
      for (const { p, size } of list) for (let q = 0; q < 6; q++) {
        // Uma labareda alta no meio e as menores em volta
        const a = q * 1.257 + rnd(), d = q ? size * (0.5 + rnd() * 0.3) : 0, h = size * (q ? 1.3 + rnd() * 1.1 : 3), w = size * (q ? 0.4 : 0.62), phase = rnd() * 6.28, first = pos.length / 3;
        TONGUE.forEach(([u, r], ring) => {
          for (let i = 0; i < n; i++) {
            const b = (i / n) * 6.2832 + ring * 0.4;
            pos.push(p[0] + Math.cos(a) * d + Math.cos(b) * w * r, p[1] - 0.15 + h * u, p[2] + Math.sin(a) * d + Math.sin(b) * w * r);
            col.push(...HEAT[ring]);
            wave.push(h * u, u, phase, size);
            if (ring) { const c = first + (ring - 1) * n + i, e = first + (ring - 1) * n + ((i + 1) % n); index.push(c, e, e + n, c, e + n, c + n); }
          }
        });
      }
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
      g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
      g.setAttribute('aFlame', new BufferAttribute(new Float32Array(wave), 4));
      g.setIndex(index);
      g.computeBoundingSphere();
      g.boundingSphere!.radius += 4;
      const m = new Mesh(g, mat);
      m.matrixAutoUpdate = false;
      m.renderOrder = 3;
      scene.add(m);
      keep(m);
    }

    // Tipo 0 é clarão, 1 é fumaça, 2 é fagulha. Clarão soma luz, fumaça cobre: a mesma mistura serve para os dois.
    const pos: number[] = [], seed: number[] = [];
    for (const { p, size } of this.spots) {
      const put = (kind: number, count: number) => { for (let i = 0; i < count; i++) { pos.push(...p); seed.push(kind, count > 1 ? (i + rnd() * 0.6) / count : 0, rnd(), size); } };
      put(1, size > 0.8 ? 9 : 5); put(0, 1); put(2, size > 0.8 ? 7 : 4);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('aSeed', new BufferAttribute(new Float32Array(seed), 4));
    this.cloud = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      uniforms: { uClock: this.clock, uH: { value: 540 }, uFar: { value: far }, uFog: { value: new Color(fogColor) } },
      vertexShader: `uniform float uClock, uH, uFar; uniform vec3 uFog; attribute vec4 aSeed; varying vec4 vC;
        void main() {
          float kind = aSeed.x, r = aSeed.z, size = aSeed.w, age = fract(aSeed.y + uClock * (kind > 1.5 ? .55 : .13)), w;
          vec3 p = position;
          if (kind < .5) { p.y += size * 1.1; w = size * (6.4 + .5 * sin(uClock * 9. + position.x)); vC = vec4(.42, .17, .04, 0.); }
          else if (kind < 1.5) {
            p += vec3(-age * 5. * (.6 + r), size * 2.4 + age * (9. + size * 7.), (r - .5) * age * 5. + sin(age * 7. + r * 6.) * .5);
            w = size * (1.6 + age * 4.6);
            float a = .5 * smoothstep(0., .15, age) * (1. - age);
            vC = vec4(mix(vec3(.34, .17, .12), vec3(.2, .16, .18), min(1., age * 3.)) * a, a);
          } else {
            float a = r * 40.;
            p += vec3(cos(a + age * 3.) * size * (.4 + age) - age * 2., size + age * (4. + size * 4.), sin(a * 1.7 + age * 4.) * size * (.4 + age));
            w = .13; vC = vec4(1., .62, .2, 1.) * (1. - age * .6);
          }
          vec4 v = modelViewMatrix * vec4(p, 1.);
          float d = -v.z, fade = (1. - smoothstep(uFar * .55, uFar * .95, d)) * (kind > 1.5 ? 1. : smoothstep(3., 9., d));
          vC *= fade;
          gl_Position = fade < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * v;
          gl_PointSize = clamp(uH * .83 * w / max(1., d), 1.5, uH * .4);
        }`,
      fragmentShader: `varying vec4 vC;
        void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; float k = 1. - d; gl_FragColor = vC * (vC.r > .55 ? 1. : k * k * (3. - 2. * k)); }`,
    });
    const m = new Points(g, this.cloud);
    m.frustumCulled = false;
    m.renderOrder = 15;
    m.onBeforeRender = (r) => { this.cloud!.uniforms.uH.value = r.domElement.height; };
    scene.add(m);
  }

  update(time: number): void { this.clock.value = time; }
}
