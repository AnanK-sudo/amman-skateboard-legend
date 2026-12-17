// Procedural sound effects using Web Audio API — no external files needed

/** Output at full volume, leaving room for several sounds at once */
const FULL = 0.38;

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private volume = 0.8;

  private getCtx(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume * FULL;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  private getOutput(): GainNode {
    this.getCtx();
    return this.masterGain!;
  }

  /** 0 to 1 */
  setVolume(volume: number): void {
    this.volume = volume;
    this.muted = volume <= 0;
    if (this.masterGain) this.masterGain.gain.value = volume * FULL;
  }

  // Short percussive click — ollie pop sound
  playOlliePop(): void {
    if (this.muted) return;
    const ctx = this.getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(800, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(200, ctx.currentTime + 0.05);

    gain.gain.setValueAtTime(0.4, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);

    osc.connect(gain);
    gain.connect(this.getOutput());
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.08);
  }

  // Swoosh sound — flip tricks
  playFlipSwoosh(): void {
    if (this.muted) return;
    const ctx = this.getCtx();

    // Noise burst filtered
    const bufferSize = ctx.sampleRate * 0.15;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2000, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(500, ctx.currentTime + 0.12);
    filter.Q.value = 2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutput());
    source.start(ctx.currentTime);
  }

  // Impact thud — landing
  playLand(intensity = 0.5): void {
    if (this.muted) return;
    const ctx = this.getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(120 * intensity + 60, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(30, ctx.currentTime + 0.1);

    gain.gain.setValueAtTime(0.3 * intensity, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);

    osc.connect(gain);
    gain.connect(this.getOutput());
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.12);
  }

  // Metallic scrape — grinding
  playGrindLoop(): { stop: () => void } | null {
    if (this.muted) return null;
    const ctx = this.getCtx();

    // Filtered noise for metallic scrape
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 3000;
    filter.Q.value = 5;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 15;
    lfoGain.gain.value = 500;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.value = 0.12;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutput());
    source.start(ctx.currentTime);

    return {
      stop: () => {
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
        setTimeout(() => {
          source.stop();
          lfo.stop();
        }, 150);
      },
    };
  }

  // Rolling wheels — continuous, pitch based on speed
  playRollLoop(): { update: (speed: number) => void; stop: () => void } | null {
    if (this.muted) return null;
    const ctx = this.getCtx();

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 200;
    filter.Q.value = 1;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.getOutput());
    source.start(ctx.currentTime);

    return {
      update: (speed: number) => {
        const ratio = Math.min(speed / 15, 1);
        gain.gain.value = ratio * 0.06;
        filter.frequency.value = 100 + ratio * 400;
      },
      stop: () => {
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
        setTimeout(() => source.stop(), 250);
      },
    };
  }

  // Bail crash sound
  playBail(): void {
    if (this.muted) return;
    const ctx = this.getCtx();

    // Low thud
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(80, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(20, ctx.currentTime + 0.2);
    gain.gain.setValueAtTime(0.4, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(this.getOutput());
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.25);

    // Scrape noise
    const bufSize = ctx.sampleRate * 0.3;
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      d[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 800;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.2, ctx.currentTime);
    g2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    src.connect(flt);
    flt.connect(g2);
    g2.connect(this.getOutput());
    src.start(ctx.currentTime + 0.05);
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
      this.voice(Math.random() * 0.22, 0.9 + Math.random() * 0.5, pitch, pitch * 1.45, low ? 700 : 1050, 0.3 / voices);
    }
    this.noise(0, 1.6, 1500, 0.6, 0.05);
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
      gain.gain.exponentialRampToValueAtTime(0.07, at + 0.02);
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
      this.voice(Math.random() * 0.08, 0.4 + Math.random() * 0.12, pitch * 1.25, pitch * 0.7, 520, 0.055);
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
    gain.connect(this.getOutput());
    source.start(t);
  }

  // Score ding — cash out combo
  playScoreDing(): void {
    if (this.muted) return;
    const ctx = this.getCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.08);

    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);

    osc.connect(gain);
    gain.connect(this.getOutput());
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.3);
  }
}
