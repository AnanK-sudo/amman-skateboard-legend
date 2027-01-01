import { describe, expect, it } from 'vitest';
import { ClipRecorder } from '@/core/ClipRecorder';

class FakeRecorder {
  state = 'inactive';
  mimeType = 'video/mp4;codecs=avc1';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onerror: (() => void) | null = null;
  start() { this.state = 'recording'; }
  stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob(['x']) }); }
}

function setup() {
  const made: FakeRecorder[] = [], words: (string | null)[] = [];
  const clips = new ClipRecorder({ recorder: () => { const r = new FakeRecorder(); made.push(r); return r as unknown as MediaRecorder; }, draw: (_dt, w) => { words.push(w); } });
  const ride = (seconds: number, combo = false, plain = true) => { for (let t = 0; t < seconds; t += 0.1) clips.update(0.1, combo, plain); };
  return { clips, made, words, ride };
}

describe('ClipRecorder', () => {
  it('keeps a combo with a moment before and after it', () => {
    const { clips, made, words, ride } = setup();
    ride(3);
    ride(5, true, false);
    clips.banked(4, 3200);
    expect(clips.best).toBeNull();
    ride(2);
    expect(clips.best).toMatchObject({ links: 4, score: 3200, kind: 'mp4' });
    expect(words).toContain('4 trick combo  +3,200');
    expect(made).toHaveLength(2);
  });

  it('starts over while nothing happens, never in the middle of a trick', () => {
    const { made, ride } = setup();
    ride(30);
    expect(made.length).toBeGreaterThan(2);
    const before = made.length;
    ride(20, false, false);
    ride(20, true, false);
    expect(made.length - before).toBeLessThanOrEqual(1);
    expect(made.filter((r) => r.state === 'recording').length).toBeLessThanOrEqual(1);
  });

  it('keeps only better ones, and no single tricks', () => {
    const { clips, ride } = setup();
    const combo = (links: number, score: number) => { ride(1); ride(2, true); clips.banked(links, score); ride(2); };
    combo(1, 9000);
    expect(clips.best).toBeNull();
    combo(3, 2000);
    combo(3, 1500);
    expect(clips.best?.score).toBe(2000);
    combo(5, 4000);
    expect(clips.best?.score).toBe(4000);
  });

  it('keeps a combo banked just before the game is paused, and drops one still open', () => {
    const { clips, ride } = setup();
    ride(1);
    ride(2, true);
    clips.stop();
    expect(clips.any).toBe(false);
    ride(2, true);
    clips.banked(3, 5000);
    ride(2);
    expect(clips.best).toBeNull();
    ride(2, true);
    clips.banked(3, 2500);
    clips.stop();
    expect(clips.best?.score).toBe(2500);
  });

  it('gives up quietly where nothing can be recorded', () => {
    let asked = 0;
    const clips = new ClipRecorder({ recorder: () => { asked++; return null; }, draw: () => {} });
    for (let i = 0; i < 50; i++) clips.update(0.1, false, true);
    expect(asked).toBe(1);
    expect(clips.any).toBe(false);
  });
});
