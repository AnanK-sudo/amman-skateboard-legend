import { echoOf, type Echo } from './hearing';

// Every sound is made in code with Web Audio: no files to load, no licences

/** Output at full volume, leaving room for several sounds at once */
const FULL = 0.9;
/** Metres between the joints in the paving, and between the two trucks */
const JOINT = 2.2;
const TRUCKS = 0.42;

/** The opening of Beethoven's Fur Elise, the tune Amman's gas sellers drive around with: [sixteenth, MIDI pitch, length] */
const GAS_TUNE: [number, number, number][] = [
  [0, 76, 1], [1, 75, 1], [2, 76, 1], [3, 75, 1], [4, 76, 1], [5, 71, 1], [6, 74, 1], [7, 72, 1], [8, 69, 2],
  [11, 60, 1], [12, 64, 1], [13, 69, 1], [14, 71, 2], [17, 64, 1], [18, 68, 1], [19, 71, 1], [20, 72, 2],
  [23, 64, 1], [24, 76, 1], [25, 75, 1], [26, 76, 1], [27, 75, 1], [28, 76, 1], [29, 71, 1], [30, 74, 1], [31, 72, 1], [32, 69, 2],
  [35, 60, 1], [36, 64, 1], [37, 69, 1], [38, 71, 2], [41, 64, 1], [42, 72, 1], [43, 71, 1], [44, 69, 3],
];
const GAS_STEP = 0.18;
/** Seconds from one start of the tune to the next, with a rest at the end */
const GAS_EVERY = 17;
/** Metres at which the truck can no longer be heard */
const GAS_REACH = 32;
/** Metres at which an engine is lost in the noise of the city */
const ENGINE_REACH = 26;
/** Firing strokes a second of a small diesel ticking over, and how many more before it changes up */
const IDLE = 27, REVS = 38;
/** m/s at which it changes gear */
const GEARS = [0, 2.4, 4.6, 9];
/** Metres at which a horn dies away */
const HORN_REACH = 45;

