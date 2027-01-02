import { Screen } from './Screen';
import { button, el, partChips } from './dom';
import { Customization, PRESET_STYLES } from '@/player/Customization';
import type { Stance } from '@/player/anim/mirror';
import type { DeckDef } from '@/world/decks';
import type { SkinDef } from '@/player/skins';
import { STAT_KEYS, sheetOf } from '@/player/riderStats';

const DECK_W = 412, DECK_H = 92;

/** Rider, outfit, board and stance. The rider stands in view beside the panel and changes as you pick */
export class CustomizeMenu extends Screen {
  private readonly body = el('div');
  private readonly outfits: HTMLDivElement;
  private onClose: (() => void) | null = null;

  constructor(customization: Customization, onApply: () => void) {
    super('customize', 'Rider and board');
    const close = () => { this.hide(); this.onClose?.(); };
    this.setOnBack(close);

    this.outfits = el('div', null, el('h3', null, 'Outfit'), el('div.row', null, ...Object.entries(PRESET_STYLES).map(([name, style]) => {
      const dot = el('span');
      dot.style.cssText = `display: inline-block; width: 0.8em; height: 0.8em; margin-right: 0.5em; background: #${style.shirtColor.toString(16).padStart(6, '0')};`;
      return el('button.chip', { type: 'button', onclick: () => { customization.setPreset(name); onApply(); } }, dot, name[0].toUpperCase() + name.slice(1));
    })));
    this.outfits.dataset.presets = '';
    this.body.append(this.outfits);
    this.root.append(el('div.panel.wide', null, el('h2', null, 'Rider and board'), this.body, el('div.spacer'), button('Done', close)));
  }

  /** Phones: rider, board and stance one at a time. Once every row is in */
  splitParts(): void {
    const parts: { name: string; nodes: Element[] }[] = [{ name: 'Rider', nodes: [] }];
    for (const n of [...this.body.children]) {
      if (n.tagName === 'H3') parts.push({ name: n.textContent ?? '', nodes: [] });
      parts[parts.length - 1].nodes.push(n);
    }
    this.body.before(partChips(parts.filter((p) => p.nodes.length)));
  }

  setOnClose(cb: () => void): void { this.onClose = cb; }

  private skinRow: HTMLDivElement | null = null;
  /** Beside the panel, over the live picture, so it stays in view however far the panel is scrolled */
  private readonly card = el('div.rider-card');

  /** What this rider is like, next to the one they would replace */
  showRider(skin: SkinDef, had = skin): void {
    const { stats, trait } = sheetOf(skin.id), old = sheetOf(had.id).stats;
    this.card.replaceChildren(
      el('div.rider-name', null, el('b', null, skin.name), had === skin ? null : el('small', null, `next to ${had.name}`)),
      el('p', null, trait.text),
      el('div.rider-stats', null, ...STAT_KEYS.map((key) => {
        const now = stats[key], diff = now - old[key], bar = el('i');
        bar.style.setProperty('--both', `${Math.min(now, old[key]) * 10}%`);
        bar.style.setProperty('--most', `${Math.max(now, old[key]) * 10}%`);
        const stat = el('div', { title: `${now} of 10` }, el('span', null, key[0].toUpperCase() + key.slice(1)), el('em', null, diff ? `${diff > 0 ? '+' : '\u2212'}${Math.abs(diff)}` : ''), bar);
        stat.dataset.stat = key;
        if (diff) stat.className = diff > 0 ? 'up' : 'down';
        return stat;
      })),
    );
    this.root.append(this.card);
  }

