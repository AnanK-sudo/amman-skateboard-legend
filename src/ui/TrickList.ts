import { Screen } from './Screen';
import { button, el, withKeys } from './dom';
import { TRICK_LIST, type Dir, type Family } from '@/player/tricks/catalog';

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
  ['Flips', [...fromCatalog('flip', 'J'), ['[J] again', 'Double, then triple flip', 'x2.25, x4']]],
  ['Grabs, in the air', fromCatalog('grab', 'L')],
  ['Grinds, near a rail or ledge', [...fromCatalog('grind', 'F'), ['[F]', 'Wall Ride, in the air beside a wall', 500], ['[K]', 'Bluntslide, in a grind', 800], ['[A] [D]', 'Balance', ''], ['[Space]', 'Pop out', '']]],
  ['Manuals', [...fromCatalog('manual', 'Shift'), ['[W] [S]', 'Balance', ''], ['[Shift]', 'Press as you land to link it', ''], ['[Shift]', 'Revert, landing on a pipe', 100]]],
  ['Big moves', [
    ['[K]', 'Backflip, off a quarter pipe', 1000], ['[K] + [A] [D]', 'McTwist, off a quarter pipe', 1500],
    ['[K]', 'Handplant, riding up to the lip', 800], ['[K]', 'Body varial, in a flat ollie', 600],
  ]],
  ['Special, with a full meter', [
    ['[K]', 'Seven Hills, off a quarter pipe', 4000], ['[K] + [A] [D]', 'Amman 900, off a quarter pipe', 5000],
    ['[K]', 'Citadel Plant, up to the lip', 3500], ['[K]', 'Downtown Darkslide, in a grind', 3500], ['[K]', 'Qahwa Flip, in a flat ollie', 3000],
  ]],
  ['Traffic, downtown', [
    ['[F]', 'Fare Dodge: hold at the back of a bus, truck or Coaster', 250],
    ['[A] [D]', 'Balance on the bumper', ''], ['[Space]', 'Hold to swing out, let go to be slung past', ''],
    ['', 'Next Stop: still there when it pulls away again', 150],
    ['', 'Round the Block: hold on through a corner', 400],
    ['', 'Mirror Check: fast and close past a moving vehicle', '70 to 490'],
    ['', 'Right of Way: across its nose', '210 to 840'],
    ['', 'Third Lane: between two of them', '350 to 1,120'],
    ['', 'Afwan: fast and close past a person', 60],
  ]],
  ['On foot and the rest', [
    ['[W] [A] [S] [D]', 'Walk', ''], ['[Shift]', 'Run', ''], ['[E]', 'Back on the board, or just walk up to it', ''],
    ['Right mouse', 'Look around', ''], ['[Tab]', 'Next part of town', ''], ['[T]', 'This list', ''], ['[Esc]', 'Pause', ''],
  ]],
];

export class TrickList extends Screen {
  constructor(onDone: () => void) {
    super('tricks', 'Tricks and controls');
    this.setOnBack(onDone);
    this.backKeys = ['KeyT'];
    const done = button('Done', onDone);
    done.dataset.first = '';
    const columns = el('div.columns', null, ...GROUPS.map(([title, rows]) => el('section', null, el('h3', null, title),
      el('div.keys', null, ...rows.flatMap(([keys, name, pts]) => [
        el('span', null, ...withKeys(keys)), el('span', null, name), el('span', null, typeof pts === 'number' ? pts.toLocaleString('en') : pts),
      ])))));
    columns.style.marginTop = '22px';
    this.root.append(el('div.panel', null,
      el('h2', null, 'Tricks and controls'),
      el('p', null, 'Link tricks before the bar runs out. Every different trick adds one to the multiplier, and repeats are worth half.'),
      columns,
      done,
    ));
  }
}
