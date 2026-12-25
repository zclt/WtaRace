// Cenário: estação espacial na borda do espaço, com a Terra embaixo e o sol nascendo na curva do planeta.
// No mergulho, a pista desce até as nuvens: o céu fica azul, com aurora e o brilho da reentrada.
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Fog, InstancedMesh, LinearSRGBColorSpace, Matrix4, Mesh, MeshBasicMaterial, Points, type PointsMaterial, Quaternion, RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { canvas, onSky, stars } from './city.ts';
import { Geo, mix, type Light } from './geo.ts';
import { beam, Rides } from './rides.ts';
import { Shoal } from './sealife.ts';
import { BUMP, CURB, newSample, ORBIT, PIT, SHOULDER, shoulderDrop, type Block, type Track } from './track.ts';
import { leafyTree, palmTree, rng, rosette, World, type P } from './world.ts';

const VOID = 0x0c1430, BLUE = 0x7fa6d6, FOG_END = 610;
/**
 * A estação gira devagar ao longo da volta: o lado do céu em que a Terra aparece, em radianos, por metro da pista.
 * Assim o planeta fica sempre à vista, ao lado de para onde a pista aponta. A volta inteira soma um giro.
 */
const VIEW: [number, number][] = [[0, -2.02], [300, -2.1], [700, -3.95], [940, -4.2], [1190, -2.35], [1370, -2.05], [1650, -2.9], [1900, -4.1], [2250, -4.25], [2700, -5.6], [3100, -6.9], [3318, -8.3]];
/** Quanto a Terra se ergue desse lado e a altura de onde é vista (raio 1), na estação e no fundo do mergulho. */
const TILT = [0.62, 0.17], HEIGHT = [0.05, 0.006];
/** Sol baixo e quente ao norte; do outro lado, o azul que a Terra devolve. */
const LIGHT: Light = { dir: [0.24, 0.62, -0.75], sun: [0.62, 0.52, 0.4], shade: [0.5, 0.56, 0.72] };
const HULL = 0xd6dce6, STEEL = 0x8f9bb0, DARK = 0x3a4358, GOLD = 0xe9ae3c, ORANGE = 0xff8a2a;
/** Núcleo da estação, no meio do anel. */
const HUB = { x: 210, z: -150, y: 92 };
/** Contorno do túnel de vidro e da estufa: lado e altura. */
const TUBE: [number, number][] = [[-14.9, 0], [-15.4, 4.2], [-12.6, 8], [-7, 10], [0, 10.6], [7, 10], [12.6, 8], [15.4, 4.2], [14.9, 0]];
const VAULT: [number, number][] = [[-27, 0], [-27, 7], [-21, 14], [-11, 18.4], [0, 19.8], [11, 18.4], [21, 14], [27, 7], [27, 0]];
const ROOF: [number, number][] = [[-34, 0], [-34, 12], [-23, 19], [0, 22], [23, 19], [34, 12], [34, 0]];
/** Elevadores: metro da pista e distância lateral de cada cabo. */
const LIFTS: [number, number][] = [[2800, 38], [2925, 46], [3050, 38]];

const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const inside = (s: number, [a, b]: [number, number], pad = 0) => s >= a - pad && s <= b + pad;

export class Orbit extends World {
  protected override readonly asphalt: [number, number] = [0x4a5166, 0x535b71];
  protected override readonly paint: [number, number, number] = [0x2fa8e8, 0xffffff, 0xeaf6ff];
  protected override readonly block = 160;
  override readonly hiss = 0.006;
  private readonly sky2 = {
    uDive: { value: 0 }, uTime: { value: 0 }, uLimb: { value: 0 }, uHigh: { value: HEIGHT[0] },
    uDown: { value: new Vector3(0, -1, 0) }, uA: { value: new Vector3(1, 0, 0) }, uB: { value: new Vector3(0, 0, 1) }, uSun: { value: new Vector3(0, 0, -1) },
  };
  private readonly rides = new Rides();
  private aurora!: Mesh;
  private flame!: Mesh;
  private clouds!: InstancedMesh;
  private craft!: Shoal;
  private dive = -1;

  constructor(scene: Scene, track: Track) {
    super(scene, track, VOID, LIGHT);
    scene.fog = new Fog(VOID, 250, FOG_END);
    scene.background = space;
    this.buildSky();
    this.buildAurora();
    this.buildRoad();
    this.buildDock();
    this.buildHub();
    this.buildTunnel();
    this.buildGarden();
    this.buildSolar();
    this.buildFloat();
    this.buildFlame();
    this.buildClouds();
    this.buildLifts();
    this.buildWrecks();
    this.buildPatches(0xbfe9fb, 0xf4fdff, 0xdff6ff, (g) => this.iceSign(g));
    this.cornerSigns();
    this.pitBoxes([HULL, 0x5cc8f0]);
    this.flush();
    this.buildStart();
    for (const m of this.rides.build(scene, this.thin, (g, m) => new Mesh(g, m))) this.span(m, 0, 0);
    this.buildCraft();
    this.gantry(ORBIT.garden[0] - 14, -13.7, 13.7, 8.4, 'ESTUFA ESPACIAL', '#136b46', '#ffffff', 13);
    this.gantry(ORBIT.solar[0] + 6, -13.7, 13.7, 8.4, 'CAMPO SOLAR', '#8a5a08', '#ffffff', 13);
    this.gantry(ORBIT.float[0] - 10, -13.7, 13.7, 8.4, 'BAIXA GRAVIDADE', '#5a2fa8', '#ffffff', 13);
    this.gantry(2236, -13.7, 13.7, 8.4, '↓  ESTRATOSFERA', '#a8401c', '#ffffff', 13);
    this.gantry(ORBIT.lift[0] + 4, -13.7, 13.7, 8.4, '↑  ELEVADOR ESPACIAL', '#0d5f94', '#ffffff', 13);
  }

  protected override get brightSigns(): boolean { return true; }
  /** O piso da doca é plano até a parede. */
  protected override drop(off: number): number { return Math.abs(off) > SHOULDER ? shoulderDrop(SHOULDER) : shoulderDrop(off); }

  protected sides(idx: number, band: number): [number, number] {
    const s = idx * this.track.ds;
    if (inside(s, ORBIT.garden)) return [0x4f9a55, band ? 0x8d9aa0 : 0x84919a];
    return [band ? 0x737e94 : 0x6b768c, band ? 0x7d889e : 0x748096];
  }

  /** Cor da luz na beira da pista: cada trecho tem a sua. */
  private neon(s: number): number {
    const { ring, glass, garden, solar, float, dive, lift } = ORBIT;
    if (inside(s, ring, 20)) return 0x4fe3ff;
    if (inside(s, glass, 20)) return 0xd8f4ff;
    if (inside(s, garden, 15)) return 0x7dff9a;
    if (inside(s, solar, 5)) return 0xffd257;
    if (inside(s, [float[0], 2240])) return 0xc08bff;
    if (inside(s, dive)) return 0xff8a3a;
    if (inside(s, lift, 25)) return 0x5cc8ff;
    return 0x9fb8ff;
  }

