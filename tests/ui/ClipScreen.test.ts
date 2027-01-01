import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClipScreen } from '@/ui/ClipScreen';

afterEach(() => vi.restoreAllMocks());

describe('ClipScreen', () => {
  it('shows the clip, and leaves nothing behind when closed', () => {
    const off = vi.fn(), back = vi.fn();
    Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: off });
    for (const m of ['play', 'pause', 'load'] as const) vi.spyOn(HTMLMediaElement.prototype, m).mockReturnValue(Promise.resolve() as never);
    const screen = new ClipScreen();
    screen.open({ blob: new Blob(['x'], { type: 'video/mp4;codecs=avc1' }), links: 3, score: 2500, kind: 'mp4' }, back);
    expect(screen.isVisible).toBe(true);
    expect(screen.root.textContent).toContain('3 trick combo, 2,500 points');
    const find = (t: string) => [...screen.root.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === t)!;
    // No share sheet here
    expect(find('Share').hidden).toBe(true);
    find('Back').click();
    expect(screen.isVisible).toBe(false);
    expect(back).toHaveBeenCalledOnce();
    expect(off).toHaveBeenCalledWith('blob:x');
  });
});
