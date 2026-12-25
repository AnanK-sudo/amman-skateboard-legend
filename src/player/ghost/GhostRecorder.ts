import type { SkaterAnimState } from '../SkaterModel';
import { C, CHANNELS, FLAG, HZ, WIDTH, between, wrap, writeRow } from './channels';
import { MAX_SAMPLES, type Recording } from './ghostFormat';

/** Writes a run down as it is ridden. One buffer for the life of the game: nothing is allocated while riding */
export class GhostRecorder {
  private readonly rows = new Int32Array(MAX_SAMPLES * WIDTH);
  private samples = 0;
  private words = new Map<string, number>();
  private origin = { x: 0, y: 0, z: 0 };
  private skin = '';
  private stance = '';
  private last = new Float64Array(WIDTH);
  private now = new Float64Array(WIDTH);
  private readonly at = new Float64Array(WIDTH);
  private lastTime = 0;
  /** Nothing led up to the next frame: the start, a retry, a trip across town */
  private fresh = true;
  /** The next sample has to say so */
  private cutDue = false;

  start(origin: { x: number; y: number; z: number }, skin: string, stance: string): void {
    this.origin = { x: origin.x, y: origin.y, z: origin.z };
    this.skin = skin;
    this.stance = stance;
    this.samples = 0;
    this.words = new Map([['', 0]]);
    this.fresh = true;
    this.cutDue = false;
  }

  /** The rider is about to be put somewhere else */
  cut(): void { this.fresh = this.cutDue = true; }

  /** The rider at this many seconds into the run. Samples fall on their own beat, between the frames */
  record(time: number, look: SkaterAnimState, score: number): void {
    if (this.samples >= MAX_SAMPLES) return;
    writeRow(this.now, look, score, this.origin, this.word);
    for (let t = this.samples / HZ; t <= time && this.samples < MAX_SAMPLES; t = this.samples / HZ) {
      if (this.fresh || time <= this.lastTime) this.at.set(this.now);
      else between(this.last, this.now, Math.max(0, (t - this.lastTime) / (time - this.lastTime)), this.at);
      this.keep();
    }
    [this.last, this.now] = [this.now, this.last];
    this.lastTime = time;
    this.fresh = false;
  }

  /** The finished run; null when there is too little of it to play */
  finish(score: number): Recording | null {
    if (this.samples < 2) return null;
    return { score, skin: this.skin, stance: this.stance, words: [...this.words.keys()], samples: this.samples, rows: this.rows.slice(0, this.samples * WIDTH) };
  }

  private keep(): void {
    const row = this.samples++ * WIDTH;
    for (let c = 0; c < WIDTH; c++) this.rows[row + c] = CHANNELS[c].kind === 'angle' ? wrap(this.at[c]) : Math.round(this.at[c]);
    if (this.cutDue) this.rows[row + C.flags] |= FLAG.cut;
    this.cutDue = false;
  }

  private readonly word = (text: string): number => {
    const known = this.words.get(text);
    if (known !== undefined) return known;
    this.words.set(text, this.words.size);
    return this.words.size - 1;
  };
}
