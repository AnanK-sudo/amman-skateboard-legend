import type { Stance } from '@/player/anim/mirror';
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
};

export class SaveManager {
  static load(): GameSave {
    let kept: Partial<GameSave> = {};
    try { kept = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') ?? {}; } catch { /* a broken save starts over */ }
    return { ...DEFAULT_SAVE, ...kept, goals: readGoals(kept.goals) };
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
