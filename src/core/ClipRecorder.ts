import { tr } from '@/ui/language';

/** A video of one combo, ready to watch or hand on */
export interface Clip { blob: Blob; /** 0 when it is no combo */ links: number; score: number; /** Without the dot */ kind: 'mp4' | 'webm' }

/** Seconds of plain riding before the recording starts over: a clip has at most this much before its combo */
const LEAD = 8;
/** Seconds kept after the combo is banked */
const TAIL = 1.6;
/** Seconds after which a combo is too long to keep */
const LONGEST = 75;
/** A single trick is not worth a clip */
const LINKS = 2;
const WIDEST = 1280, FPS = 30, BITS = 6_000_000;
const TITLE = 'Amman Skateboard Legend';

/** mp4 first: it is what a phone's photo album takes */
const KINDS = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];

/** Draws the game's picture small enough to record, and hands out recorders for it */
export class ClipCamera {
  private readonly canvas = document.createElement('canvas');
  private readonly pen = this.canvas.getContext('2d', { alpha: false });
  private picture: MediaStream | null = null;
  private due = 0;

  constructor(private readonly game: HTMLCanvasElement, private readonly sound: () => MediaStream | null) {}

  static get kind(): string | null {
    if (typeof MediaRecorder === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype)) return null;
    return KINDS.find((k) => MediaRecorder.isTypeSupported(k)) ?? null;
  }

  recorder(): MediaRecorder | null {
    const mimeType = ClipCamera.kind;
    if (!mimeType || !this.pen || !this.game.width) return null;
    // Even sides: the usual encoders refuse odd ones
    const scale = Math.min(1, WIDEST / this.game.width), even = (n: number) => 2 * Math.round((n * scale) / 2);
    const w = even(this.game.width), h = even(this.game.height);
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.picture ??= this.canvas.captureStream(FPS);
    try { return new MediaRecorder(new MediaStream([...this.picture.getVideoTracks(), ...(this.sound()?.getAudioTracks() ?? [])]), { mimeType, videoBitsPerSecond: BITS }); } catch { return null; }
  }

  /** Call straight after the game has drawn: its picture is gone once the browser has shown it */
  draw(dt: number, words: string | null): void {
    if (!this.pen || (this.due -= dt) > 0) return;
    this.due = Math.max(0, this.due + 1 / FPS);
    const { pen, canvas: { width: w, height: h } } = this, unit = h / 100;
    pen.drawImage(this.game, 0, 0, w, h);
    pen.fillStyle = '#f7eedc';
    pen.strokeStyle = 'rgba(23, 19, 15, 0.75)';
    pen.lineJoin = 'round';
    const write = (text: string, x: number, y: number, size: number) => {
      pen.font = `700 ${size * unit}px "Barlow Condensed", Tajawal, "Arial Narrow", sans-serif`;
      pen.lineWidth = size * unit * 0.22;
      pen.strokeText(text, x, y);
      pen.fillText(text, x, y);
    };
    pen.textAlign = 'left';
    write(TITLE, 3 * unit, h - 3 * unit, 4);
    pen.textAlign = 'center';
    if (words) write(words, w / 2, h * 0.2, 11);
  }
}

/** Makes a video of what is on the screen from now until it is told to finish */
export class ClipShoot {
  private rec: MediaRecorder | null = null;

  constructor(private readonly camera: Pick<ClipCamera, 'recorder' | 'draw'>) {}

  get running(): boolean { return this.rec !== null; }

  /** False when this browser cannot. `done` gets null when nothing came of it */
  start(links: number, score: number, done: (clip: Clip | null) => void): boolean {
    const rec = this.camera.recorder();
    if (!rec) return false;
    let over = false;
    const end = (clip: Clip | null) => {
      if (this.rec === rec) this.rec = null;
      if (!over) { over = true; done(clip); }
    };
    rec.onerror = () => end(null);
    rec.ondataavailable = ({ data }) => end(data.size ? { blob: data, links, score, kind: rec.mimeType.includes('mp4') ? 'mp4' : 'webm' } : null);
    try { rec.start(); } catch { return false; }
    this.rec = rec;
    return true;
  }

  /** Once a frame, straight after the picture is drawn */
  draw(dt: number): void { if (this.rec) this.camera.draw(dt, null); }

  finish(): void {
    const { rec } = this;
    this.rec = null;
    if (rec && rec.state !== 'inactive') rec.stop();
  }

  /** Nobody wants it any more */
  drop(): void {
    if (this.rec) this.rec.ondataavailable = this.rec.onerror = null;
    this.finish();
  }
}

/** Keeps the best combo of this visit as a video. One recording runs at a time, and starts over while nothing happens */
export class ClipRecorder {
  best: Clip | null = null;
  private rec: MediaRecorder | null = null;
  private age = 0;
  /** The combo under way began while this recording ran */
  private whole = false;
  private kept: { links: number; score: number } | null = null;
  private tail = 0;
  private broken = false;
  private coming = false;

  constructor(private readonly camera: Pick<ClipCamera, 'recorder' | 'draw'>, private readonly onClip: (c: Clip) => void = () => {}) {}

  get recording(): boolean { return this.rec !== null; }
  /** There is a clip, or it is being put together this very moment */
  get any(): boolean { return this.best !== null || this.coming; }

  /** Once a frame while the player rides, after the picture is drawn */
  update(dt: number, comboOpen: boolean, plain: boolean): void {
    if (this.broken) return;
    if (this.kept && (this.tail -= dt) <= 0) this.finish();
    if (!this.rec) this.start(comboOpen);
    if (!this.rec) return;
    this.age += dt;
    if (!comboOpen && !this.kept) this.whole = true;
    if (!this.kept && ((!comboOpen && plain && this.age > LEAD) || this.age > LONGEST)) { this.stop(); return; }
    this.camera.draw(dt, this.kept ? `${tr(`${this.kept.links} trick combo`)}  +${this.kept.score.toLocaleString('en')}` : null);
  }

  banked(links: number, score: number): void {
    if (!this.rec || !this.whole || links < LINKS || score <= Math.max(this.best?.score ?? 0, this.kept?.score ?? 0)) return;
    this.kept = { links, score };
    this.tail = TAIL;
  }

  /** The riding stops: a combo just banked is kept, anything else is dropped */
  stop(): void {
    if (this.kept) { this.finish(); return; }
    const rec = this.rec;
    this.clear();
    if (rec && rec.state !== 'inactive') rec.stop();
  }

  private start(comboOpen: boolean): void {
    const rec = this.camera.recorder();
    if (!rec) { this.broken = true; return; }
    rec.onerror = () => { if (this.rec === rec) this.clear(); };
    try { rec.start(); } catch { this.broken = true; return; }
    this.rec = rec;
    this.age = 0;
    this.whole = !comboOpen;
  }

  private finish(): void {
    const rec = this.rec!, { links, score } = this.kept!;
    this.clear();
    this.coming = true;
    rec.ondataavailable = ({ data }) => {
      this.coming = false;
      if (data.size === 0) return;
      this.best = { blob: data, links, score, kind: rec.mimeType.includes('mp4') ? 'mp4' : 'webm' };
      this.onClip(this.best);
    };
    if (rec.state !== 'inactive') rec.stop();
  }

  private clear(): void {
    this.rec = null;
    this.kept = null;
    this.whole = false;
  }
}
