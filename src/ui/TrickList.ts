import { Screen } from './Screen';
import { button, el, withKeys } from './dom';
import { TRICK_LIST, type Dir, type Family } from '@/player/tricks/catalog';
import { BOOK } from '@/progression/TrickBook';

type Row = [keys: string, name: string, points: string | number];

const dirKeys = (d?: Dir) => (!d || d === 'none' ? '' : ` + ${d.split('').map((k) => `[${k}]`).join(' ')}`);
const fromCatalog = (family: Family, key: string): Row[] =>
  TRICK_LIST.filter((t) => t.family === family && !t.base && t.dir).map((t) => [`[${key}]${dirKeys(t.dir)}`, t.name, t.score]);

const GROUPS: [string, Row[]][] = [
  ['Ride', [
    ['[W]', 'Push. Let go and you keep rolling', ''], ['[C]', 'Cruise: holds your speed until you brake', ''], ['[S]', 'Brake', ''], ['[A] [D]', 'Steer', ''],
    ['[Space]', 'Ollie: hold, then let go', 50],
    ['[Q] [E]', 'Spin in the air, 180 to 900', 'x1.5 to x5'],
    ['[Space]', 'Hold it landing to soak up a drop', ''],
    ['[R]', 'Back to your last safe spot', ''],
    ['[Enter]', 'Bank the combo now', ''],
  ]],
  ['Flips', [...fromCatalog('flip', 'J'), ['[J] again', 'Double, then triple flip', 'x2.25, x4'], ['[A] + [J]', 'Another flip before landing: both count', 'x1.25'], ['[L]', 'After a flip: into a grab, and back with [J]', '']]],
  ['Grabs, in the air', fromCatalog('grab', 'L')],
  ['On flat ground', [...fromCatalog('step', 'L'), ['[A] + [L]', 'Hippie Jump Over: with a low rail in the way, the board rolls under', 800], ['[L]', 'Wallie, just before a low wall or ledge', 450], ['[L]', 'Wallplant, just before a tall wall: back the way you came', 600], ['[S] + [A] [D]', 'Powerslide, at speed', 150], ['[Q] [E]', 'Revert, any time: keeps the combo open', 100]]],
  ['Grinds, near a rail or ledge', [...fromCatalog('grind', 'F'), ['[L]', 'Change to another grind, with a direction or without', ''], ['[F]', 'Wall Ride, in the air beside a wall', 500], ['[J] [L]', 'Flip or grab off the wall', ''], ['[K]', 'Wall Flip, off the wall', 900], ['[K]', 'Bluntslide, in a grind', 800], ['[A] [D]', 'Balance', ''], ['[Space]', 'Pop out', '']]],
  ['On the edge of a ramp, riding straight up it', [...fromCatalog('stall', 'F'), ['[A] [D]', 'Balance', ''], ['Let go of [F]', 'Drop back in', ''], ['[Space] [J]', 'Jump or flip off the edge', '']]],
  ['In the air off a ramp', [['Nothing', 'You turn round and come down forward', 200], ['[A] [D]', 'At the edge: turn that way', ''], ['[S]', 'Stay straight and come down fakie', ''], ['[W]', 'Hold it on the curve to pump for speed', '']]],
  ['Manuals', [...fromCatalog('manual', 'Shift'), ['[W] [S]', 'Balance', ''], ['[L]', 'Pivot, round onto the other wheels', 200], ['[K]', 'One-Foot Manual: again puts it back', 250], ['[K]', 'One-Foot Nose Manual, in a nose manual', 300], ['[Shift]', 'Press as you land to link it', ''], ['[Shift]', 'Revert, landing on a pipe', 100]]],
  ['Big moves', [
    ['[K]', 'Backflip, off a quarter pipe', 1000], ['[K] + [A] [D]', 'McTwist, off a quarter pipe', 1500],
    ['[K] + [S]', 'Front Flip, off a quarter pipe', 1200], ['[K] + [S] [A]', 'Barrel Roll, off a quarter pipe', 1400],
    ['[K]', 'Handplant, riding up to the lip', 800], ['[K] + [A] [D]', 'Andrecht, riding up to the lip', 950], ['[K] + [S]', 'Eggplant, riding up to the lip', 1100], ['[K]', 'Body varial, in a flat ollie', 600],
    ['[K] + [S]', 'Ollie North, in a flat ollie: front foot off', 500], ['[K] + [A] [D]', 'Ollie South, in a flat ollie: back foot off', 500],
  ]],
  ['Special, with a full meter', [
    ['[K]', 'Seven Hills, off a quarter pipe', 4000], ['[K] + [A] [D]', 'Amman 900, off a quarter pipe', 5000],
    ['[K]', 'Citadel Plant, up to the lip', 3500], ['[K]', 'Downtown Darkslide, in a grind', 3500], ['[K]', 'Qahwa Flip, in a flat ollie', 3000],
  ]],
  ['Style', [
    ['', 'Finish early and land square: perfect', 'x1.25'], ['', 'Nearly bail: sketchy', 'x0.7'], ['', 'Ride into it fakie', 'x1.2'],
    ['', 'Mix tricks to raise the rank, D to S+', 'up to x1.5'], ['', 'Land six signature moves, never one twice in a row', 'free special'],
  ]],
  ['Traffic, downtown', [
    ['[F]', 'Fare Dodge: hold at the back of a bus, truck or Coaster', 250],
    ['[A] [D]', 'Balance on the bumper', ''], ['[Space]', 'Hold to swing out, let go to be slung past', ''],
    ['', 'Next Stop: still there when it pulls away again', 150],
    ['', 'Round the Block: hold on through a corner', 400],
    ['', 'Mirror Check: fast and close past a moving vehicle', '40 to 250'],
    ['', 'Right of Way: across its nose', '105 to 450'],
    ['', 'Third Lane: between two of them', '145 to 560'],
    ['', 'Afwan: fast and close past a person', 60],
  ]],
  ['On foot and the rest', [
    ['[W] [A] [S] [D]', 'Walk', ''], ['[Shift]', 'Run', ''], ['[E]', 'Back on the board, or just walk up to it', ''],
    ['[V]', 'Camera: close, far, film, rider\'s eyes', ''], ['Right mouse', 'Look around', ''], ['[Tab]', 'Next part of town', ''], ['[P]', 'Watch the last trick again', ''], ['[T]', 'This list', ''], ['[Esc]', 'Pause', ''],
  ]],
];

