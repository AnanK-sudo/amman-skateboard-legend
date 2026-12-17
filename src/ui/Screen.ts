import { el } from './dom';

const STEPS: Record<string, [number, number]> = {
  ArrowDown: [0, 1], KeyS: [0, 1], ArrowUp: [0, -1], KeyW: [0, -1], ArrowRight: [1, 0], KeyD: [1, 0], ArrowLeft: [-1, 0], KeyA: [-1, 0],
};

/** How much worse a control off to the side is than one straight ahead */
const SIDEWAYS_COST = 2.5;

/**
 * A full-window screen. Arrow keys or W, A, S and D move between its controls, Enter presses, Escape goes back.
 * It reads the keyboard itself, because the game is stopped while one is up.
 */
export class Screen {
  readonly root: HTMLDivElement;
  private _visible = false;
  private onBack: (() => void) | null = null;
  /** Keys besides Escape that also go back */
  protected backKeys: string[] = [];
  /** Where the keyboard was, to return to after a screen opened from this one */
  private lastFocus: HTMLElement | null = null;

  constructor(name: string, label: string) {
    this.root = el('div.screen');
    this.root.classList.add(`screen-${name}`);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', label);
    this.root.hidden = true;
    document.body.appendChild(this.root);
  }

  get isVisible(): boolean { return this._visible; }
  setOnBack(cb: () => void): void { this.onBack = cb; }

  show(): void {
    if (this._visible) return;
    this._visible = true;
    this.root.hidden = false;
    document.addEventListener('keydown', this.onKey);
    (this.lastFocus?.isConnected ? this.lastFocus : this.root.querySelector<HTMLElement>('[data-first]') ?? this.controls()[0])?.focus({ preventScroll: true });
  }

  hide(): void {
    if (!this._visible) return;
    this._visible = false;
    const at = document.activeElement as HTMLElement | null;
    this.lastFocus = this.root.contains(at) ? at : null;
    this.root.hidden = true;
    document.removeEventListener('keydown', this.onKey);
    at?.blur?.();
  }

  /** Next time, start from the top again */
  protected forgetFocus(): void { this.lastFocus = null; }

  private controls(): HTMLElement[] {
    return [...this.root.querySelectorAll<HTMLElement>('button, input')].filter((e) => !(e as HTMLButtonElement).disabled && e.getClientRects().length > 0);
  }

  private onKey = (e: KeyboardEvent): void => {
    if (e.code === 'Escape' || this.backKeys.includes(e.code)) {
      if (!this.onBack || e.repeat) return;
      e.preventDefault();
      // The press that closes this screen must not reach the one under it, or the game
      e.stopImmediatePropagation();
      this.onBack();
      return;
    }
    const at = document.activeElement as HTMLElement;
    // A gamepad's press comes as a made-up key event, which the browser does not turn into a click
    if (e.code === 'Enter' && !e.isTrusted && this.root.contains(at)) { at.click(); return; }
    const step = STEPS[e.code];
    if (!step) return;
    if (step[0] !== 0 && at instanceof HTMLInputElement && at.type === 'range') {
      if (e.isTrusted && e.code.startsWith('Arrow')) return;
      at[step[0] > 0 ? 'stepUp' : 'stepDown']();
      at.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const next = this.nearest(at, step[0], step[1]);
    e.preventDefault();
    next?.focus();
    next?.scrollIntoView({ block: 'nearest' });
  };

  /** The closest control in that direction, so columns and grids both work */
  private nearest(from: HTMLElement, dx: number, dy: number): HTMLElement | null {
    const all = this.controls();
    if (!this.root.contains(from)) return all[0] ?? null;
    const a = from.getBoundingClientRect();
    let best: HTMLElement | null = null, bestCost = Infinity;
    for (const c of all) {
      if (c === from) continue;
      const b = c.getBoundingClientRect();
      const along = dx ? ((b.left + b.right) - (a.left + a.right)) / 2 * dx : ((b.top + b.bottom) - (a.top + a.bottom)) / 2 * dy;
      if (along < 4) continue;
      // Gap between the two, sideways to the step; overlapping ones have none
      const gap = dx ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right);
      const cost = along + gap * SIDEWAYS_COST + (dx ? Math.abs(b.top - a.top) : Math.abs(b.left - a.left)) * 0.1;
      if (cost < bestCost) { best = c; bestCost = cost; }
    }
    return best;
  }
}