export interface RollSound { update: (speed: number) => void; stop: () => void }
export interface GrindSound { update: (speed: number) => void; stop: () => void }
export interface CitySound { update: (delta: number) => void; stop: () => void }
export interface TruckSound { /** Returns how close it is, 0 out of earshot to 1 beside it */ update: (distance: number, pan?: number) => number; stop: () => void }
export interface EngineSound { update: (distance: number, speed: number, delta: number, pan?: number) => void; stop: () => void }

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private street: GainNode | null = null;
  private walls: { delay: DelayNode; gain: GainNode }[] = [];
  private ceiling: AudioNode | null = null;
  private feed: MediaStreamAudioDestinationNode | null = null;
  private guest: MediaStream | null = null;
  private muted = false;
  private volume = 0.8;

  private getCtx(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume * FULL;
      // Holds a cheer on top of a landing on top of the rumble below the ceiling. Not a compressor: those flatten short hits
      const ceiling = this.ctx.createWaveShaper();
      ceiling.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.2) / 1.2);
      this.masterGain.connect(ceiling);
      ceiling.connect(this.ctx.destination);
      this.ceiling = ceiling;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  /** Where the board, the body and everything they knock on sounds: straight out, and off the walls on either side */
  private getStreet(): GainNode {
    if (this.street) return this.street;
    const ctx = this.getCtx(), street = this.street = ctx.createGain();
    street.connect(this.masterGain!);
    this.walls = [-1, 1].map((side) => {
      const delay = ctx.createDelay(0.5), dull = ctx.createBiquadFilter(), gain = ctx.createGain(), again = ctx.createGain();
      // Stone swallows the top of a sound, and each round trip swallows more
      dull.type = 'lowpass';
      dull.frequency.value = 4000;
      gain.gain.value = 0;
      again.gain.value = 0.3;
      street.connect(delay);
      delay.connect(dull);
      dull.connect(again);
      again.connect(delay);
      dull.connect(gain);
      gain.connect(this.panned(side * 0.7, this.masterGain!));
      return { delay, gain };
    });
    return street;
  }

  /** Metres to the nearest wall on the left and the right, null for none: the board comes back off them */
  setWalls(left: number | null, right: number | null): void {
    if (!this.ctx || this.muted) return;
    this.getStreet();
    const t = this.ctx.currentTime;
    [left, right].forEach((metres, i) => {
      const { delay, gain } = this.walls[i], { seconds, level }: Echo = echoOf(metres);
      gain.gain.setTargetAtTime(level, t, 0.15);
      // Silent, it can move at once; heard, it slides or it would click
      if (level > 0) delay.delayTime.setTargetAtTime(seconds, t, 0.2);
    });
  }

  /** A way out that leans to one ear, -1 left to 1 right */
  private panned(pan: number, into: AudioNode): StereoPannerNode {
    const node = this.getCtx().createStereoPanner();
    node.pan.value = pan;
    node.connect(into);
    return node;
  }

  /** Everything heard, for a recording, with the band in it: it plays in a context of its own */
  tap(band: MediaStream | null): MediaStream {
    const ctx = this.getCtx();
    if (!this.feed) this.ceiling!.connect(this.feed = ctx.createMediaStreamDestination());
    if (band && band !== this.guest) {
      this.guest = band;
      ctx.createMediaStreamSource(band).connect(this.feed);
    }
    return this.feed.stream;
  }

  private getOutput(): GainNode {
    this.getCtx();
    return this.masterGain!;
  }

  /** Two seconds of white noise, shared by everything that hisses */
  private white(): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const ctx = this.getCtx(), count = Math.round(ctx.sampleRate * 2);
    this.noiseBuffer = ctx.createBuffer(1, count, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < count; i++) data[i] = Math.random() * 2 - 1;
    return this.noiseBuffer;
  }

  /** 0 to 1 */
  setVolume(volume: number): void {
    this.volume = volume;
    this.muted = volume <= 0;
    if (this.masterGain) this.masterGain.gain.value = volume * FULL;
  }

  /** The tail cracking off the ground: a sharp snap, the knock of the wood, and a low push */
  playOlliePop(strength = 1): void {
    if (this.muted) return;
    this.hit('highpass', 2600, 0.7, 0.022, 0.5 * strength);
    this.hit('bandpass', 1150, 4, 0.06, 1.1 * strength);
    this.hit('bandpass', 520, 5, 0.08, 1 * strength);
    this.knock(210, 90, 0.09, 0.4 * strength);
  }

  /** The board turning through the air: one soft whip per half turn */
  playFlipSwoosh(): void {
    if (this.muted) return;
    for (const [delay, level] of [[0.02, 0.6], [0.13, 0.45], [0.23, 0.3]]) this.noise(delay, 0.14, 1500 - delay * 2200, 1.4, level);
  }

  /** Four wheels and the deck meeting the ground. intensity 0.3 for a hop, 1.3 for the biggest */
  playLand(intensity = 0.5): void {
    if (this.muted) return;
    const k = Math.min(1.3, intensity);
    this.knock(95 + 40 * k, 42, 0.12 + 0.1 * k, 0.75 * k);
    // Back truck a moment after the front one
    for (const delay of [0, 0.028]) {
      this.hit('bandpass', 900, 3, 0.05, 0.7 * k, delay);
      this.hit('bandpass', 2400, 2, 0.02, 0.3 * k, delay);
    }
    if (k > 0.8) this.noise(0.02, 0.35, 320, 0.7, 0.3 * k);
  }

  /** Wheels going sideways over paving: a dry bark that drops as it slows */
  playSlide(): void {
    if (this.muted) return;
    for (const [delay, pitch, level] of [[0, 1500, 0.5], [0.09, 1250, 0.45], [0.2, 1000, 0.35], [0.34, 800, 0.22]]) this.noise(delay, 0.2, pitch, 2.2, level);
  }

  /** Metal on metal: noise through the pipe's ringing pitches, opening with the clank of the trucks */
  playGrindLoop(): GrindSound | null {
    if (this.muted) return null;
    const ctx = this.getCtx(), t = ctx.currentTime;
    this.hit('bandpass', 3100, 12, 0.14, 1.2);
    this.hit('bandpass', 1900, 14, 0.18, 1.1);
    this.knock(240, 160, 0.07, 0.35);
    const source = this.loop();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.5, t + 0.05);
    const bands = [[640, 3, 0.5], [1480, 7, 0.8], [2350, 9, 0.7], [3900, 6, 0.35]].map(([pitch, q, level]) => {
      const filter = ctx.createBiquadFilter(), out = ctx.createGain();
      filter.type = 'bandpass';
      filter.frequency.value = pitch;
      filter.Q.value = q;
      out.gain.value = level;
      source.connect(filter);
      filter.connect(out);
      out.connect(gain);
      return { filter, pitch };
    });
    gain.connect(this.getStreet());
    source.start(t);
    return {
      update: (speed) => {
        const bend = 0.82 + 0.3 * Math.min(speed / 12, 1);
        for (const b of bands) b.filter.frequency.value = b.pitch * bend * (0.97 + Math.random() * 0.06);
      },
      stop: () => this.fadeOut(gain, source, 0.12),
    };
  }

  /** Urethane on stone: a rumble that rises with speed, and the wheels ticking over the joints in the paving */
  playRollLoop(): RollSound | null {
    if (this.muted) return null;
    const ctx = this.getCtx();
    const source = this.loop();
    const low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter();
    const body = ctx.createGain(), grit = ctx.createGain(), gain = ctx.createGain();
    low.type = 'lowpass';
    high.type = 'bandpass';
    high.Q.value = 0.8;
    gain.gain.value = 0;
    grit.gain.value = 0.3;
    source.connect(low);
    source.connect(high);
    low.connect(body);
    high.connect(grit);
    body.connect(gain);
    grit.connect(gain);
    gain.connect(this.getStreet());
    source.start(ctx.currentTime);
    let last = ctx.currentTime, along = 0;
    return {
      update: (speed) => {
        const ratio = Math.min(speed / 15, 1), now = ctx.currentTime;
        gain.gain.value = 0.55 * Math.sqrt(ratio);
        low.frequency.value = 130 + ratio * 420;
        high.frequency.value = 700 + ratio * 1300;
        along += speed * Math.min(0.1, now - last);
        last = now;
        if (along < JOINT || speed < 1) return;
        along %= JOINT;
        const level = 0.22 + 0.3 * ratio;
        for (const delay of [0, TRUCKS / speed]) this.hit('bandpass', 620 + Math.random() * 160, 3, 0.03, level, delay);
      },
      stop: () => this.fadeOut(gain, source, 0.08),
    };
  }

  /** The city behind everything: far traffic that swells and falls, with a bird, a horn or a motor now and then */
  playCity(): CitySound | null {
    if (this.muted) return null;
    const ctx = this.getCtx();
    const source = this.loop(), low = ctx.createBiquadFilter(), gain = ctx.createGain();
    low.type = 'lowpass';
    low.frequency.value = 260;
    gain.gain.value = 0;
    source.connect(low);
    low.connect(gain);
    gain.connect(this.getOutput());
    source.start(ctx.currentTime);
    let time = 0, next = 3;
    return {
      update: (delta) => {
        time += delta;
        gain.gain.value = Math.min(1, time / 3) * (0.085 + 0.035 * Math.sin(time * 0.21) + 0.02 * Math.sin(time * 0.53));
        if (time < next) return;
        next = time + 4 + Math.random() * 9;
        const pick = Math.random();
        if (pick < 0.55) this.bird();
        else if (pick < 0.8) this.horn();
        else this.noise(0, 4.5, 190, 1.2, 0.5);
      },
      stop: () => this.fadeOut(gain, source, 0.4),
    };
  }

  /** The gas seller's tune through the horn on his roof, louder the closer you are */
  playGasTruck(): TruckSound | null {
    if (this.muted) return null;
    const ctx = this.getCtx(), horn = ctx.createBiquadFilter(), gain = ctx.createGain();
    // A horn speaker has no bass and little top
    horn.type = 'bandpass';
    horn.frequency.value = 1500;
    horn.Q.value = 0.9;
    gain.gain.value = 0;
    horn.connect(gain);
    const out = this.panned(0, this.getOutput());
    gain.connect(out);
    let start = 0, next = -1;
    return {
      update: (distance, pan = 0) => {
        const near = Math.max(0, 1 - distance / GAS_REACH), now = ctx.currentTime;
        gain.gain.value = 0.9 * near * near;
        out.pan.value = pan;
        // Out of earshot it stops, and begins again when you come back
        if (near === 0) { next = -1; return 0; }
        if (next < 0) { start = now + 0.1; next = 0; }
        while (start + GAS_TUNE[next][0] * GAS_STEP < now + 0.2) {
          const [step, pitch, length] = GAS_TUNE[next];
          this.chime(horn, 440 * 2 ** ((pitch - 69) / 12), Math.max(now, start + step * GAS_STEP), length * GAS_STEP + 0.12);
          if (++next === GAS_TUNE.length) { next = 0; start = Math.max(now, start + GAS_EVERY); }
        }
        return near;
      },
      stop: () => {
        gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.1);
      },
    };
  }

  /** A diesel, louder the closer you are, its revs climbing and dropping back with every gear. pitch: 1 for a pickup, less for something bigger */
  playEngine(pitch = 1): EngineSound | null {
    if (this.muted) return null;
    const ctx = this.getCtx(), t = ctx.currentTime;
    const strokes = ctx.createOscillator(), low = ctx.createBiquadFilter(), gain = ctx.createGain();
    const rattle = this.loop(), band = ctx.createBiquadFilter(), clatter = ctx.createGain();
    strokes.type = 'sawtooth';
    low.type = 'lowpass';
    band.type = 'bandpass';
    band.frequency.value = 900 * pitch;
    band.Q.value = 0.8;
    clatter.gain.value = 0.14;
    gain.gain.value = 0;
    strokes.connect(low);
    low.connect(gain);
    rattle.connect(band);
    band.connect(clatter);
    clatter.connect(gain);
    const out = this.panned(0, this.getOutput());
    gain.connect(out);
    strokes.start(t);
    rattle.start(t);
    let revs = 0;
    const set = () => { strokes.frequency.value = (IDLE + REVS * revs) * pitch; low.frequency.value = 240 + 420 * revs; };
    set();
    return {
      update: (distance, speed, delta, pan = 0) => {
        const near = Math.max(0, 1 - distance / ENGINE_REACH), gear = Math.max(0, GEARS.filter((at) => speed >= at).length - 1);
        const from = GEARS[gear], to = GEARS[gear + 1] ?? from * 2;
        // First gear pulls away from idle, the others pick up where the revs fell to
        const want = Math.min(1, gear === 0 ? speed / to : 0.35 + 0.65 * (speed - from) / (to - from));
        revs += (want - revs) * (1 - Math.exp(-6 * delta));
        gain.gain.value = 0.2 * near * near * (0.7 + 0.3 * revs);
        out.pan.value = pan;
        set();
      },
      stop: () => { this.fadeOut(gain, rattle, 0.2); strokes.stop(ctx.currentTime + 0.2); },
    };
  }

  /** One note of a cheap electronic music box */
  private chime(into: AudioNode, pitch: number, t: number, length: number): void {
    const ctx = this.getCtx();
    for (const [ratio, level] of [[1, 0.3], [2, 0.12]]) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = pitch * ratio;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(level, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, t + length);
      osc.connect(gain);
      gain.connect(into);
      osc.start(t);
      osc.stop(t + length);
    }
  }

  private bird(): void {
    const ctx = this.getCtx(), base = 2700 + Math.random() * 900;
    for (let i = 0, n = 2 + Math.floor(Math.random() * 4); i < n; i++) {
      const t = ctx.currentTime + i * 0.13, osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.35, t + 0.04);
      osc.frequency.exponentialRampToValueAtTime(base * 0.9, t + 0.09);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.028, t + 0.02);
      gain.gain.linearRampToValueAtTime(0.0001, t + 0.1);
      osc.connect(gain);
      gain.connect(this.getOutput());
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }

  /** A car horn a few streets off, as two short presses */
  private horn(): void {
    const ctx = this.getCtx(), far = ctx.createBiquadFilter(), pitch = 370 + Math.random() * 80;
    far.type = 'lowpass';
    far.frequency.value = 650;
    far.connect(this.getOutput());
    for (const delay of [0, 0.24]) for (const ratio of [1, 1.26]) {
      const t = ctx.currentTime + delay, osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = pitch * ratio;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.04, t + 0.03);
      gain.gain.setValueAtTime(0.04, t + 0.13);
      gain.gain.linearRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(gain);
      gain.connect(far);
      osc.start(t);
      osc.stop(t + 0.18);
    }
  }

  /** A vehicle's horn, as loud as it is near */
  playHorn(distance: number, pitch: number, pan = 0): void {
    const near = Math.max(0, 1 - distance / HORN_REACH);
    if (this.muted || near === 0) return;
    const ctx = this.getCtx(), t = ctx.currentTime, gain = ctx.createGain(), tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 1600;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.22 * near * near, t + 0.02);
    gain.gain.setValueAtTime(0.22 * near * near, t + 0.32);
    gain.gain.linearRampToValueAtTime(0, t + 0.4);
    tone.connect(gain);
    gain.connect(this.panned(pan, this.getOutput()));
    for (const p of [pitch, pitch * 1.26]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = p;
      osc.connect(tone);
      osc.start(t);
      osc.stop(t + 0.42);
    }
  }

  /** Body, then board, then the scrape */
  playBail(): void {
    if (this.muted) return;
    this.knock(110, 35, 0.24, 0.9);
    this.hit('bandpass', 420, 1.5, 0.12, 1.1);
    this.noise(0.04, 0.45, 700, 0.6, 0.35);
    // The board clattering away
    [0.16, 0.29, 0.38, 0.45].forEach((delay, i) => this.hit('bandpass', 1000 + i * 130, 5, 0.05, 0.8 - i * 0.16, delay));
  }

  /** The push foot scuffing back */
  playPush(): void {
    if (this.muted) return;
    this.noise(0, 0.2, 1300, 0.7, 0.32);
  }

  /** A quiet tick for moving through a menu, a brighter one for choosing */
  playMenu(choose = false): void {
    if (this.muted) return;
    this.hit('bandpass', choose ? 1500 : 2200, 6, 0.03, choose ? 0.7 : 0.3);
    if (choose) this.knock(300, 180, 0.07, 0.25);
  }

  /** A named gap cleared */
  playGap(): void {
    if (this.muted) return;
    [587, 740, 880].forEach((pitch, i) => this.bell(pitch, i * 0.07, 0.5, 0.12));
  }

  /** How it was landed: a high glassy ring for perfect, the wheels chattering sideways for sketchy */
  playLandingQuality(perfect: boolean): void {
    if (this.muted) return;
    if (perfect) [1568, 2349].forEach((pitch, i) => this.bell(pitch, i * 0.05, 0.3, 0.09));
    else [0, 0.05, 0.095, 0.135].forEach((delay, i) => this.hit('bandpass', 1500 - i * 140, 7, 0.035, 0.9 - i * 0.15, delay));
  }

  /** The last seconds of a run */
  playTick(): void {
    if (this.muted) return;
    this.bell(1250, 0, 0.09, 0.14);
  }

  // Feet catching the board — a dry click with a little wood in it
  playCatch(): void {
    if (this.muted) return;
    const ctx = this.getCtx(), t = ctx.currentTime;
    this.noise(0, 0.03, 3200, 0.8, 0.22);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(260, t + 0.05);
    gain.gain.setValueAtTime(0.28, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(gain);
    gain.connect(this.getOutput());
    osc.start(t);
    osc.stop(t + 0.07);
  }

  /** A street crowd going up; size 0 to 1 adds voices */
  playCheer(size = 1): void {
    if (this.muted) return;
    const voices = 4 + Math.round(6 * Math.min(1, Math.max(0, size)));
    for (let i = 0; i < voices; i++) {
      const low = i % 2 === 0;
      const pitch = (low ? 150 : 270) * (0.85 + Math.random() * 0.35);
      this.voice(Math.random() * 0.22, 0.9 + Math.random() * 0.5, pitch, pitch * 1.45, low ? 700 : 1050, 0.8 / voices);
    }
    this.noise(0, 1.6, 1500, 0.6, 0.16);
  }

  /** Rising chord: the special meter is full, or a signature move begins */
  playSpecial(): void {
    if (this.muted) return;
    const ctx = this.getCtx(), t = ctx.currentTime;
    [392, 494, 587, 784].forEach((pitch, i) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain(), at = t + i * 0.06;
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(pitch, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.16, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
      osc.connect(gain);
      gain.connect(this.getOutput());
      osc.start(at);
      osc.stop(at + 0.5);
    });
  }

  /** The same crowd wincing at a fall */
  playGasp(): void {
    if (this.muted) return;
    for (let i = 0; i < 5; i++) {
      const pitch = (i % 2 === 0 ? 170 : 290) * (0.9 + Math.random() * 0.25);
      this.voice(Math.random() * 0.08, 0.4 + Math.random() * 0.12, pitch * 1.25, pitch * 0.7, 520, 0.12);
    }
    this.noise(0, 0.45, 900, 0.8, 0.05);
  }

  /** One person's open vowel, sliding between two pitches, fading in and out */
  private voice(delay: number, length: number, from: number, to: number, vowel: number, level: number): void {
    const ctx = this.getCtx(), t = ctx.currentTime + delay, end = t + length;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.linearRampToValueAtTime(to, t + length * 0.35);
    osc.frequency.linearRampToValueAtTime(to * 0.92, end);
    const mouth = ctx.createBiquadFilter();
    mouth.type = 'bandpass';
    mouth.frequency.value = vowel;
    mouth.Q.value = 2.5;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(level * 2, t + length * 0.2);
    gain.gain.linearRampToValueAtTime(level * 1.4, t + length * 0.6);
    gain.gain.linearRampToValueAtTime(0.0001, end);
    osc.connect(mouth);
    mouth.connect(gain);
    gain.connect(this.getOutput());
    osc.start(t);
    osc.stop(end);
  }

  /** Filtered noise with soft ends */
  private noise(delay: number, length: number, centre: number, q: number, level: number): void {
    const ctx = this.getCtx(), t = ctx.currentTime + delay;
    const count = Math.round(ctx.sampleRate * length);
    const buffer = ctx.createBuffer(1, count, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < count; i++) data[i] = (Math.random() * 2 - 1) * Math.min(1, (i / count) * 20) * (1 - i / count);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = centre;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = level;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.getStreet());
    source.start(t);
  }

  /** Paid: the drawer of a till, and its bell */
  playTill(): void {
    if (this.muted) return;
    this.hit('highpass', 2600, 0.8, 0.05, 0.5);
    this.hit('bandpass', 900, 3, 0.07, 0.8, 0.06);
    [1319, 1760, 2093].forEach((pitch, i) => this.bell(pitch, 0.1 + i * 0.06, 0.6, 0.13));
  }

  /** Coffee on the road: a wet slap and a lid rolling off */
  playSpill(): void {
    if (this.muted) return;
    this.hit('lowpass', 700, 0.7, 0.16, 0.9, 0.12);
    [0.3, 0.38, 0.44, 0.48].forEach((delay, i) => this.hit('bandpass', 2300 + i * 160, 9, 0.03, 0.7 - i * 0.13, delay));
  }

  /** Points banked: two notes going up */
  playScoreDing(): void {
    if (this.muted) return;
    this.bell(880, 0, 0.35, 0.14);
    this.bell(1175, 0.08, 0.4, 0.14);
  }

  private bell(pitch: number, delay: number, length: number, level: number): void {
    const ctx = this.getCtx(), t = ctx.currentTime + delay;
    for (const [ratio, share] of [[1, 1], [2.76, 0.25]]) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.value = pitch * ratio;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(level * share, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + length * (ratio > 1 ? 0.4 : 1));
      osc.connect(gain);
      gain.connect(this.getOutput());
      osc.start(t);
      osc.stop(t + length);
    }
  }

  /** A burst of noise through one filter, dying at once: anything hard that gets struck */
  private hit(type: BiquadFilterType, pitch: number, q: number, length: number, level: number, delay = 0): void {
    const ctx = this.getCtx(), t = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = this.white();
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = pitch;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.getStreet());
    source.start(t, Math.random() * 1.8);
    source.stop(t + length);
  }

  /** A falling thump with no noise in it */
  private knock(from: number, to: number, length: number, level: number): void {
    const ctx = this.getCtx(), t = ctx.currentTime;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length * 0.8);
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain);
    gain.connect(this.getStreet());
    osc.start(t);
    osc.stop(t + length);
  }

  private loop(): AudioBufferSourceNode {
    const source = this.getCtx().createBufferSource();
    source.buffer = this.white();
    source.loop = true;
    return source;
  }

  private fadeOut(gain: GainNode, source: AudioBufferSourceNode, length: number): void {
    const t = this.getCtx().currentTime;
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    source.stop(t + length);
  }
}
