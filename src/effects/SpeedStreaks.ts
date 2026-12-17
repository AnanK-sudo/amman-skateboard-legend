import { el } from '@/ui/dom';

const STREAKS = 26;
/** Seconds each set of lines stays */
const HOLD = 0.06;

/** Comic-book speed lines round the edge of the picture, at high speed only */
export class SpeedStreaks {
  private readonly canvas = el('canvas.hud-streaks', { width: 480, height: 270 });
  private readonly ctx = this.canvas.getContext('2d');
  private left = 0;
  private shown = false;

  constructor(hud: HTMLElement) { hud.prepend(this.canvas); }

  /** amount 0 to 1 */
  update(dt: number, amount: number): void {
    const on = amount > 0.02;
    if (on !== this.shown) { this.shown = on; if (!on) this.canvas.style.opacity = '0'; }
    if (!on || !this.ctx) return;
    this.canvas.style.opacity = (amount * 0.55).toFixed(2);
    if ((this.left -= dt) > 0) return;
    this.left = HOLD;
    const c = this.ctx, { width: w, height: h } = this.canvas, reach = Math.hypot(w, h) / 2;
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#fff6e2';
    for (let i = 0; i < STREAKS; i++) {
      const a = Math.random() * Math.PI * 2, from = reach * (0.66 + Math.random() * 0.25), wide = 0.003 + Math.random() * 0.006;
      c.beginPath();
      c.moveTo(w / 2 + Math.cos(a) * from, h / 2 + Math.sin(a) * from);
      c.lineTo(w / 2 + Math.cos(a - wide) * reach, h / 2 + Math.sin(a - wide) * reach);
      c.lineTo(w / 2 + Math.cos(a + wide) * reach, h / 2 + Math.sin(a + wide) * reach);
      c.fill();
    }
  }
}
