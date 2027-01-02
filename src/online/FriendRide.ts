import type { SkaterAnimState } from '@/player/SkaterModel';
import { FLAG } from '@/player/ghost/channels';
import type { FriendRider } from './FriendRider';
import { openLine, type Line } from './line';
import { VERSION, newCode, pack, readCombo, readHello, unpack, type Hello } from './wire';

/** off: alone. looking: waiting for the friend. offline: waiting too, but without internet. riding: together. blocked: no connection possible. old: one of the two has an older game */
export type FriendState = 'off' | 'looking' | 'offline' | 'riding' | 'blocked' | 'old';
/** Moments sent a second */
const RATE = 20;
/** Away for longer than this, in milliseconds, a phone may have hung up for the page without telling it */
const AWAY = 3000;
/** Milliseconds until the next try when not even the library could be loaded */
const AGAIN = 8000;
/** After a failed connection: the next try, in milliseconds. Partly by chance, so that the two do not keep hanging up on each other */
const soon = (): number => 1000 + Math.random() * 2000;
/** Two who already rode together can connect, so for them it takes this many failures in a row to say it is not possible */
const SURE = 3;
/** A failure shows within 23 s. Quiet for longer, in milliseconds, means that nobody is there to connect to */
const QUIET = 30000;

export interface FriendEvents { changed(state: FriendState, before: FriendState): void; combo(points: number): void }

/** Two friends in the same town, each in their own game */
export class FriendRide {
  state: FriendState = 'off';
  code = '';
  private line: Line | null = null;
  private since = 0;
  private cutDue = false;
  private turn = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private met = false;
  private failed = 0;

  constructor(private readonly rider: Pick<FriendRider, 'add' | 'dress' | 'leave'>, private readonly me: () => Omit<Hello, 'version'>, private readonly on: FriendEvents, private readonly open = openLine) {}

  /** With a code from a link, or a new one to send. */
  async start(code = newCode()): Promise<void> {
    this.stop();
    this.code = code;
    await this.call();
  }

  stop(): void {
    this.hangUp();
    this.met = false;
    this.failed = 0;
    this.to('off');
  }

  /** Back from another app after this long. Sending the link is such a trip, and a phone stops the page for it */
  async back(away: number): Promise<void> {
    if (away < AWAY) return;
    if (this.state === 'looking' || this.state === 'offline' || this.state === 'blocked') return this.call();
    if (this.state !== 'riding' || !this.line) return;
    const turn = this.turn;
    if (!(await this.line.alive()) && turn === this.turn) await this.call();
  }

  /** There is internet again */
  async online(): Promise<void> { if (this.state === 'offline' && !this.line) await this.call(); }

  /** Waits for the friend under the same code, on a fresh connection */
  private async call(): Promise<void> {
    this.hangUp();
    const turn = this.turn, mine = () => turn === this.turn;
    // While it keeps failing the screen goes on saying so
    if (!navigator.onLine) this.to('offline');
    else if (this.state !== 'blocked') this.to('looking');
    else this.retry = setTimeout(() => { this.failed = 0; if (this.state === 'blocked') this.to('looking'); }, QUIET);
    try {
      const line = await this.open(this.code, {
        wanted: mine,
        here: () => { if (mine()) this.greet(); },
        // Calling again lets a friend whose phone dropped out find this side at once
        gone: () => { if (mine()) void this.call(); },
        row: (d) => { const s = mine() && this.state === 'riding' ? unpack(d) : null; if (s) this.rider.add(s); },
        say: (d) => { if (mine()) this.hear(d); },
        blocked: () => {
          if (!mine() || (this.state !== 'looking' && this.state !== 'blocked')) return;
          if (++this.failed >= (this.met ? SURE : 1)) this.to('blocked');
          clearTimeout(this.retry);
          this.retry = setTimeout(() => void this.call(), soon());
        },
        reach: (ok) => { if (!mine()) return; if (!ok && (this.state === 'looking' || this.state === 'blocked')) this.to('offline'); else if (ok && this.state === 'offline') this.to('looking'); },
      });
      if (!mine()) { line.close(); return; }
      this.line = line;
      // They may have come while the line was being made
      this.greet();
    } catch (err) {
      if (!mine()) return;
      console.warn('[friend]', String(err));
      this.to('offline');
      this.retry = setTimeout(() => void this.call(), AGAIN);
    }
  }

  private hangUp(): void {
    this.turn++;
    clearTimeout(this.retry);
    this.line?.close();
    this.line = null;
    this.rider.leave();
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
    this.met = true;
    this.failed = 0;
    clearTimeout(this.retry);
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
