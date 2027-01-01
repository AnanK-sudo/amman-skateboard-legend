import { bar, STEP, STEPS, SWING, type Note } from './score';

/** How far ahead notes are handed to the sound card, and how often, in seconds */
const AHEAD = 0.5;
const EVERY = 0.1;
const FULL = 0.36;
/** Cutoff of the whole band: open while riding, as if from the next room behind a menu */
const OPEN = 16000;
const AWAY = 650;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/**
 * An endless tune, played by code: a darbuka and a drum machine, bass, a held chord and an oud.
 * A plucked string is computed once per pitch and then only replayed.
 */
export class Music {
  private ctx: BaseAudioContext | null = null;
  private out!: GainNode;
  private room!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private readonly strings = new Map<number, AudioBuffer>();
  private volume = 0;
  private away = true;
  private aside = 0;
  private feed: MediaStreamAudioDestinationNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private barNumber = 0;
  private nextBar = 0;
  private allowed = false;
  private intensity: number | null = null;

  /** Browsers stay silent until the player touches something: call it from the first key or click */
  unlock(): void {
    if (this.allowed) return;
    this.allowed = true;
    this.follow();
  }

  /** 0 to 1; 0 stops the band */
  setVolume(volume: number): void {
    this.volume = volume;
    this.level();
    this.follow();
  }

  /** 0 to 1 plays as much of the band as the skating deserves, null the song as written. Heard from the next bar */
  setIntensity(intensity: number | null): void { this.intensity = intensity; }

  /** Makes room for other music in the street: 0 not at all, 1 down to a murmur */
  setAside(aside: number): void {
    if (aside === this.aside) return;
    this.aside = aside;
    this.level();
  }

  private level(): void {
    if (this.ctx) this.out.gain.value = this.volume * FULL * (1 - 0.88 * this.aside);
  }

  /** Muffled behind a menu */
  setAway(away: boolean): void {
    if (away === this.away) return;
    this.away = away;
    if (this.ctx) this.room.frequency.setTargetAtTime(away ? AWAY : OPEN, this.ctx.currentTime, 0.25);
  }

  /** A hidden tab is silent */
  setHidden(hidden: boolean): void {
    const ctx = this.ctx;
    if (!(ctx instanceof AudioContext)) return;
    if (hidden) void ctx.suspend();
    else if (this.timer !== null) void ctx.resume();
  }

  /** Renders that many bars without a speaker, to check the sound */
  async render(bars: number): Promise<AudioBuffer> {
    const ctx = new OfflineAudioContext(2, Math.ceil((bars * STEPS * STEP + 1) * 44100), 44100);
    const band = new Music();
    band.volume = 1;
    band.away = false;
    band.build(ctx);
    for (let i = 0; i < bars; i++) band.play(bar(i + 8), i * STEPS * STEP + 0.05);
    return ctx.startRendering();
  }

  /** What the band plays, for a recording. Null while it has not started */
  tap(): MediaStream | null {
    if (!(this.ctx instanceof AudioContext)) return null;
    if (!this.feed) this.out.connect(this.feed = this.ctx.createMediaStreamDestination());
    return this.feed.stream;
  }

  private follow(): void {
    const on = this.allowed && this.volume > 0;
    if (on && this.timer === null) {
      if (!this.ctx) this.build(new AudioContext());
      void (this.ctx as AudioContext).resume();
      this.nextBar = this.ctx!.currentTime + 0.1;
      this.timer = setInterval(() => this.schedule(), EVERY * 1000);
    } else if (!on && this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
      void (this.ctx as AudioContext).suspend();
    }
  }

  private schedule(): void {
    const now = this.ctx!.currentTime;
    if (this.ctx!.state !== 'running') return;
    // The page slept: carry on from here rather than catching up all at once
    if (this.nextBar < now) this.nextBar = now + 0.05;
    while (this.nextBar < now + AHEAD) {
      this.play(bar(this.barNumber++, this.intensity), this.nextBar);
      this.nextBar += STEPS * STEP;
    }
  }

