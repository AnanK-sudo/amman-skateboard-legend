import { afterEach, describe, expect, it, vi } from 'vitest';
import { Hints } from '@/ui/Hints';
import { StatsTracker } from '@/progression/StatsTracker';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

describe('a browser that keeps nothing', () => {
  it('shows the hints when storage is refused', () => {
    const refuse = () => { throw new DOMException('denied', 'SecurityError'); };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });
    const hints = new Hints([{ text: 'Push', done: () => false }]);
    expect(hints.update(0.1)).toBe('Push');
    hints.restart();
  });

  it('starts the records over when the save holds something else', () => {
    localStorage.setItem('anan_skate_zone_bests', 'null');
    const stats = new StatsTracker();
    expect(stats.best('street')).toEqual({ bestCombo: 0, bestRun: 0 });
    expect(stats.record('street', 'bestRun', 500)).toBe(0);
  });
});
