import { describe, it, expect, beforeEach } from 'vitest';
import { SaveManager, GameSave } from '@/progression/SaveManager';

describe('SaveManager', () => {
  beforeEach(() => { localStorage.clear(); });

  it('returns default save when nothing is stored', () => {
    const save = SaveManager.load();
    expect(save.highScore).toBe(0);
    expect(save.unlockedZones).toEqual(['skate_park']);
    expect(save.unlockedBoards).toEqual(['default']);
    expect(save.unlockedOutfits).toEqual(['default']);
    expect(save.completedChallenges).toEqual([]);
  });

  it('saves and loads data', () => {
    const save: GameSave = {
      highScore: 5000,
      unlockedZones: ['skate_park', 'street'],
      unlockedBoards: ['default', 'graffiti'],
      unlockedOutfits: ['default', 'hoodie'],
      completedChallenges: ['park_grind_rail'],
      equippedBoard: 'graffiti',
      equippedOutfit: 'hoodie',
      stance: 'goofy',
      bestCombo: 0,
      collected: [], gaps: [],
      goals: { letters: [], tapes: [], tiers: {}, spots: {} },
      skin: 'teta', coffee: { best: 12.5, delivered: 7, top: [12.5, 4] }, progress: { park_ollie: 3 }, tricks: ['kickflip'], today: { day: '2027-01-02', done: { flips_8: 2 } }, purse: { money: 1250, gear: ['cap'], worn: { head: 'cap' } }, startZone: 'street',
    };
    SaveManager.save(save);
    const loaded = SaveManager.load();
    expect(loaded.highScore).toBe(5000);
    expect(loaded.unlockedZones).toContain('street');
    expect(loaded.equippedBoard).toBe('graffiti');
    expect(loaded.stance).toBe('goofy');
  });

  it('defaults to regular stance, including for saves made before stance existed', () => {
    expect(SaveManager.load().stance).toBe('regular');
    localStorage.setItem('anan_skate_save', JSON.stringify({ highScore: 10 }));
    expect(SaveManager.load().stance).toBe('regular');
  });

  it('loads a save written before collectibles with an empty collection', () => {
    localStorage.setItem('anan_skate_save', JSON.stringify({ highScore: 4200, stance: 'goofy' }));
    const loaded = SaveManager.load();
    expect(loaded.collected).toEqual([]);
    expect(loaded.highScore).toBe(4200);
    expect(loaded.stance).toBe('goofy');
  });

  it('loads a save written before run goals unchanged, with none of them done', () => {
    const old = { highScore: 4200, unlockedBoards: ['default', 'citadel'], completedChallenges: ['park_ollie_5'], gaps: ['park-roof'], stance: 'goofy', startZone: 'street' };
    localStorage.setItem('anan_skate_save', JSON.stringify(old));
    const loaded = SaveManager.load();
    expect(loaded).toMatchObject(old);
    expect(loaded.goals).toEqual({ letters: [], tapes: [], tiers: {}, spots: {} });
  });

  it('keeps run goals, and throws out what is not one', () => {
    SaveManager.save({ ...SaveManager.load(), goals: { letters: ['street'], tapes: ['old_amman'], tiers: { street: 2 }, spots: { 'park-bowl': 7000 } } });
    expect(SaveManager.load().goals).toEqual({ letters: ['street'], tapes: ['old_amman'], tiers: { street: 2 }, spots: { 'park-bowl': 7000 } });
    localStorage.setItem('anan_skate_save', JSON.stringify({ highScore: 10, goals: { letters: 'street', tapes: [3, 'street', 'street'], tiers: [1], spots: { a: 'x', b: -4, c: 5 } } }));
    expect(SaveManager.load().goals).toEqual({ letters: [], tapes: ['street'], tiers: {}, spots: { c: 5 } });
    for (const rubbish of ['null', '{"goals":7}', 'not json']) {
      localStorage.setItem('anan_skate_save', rubbish);
      expect(SaveManager.load().goals).toEqual({ letters: [], tapes: [], tiers: {}, spots: {} });
    }
  });

  it('two loads never share what they hold', () => {
    SaveManager.load().goals.letters.push('street');
    expect(SaveManager.load().goals.letters).toEqual([]);
  });

  it('exports save as JSON string', () => {
    SaveManager.save({ ...SaveManager.load(), highScore: 999 });
    const json = SaveManager.exportSave();
    const parsed = JSON.parse(json);
    expect(parsed.highScore).toBe(999);
  });

  it('imports save from JSON string', () => {
    const json = JSON.stringify({
      highScore: 1234,
      unlockedZones: ['skate_park', 'street', 'old_amman'],
      unlockedBoards: ['default'],
      unlockedOutfits: ['default'],
      completedChallenges: ['park_ollie'],
      equippedBoard: 'default',
      equippedOutfit: 'default',
    });
    SaveManager.importSave(json);
    const loaded = SaveManager.load();
    expect(loaded.highScore).toBe(1234);
    expect(loaded.unlockedZones).toContain('old_amman');
  });
});