  /** Peça livre em volta da pista, na altura dela, com a frente virada para o asfalto. */
  private hang(s: number, off: number, up: number, make: (g: Geo) => void): void {
    const t = this.track;
    s = t.wrap(s);
    const [x, y, z] = this.point(s, off, up), d = Math.sign(off) || 1;
    t.at(s, here);
    const g = this.blocks[Math.floor(s / this.block)] ??= new Geo(this.tone);
    g.far = false;
    g.place(x, y, z, d * here.tz, -d * here.tx);
    make(g);
  }

  /** Malha do trecho, para vigas em coordenadas do mundo. */
  private at(s: number): Geo { return this.blocks[Math.floor(this.track.wrap(s) / this.block)] ??= new Geo(this.tone); }

  /** Arco de vigas em volta da pista. */
  private arch(s: number, shape: [number, number][], w: number, color: number, lit = true): void {
    const g = this.at(s);
    for (let i = 0; i + 1 < shape.length; i++) beam(g, this.point(s, ...shape[i]), this.point(s, ...shape[i + 1]), w, color, lit);
  }

  override update(dist: number, time: number): void {
    const s = this.track.wrap(dist), [a, b] = ORBIT.dive, [c, d] = ORBIT.lift;
    const k = smooth(a + 60, b - 60, s) * smooth(d + 10, c + 150, s), fog = this.scene.fog as Fog;
    this.sky2.uTime.value = time;
    this.turnPlanet(s, k);
    if (k !== this.dive) {
      this.dive = this.sky2.uDive.value = k;
      fog.color.copy(space).lerp(air, k);
      fog.near = 250 - 130 * k;
      fog.far = FOG_END - 130 * k;
      this.aurora.visible = k > 0.02;
    }
    this.hideFar(fog.far);
    this.flame.visible = s > a - 320 && s < b + 60;
    this.clouds.visible = s > 1750 && s < 3290;
    this.rides.update(time);
    for (let i = 0; i < ORBITS.length; i++) {
      // Satélites passam devagar ao lado do túnel, do anel e da subida
      const [x, y, z, dx, dz, long] = ORBITS[i], u = (((time * 5 + i * 47) % long) + long) % long - long / 2;
      this.craft.put(i, [x + dx * u, y + 3 * Math.sin(time * 0.2 + i), z + dz * u], [dx, 0, dz], 1 + (i % 3) * 0.25, time * 0.12 + i);
    }
  }

  // ---------- Céu ----------

  /** Onde estão a Terra e o sol, que nasce sempre na curva do planeta, do lado da pista. */
  private turnPlanet(s: number, k: number): void {
    const u = this.sky2, n = Math.max(1, VIEW.findIndex(([m]) => m > s)), [[a, p], [b, q]] = [VIEW[n - 1], VIEW[n]];
    const az = p + (q - p) * Math.min(1, (s - a) / (b - a)), tilt = TILT[0] + (TILT[1] - TILT[0]) * k, h = HEIGHT[0] + (HEIGHT[1] - HEIGHT[0]) * k;
    const c = Math.cos(az), z = Math.sin(az), C = Math.cos(tilt), S = Math.sin(tilt), limb = Math.asin(1 / (1 + h)) + 0.004, side = 0.62;
    u.uHigh.value = h;
    u.uLimb.value = Math.cos(limb);
    u.uDown.value.set(c * S, -C, z * S);
    u.uA.value.set(c * C, S, z * C);
    u.uB.value.set(-z, 0, c);
    u.uSun.value.copy(u.uDown.value).multiplyScalar(Math.cos(limb)).addScaledVector(u.uA.value, Math.sin(limb) * Math.cos(side)).addScaledVector(u.uB.value, Math.sin(limb) * Math.sin(side));
  }

