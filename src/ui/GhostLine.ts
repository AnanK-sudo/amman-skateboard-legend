import { el } from './dom';

/** Seconds between two readings: a number that flickers cannot be read */
const EVERY = 0.25;

/** Points ahead of or behind the ghost, right under the clock */
export class GhostLine {
  private readonly node = el('div.hud-ghost');
  private who = '';
  private wait = 0;

  constructor() { this.node.hidden = true; }

  start(who: string): void {
    // The clock is only there once the HUD is
    if (!this.node.isConnected) document.querySelector('#hud .hud-clock')?.after(this.node);
    this.who = who;
    this.wait = 0;
    this.hide();
  }

  hide(): void { if (!this.node.hidden) this.node.hidden = true; }

  update(delta: number, lead: number): void {
    this.wait -= delta;
    if (this.wait > 0 && !this.node.hidden) return;
    this.wait = EVERY;
    this.node.hidden = false;
    const text = lead === 0 ? `Level with ${this.who}` : `${lead > 0 ? '+' : '-'}${Math.abs(lead).toLocaleString('en')} on ${this.who}`;
    if (this.node.textContent === text) return;
    this.node.textContent = text;
    this.node.classList.toggle('ahead', lead > 0);
    this.node.classList.toggle('behind', lead < 0);
  }
}
