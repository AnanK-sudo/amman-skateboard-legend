import type { Stance } from '@/player/anim/mirror';
import { readPurse, type Purse } from './shop/Wallet';
import { readToday, type TodaySave } from './today/TodayGoals';
import { readGoals, type GoalsSave } from './runGoals/goalsSave';

const SAVE_KEY = 'anan_skate_save';

export interface GameSave {
  highScore: number;
  unlockedZones: string[];
  unlockedBoards: string[];
  unlockedOutfits: string[];
  completedChallenges: string[];
  equippedBoard: string;
  equippedOutfit: string;
  stance: Stance;
  bestCombo: number;
  collected: string[];
  /** Ids of the gaps cleared so far */
  gaps: string[];
  skin: string;
  /** Zone the game starts in */
  startZone: string;
  /** Letters, tapes, run scores and spots */
  goals: GoalsSave;
  /** The best coffee shift in dinars, and every delivery ever made */
  coffee: { best: number; delivered: number; /** The best few shifts, most first */ top: number[] };
  /** Money, and what it bought */
  purse: Purse;
  /** How far the goals are that are not done yet, by id */
  progress: Record<string, number>;
  /** Ids of every trick ever landed */
  tricks: string[];
  /** The three goals of the day */
  today: TodaySave;
}

const DEFAULT_SAVE: GameSave = {
  highScore: 0,
  unlockedZones: ['skate_park'],
  unlockedBoards: ['default'],
  unlockedOutfits: ['default'],
  completedChallenges: [],
  equippedBoard: 'default',
  equippedOutfit: 'default',
  stance: 'regular',
  bestCombo: 0,
  collected: [],
  gaps: [],
  skin: 'teta',
  startZone: 'skate_park',
  goals: readGoals(null),
  coffee: { best: 0, delivered: 0, top: [] },
  purse: readPurse({}),
  progress: {},
  tricks: [],
  today: readToday(null),
};

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

export class SaveManager {
  static load(): GameSave {
    let kept: Partial<GameSave> = {};
    try { kept = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') ?? {}; } catch { /* a broken save starts over */ }
    const top = Array.isArray(kept.coffee?.top) ? kept.coffee.top.map(count).filter((n) => n > 0) : [];
    return { ...DEFAULT_SAVE, ...kept, goals: readGoals(kept.goals), coffee: { best: count(kept.coffee?.best), delivered: count(kept.coffee?.delivered), top },
      // Shifts from before there was a purse are paid now
      today: readToday(kept.today),
      tricks: Array.isArray(kept.tricks) ? [...new Set(kept.tricks.filter((t) => typeof t === 'string'))] : [],
      purse: readPurse(kept.purse, top.reduce((a, b) => a + b, 0)),
      progress: Object.fromEntries(Object.entries(kept.progress ?? {}).map(([id, n]) => [id, count(n)])) };
  }

  static save(data: GameSave): void {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* full, or a private window */ }
  }

  static exportSave(): string {
    return localStorage.getItem(SAVE_KEY) ?? JSON.stringify(DEFAULT_SAVE);
  }

  static importSave(json: string): void {
    const parsed = JSON.parse(json);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...DEFAULT_SAVE, ...parsed }));
  }

  static reset(): void { localStorage.removeItem(SAVE_KEY); }
}