  /** Terra, atmosfera e sol em um desenho só. O planeta é uma esfera de raio 1 vista de `h` acima do chão. */
  private buildSky(): void {
    const m = new Mesh(new SphereGeometry(620, 32, 20), new ShaderMaterial({
      side: BackSide, depthWrite: false,
      uniforms: { ...this.sky2, uMap: { value: planet() } },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uSun, uDown, uA, uB; uniform float uDive, uTime, uHigh; varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = uHigh, y = -dot(d, uDown), r = 1. + h, b = r * y, q = b * b - r * r + 1., sun = max(0., dot(d, uSun));
          vec3 c;
          if (y < 0. && q > 0.) {
            float t = -b - sqrt(q);
            vec3 p = d * t - uDown * r;
            vec2 flat2 = vec2(dot(p, uA), dot(p, uB)), at = flat2 * 1.7 + vec2(uTime * .0016, uTime * .0007);
            vec3 land = texture2D(uMap, at).rgb;
            float cloud = texture2D(uMap, at * 1.7 + vec2(uTime * .0011, .37)).b, day = smoothstep(-.3, .1, dot(flat2, vec2(.75, .55)));
            c = mix(vec3(.03, .2, .5), mix(vec3(.2, .46, .24), vec3(.74, .62, .4), land.g), land.r);
            c = mix(c, vec3(.95, .97, 1.), cloud * .92);
            // Do lado da noite aparecem as luzes das cidades
            c = c * mix(vec3(.2, .26, .44), vec3(1.05, 1., .94), day) + vec3(1., .72, .32) * land.r * smoothstep(.62, .9, land.g) * (1. - day) * (1. - cloud) * .8;
            float edge = pow(1. - clamp(dot(p, -d), 0., 1.), 4.);
            c = mix(c, vec3(.42, .72, 1.) * (.5 + .5 * day), clamp(edge * 1.05 + uDive * .3, 0., 1.));
            c += vec3(1., .5, .2) * pow(sun, 60.) * .5 * edge;
          } else {
            float up = y < 0. ? sqrt(max(0., r * r - b * b)) - 1. : h + y * .11, thin = up / mix(.0065, .02, uDive);
            c = vec3(.012, .02, .055) + vec3(.02, .035, .09) * exp(-up * 26.);
            c += mix(vec3(.05, .2, .62), vec3(.55, .85, 1.), exp(-thin * 1.4)) * exp(-thin * .8);
            c = mix(c, vec3(.1, .22, .5), uDive * .5 * exp(-max(0., y) * 2.2));
            // Nascer do sol: laranja só rente ao planeta, e o disco com um halo
            c += vec3(1., .46, .16) * pow(sun, 22.) * exp(-thin * .7) * .9;
            c += vec3(1., .9, .72) * (pow(sun, 420.) * .55 + pow(sun, 60.) * .13);
            c = mix(c, vec3(1., .98, .9), smoothstep(.99895, .9992, sun));
          }
          gl_FragColor = vec4(min(c, vec3(1.)), 1.);
        }`,
    }));
    m.renderOrder = 10; m.frustumCulled = false;
    this.sky.add(m);
    stars(this.sky, rng(8), 1500, 1.6, 0.4);
    stars(this.sky, rng(3), 260, 2.6, 0.75);
    // As de baixo do horizonte, vistas dos lados da pista
    const low = (this.sky.children[1] as Points).clone();
    low.scale.y = -1;
    low.material = (low.material as PointsMaterial).clone();
    this.sky.add(low);
    // As estrelas não aparecem na frente da Terra e somem no azul do mergulho
    for (const o of this.sky.children.slice(1) as Points<BufferGeometry, PointsMaterial>[]) {
      o.material.blending = AdditiveBlending;
      o.material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, { uDown: this.sky2.uDown, uLimb: this.sky2.uLimb, uDive: this.sky2.uDive });
        shader.vertexShader = 'uniform vec3 uDown; uniform float uLimb, uDive;\n' + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
          vColor *= 1. - uDive * .8;
          if (dot(normalize(position), uDown) > uLimb - .01) gl_Position = vec4(2., 2., 2., 1.);`);
      };
    }
    this.scene.add(this.sky);
  }

  /** Cortinas de aurora, no céu do mergulho e da subida. */
  private buildAurora(): void {
    const pos: number[] = [], uv: number[] = [], N = 44;
    for (const [az, wide, low, high, k] of [[1.75, 1.5, 0.02, 0.36, 0], [0.15, 1.5, 0.03, 0.4, 3], [3.4, 1.2, 0.05, 0.34, 6]]) for (let i = 0; i < N; i++) {
      const p = (n: number, top: number): number[] => { const u = n / N, a = az + (u - 0.5) * wide * 1.6 + 0.09 * Math.sin(u * 11 + k), e = low + 0.05 * Math.sin(u * 7 + k); return [...onSky(a, e + top * (high - 0.02) * (0.7 + 0.3 * Math.sin(u * 5 + k)), 585), u * 9 + k, top, Math.sin(Math.PI * u)]; };
      for (const v of [p(i, 0), p(i + 1, 0), p(i + 1, 1), p(i, 0), p(i + 1, 1), p(i, 1)]) { pos.push(v[0], v[1], v[2]); uv.push(v[3], v[4], v[5]); }
    }
    this.aurora = glow(pos, uv, this.sky2, `
      float wave = .55 + .3 * sin(vAt.x * 5. + uTime * .5) + .25 * sin(vAt.x * 13. - uTime * .8);
      float k = smoothstep(0., .12, vAt.y) * pow(1. - vAt.y, 1.5) * vAt.z * wave * uDive;
      gl_FragColor = vec4(mix(vec3(.2, 1., .6), vec3(.6, .3, 1.), smoothstep(.1, .8, vAt.y)) * k * .75, 1.);`);
    this.aurora.renderOrder = 12;
    this.aurora.visible = false;
    this.sky.add(this.aurora);
  }

  // ---------- Pista ----------

  protected override edge(g: Geo, i: number, s: number, ds: number): void {
    const t = this.track, e = s + ds, bridge = t.onBridge(s), garden = inside(s, ORBIT.garden), band = (i >> 1) & 1, neon = this.neon(s);
    const wide = !bridge ? 34.5 : garden ? 27.5 : 14.7;
    const face = (a: [number, number], b: [number, number], c: number, core: P, lit = true) => g.quad(this.point(s, ...a), this.point(e, ...a), this.point(e, ...b), this.point(s, ...b), c, core, lit);
    for (const q of [-1, 1]) {
      const pit = !bridge && q === t.pitSide && s > PIT.start - 24 && s < PIT.end + 16;
      if (!pit) {
        // Mureta com uma faixa acesa
        const core = this.point(s, q * 14.35, 0.3);
        face([q * 14, -0.1], [q * 14.1, 0.85], band ? HULL : 0xb4bdcc, core);
        face([q * 14.02, 0.42], [q * 14.05, 0.68], neon, this.point(s, q * 15, 0.5), false);
        face([q * 14.1, 0.85], [q * 14.7, 0.85], neon, core, false);
        face([q * 14.7, 0.85], [q * 14.7, -0.2], STEEL, core);
      }
      if (wide > 15) {
        const from = bridge ? 14.7 : 21.9, color = garden ? (band ? 0x5aa75c : 0x529d55) : band ? 0x6b768c : 0x646f85;
        face([q * from, garden ? 0.12 : 0], [q * wide, garden ? 0.12 : 0], color, [this.point(s, 0)[0], -900, this.point(s, 0)[2]]);
      }
      // Casco por baixo, com dutos
      face([q * wide, 0.1], [q * wide, -1.6], HULL, this.point(s, 0, -1));
      face([q * wide, -1.6], [q * wide * 0.55, -3.6], band ? STEEL : 0x818da3, this.point(s, 0, -1));
    }
    face([-wide * 0.55, -3.6], [wide * 0.55, -3.6], DARK, this.point(s, 0, 0));
    // Vigas em X sob a pista, vistas de longe
    if (bridge && i % 6 === 0 && !garden) for (const q of [-1, 1]) beam(g, this.point(s, q * 8, -3.4), this.point(s + 20, 0, -8), 0.5, STEEL);
    if (bridge && i % 6 === 0 && !garden) beam(g, this.point(s, 0, -8), this.point(s + 24, 0, -8), 0.7, HULL);
    // Setas acesas do lado de fora do anel
    if (inside(s, ORBIT.ring) && i % 5 === 0) for (const [y, d] of [[1.1, 1.3], [1.9, -1.3]]) g.quad(this.point(s + 1.4 - (d > 0 ? 1.3 : 0), 14.3, y), this.point(s + 2.6 - (d > 0 ? 1.3 : 0), 14.3, y), this.point(s + 2.6 - (d > 0 ? 0 : 1.3), 14.3, y + 0.8), this.point(s + 1.4 - (d > 0 ? 0 : 1.3), 14.3, y + 0.8), 0xffd23f, this.point(s, 20, 1), false);
  }

  // ---------- Doca ----------

  private buildDock(): void {
    const t = this.track, L = t.length, rnd = rng(42);
    for (let s = -32; s <= 296; s += 30) {
      this.arch(s, ROOF, 1.3, HULL);
      this.arch(s + 0.8, [[-22.6, 18.2], [0, 21.1], [22.6, 18.2]], 0.35, 0xcfeaff, false);
      if (s > 280) break;
      const g = this.at(s), quad = (a: [number, number], b: [number, number], c: number, lit = true) => g.quad(this.point(s, ...a), this.point(s + 30, ...a), this.point(s + 30, ...b), this.point(s, ...b), c, this.point(s + 15, 0, 6), lit);
      // Teto só do lado do box: o outro fica aberto para o núcleo da estação e a Terra
      for (const q of [-1, 1]) {
        quad([q * 34, 0], [q * 34, 1.6], 0xaab4c6);
        if (q > 0) { quad([q * 34, 12], [q * 23, 19], 0x9aa6bb); quad([q * 34, 9.5], [q * 34, 12], 0xaab4c6); quad([q * 33.7, 9.8], [q * 33.7, 10.2], 0x5cc8ff, false); }
        quad([q * 22.8, 18.7], [q * 21.6, 19.1], 0xeaf6ff, false);
      }
    }
    // Naves estacionadas à esquerda; tanques e caixas à direita, atrás do box
    const ships = [0xf4f6fa, 0xff8a5c, 0x5cc8c0, 0xffd166];
    for (let i = 0; i < 8; i++) {
      const s = -10 + i * 38;
      this.hang(s, -25.5, 0, (g) => { if (i % 3 === 1) this.pod(g, ships[(i + 1) % 4]); else this.shuttle(g, ships[i % 4]); });
      this.hang(s + 17, -24, 0, (g) => { for (let k = 0; k < 4; k++) g.box(-2 + (k % 2) * 2.2, k > 1 ? 1.7 : 0, -k * 0.2, 1.9, 1.6, 1.9, [0xe8b13c, 0x7f8ba3, 0x4f8fc9][Math.floor(rnd() * 3)]); });
    }
    for (let s = 20; s < 300; s += 34) this.hang(s, 28.5, 0, (g) => {
      for (const x of [-4, 0, 4]) g.cone(x, 0, 0, 3.4, 6.4, 3.4, x ? HULL : 0xffa94d, { n: 12, top: 0xffffff }).cone(x, 6.4, 0, 3.4, 1, 3.4, STEEL, { tw: 1.6, td: 1.6, n: 12 }).cone(x, 3, 0, 3.5, 0.5, 3.5, 0x4f8fc9, { n: 12 });
    });
    // Astronautas acenando, dos dois lados da reta
    for (let s = L - 50, i = 0; s < L + 300; s += 13, i++) for (const q of [-1, 1]) {
      const at = t.wrap(s), pit = q > 0 && at > PIT.start - 30 && at < PIT.end + 20;
      if (pit ? i % 2 : rnd() < 0.2) continue;
      this.astronaut(s + rnd() * 5, q * (pit ? 16.2 : 17 + rnd() * 2.4), 0, rnd);
    }
  }

  /** Astronauta de pé; o braço que acena vai na malha que se mexe. */
  private astronaut(s: number, off: number, up: number, rnd: () => number): void {
    const stripe = [0xff8a2a, 0x3fa9f5, 0xe8412f, 0x46b07f][Math.floor(rnd() * 4)], white = 0xf2f5fa;
    this.hang(s, off, up, (g) => {
      for (const x of [-0.24, 0.24]) g.cone(x, 0, 0, 0.42, 0.95, 0.46, white, { n: 6, foot: 0x5a6478 });
      g.blob(0, 0.8, 0, 0.98, 1.1, 0.72, white, { n: 7 }).box(0, 1.05, -0.45, 0.78, 0.95, 0.4, 0xb9c3d4).box(0, 1.2, 0.33, 0.5, 0.26, 0.1, stripe);
      g.blob(0, 1.72, 0, 0.72, 0.74, 0.72, white, { n: 8 }).blob(0, 1.84, 0.16, 0.54, 0.46, 0.5, 0xffb52e, { n: 7, lit: false });
      g.cone(-0.56, 0.85, 0.05, 0.28, 0.75, 0.3, white, { n: 6, tx: 0.14 });
      const arm = new Geo(this.tone), [x, y, z] = g.origin, f = g.spot([0, 0, 1]);
      arm.place(x, y, z, f[0] - x, f[2] - z).cone(0.5, 1.5, 0, 0.3, 0.95, 0.3, white, { n: 6, tx: 0.22 }).blob(0.74, 2.38, 0, 0.32, 0.32, 0.32, stripe, { n: 5, rings: 3 });
      const p = g.spot([0.5, 1.5, 0]), r = g.spot([1, 0, 0]);
      this.rides.add('dock', arm, { kind: 'swing', pivot: p, right: [r[0] - x, r[2] - z], phase: rnd() * 6, speed: 5 + rnd() * 2, amp: 0.42 });
    });
  }

  private shuttle(g: Geo, color: number): void {
    for (const x of [-2.4, 2.4]) g.box(x, 0, -1, 0.3, 1.1, 0.3, STEEL);
    g.box(0, 0, 3.6, 0.3, 1.2, 0.3, STEEL);
    g.cone(0, 1, -0.6, 4, 2.6, 10.5, 0xf4f6fa, { tw: 2.2, td: 8.4, sq: 3, n: 12, foot: 0x39425a }).blob(0, 1.1, 4, 3, 2, 4, 0xf4f6fa, { n: 9 });
    g.blob(0, 2.1, 3.4, 1.9, 1.2, 2.4, 0x27405f, { n: 8 }).box(0, 1.5, -1.8, 9.4, 0.3, 4.4, color, { tw: 8.6, td: 2.6, tz: -0.6 }).box(0, 3.3, -4.4, 0.3, 2.6, 2.2, color, { td: 1.1, tz: -0.7 });
    for (const x of [-1.1, 1.1]) g.wheel(x, 2, -5.9, 0.75, 1, DARK, 0x7fdcff, 0, 9);
  }

  private pod(g: Geo, color: number): void {
    for (const [x, z] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) g.box(x * 1.3, 0, z * 1.3, 0.24, 1.7, 0.24, STEEL, { tx: -x * 0.3, tz: -z * 0.3 });
    g.cone(0, 1.2, 0, 5.4, 1, 5.4, DARK, { n: 12 }).cone(0, 2.2, 0, 5.4, 3.4, 5.4, color, { tw: 2.6, td: 2.6, n: 12, foot: 0xf4f6fa }).cone(0, 5.6, 0, 1.8, 0.9, 1.8, HULL, { n: 9 });
    g.blob(0, 3, 1.7, 1.3, 1.3, 0.9, 0x27405f, { n: 8 });
  }

  // ---------- Núcleo ----------

  private buildHub(): void {
    const g = new Geo(this.tone), { x, y, z } = HUB, lamp = 0xffe9b0;
    g.place(x, y, z, 0, 1);
    g.cone(0, -34, 0, 10, 22, 10, STEEL, { tw: 18, td: 18, n: 16 }).cone(0, -12, 0, 26, 26, 26, HULL, { n: 20 }).cone(0, 14, 0, 26, 8, 26, 0xb9c3d4, { tw: 15, td: 15, n: 20 }).cone(0, 22, 0, 13, 26, 13, HULL, { n: 16 });
    g.blob(0, 45, 0, 22, 20, 22, 0xe6ebf3, { n: 16, rings: 8 }).cone(0, 64, 0, 1, 26, 1, STEEL, { tw: 0.3, td: 0.3, n: 6 }).blob(0, 89, 0, 1.6, 1.6, 1.6, 0xff5038, { lit: false, n: 6 });
    // Janelas acesas, em voltas
    for (const [h, r, n] of [[-7, 13.1, 26], [-1, 13.1, 26], [5, 13.1, 26], [28, 6.6, 12], [38, 6.6, 12]]) for (let i = 0; i < n; i++) {
      if ((i * 7 + h) % 5 === 0) continue;
      const a = (i / n) * 6.2832, c = Math.cos(a), s = Math.sin(a);
      g.place(x + c * r, y + h, z + s * r, c, s).box(0, 0, 0, 1.5, 1.7, 0.3, i % 4 ? lamp : 0x8fdcff, { lit: false });
    }
    // Braços até o anel da pista, e os painéis no alto
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.2832 + 0.2, c = Math.cos(a), s = Math.sin(a), up = i === 1 || i === 2 ? -12 : -7;
      beam(g, [x + c * 11, y - 5, z + s * 11], [x + c * 112, y + up, z + s * 112], 3.4, HULL);
      beam(g, [x + c * 11, y - 12, z + s * 11], [x + c * 90, y - 10, z + s * 90], 1.1, STEEL);
      g.place(x + c * 62, y - 9, z + s * 62, c, s).cone(0, -3.4, 0, 9, 7.4, 14, 0xc4cddb, { sq: 4, n: 12, tw: 7, td: 12 });
      g.box(0, -0.6, 7.2, 5, 1.2, 0.3, lamp, { lit: false });
    }
    for (const q of [-1, 1]) this.panel(g, [x + q * 30, y + 33, z], [1, 0, 0], [0, 0.6, 0.8], 34, 13, 8, 3);
    this.span(this.add(g, this.thin, 3), 0, 0);
    // Anel habitado, que gira em volta do núcleo
    const r = new Geo(this.tone), R = 44, N = 40, at = (i: number, k: number): P => { const a = (i / N) * 6.2832, q = (k / 8) * 6.2832; return [x + Math.cos(a) * (R + 4.2 * Math.cos(q)), y + 24 + 3.6 * Math.sin(q), z + Math.sin(a) * (R + 4.2 * Math.cos(q))]; };
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * 6.2832, core: P = [x + Math.cos(a) * R, y + 24, z + Math.sin(a) * R];
      for (let k = 0; k < 8; k++) r.quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), i % 5 === 0 ? 0xff9a4a : k === 0 || k === 7 ? 0xb9c3d4 : HULL, core);
      if (i % 5) r.place(core[0] + Math.cos(a) * 4.3, y + 23.2, core[2] + Math.sin(a) * 4.3, Math.cos(a), Math.sin(a)).box(0, 0, 0, 3.4, 1.4, 0.3, lamp, { lit: false });
    }
    for (let i = 0; i < 4; i++) { const a = i * 1.5708, c = Math.cos(a), s = Math.sin(a); beam(r, [x + c * 6, y + 24, z + s * 6], [x + c * 41, y + 24, z + s * 41], 2.2, STEEL); }
    this.rides.add('hub', r, { kind: 'turn', pivot: [x, y + 24, z], speed: 0.09 });
  }

  /** Painel solar: moldura e células douradas. `u` é o comprimento e `v` a altura. */
  private panel(g: Geo, c: P, u: P, v: P, w: number, h: number, nx: number, ny: number): void {
    const p = (a: number, b: number, out = 0): P => [c[0] + u[0] * a + v[0] * b + n[0] * out, c[1] + u[1] * a + v[1] * b + n[1] * out, c[2] + u[2] * a + v[2] * b + n[2] * out];
    const n: P = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], W = w / 2, H = h / 2;
    for (const o of [-0.12, 0.12]) {
      const core = p(0, 0, -o);
      g.quad(p(-W, -H, o), p(W, -H, o), p(W, H, o), p(-W, H, o), 0x24355e, core);
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const a = -W + ((i + 0.05) * w) / nx, b = -H + ((j + 0.05) * h) / ny, A = a + (w / nx) * 0.9, B = b + (h / ny) * 0.9, k = (i * 0.37 + j * 0.61) % 1, low = mix(GOLD, 0xb06a1c, 0.25 + k * 0.4), high = mix(GOLD, 0xffe9a0, 0.25 + k * 0.4);
        g.fade(p(a, b, o * 1.6), p(A, b, o * 1.6), p(A, B, o * 1.6), p(a, B, o * 1.6), [low, mix(low, high, 0.5), high, mix(low, high, 0.5)], core);
      }
    }
  }

  // ---------- Túnel de vidro ----------

  /** Vidros de um trecho, com reflexos claros nas quinas. */
  private panes(g: Geo, s: number, e: number, shape: [number, number][], color: number, skip?: (k: number) => boolean): void {
    for (let k = 0; k + 1 < shape.length; k++) {
      if (skip?.(k)) continue;
      const a = shape[k], b = shape[k + 1], bright = k % 3 === 1 ? 0xffffff : color;
      g.fade(this.point(s, ...a), this.point(e, ...a), this.point(e, ...b), this.point(s, ...b), [color, mix(color, 0, 0.5), bright, color], this.point(s, 0, 4));
    }
  }

  private buildTunnel(): void {
    const g = new Geo(), [a, b] = ORBIT.glass, hole = this.track.def.blocks![0];
    for (let s = a; s <= b; s += 13) {
      const end = s === a || s + 13 > b;
      this.arch(s, TUBE, end ? 1.5 : 0.55, end ? HULL : 0xe6edf6);
      this.arch(s + 0.5, TUBE.slice(1, -1).map(([x, y]) => [x * 0.965, y * 0.965]), 0.16, 0x8fe3ff, false);
      if (end && s !== a) break;
      // O satélite entrou pela esquerda: ali faltam vidros
      this.panes(g, s, s + 13, TUBE, 0x6fb6e6, (k) => k < 3 && s < hole.to + 6 && s + 13 > hole.from - 4);
      for (const k of [1, 3, 5, 7]) beam(this.at(s), this.point(s, ...TUBE[k]), this.point(s + 13, ...TUBE[k]), 0.24, 0xc4cddb);
    }
    this.glass(g, 0.17, a, b);
  }

  private glass(g: Geo, opacity: number, from: number, to: number): void {
    this.span(this.add(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, side: DoubleSide, forceSinglePass: true, depthWrite: false }), 15), from, to);
  }

  // ---------- Estufa ----------

  private buildGarden(): void {
    const g = new Geo(), [a, b] = ORBIT.garden, rnd = rng(77), greens = [0x3f9d4b, 0x58b04e, 0x2f8a55, 0x7cc05a];
    const step = (b - a) / 10;
    for (let i = 0; i <= 10; i++) {
      const s = a + i * step, end = i === 0 || i === 10;
      this.arch(s, VAULT, end ? 1.8 : 0.7, 0xf4f8f4);
      if (i === 10) break;
      this.panes(g, s, s + step, VAULT, 0x8fe0b4);
      for (const k of [1, 2, 3, 5, 6, 7]) beam(this.at(s), this.point(s, ...VAULT[k]), this.point(s + step, ...VAULT[k]), 0.26, 0xdfe9e2);
      // Lâmpadas de cultivo e plantas penduradas
      for (const q of [-1, 1]) {
        beam(this.at(s), this.point(s + 2, q * 12, 15), this.point(s + step - 2, q * 12, 15), 0.5, 0xffb3f0, false);
        this.hang(s + step / 2, q * 12, 14.6, (h) => { for (let k = 0; k < 4; k++) { const x = -5 + k * 3.4, l = 1.6 + rnd() * 2.6; h.cone(x, -l, 0, 0.1, l, 0.8, greens[k], { tw: 0.9, td: 0.9, n: 5 }); } });
      }
    }
    this.glass(g, 0.15, a, b);
    for (let s = a + 5; s < b - 3; s += 6.2) for (const q of [-1, 1]) {
      const r = rnd(), green = greens[Math.floor(rnd() * 4)];
      this.hang(s, q * (21.5 + rnd() * 3), 0.1, (h) => {
        if (r < 0.4) leafyTree(h, 6 + rnd() * 3, 4.4 + rnd(), green, 0x8a6238);
        else if (r < 0.65) palmTree(h, rnd, 0x9a7148, [0x4caf57, 0x66bf58], 0x1d6b35);
        // Prateleiras de hortaliças
        else for (let y = 0; y < 3; y++) { h.box(0, 0.6 + y * 1.7, 0, 5.4, 0.22, 1.8, 0xf4f8f4); for (let k = 0; k < 5; k++) h.blob(-2.1 + k * 1.05, 0.75 + y * 1.7, 0, 0.95, 0.75, 1.3, [0x7cc05a, 0xe8503c, 0x58b04e, 0xffc13c][(k + y) % 4], { n: 5, rings: 3 }); for (const x of [-2.6, 2.6]) if (!y) h.box(x, 0, 0, 0.16, 4.6, 0.16, STEEL); }
      });
      this.hang(s + 3, q * (16.4 + rnd() * 1.4), 0.1, (h) => {
        if (rnd() < 0.5) rosette(h, rnd, 0.2, 8, 1.9, 1, 0.3, green, 0x1d5b35);
        else h.blob(0, -0.3, 0, 2.2, 1.7, 2, green, { top: [0xff8fc0, 0xffd257, 0xffffff][Math.floor(rnd() * 3)], lump: 0.08 });
      });
    }
  }

  // ---------- Painéis solares ----------

  private buildSolar(): void {
    const t = this.track, [a, b] = ORBIT.solar;
    for (let s = a + 24, i = 0; s < b - 6; s += 27, i++) for (const q of [-1, 1]) {
      const off = q * (31 + ((i * 7) % 3) * 5), c = this.point(s, off, 7 + ((i * 5) % 4) * 2);
      if (this.nearest(c[0], c[2]) < 27) continue;
      t.at(s, here);
      const h = Math.hypot(here.tx, here.tz), u: P = [here.tx / h, 0, here.tz / h], out: P = [(-u[2] * q), 0, u[0] * q], lean = 0.5;
      const g = this.at(s);
      this.panel(g, c, u, [out[0] * lean, Math.sqrt(1 - lean * lean), out[2] * lean], 23, 17, 6, 4);
      beam(g, this.point(s, q * 14.6, -2), [c[0], c[1] - 3, c[2]], 0.9, HULL);
      beam(g, [c[0] - u[0] * 10, c[1], c[2] - u[2] * 10], [c[0] + u[0] * 10, c[1], c[2] + u[2] * 10], 0.7, STEEL);
    }
  }

  // ---------- Baixa gravidade ----------

  private buildFloat(): void {
    const g = new Geo(this.tone), rnd = rng(19), rows = 12;
    for (const b of this.track.def.bumps!) {
      const at = (i: number, x: number): P => { const s = b - BUMP.half + (2 * BUMP.half * i) / rows; return this.point(s, x, this.track.bumpAt(s) + 0.04); };
      for (let i = 0; i < rows; i++) for (let k = 0; k < 8; k++) {
        const x = -CURB + k * 2, stripe = ((i >> 1) + (k < 4 ? k : 7 - k)) % 2;
        g.quad(at(i, x), at(i, x + 2), at(i + 1, x + 2), at(i + 1, x), stripe ? 0xb06cff : 0xf1e6ff, [at(i, x)[0], -900, at(i, x)[2]], false);
      }
      for (const q of [-1, 1]) for (let i = 0; i < rows; i++) { const s = b - BUMP.half + i, p = this.point(s, q * CURB), e = this.point(s + 1, q * CURB); g.quad(p, e, at(i + 1, q * CURB), at(i, q * CURB), 0x6a3fb0, this.point(b, 0), false); }
      // Portal de luz em volta da lombada
      const hoop: [number, number][] = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [-Math.cos(a) * 15, Math.sin(a) * 12.5]; });
      this.arch(b, hoop, 0.9, HULL);
      this.arch(b - 0.6, hoop.map(([x, y]) => [x * 0.95, y * 0.95]), 0.3, 0xc08bff, false);
    }
    this.add(g, this.solid, 1);
    // Caixas, pedras e ferramentas que flutuam e giram devagar
    for (let s = ORBIT.float[0] - 30, i = 0; s < 2330; s += 15, i++) {
      const q = i % 2 ? -1 : 1, p = this.point(s, q * (19 + rnd() * 16), -3 + rnd() * 13), h = new Geo(this.tone).place(p[0], p[1], p[2], rnd() - 0.5, 1), k = 1.4 + rnd() * 1.8;
      if (i % 3 === 0) h.blob(0, -k / 2, 0, k * 1.6, k * 1.2, k * 1.3, 0x8d8296, { n: 7, lump: 0.12, crisp: 0.5 });
      else if (i % 3 === 1) h.box(0, -k / 2, 0, k, k, k, GOLD).box(0, -k * 0.1, 0, k * 1.04, k * 0.2, k * 1.04, DARK);
      else h.cone(0, -k * 0.7, 0, k * 0.7, k * 1.4, k * 0.7, 0xe6ebf3, { n: 9 }).cone(0, -k * 0.2, 0, k * 0.74, k * 0.3, k * 0.74, 0xe8412f, { n: 9 });
      this.rides.add('float', h, { kind: 'turn', pivot: p, speed: 0.25 + rnd() * 0.25, amp: 0.7, rim: [rnd() * 6, 0] }, 2);
    }
  }

  // ---------- Mergulho ----------

  /** Brilho da reentrada: línguas de fogo rentes às muretas. */
  private buildFlame(): void {
    const pos: number[] = [], uv: number[] = [], [a, b] = ORBIT.dive;
    for (const q of [-1, 1]) for (const [x, X, h] of [[14.6, 16.2, 5.2], [14.9, 19, 3.2]]) for (let s = a + 50; s < b - 20; s += 8) {
      const v = (z: number, top: number) => { pos.push(...this.point(z, q * (top ? X : x), top ? h : -0.6)); uv.push(z, top, smooth(a + 50, a + 170, z) * smooth(b - 20, b - 110, z)); };
      v(s, 0); v(s + 8, 0); v(s + 8, 1); v(s, 0); v(s + 8, 1); v(s, 1);
    }
    this.flame = glow(pos, uv, this.sky2, `
      float z = vAt.x * .16 + uTime * 9., n = .5 + .28 * sin(z) + .22 * sin(z * 2.3 + vAt.y * 3.) + .16 * sin(z * .37 + 1.);
      float k = pow(1. - vAt.y, 1.3) * smoothstep(vAt.y - .15, vAt.y + .5, n) * vAt.z;
      gl_FragColor = vec4(mix(vec3(1., .3, .06), vec3(1., .62, .24), k * k) * k * .62, 1.);`);
    this.flame.renderOrder = 14;
    this.scene.add(this.flame);
  }

  /** Nuvens em volta da parte baixa, todas em um desenho. */
  private buildClouds(): void {
    const g = new Geo({ dir: LIGHT.dir, sun: [0.36, 0.3, 0.24], shade: [0.72, 0.78, 0.9] }).place(0, 0, 0), rnd = rng(31), spots: Matrix4[] = [];
    for (const [x, y, z, w, h] of [[0, 0, 0, 30, 10], [13, -1, 4, 20, 8], [-14, -1, -3, 22, 8], [4, 3, -6, 17, 9]]) g.blob(x, y, z, w, h, w * 0.75, 0xe9f1fb, { n: 10, rings: 5, top: 0xffffff, foot: 0xa9c0e6, lump: 0.05 });
    for (let i = 0; i < 230 && spots.length < 95; i++) {
      const s = 2330 + rnd() * 760, off = (rnd() < 0.5 ? -1 : 1) * (34 + rnd() ** 1.5 * 190), p = this.point(s, off), k = 0.7 + rnd() * 1.1, near = this.nearest(p[0], p[2]);
      if (near < 24 + 16 * k) continue;
      spots.push(new Matrix4().compose(new Vector3(p[0], 8 + rnd() * 20 + Math.min(12, near * 0.05), p[2]), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), rnd() * 6.28), new Vector3(k, k * 0.8, k)));
    }
    // Um tapete mais baixo, que passa sob a pista
    for (let s = 2380; s < 3140; s += 27) { const p = this.point(s, (rnd() - 0.5) * 40); spots.push(new Matrix4().compose(new Vector3(p[0], p[1] - 24 - rnd() * 6, p[2]), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), rnd() * 6.28), new Vector3(1.5, 0.8, 1.5))); }
    this.clouds = new InstancedMesh(g.build(), new MeshBasicMaterial({ vertexColors: true }), spots.length);
    spots.forEach((m, i) => this.clouds.setMatrixAt(i, m));
    this.clouds.frustumCulled = false;
    this.clouds.renderOrder = 4;
    this.scene.add(this.clouds);
  }

  // ---------- Elevador ----------

  private buildLifts(): void {
    const [a, b] = ORBIT.lift;
    for (let s = a + 24; s < b - 10; s += 47) {
      this.arch(s, [[-15.6, -5], [-15.6, 11], [-11, 14.5], [11, 14.5], [15.6, 11], [15.6, -5]], 0.9, HULL);
      this.arch(s - 0.6, [[-10.5, 13.9], [10.5, 13.9]], 0.3, 0x5cc8ff, false);
    }
    for (const [i, [s, off]] of LIFTS.entries()) {
      const g = this.at(s), [x, y, z] = this.point(s, off);
      // Três cabos do fundo das nuvens até o alto, com anéis de guia
      for (let k = 0; k < 3; k++) { const q = k * 2.0944; beam(g, [x + Math.cos(q) * 5, -40, z + Math.sin(q) * 5], [x + Math.cos(q) * 5, 330, z + Math.sin(q) * 5], 0.55, k ? 0xc4d6ea : 0x8fdcff, k > 0); }
      for (let h = -10; h < 240; h += 26) for (let k = 0; k < 6; k++) { const q = k * 1.0472, r = q + 1.0472; beam(g, [x + Math.cos(q) * 6, h, z + Math.sin(q) * 6], [x + Math.cos(r) * 6, h, z + Math.sin(r) * 6], 0.7, STEEL); }
      beam(g, this.point(s, Math.sign(off) * 14.6, -2.4), [x, y - 2.4, z], 2, HULL);
      const c = new Geo(this.tone).place(x, y - 26, z, 1, 0);
      c.cone(0, 0, 0, 8, 8, 8, 0xf4f6fa, { n: 12, foot: 0xb9c3d4 }).cone(0, 8, 0, 8, 2.4, 8, 0xff9a4a, { tw: 4, td: 4, n: 12 }).cone(0, -2, 0, 4, 2, 4, 0xff9a4a, { tw: 8, td: 8, n: 12 });
      c.cone(0, 3, 0, 8.2, 2.4, 8.2, 0xffe9b0, { n: 12, lit: false });
      this.rides.add('lift', c, { kind: 'lift', pivot: [x, y, z], phase: i * 2.1, speed: 0.32, amp: 95 }, 95);
    }
  }

  // ---------- Obstáculos e placas ----------

  private buildWrecks(): void {
    const rnd = rng(57);
    for (const b of this.track.def.blocks!) {
      const side = b.l < -CURB ? -1 : 1;
      if (b.kind === 'satellite') this.wreck(b, side); else this.meteors(b, side, rnd);
      // Barreira acesa na frente, com setas para o lado livre
      const mid = (b.from + b.to) / 2, g = this.at(b.from);
      for (let x = Math.max(0.3, side > 0 ? b.l : -b.r); x < 13; x += 1.3) {
        const k = Math.floor(x / 1.3) % 2;
        g.quad(this.point(b.from - 0.1, side * x, 0.45), this.point(b.from - 0.1, side * (x + 1.3), 0.45), this.point(b.from - 0.1, side * (x + 1.3), 1.05), this.point(b.from - 0.1, side * x, 1.05), k ? 0xffffff : ORANGE, this.point(mid, side * x, 0.7), false);
      }
      for (const back of [100, 60, 30]) for (const q of [-1, 1]) this.hang(b.from - back, q * 13.3, 0, (h) => {
        // De frente para quem vem
        const [x, y, z] = h.origin;
        this.track.at(b.from - back, here);
        h.place(x, y, z, -here.tx, -here.tz).box(0, 0, 0, 0.16, 1, 0.16, STEEL).box(0, 0.9, 0, 2.3, 1.7, 0.12, ORANGE, { lit: false });
        for (const o of [-0.55, 0.25]) h.box((o + 0.35) * side, 1.75, 0.1, 0.36, 0.65, 0.08, 0x1c1e26, { tx: -0.4 * side, lit: false }).box((o - 0.05) * side, 1.1, 0.1, 0.36, 0.65, 0.08, 0x1c1e26, { tx: 0.4 * side, lit: false });
      });
    }
  }

  /** Satélite partido: corpo dourado amassado no meio da pista e uma asa solar torta até a mureta. */
  private wreck(b: Block, side: number): void {
    const p = this.point((b.from + b.to) / 2, side * 3.6), g = this.at(b.from);
    this.track.at(b.from, here);
    g.far = false;
    g.place(p[0], p[1], p[2], here.tx, here.tz);
    g.box(0, 0, 0, 5.6, 3.1, 5.2, GOLD, { tw: 4.8, td: 4.4, tx: 0.4, top: 0xffdf8a }).box(-side * 0.4, 0.6, -2.4, 3.4, 1.7, 0.5, 0x39425a).box(0.3, 3.1, 0.2, 2.6, 0.8, 2.6, HULL, { tw: 1.8 });
    g.cone(-side * 0.6, 3.6, -0.6, 0.8, 1, 0.8, STEEL, { tw: 4.2, td: 4.2, tz: -0.8, n: 12 });
    for (let i = 0; i < 6; i++) g.box(-2.4 + i * 0.95, 0, -2.9 + (i % 2) * 0.3, 0.6, 0.3 + (i % 3) * 0.2, 0.5, i % 2 ? STEEL : GOLD, { tw: 0.3 });
    const a = this.point(b.from + 3, side * 6.4, 1.4), c = this.point(b.from + 4.5, side * 14.6, 2.4), mid: P = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2], l = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const u: P = [(c[0] - a[0]) / l, (c[1] - a[1]) / l, (c[2] - a[2]) / l], h = Math.hypot(here.tx, here.tz), k = 0.34;
    this.panel(g, mid, u, [-(here.tx / h) * k, Math.sqrt(1 - k * k), -(here.tz / h) * k], l + 1, 4.6, 5, 2);
    beam(g, a, c, 0.5, STEEL);
  }

  /** Meteoros: rochas escuras com brasas, ainda quentes. */
  private meteors(b: Block, side: number, rnd: () => number): void {
    const g = this.at(b.from);
    g.far = false;
    const rock = (x: number, z: number, w: number) => {
      const p = this.point(b.from + z, side * x), a = rnd() * 6.28, c = mix(0x6b5a62, 0x8d7a72, rnd());
      g.place(p[0], p[1], p[2], Math.cos(a), Math.sin(a)).blob(0, -w * 0.18, 0, w, w * 0.95, w * 0.95, c, { n: 8, rings: 5, lump: 0.1, crisp: 0.45, foot: 0xff7a2a });
      for (let i = 0; i < 6; i++) { const q = i * 1.05 + a, y = w * (0.18 + 0.4 * rnd()); g.blob(Math.cos(q) * w * 0.42, y, Math.sin(q) * w * 0.4, w * 0.2, w * 0.13, w * 0.2, i % 2 ? 0xffb347 : 0xff6a1e, { n: 5, rings: 3, lit: false }); }
    };
    for (const [x, z, w] of [[2.2, 2.4, 3.4], [5.4, 4, 5], [9.6, 3.6, 4.6], [13, 4.6, 3.6], [3.2, 6, 2.6], [7.6, 6.6, 2.6]]) rock(x, z, w);
  }

  private iceSign(g: Geo): void {
    g.box(0, 0, 0, 0.16, 1, 0.16, STEEL).box(0, 0.9, 0, 2.2, 1.8, 0.12, 0x2f8fe0, { lit: false });
    // Floco de neve
    const [x, y, z] = g.origin, f = g.spot([0, 0, 1]);
    for (let i = 0; i < 3; i++) { const a = i * 1.0472 + 0.5236, c = Math.cos(a) * 0.65, s = Math.sin(a) * 0.65; beam(g, g.spot([-c, 1.8 - s, 0.12]), g.spot([c, 1.8 + s, 0.12]), 0.16, 0xffffff, false); }
    g.place(x, y, z, f[0] - x, f[2] - z);
  }

  // ---------- Satélites em volta ----------

  private buildCraft(): void {
    const g = new Geo(LIGHT).place(0, 0, 0, 0, 1);
    g.box(0, -1.2, 0, 2.6, 2.6, 3.4, GOLD).cone(0, 1.4, 0, 0.6, 1, 0.6, HULL, { tw: 3, td: 3, n: 10 }).box(0, -0.6, 1.8, 1.2, 1.2, 0.4, 0x7fdcff, { lit: false });
    for (const q of [-1, 1]) { this.panel(g, [q * 7.4, 0, 0], [1, 0, 0], [0, 0.3, 0.954], 10, 3.6, 5, 2); g.box(q * 2, -0.1, 0, 2, 0.2, 0.2, STEEL); }
    this.craft = new Shoal(g.build(), new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), ORBITS.length);
    this.scene.add(this.craft.mesh);
  }
}