/** The trick a row is about: its name is what the row says first */
const byName = new Map(BOOK.map((t) => [t.name.toLowerCase(), t.id]));
export const trickOfRow = (name: string): string | undefined => byName.get(name.split(/[,:]/)[0].toLowerCase());
export const ROW_NAMES: readonly string[] = GROUPS.flatMap(([, rows]) => rows.map((r) => r[1]));

/** What thumbs do otherwise than fingers on keys. Null: that part is not on a phone */
const PHONE_GROUPS: Record<string, Row[]> = {
  Ride: [
    ['[W]', 'Push. You keep rolling after', ''], ['[S]', 'Brake', ''], ['[A] [D]', 'Steer', ''],
    ['[Space]', 'Hold, then let go: ollie', 50], ['[Space] [J]', 'Slide the thumb across: jump into a flip', ''],
    ['[A] [D]', 'Pushed in the air: spin, 180 to 900', 'x1.5 to x5'],
    ['[W]', 'As a direction for a trick: flick it', ''], ['[J] [L] [K]', 'Hold and flick that way: picks the trick too', ''],
    ['The score', 'Tap it to bank the combo now', ''], ['The street', 'Drag it to look around', ''],
  ],
  'On foot and the rest': [
    ['The stick', 'Walk. All the way is running', ''], ['Get on', 'Back on the board, from anywhere', ''],
    ['Pause', 'Other parts of town, camera, this list', ''],
  ],
};

export class TrickList extends Screen {
  /** phone: names what thumbs do, one part at a time */
  private readonly marks = new Map<string, HTMLElement>();
  private readonly tally = el('p.trick-tally');

  constructor(onDone: () => void, phone = false, private readonly landed: () => ReadonlySet<string> = () => new Set()) {
    super('tricks', 'Tricks and controls');
    this.setOnBack(onDone);
    this.backKeys = ['KeyT'];
    const done = button('Done', onDone);
    done.dataset.first = '';
    const columns = el('div.columns', null, ...GROUPS.map(([title, rows]) => [title, (phone && PHONE_GROUPS[title]) || rows] as const).map(([title, rows]) => el('section', null, el('h3', null, title),
      el('div.keys', null, ...rows.flatMap(([keys, name, pts]) => [
        el('span', null, ...withKeys(keys)), this.nameOf(name), el('span', null, typeof pts === 'number' ? pts.toLocaleString('en') : pts),
      ])))));
    columns.style.marginTop = '22px';
    let picks: HTMLElement | null = null;
    if (phone) {
      const parts = [...columns.children] as HTMLElement[];
      const chips = parts.map((_, i) => el('button.chip', { type: 'button', onclick: () => open(i) }, GROUPS[i][0].split(',')[0]));
      const open = (at: number) => parts.forEach((p, i) => { p.hidden = i !== at; chips[i].setAttribute('aria-pressed', String(i === at)); });
      open(0);
      picks = el('div.row.picks', null, ...chips);
    }
    this.root.append(el('div.panel', null,
      el('h2', null, 'Tricks and controls'),
      el('p', null, 'Link tricks before the bar runs out. Every different trick adds one to the multiplier, and repeats are worth half. A trick you lean on goes stale until you land others.'),
      this.tally,
      picks,
      columns,
      done,
    ));
  }

  private nameOf(name: string): HTMLElement {
    const node = el('span', null, name), id = trickOfRow(name);
    if (id) this.marks.set(id, node);
    return node;
  }

  show(): void {
    const landed = this.landed();
    for (const [id, node] of this.marks) node.classList.toggle('landed', landed.has(id));
    this.tally.textContent = `Trick book: ${BOOK.filter((t) => landed.has(t.id)).length} of ${BOOK.length} landed. Each new one pays JD 1`;
    super.show();
  }
}
