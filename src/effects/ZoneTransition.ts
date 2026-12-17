import { el } from '@/ui/dom';

const HOLD = 650;
const FADE = 200;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Covers the screen with the name of where you are going while the rider is moved there */
export class ZoneTransition {
  private readonly name = el('b');
  private readonly note = el('span');
  private readonly root = el('div.cover', null, this.name, this.note);
  private active = false;

  constructor() { document.body.appendChild(this.root); }

  /** work runs once nothing can be seen */
  async play(name: string, note: string, work: () => void): Promise<void> {
    this.active = true;
    this.name.textContent = name;
    this.note.textContent = note;
    this.root.classList.add('on');
    await wait(FADE);
    work();
    await wait(HOLD);
    this.root.classList.remove('on');
    this.active = false;
  }

  get isActive(): boolean { return this.active; }
}
