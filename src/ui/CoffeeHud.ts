import { el } from './dom';
import { CUPS } from '@/progression/coffee/CoffeeShift';

export interface OrderView { name: string; /** Metres still to go */ metres: number; /** Which way it is on the screen, radians clockwise from straight ahead */ turn: number; cups: number; heat: number; earned: number; deliveries: number; /** On this tray so far */ tips: number; /** Shown instead of the wages for a moment */ news: string }

export const jd = (n: number): string => `JD ${n.toFixed(2)}`;

/** Under the clock during a shift: where to, how far and which way, the cups that are left and how hot they are */
export class CoffeeHud {
  private readonly arrow = el('i.order-arrow');
  private readonly name = el('b');
  private readonly metres = el('span');
  private readonly cups = Array.from({ length: CUPS }, () => el('i.cup'));
  private readonly heat = el('i');
  private readonly heatName = el('small');
  private readonly money = el('em');
  private readonly root = el('div.hud-order.hud-card', null, this.arrow, el('div.order-to', null, this.name, this.metres), el('div.order-cups', null, ...this.cups), el('div.order-heat', null, this.heat), this.heatName, this.money);
  private written = '';

  constructor(parent: Element | null = document.querySelector('#hud .hud-top')) {
    this.root.hidden = true;
    parent?.append(this.root);
  }

  /** null hides it */
  show(o: OrderView | null): void {
    if (this.root.hidden !== !o) this.root.hidden = !o;
    if (!o) return;
    this.arrow.style.rotate = `${o.turn.toFixed(2)}rad`;
    const heat = Math.round(o.heat * 40) / 40, key = [o.name, Math.round(o.metres), o.cups, heat, o.earned, o.deliveries, o.tips, o.news].join();
    if (key === this.written) return;
    this.written = key;
    this.name.textContent = o.name;
    this.metres.textContent = `${Math.round(o.metres)} m`;
    this.cups.forEach((c, i) => c.classList.toggle('gone', i >= o.cups));
    this.heat.style.scale = `${heat} 1`;
    this.heatName.textContent = heat >= 1 ? 'Hot' : heat > 0 ? 'Cooling' : 'Cold';
    this.root.classList.toggle('cooling', heat < 1);
    this.root.classList.toggle('news', o.news !== '');
    this.money.textContent = o.news || (o.tips ? `${jd(o.earned)} + ${jd(o.tips)} tips` : `${jd(o.earned)}, ${o.deliveries} delivered`);
  }
}
