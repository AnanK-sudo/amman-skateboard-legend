import { describe, it, expect } from 'vitest';
import { ScoreRun } from '@/progression/ScoreRun';

describe('a bonus in a run', () => {
  it('counts for the score but is no combo, and is nothing outside a run', () => {
    const run = new ScoreRun();
    run.bonus(5000);
    expect(run.current.score).toBe(0);
    run.start();
    run.bonus(5000);
    expect(run.current).toMatchObject({ score: 5000, bestCombo: 0, tricks: 0 });
  });
});
