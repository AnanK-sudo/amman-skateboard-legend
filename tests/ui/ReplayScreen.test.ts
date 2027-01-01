import { describe, expect, it, vi } from 'vitest';
import { ReplayScreen, type ReplayControls } from '@/ui/ReplayScreen';
import { ClipShoot, type Clip } from '@/core/ClipRecorder';

describe('ReplayScreen', () => {
  it('names what it shows, and moves along it', () => {
    const on = Object.fromEntries(['onPlay', 'onSeek', 'onSpeed', 'onView', 'onTurn', 'onZoom', 'onSave', 'onBack'].map((k) => [k, vi.fn()])) as unknown as ReplayControls;
    const screen = new ReplayScreen(on, false), title = () => screen.root.querySelector('.replay-title')!.textContent;
    screen.open({ from: 4, to: 9, kind: 'combo', links: 3, score: 1200 });
    expect(title()).toBe('3 trick combo 1,200');
    const line = screen.root.querySelector('input')!;
    line.value = '2';
    line.dispatchEvent(new Event('input'));
    expect(on.onSeek).toHaveBeenCalledWith(6);
    screen.update(7, true, 0.5, 'tripod');
    expect(line.value).toBe('3');
    expect([...screen.root.querySelectorAll('[aria-pressed="true"]')].map((b) => b.textContent)).toEqual(['Tripod', 'Half']);
    expect([...screen.root.querySelectorAll<HTMLElement>('.btn')].find((b) => b.textContent === 'Save the video')!.hidden).toBe(true);
    screen.hide();
    screen.open({ from: 0, to: 2, kind: 'fall', links: 0, score: 0 });
    expect(title()).toBe('Your last fall');
    screen.hide();
  });
});

describe('ClipShoot', () => {
  const recorder = () => ({ mimeType: 'video/mp4', state: 'recording', start: vi.fn(), stop: vi.fn(), ondataavailable: null as ((e: { data: Blob }) => void) | null, onerror: null });

  it('hands over the film once it is finished, and nothing when it was dropped', () => {
    const rec = recorder(), draw = vi.fn(), got: (Clip | null)[] = [];
    const shoot = new ClipShoot({ recorder: () => rec as never, draw });
    expect(shoot.start(2, 500, (c) => got.push(c))).toBe(true);
    shoot.draw(0.1);
    shoot.finish();
    expect(rec.stop).toHaveBeenCalledOnce();
    rec.ondataavailable!({ data: new Blob(['x']) });
    expect(got).toMatchObject([{ links: 2, score: 500, kind: 'mp4' }]);
    shoot.start(0, 0, (c) => got.push(c));
    shoot.drop();
    expect(rec.ondataavailable).toBeNull();
    expect(shoot.running).toBe(false);
    expect(new ClipShoot({ recorder: () => null, draw }).start(1, 1, vi.fn())).toBe(false);
  });
});
