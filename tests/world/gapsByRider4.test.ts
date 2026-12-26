import { it, expect } from 'vitest';
import { PARTS, WEAKEST, missedBy } from './gapRuns';

it.each(WEAKEST.filter((_, i) => i % PARTS === 3))('every gap can be cleared by %s too', (id) => expect(missedBy(id)).toEqual([]), 30_000);