  private build(ctx: BaseAudioContext): void {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.level();
    this.room = ctx.createBiquadFilter();
    this.room.type = 'lowpass';
    this.room.frequency.value = this.away ? AWAY : OPEN;
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -16;
    glue.ratio.value = 4;
    this.room.connect(glue);
    glue.connect(this.out);
    this.out.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  private play(notes: Note[], start: number): void {
    for (const n of notes) {
      const t = start + (n.step + (n.step % 2 === 1 ? SWING : 0)) * STEP, length = (n.length ?? 1) * STEP;
      switch (n.voice) {
        case 'oud': this.oud(n.pitch!, t, n.level * 0.5); break;
        case 'bass': this.bass(n.pitch!, t, length, n.level * 0.42); break;
        case 'pad': this.pad(n.pitch!, t, length, n.level * 0.045); break;
        case 'kick': this.thump(t, 130, 44, 0.2, n.level * 0.75); break;
        case 'doum': this.thump(t, 165, 82, 0.22, n.level * 0.4); this.hiss(t, 'bandpass', 420, 2, 0.04, n.level * 0.2); break;
        case 'tek': this.hiss(t, 'bandpass', 2300, 3, 0.07, n.level * 0.5); this.hiss(t, 'bandpass', 5200, 1.5, 0.025, n.level * 0.16); break;
        case 'ka': this.hiss(t, 'bandpass', 1700, 4, 0.04, n.level * 0.45); break;
        case 'snare': this.hiss(t, 'highpass', 1400, 0.7, 0.13, n.level * 0.17); this.thump(t, 230, 160, 0.09, n.level * 0.22); break;
        case 'hat': this.hiss(t, 'highpass', 8000, 0.8, 0.035, n.level * 0.11); break;
      }
    }
  }

  private oud(pitch: number, t: number, level: number): void {
    const ctx = this.ctx!, source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = this.string(pitch);
    // Oud strings come in pairs, never quite in tune with each other
    const twin = ctx.createBufferSource();
    twin.buffer = source.buffer;
    twin.detune.value = 7;
    gain.gain.value = level;
    source.connect(gain);
    twin.connect(gain);
    gain.connect(this.room);
    source.start(t);
    twin.start(t + 0.006);
  }

  /** Karplus-Strong: a burst of noise going round a loop one wave long, losing its top each time */
  private string(pitch: number): AudioBuffer {
    const known = this.strings.get(pitch);
    if (known) return known;
    const rate = this.ctx!.sampleRate, period = rate / hz(pitch), n = Math.floor(period - 0.5), frac = period - 0.5 - n;
    const count = Math.round(rate * 1.1), buffer = this.ctx!.createBuffer(1, count, rate), y = buffer.getChannelData(0);
    let soft = 0;
    for (let i = 0; i < count; i++) {
      if (i <= n + 1) { soft += 0.45 * ((Math.random() * 2 - 1) - soft); y[i] = soft; continue; }
      const a = y[i - n] * (1 - frac) + y[i - n - 1] * frac, b = y[i - n - 1] * (1 - frac) + (y[i - n - 2] ?? 0) * frac;
      y[i] = 0.994 * 0.5 * (a + b);
    }
    for (let i = 0, end = Math.round(rate * 0.1); i < end; i++) y[count - 1 - i] *= i / end;
    this.strings.set(pitch, buffer);
    return buffer;
  }

  private bass(pitch: number, t: number, length: number, level: number): void {
    const ctx = this.ctx!, filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, t);
    filter.frequency.exponentialRampToValueAtTime(160, t + 0.18);
    this.envelope(gain, t, 0.008, length, 0.06, level);
    for (const [type, share] of [['sine', 1], ['triangle', 0.6]] as const) {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = type;
      osc.frequency.value = hz(pitch);
      g.gain.value = share;
      osc.connect(g);
      g.connect(filter);
      osc.start(t);
      osc.stop(t + length + 0.08);
    }
    filter.connect(gain);
    gain.connect(this.room);
  }

  private pad(pitch: number, t: number, length: number, level: number): void {
    const ctx = this.ctx!, filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    this.envelope(gain, t, 0.35, length, 0.5, level);
    for (const detune of [-8, 8]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = hz(pitch);
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + length + 0.55);
    }
    filter.connect(gain);
    gain.connect(this.room);
  }

  private envelope(gain: GainNode, t: number, attack: number, length: number, release: number, level: number): void {
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + attack);
    gain.gain.setValueAtTime(level, t + Math.max(attack, length));
    gain.gain.linearRampToValueAtTime(0, t + Math.max(attack, length) + release);
  }

  private thump(t: number, from: number, to: number, length: number, level: number): void {
    const ctx = this.ctx!, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length * 0.5);
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain);
    gain.connect(this.room);
    osc.start(t);
    osc.stop(t + length);
  }

  private hiss(t: number, type: BiquadFilterType, pitch: number, q: number, length: number, level: number): void {
    const ctx = this.ctx!, source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = this.noise;
    filter.type = type;
    filter.frequency.value = pitch;
    filter.Q.value = q;
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.room);
    source.start(t, Math.random() * 0.8);
    source.stop(t + length);
  }
}
