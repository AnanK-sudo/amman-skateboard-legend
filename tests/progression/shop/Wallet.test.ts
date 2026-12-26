import { describe, it, expect } from 'vitest';
import { Wallet, readPurse } from '@/progression/shop/Wallet';
import { GEAR, priceOf } from '@/progression/shop/items';
import { DECKS } from '@/world/decks';

const open = (dinars = 0) => { const purse = readPurse({}), boards = ['default'], w = new Wallet(purse, boards); w.earn(dinars); return { purse, boards, w }; };

describe('the purse', () => {
  it('takes wages to the piastre and pays combos by their points', () => {
    const { w } = open();
    for (let i = 0; i < 3; i++) w.earn(0.1);
    expect(w.balance).toBe(0.3);
    expect(w.combo(10_000)).toBe(5);
    expect(w.combo(10)).toBe(0);
    expect(w.balance).toBe(5.3);
  });

  it('buys what it can pay for, once, and nothing that is not for sale', () => {
    const { w, boards } = open(50);
    expect(w.buy('crown')).toBe(false);
    expect(w.short('crown')).toBe(450);
    expect(w.buy('citadel')).toBe(false);
    expect(w.buy('nothing')).toBe(false);
    expect(w.buy('shemagh')).toBe(true);
    expect(w.buy('shemagh')).toBe(false);
    expect(w.balance).toBe(50 - priceOf('shemagh')!);
    expect(boards).toEqual(['default']);
  });

  it('wears one thing in each place, and only what is owned', () => {
    const { w } = open(100);
    w.wear('cap');
    expect(w.worn).toEqual({});
    w.buy('cap'); w.buy('beanie'); w.buy('shades');
    w.wear('cap'); w.wear('shades'); w.wear('beanie');
    expect(w.worn).toEqual({ head: 'beanie', face: 'shades' });
    w.wear('beanie');
    expect(w.worn).toEqual({ face: 'shades' });
  });

  it('survives a broken save, and pays old shifts out once', () => {
    expect(readPurse(undefined, 12.35)).toEqual({ money: 1235, gear: [], worn: {} });
    expect(readPurse({ money: 5, gear: [], worn: {} }, 12.35).money).toBe(5);
    expect(readPurse({ money: -4, gear: ['cap', 'x'], worn: { head: 'crown', face: 'cap' } } as never)).toEqual({ money: 0, gear: ['cap'], worn: {} });
  });

  it('has one id for everything on sale', () => {
    const ids = [...GEAR.map((g) => g.id), ...DECKS.map((d) => d.id)];
    // The scarf and the board of the same cloth
    expect(ids.length - new Set(ids).size).toBe(0);
  });
});
