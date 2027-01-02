import type { SkaterAnimState } from '@/player/SkaterModel';
import { FLAG } from '@/player/ghost/channels';
import type { FriendRider } from './FriendRider';
import { openLine, type Line } from './line';
import { VERSION, newCode, pack, readCombo, readHello, unpack, type Hello } from './wire';

/** off: alone. looking: waiting for the friend. riding: together. blocked: no connection possible. old: one of the two has an older game */
export type FriendState = 'off' | 'looking' | 'riding' | 'blocked' | 'old';
/** Moments sent a second */
const RATE = 20;

export interface FriendEvents { changed(state: FriendState, before: FriendState): void; combo(points: number): void }

/** Two friends in the same town, each in their own game */
export class FriendRide {
  state: FriendState = 'off';
  code = '';
  private line: Line | null = null;
  private since = 0;
  private cutDue = false;
  private turn = 0;

  constructor(private readonly rider: Pick<FriendRider, 'add' | 'dress' | 'leave'>, private readonly me: () => Omit<Hello, 'version'>, private readonly on: FriendEvents, private readonly open = openLine) {}

  /** With a code from a link, or a new one to send. */
  async start(code = newCode()): Promise<void> {
    this.stop();
    const turn = ++this.turn;
    this.code = code;
    this.to('looking');
    const mine = () => turn === this.turn;
    try {
      const line = await this.open(code, {
        here: () => { if (mine()) this.greet(); },
        gone: () => { if (!mine()) return; this.rider.leave(); this.to('looking'); },
        row: (d) => { const s = mine() && this.state === 'riding' ? unpack(d) : null; if (s) this.rider.add(s); },
        say: (d) => { if (mine()) this.hear(d); },
        blocked: () => { if (mine() && this.state === 'looking') this.to('blocked'); },
      });
      if (!mine()) { line.close(); return; }
      this.line = line;
      // They may have come while the line was being made
      this.greet();
    } catch (err) {
      console.warn('[friend]', String(err));
      if (mine()) this.to('blocked');
    }
  }

  stop(): void {
    this.turn++;
    this.line?.close();
    this.line = null;
    this.rider.leave();
    this.to('off');
  }

  /** The rider has other clothes, another board or stance */
  greet(): void { this.line?.say({ version: VERSION, ...this.me() }); }

  /** The next moment has nothing to do with the one before */
  cut(): void { this.cutDue = true; }

  combo(points: number): void { if (this.state === 'riding') this.line?.say({ combo: points }); }

  /** Every frame, with the rider as drawn */
  update(delta: number, look: SkaterAnimState): void {
    if (this.state !== 'riding' || !this.line) return;
    this.since += delta;
    if (this.since < 1 / RATE && !this.cutDue) return;
    this.since = this.cutDue ? 0 : this.since % (1 / RATE);
    this.line.row(pack(Math.round(performance.now()), look, this.cutDue ? FLAG.cut : 0));
    this.cutDue = false;
  }

  private hear(data: unknown): void {
    const points = readCombo(data);
    if (points !== null) { if (this.state === 'riding') this.on.combo(points); return; }
    const hello = readHello(data);
    if (!hello) return;
    if (hello.version !== VERSION) { this.to('old'); return; }
    this.rider.dress(hello);
    if (this.state === 'riding') return;
    this.to('riding');
    this.greet();
  }

  private to(state: FriendState): void {
    if (state === this.state) return;
    const before = this.state;
    this.state = state;
    this.on.changed(state, before);
  }
}
