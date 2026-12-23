// Suaviza o serrilhado depois do desenho pronto (FXAA): só mexe nos pixels de contorno, bem mais leve que o recurso do próprio vídeo.
import { BufferAttribute, BufferGeometry, type Camera, Mesh, type Scene, ShaderMaterial, Vector2, type WebGLRenderer, WebGLRenderTarget } from 'three';

export class Smoother {
  on = true;
  private readonly renderer: WebGLRenderer;
  private readonly target = new WebGLRenderTarget(1, 1, { stencilBuffer: false });
  private readonly mat = new ShaderMaterial({
    uniforms: { tex: { value: this.target.texture }, px: { value: new Vector2() } },
    depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 v; void main() { v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      uniform sampler2D tex; uniform vec2 px; varying vec2 v;
      float luma(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
      void main() {
        vec3 m = texture2D(tex, v).rgb;
        float a = luma(texture2D(tex, v + vec2(-px.x, px.y)).rgb), b = luma(texture2D(tex, v + px).rgb);
        float c = luma(texture2D(tex, v - px).rgb), d = luma(texture2D(tex, v + vec2(px.x, -px.y)).rgb), e = luma(m);
        float lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d)));
        gl_FragColor = vec4(m, 1.);
        if (hi - lo < max(.03, hi * .1)) return;
        // Direção do contorno; mistura os vizinhos ao longo dele
        vec2 dir = vec2(c + d - a - b, a + c - b - d);
        float k = 1. / (min(abs(dir.x), abs(dir.y)) + max((a + b + c + d) * .03125, .0078));
        dir = clamp(dir * k, -8., 8.) * px;
        vec3 p = .5 * (texture2D(tex, v - dir / 6.).rgb + texture2D(tex, v + dir / 6.).rgb);
        vec3 q = .5 * p + .25 * (texture2D(tex, v - dir * .5).rgb + texture2D(tex, v + dir * .5).rgb);
        float l = luma(q);
        gl_FragColor.rgb = l < lo || l > hi ? p : q;
      }`,
  });
  private readonly screen: Mesh;

  constructor(renderer: WebGLRenderer) {
    this.renderer = renderer;
    // Um triângulo que cobre a tela toda
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.screen = new Mesh(g, this.mat);
    this.screen.frustumCulled = false;
    // As contagens somam as duas passadas do quadro.
    renderer.info.autoReset = false;
  }

  resize(w: number, h: number): void {
    this.target.setSize(w, h);
    this.mat.uniforms.px.value.set(1 / w, 1 / h);
  }

  render(scene: Scene, camera: Camera): void {
    const r = this.renderer;
    r.info.reset();
    if (!this.on) { r.render(scene, camera); return; }
    r.setRenderTarget(this.target);
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(this.screen as unknown as Scene, camera);
  }
}
