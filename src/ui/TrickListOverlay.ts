import { TRICK_LIST, type Dir, type Family } from '@/player/tricks/catalog';

export class TrickListOverlay {
  private overlay: HTMLDivElement;
  private visible = false;

  constructor() {
    this.overlay = document.createElement('div');
    this.overlay.style.cssText = `
      position: absolute; top: 0; left: 0; width: 100%; height: 100%;
      background: rgba(13,13,13,0.9); display: none; flex-direction: column;
      align-items: center; justify-content: center; z-index: 140;
      font-family: Impact, 'Arial Black', sans-serif;
    `;

    const title = document.createElement('div');
    title.textContent = 'TRICK LIST';
    title.style.cssText = `font-size: 36px; color: #ff6b35; letter-spacing: 4px; margin-bottom: 24px;`;
    this.overlay.appendChild(title);

    const BUTTON: Partial<Record<Family, string>> = { flip: 'J (hold, release)', grab: 'L (air, hold)', grind: 'F (rail, A/D balance, Space or J out)', manual: 'Shift (W/S balance, Shift to end)' };
    const dirLabel = (d?: Dir) => (!d || d === 'none' ? '' : ` + ${d.split('').join('+')}`);
    const tricks: string[][] = [
      ['Space (hold, release)', 'Ollie', '50'],
      ...TRICK_LIST.filter(t => BUTTON[t.family] && !t.base && (t.family !== 'grind' || t.dir)).map(t => [`${BUTTON[t.family]}${dirLabel(t.dir)}`, t.name, String(t.score)]),
      ['Shift just before landing', 'Land in a manual', ''],
      ['Shift landing on a pipe', 'Revert', '100'],
      ['J again mid flip', 'Double, triple flip', 'x2.25 / x4'],
      ['Q / E (air)', 'Spin 180 to 900', 'x1.5 to x5'],
      ['K (quarter pipe air)', 'Backflip', '1000'],
      ['K + A or D (pipe air)', 'McTwist', '1500'],
      ['K riding up to the lip', 'Handplant', '800'],
      ['K (grinding)', 'Bluntslide', '800'],
      ['K (flat ollie)', 'Body Varial', '600'],
      ['Full special: K (pipe air)', 'Seven Hills', '4000'],
      ['Full special: K + A or D', 'Amman 900', '5000'],
      ['Full special: K to the lip', 'Citadel Plant', '3500'],
      ['Full special: K (grinding)', 'Downtown Darkslide', '3500'],
      ['Full special: K (flat ollie)', 'Qahwa Flip', '3000'],
      ['Hold Space landing', 'Absorb a big drop', ''],
      ['E (on foot)', 'Hop back on', ''],
      ['Right mouse', 'Look around', ''],
    ];

    const table = document.createElement('div');
    table.style.cssText = `display: grid; grid-template-columns: 270px 200px 120px; gap: 6px 16px; text-align: left; max-height: 70vh; overflow-y: auto; padding-right: 8px;`;

    // Header
    for (const h of ['KEY', 'TRICK', 'POINTS']) {
      const el = document.createElement('div');
      el.textContent = h;
      el.style.cssText = `font-size: 12px; color: #8b949e; letter-spacing: 2px; border-bottom: 1px solid #333; padding-bottom: 6px;`;
      table.appendChild(el);
    }

    for (const [key, name, pts] of tricks) {
      const keyEl = document.createElement('div');
      keyEl.textContent = key;
      keyEl.style.cssText = `font-size: 16px; color: #3fb950; padding: 4px 0;`;

      const nameEl = document.createElement('div');
      nameEl.textContent = name;
      nameEl.style.cssText = `font-size: 16px; color: #fff; padding: 4px 0;`;

      const ptsEl = document.createElement('div');
      ptsEl.textContent = pts;
      ptsEl.style.cssText = `font-size: 16px; color: #f778ba; padding: 4px 0;`;

      table.appendChild(keyEl);
      table.appendChild(nameEl);
      table.appendChild(ptsEl);
    }

    this.overlay.appendChild(table);

    const hint = document.createElement('div');
    hint.textContent = 'Press T to close';
    hint.style.cssText = `font-size: 12px; color: #555; margin-top: 24px; font-family: monospace;`;
    this.overlay.appendChild(hint);

    document.body.appendChild(this.overlay);
  }

  toggle(): void {
    this.visible = !this.visible;
    this.overlay.style.display = this.visible ? 'flex' : 'none';
  }

  get isVisible(): boolean { return this.visible; }
  hide(): void { this.visible = false; this.overlay.style.display = 'none'; }
}
