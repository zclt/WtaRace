// Controles de toque. Cada botão imita uma tecla (data-key), então o jogo trata toque e teclado do mesmo jeito.
const HOLD = /^Arrow/;

/** Tela de toque é o meio principal de uso: celular ou tablet. */
export const HANDHELD = matchMedia('(pointer: coarse)').matches;
export const touching = (): boolean => document.body.classList.contains('touch');

export class Touch {
  private readonly fingers = new Map<number, HTMLElement>();
  private readonly pad = document.getElementById('touch')!;

  constructor(press: (code: string) => void) {
    const { pad, fingers } = this;
    this.use(HANDHELD);
    // Em aparelhos com os dois, vale o último usado.
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.use(true); }, true);
    addEventListener('keydown', (e) => { if (/^(Arrow|Key[WASD]$)/.test(e.code)) this.use(false); });

    pad.addEventListener('pointerdown', (e) => {
      const b = this.under(e);
      if (!b) return;
      if (HOLD.test(b.dataset.key!)) { fingers.set(e.pointerId, b); this.paint(); } else press(b.dataset.key!);
    });
    // O dedo pode escorregar de um botão a outro sem levantar; fora deles, vale o último.
    addEventListener('pointermove', (e) => {
      if (!fingers.has(e.pointerId)) return;
      const b = this.under(e);
      if (b && b !== fingers.get(e.pointerId) && HOLD.test(b.dataset.key!)) { fingers.set(e.pointerId, b); this.paint(); }
    });
    for (const type of ['pointerup', 'pointercancel'] as const) {
      addEventListener(type, (e) => { if (fingers.delete(e.pointerId)) this.paint(); });
    }
    // Sem zoom, menu ou seleção ao segurar o dedo.
    pad.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    pad.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  has(code: string): boolean {
    for (const b of this.fingers.values()) if (b.dataset.key === code) return true;
    return false;
  }

  clear(): void { this.fingers.clear(); this.paint(); }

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