  /** Outfits only tint the original skater, so they show for that one */
  /** onPick tells whether that rider could be loaded; if not, the one before stays picked */
  addSkinRow(skins: SkinDef[], equipped: string, onPick: (id: string) => Promise<boolean>): void {
    let riding = skins.find((s) => s.id === equipped) ?? skins[0], sure = riding, picks = 0, surest = 0;
    const sorry = el('p', { hidden: true });
    sorry.setAttribute('role', 'status');
    const tiles = skins.map((skin) => {
      const img = el('img', { alt: skin.name });
      img.style.visibility = 'hidden';
      const tile = el('button.tile', { type: 'button' }, img, skin.name);
      tile.dataset.skin = skin.id;
      // Looking at a rider compares before you pick; after picking, the one you had stays on the card
      tile.addEventListener('focus', () => this.showRider(skin, riding));
      tile.addEventListener('blur', () => this.showRider(riding));
      tile.addEventListener('click', () => {
        if (skin === riding) return;
        this.showRider(skin, riding);
        mark(skin);
        sorry.hidden = true;
        const n = ++picks;
        void onPick(skin.id).then((ok) => {
          if (ok) { if (n > surest) { sure = skin; surest = n; } return; }
          // Another one was picked meanwhile
          if (riding !== skin) return;
          mark(sure);
          this.showRider(sure);
          sorry.textContent = `${skin.name} could not be loaded. Try again with internet.`;
          sorry.hidden = false;
        });
      });
      return tile;
    });
    const mark = (skin: SkinDef) => {
      riding = skin;
      for (const t of tiles) {
        t.setAttribute('aria-pressed', String(t.dataset.skin === skin.id));
        // Where the keyboard starts
        t.toggleAttribute('data-first', t.dataset.skin === skin.id);
      }
      this.outfits.hidden = skin.character !== null;
    };
    this.skinRow = el('div.riders', null, ...tiles);
    this.body.prepend(el('h3', null, 'Rider'), this.skinRow, sorry);
    mark(riding);
    this.showRider(riding);
  }

  setSkinPortrait(id: string, url: string): void {
    const img = this.skinRow?.querySelector<HTMLImageElement>(`button[data-skin="${id}"] img`);
    if (img) { img.src = url; img.style.visibility = 'visible'; }
  }

  private decks: { def: DeckDef; tile: HTMLButtonElement; label: HTMLSpanElement }[] = [];
  private owned: () => string[] = () => [];
  private equippedDeck = '';

  /** Locked decks show what earns them and cannot be picked */
  addDeckRow(decks: DeckDef[], owned: () => string[], equipped: string, onPick: (id: string) => void): void {
    this.owned = owned;
    this.equippedDeck = equipped;
    this.decks = decks.map((def) => {
      const art = el('canvas', { width: DECK_W, height: DECK_H });
      const ctx = art.getContext('2d');
      if (ctx) def.paint(ctx, DECK_W, DECK_H);
      const label = el('span');
      const tile = el('button.tile', { type: 'button' }, art, label);
      tile.dataset.deck = def.id;
      tile.addEventListener('click', () => {
        this.equippedDeck = def.id;
        onPick(def.id);
        this.refreshDecks();
      });
      return { def, tile, label };
    });
    this.body.append(el('h3', null, 'Board'), el('div.decks', null, ...this.decks.map((d) => d.tile)));
    this.refreshDecks();
  }

  /** equipped: the board ridden now, when that changed somewhere else */
  refreshDecks(equipped = this.equippedDeck): void {
    this.equippedDeck = equipped;
    for (const { def, tile, label } of this.decks) {
      const unlocked = this.owned().includes(def.id);
      tile.disabled = !unlocked;
      tile.setAttribute('aria-pressed', String(def.id === this.equippedDeck));
      label.textContent = unlocked ? def.name : `${def.name}: ${def.hint}`;
    }
  }

  /** Regular rides left foot forward, goofy right foot forward */
  addStanceToggle(initial: Stance, onChange: (stance: Stance) => void): void {
    const chips = (['regular', 'goofy'] as const).map((stance) => {
      const chip = el('button.chip', { type: 'button' }, stance === 'regular' ? 'Regular, left foot first' : 'Goofy, right foot first');
      chip.dataset.stance = stance;
      chip.setAttribute('aria-pressed', String(stance === initial));
      chip.addEventListener('click', () => {
        for (const c of chips) c.setAttribute('aria-pressed', String(c === chip));
        onChange(stance);
      });
      return chip;
    });
    this.body.append(el('h3', null, 'Stance'), el('div.row', null, ...chips));
  }
}
