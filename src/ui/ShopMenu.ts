import { Screen } from './Screen';
import { jd } from './CoffeeHud';
import { button, el, partChips } from './dom';
import { DECKS } from '@/world/decks';
import { GEAR, PLACES, gearById, priceOf, type Place, type Worn } from '@/progression/shop/items';
import type { Wallet } from '@/progression/shop/Wallet';

const DECK_W = 412, DECK_H = 92;
const NAMES: Record<Place, string> = { head: 'Head', face: 'Face', neck: 'Neck', back: 'On the back', trail: 'Behind the board' };

export interface ShopHooks {
  /** Shows a rider with these on, bought or not */
  show: (look: { worn: Worn; board: string }) => void;
  /** The board that is ridden */
  board: () => string;
  ride: (board: string) => void;
  /** Something was bought, put on or taken off */
  changed: (bought: boolean) => void;
}

interface Tile { id: string; root: HTMLButtonElement; name: string; label: HTMLElement; price: HTMLElement }

/** Boards and things to wear. The first press tries something on, beside the panel; the second buys it */
export class ShopMenu extends Screen {
  private readonly money = el('b');
  private readonly say = el('p.shop-say');
  private readonly tiles: Tile[] = [];
  private readonly buy = button('', () => this.press(this.trying));
  /** Tried on and not owned yet */
  private trying: string | null = null;

  constructor(private readonly wallet: Wallet, private readonly hooks: ShopHooks, onDone: () => void, phone = false) {
    super('shop', 'Shop');
    this.setOnBack(onDone);
    const boards = DECKS.filter((d) => d.unlock.kind === 'price').map((d) => {
      const art = el('canvas', { width: DECK_W, height: DECK_H }), ctx = art.getContext('2d');
      if (ctx) d.paint(ctx, DECK_W, DECK_H);
      return this.tile(d.id, d.name, art);
    });
    const kinds = PLACES.map((place) => el('div.shop-kind', null, el('h3', null, NAMES[place]), el('div.shop-gear', null, ...GEAR.filter((g) => g.place === place).map((g) => {
      const swatch = g.color === undefined ? null : el('i.shop-trail');
      swatch?.style.setProperty('--trail', `#${g.color!.toString(16).padStart(6, '0')}`);
      return this.tile(g.id, g.name, swatch);
    }))));
    const shelf = [el('h3', null, 'Skateboards'), el('div.decks', null, ...boards)];
    this.root.append(el('div.panel', null,
      el('div.shop-head', null, el('h2', null, 'Shop'), this.money),
      this.say,
      phone ? partChips([{ name: 'To wear', nodes: kinds }, { name: 'Skateboards', nodes: shelf }]) : null,
      ...kinds,
      ...shelf,
      el('div.spacer'),
      el('div.shop-go', null, this.buy, button('Done', onDone)),
    ));
  }

  override show(): void {
    this.trying = null;
    this.forgetFocus();
    this.refresh();
    super.show();
  }

  override hide(): void {
    // What was only tried on goes back on its hook
    if (this.isVisible) { this.trying = null; this.hooks.show({ worn: this.wallet.worn, board: this.hooks.board() }); }
    super.hide();
  }

  private tile(id: string, name: string, art: HTMLElement | null): HTMLButtonElement {
    const label = el('span'), price = el('small'), root = el('button.tile', { type: 'button', onclick: () => this.press(id) }, art, label, price);
    root.dataset.item = id;
    this.tiles.push({ id, root, name, label, price });
    return root;
  }

  private press(id: string | null): void {
    if (!id) return;
    let bought = false;
    if (this.wallet.has(id)) { this.trying = null; this.use(id); }
    else if (this.trying !== id) this.trying = id;
    else if (this.wallet.buy(id)) { bought = true; this.trying = null; this.use(id); }
    if (this.trying === null) this.hooks.changed(bought);
    this.refresh();
  }

  private use(id: string): void { if (gearById(id)) this.wallet.wear(id); else this.hooks.ride(id); }

  private isOn(id: string): boolean { const g = gearById(id); return g ? this.wallet.worn[g.place] === id : this.hooks.board() === id; }

  private refresh(): void {
    const { trying, wallet } = this, gear = gearById(trying ?? undefined);
    this.money.textContent = jd(wallet.balance);
    for (const t of this.tiles) {
      const has = wallet.has(t.id), on = this.isOn(t.id), price = priceOf(t.id)!;
      t.label.textContent = t.name;
      t.price.textContent = on ? 'In use' : has ? 'Yours' : `JD ${price}`;
      t.root.setAttribute('aria-pressed', String(trying ? t.id === trying : on));
      t.root.classList.toggle('owned', has);
      t.root.classList.toggle('short', !has && wallet.short(t.id) > 0);
    }
    const name = this.tiles.find((t) => t.id === trying)?.name ?? '', short = trying ? wallet.short(trying) : 0;
    this.buy.hidden = !trying || short > 0;
    this.buy.textContent = trying ? `Buy ${name}, JD ${priceOf(trying)}` : '';
    this.say.textContent = !trying ? 'Wages, combos and goals all pay. Pick something to try it on.' : short > 0 ? `${jd(short)} short of ${name}.` : `${name}: press again to buy.`;
    this.hooks.show({ worn: gear ? { ...wallet.worn, [gear.place]: gear.id } : wallet.worn, board: trying && !gear ? trying : this.hooks.board() });
  }
}