/** Rota de cada satélite: ponto do meio (x, y, z), direção e comprimento do caminho. */
const ORBITS: [number, number, number, number, number, number][] = [
  [124, 100, 10, 0, -1, 300], [50, 96, 0, 0, 1, 260], [138, 88, 40, 0.1, 1, 240], [210, 150, 20, -1, 0.2, 340],
  [385, 112, -60, 0, -1, 320], [-10, 108, -110, 0.3, -1, 260], [-300, 118, -120, -0.4, 1, 300], [40, 88, 300, -1, 0.1, 420],
];

/** Malha que só soma luz. `at`: três valores por ponto, lidos em `vAt` pelo desenho `code`. */
function glow(pos: number[], at: number[], uniforms: Record<string, { value: number | Vector3 }>, code: string): Mesh {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aAt', new BufferAttribute(new Float32Array(at), 3));
  return new Mesh(g, new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true, blending: AdditiveBlending,
    vertexShader: 'attribute vec3 aAt; varying vec3 vAt; void main() { vAt = aAt; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uTime, uDive; varying vec3 vAt; void main() { ${code} }`,
  }));
}

/** Mapa da Terra que se repete: vermelho é terra firme, verde é a secura (e as cidades, à noite) e azul são as nuvens. */
function planet(): CanvasTexture {
  const S = 512, [c, x] = canvas(S, S), img = x.createImageData(S, S), rnd = rng(5);
  // Ruído suave que emenda nas bordas
  const layer = (n: number) => {
    const v = Array.from({ length: n * n }, () => rnd());
    return (u: number, w: number) => {
      const a = u * n, b = w * n, i = Math.floor(a), j = Math.floor(b), f = smooth(0, 1, a - i), g = smooth(0, 1, b - j), at = (p: number, q: number) => v[(((q % n) + n) % n) * n + (((p % n) + n) % n)];
      return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
    };
  };
  const L = [5, 11, 23, 47, 96].map(layer), D = [9, 37].map(layer), C = [6, 13, 29, 61, 120].map(layer), W = layer(5);
  const sum = (l: typeof L, u: number, w: number) => l.reduce((t, f, i) => t + f(u, w) / 2 ** i, 0) / 1.94;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = i / S, w = j / S, o = (j * S + i) * 4, twist = W(u, w) * 0.16;
    img.data[o] = 255 * smooth(0.575, 0.61, sum(L, u, w));
    img.data[o + 1] = 255 * (D[0](u, w) * 0.6 + D[1](u, w) * 0.4);
    // Nuvens esticadas e torcidas, como em volta de ciclones
    img.data[o + 2] = 255 * smooth(0.55, 0.76, sum(C, u + twist, w + twist * 0.7));
    img.data[o + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const here = newSample(), space = new Color().setHex(VOID, LinearSRGBColorSpace), air = new Color().setHex(BLUE, LinearSRGBColorSpace);
