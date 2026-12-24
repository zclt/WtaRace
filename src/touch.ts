// Controles de toque. Cada botão imita uma tecla (data-key), então o jogo trata toque e teclado do mesmo jeito.
// No modo de uma mão, um direcional circular faz as vezes das setas, com volante proporcional.
import { push, type Push } from './stick.ts';

const HOLD = /^Arrow/;

/** Tela de toque é o meio principal de uso: celular ou tablet. */
export const HANDHELD = matchMedia('(pointer: coarse)').matches;
export const touching = (): boolean => document.body.classList.contains('touch');
export const oneHand = (): boolean => document.body.classList.contains('onehand');
const IDLE: Push = { steer: 0, gas: false, brake: false };

export class Touch {
  private readonly fingers = new Map<number, HTMLElement>();
  private readonly pad = document.getElementById('touch')!;
  private readonly stick = document.getElementById('stick')!;
  private readonly knob = document.getElementById('knob')!;
  private thumb = -1; private cx = 0; private cy = 0; private reach = 1;
  private pushed = IDLE;

  constructor(press: (code: string) => void) {
    const { pad, fingers } = this;
    this.use(HANDHELD);
    // Em aparelhos com os dois, vale o último usado.
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.use(true); }, true);
    addEventListener('keydown', (e) => { if (/^(Arrow|Key[WASD]$)/.test(e.code)) this.use(false); });

    pad.addEventListener('pointerdown', (e) => {
      if (this.thumb < 0 && this.stick.contains(e.target as Node)) {
        const box = this.stick.getBoundingClientRect();
        this.thumb = e.pointerId;
        this.cx = box.x + box.width / 2; this.cy = box.y + box.height / 2; this.reach = box.width * 0.32;
        this.move(e);
        return;
      }
      const b = this.under(e);
      if (!b) return;
      if (HOLD.test(b.dataset.key!)) { fingers.set(e.pointerId, b); this.paint(); } else press(b.dataset.key!);
    });
    // O dedo pode escorregar de um botão a outro sem levantar; fora deles, vale o último.
    addEventListener('pointermove', (e) => {
      if (e.pointerId === this.thumb) { this.move(e); return; }
      if (!fingers.has(e.pointerId)) return;
      const b = this.under(e);
      if (b && b !== fingers.get(e.pointerId) && HOLD.test(b.dataset.key!)) { fingers.set(e.pointerId, b); this.paint(); }
    });
    for (const type of ['pointerup', 'pointercancel'] as const) {
      addEventListener(type, (e) => {
        if (e.pointerId === this.thumb) this.release();
        if (fingers.delete(e.pointerId)) this.paint();
      });
    }
    // Sem zoom, menu ou seleção ao segurar o dedo.
    pad.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    pad.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Volante do direcional, de -1 a 1. */
  get steer(): number { return this.pushed.steer; }

  has(code: string): boolean {
    if (code === 'ArrowUp' && this.pushed.gas || code === 'ArrowDown' && this.pushed.brake) return true;
    for (const b of this.fingers.values()) if (b.dataset.key === code) return true;
    return false;
  }

  clear(): void { this.fingers.clear(); this.release(); this.paint(); }

  /** O polegar pode sair do círculo sem soltar: vale a direção. */
  private move(e: PointerEvent): void {
    const x = (e.clientX - this.cx) / this.reach, y = (e.clientY - this.cy) / this.reach, k = 1 / Math.max(1, Math.hypot(x, y));
    this.pushed = push(x * k, y * k, this.pushed);
    this.knob.style.transform = `translate(${(x * k * this.reach).toFixed(1)}px, ${(y * k * this.reach).toFixed(1)}px)`;
    this.light();
  }

  private release(): void {
    this.thumb = -1;
    this.pushed = IDLE;
    this.knob.style.transform = '';
    this.light();
  }

  private light(): void {
    this.stick.classList.toggle('gas', this.pushed.gas);
    this.stick.classList.toggle('brake', this.pushed.brake);
  }

  private use(on: boolean): void {
    if (on !== touching()) document.body.classList.toggle('touch', on);
    if (!on) this.clear();
  }

  private under(e: PointerEvent): HTMLElement | null {
    return document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('#touch [data-key]') ?? null;
  }

  private paint(): void {
    const on = new Set(this.fingers.values());
    for (const b of this.pad.querySelectorAll<HTMLElement>('[data-key]')) b.classList.toggle('on', on.has(b));
  }
}

/** Tela cheia e deitada, onde o navegador deixa (o Safari do iPhone não deixa). Precisa partir de um toque. */
export function fullscreen(): void {
  const root = document.documentElement;
  if (!touching() || document.fullscreenElement || !root.requestFullscreen) return;
  root.requestFullscreen({ navigationUI: 'hide' })
    .then(() => (screen.orientation as ScreenOrientation & { lock?(o: string): Promise<void> }).lock?.('landscape'))
    .catch(() => { /* segue na janela normal */ });
}
