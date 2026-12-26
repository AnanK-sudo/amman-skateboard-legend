import { dailyPlan } from './daily';
import { WAGES } from '@/progression/coffee/CoffeeShift';
import { targetsOf } from './medals';
import { seeded } from './random';
import { TAG_LENGTH } from './tag';
import type { BoardKey, Entry } from './types';

/** Where the house scores stand on the ladder of medals: 0.5 is halfway to bronze, 1.5 halfway from bronze to silver, 4 is Legend */
const PLACES = [0.2, 0.6, 1.3, 2.2, 2.8, 3.6];
/** Moved up or down by as much as this, so no two boards are alike */
const JITTER = 0.12;
/** One combo is worth about this much of a whole run */
const COMBO_SHARE = 0.35;

function ladder(targets: readonly number[], place: number): number {
  const i = Math.floor(place);
  if (i < 1) return targets[0] * place;
  return targets[i - 1] * (targets[i] / targets[i - 1]) ** (place - i);
}

/** Scores for a board nobody has filled yet, by riders of the game. The same board and day always get the same ones */
export function houseScores(riders: readonly { id: string; name: string }[]): (board: BoardKey, stamp: string) => Entry[] {
  const fit = riders.filter((r) => r.name.length <= TAG_LENGTH);
  return (board, stamp) => {
    const random = seeded(`${board.zone} ${board.mode} ${board.period} ${stamp}`), left = [...fit];
    const twist = board.mode === 'daily' ? dailyPlan(Date.parse(`${stamp}T09:00:00Z`)).twist : null;
    const level = board.mode === 'combo' ? COMBO_SHARE : twist?.level ?? 1;
    return PLACES.slice(0, fit.length).map((place) => {
      const rider = left.splice(Math.floor(random() * left.length), 1)[0];
      const score = Math.round(ladder(board.mode === 'shift' ? WAGES.map((w) => w * 100) : targetsOf(board.zone), place + (random() * 2 - 1) * JITTER) * level / 10) * 10;
      return { id: `house-${rider.id}`, name: rider.name, rider: rider.id, score, bestCombo: 0, tricks: 0, bails: 0, date: 0 };
    });
  };
}
