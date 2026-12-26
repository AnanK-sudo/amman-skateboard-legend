import { GEAR, PLACES, gearById, priceOf, type Worn } from './items';

/** Piastres in a dinar. Money is kept in whole piastres, so nothing is lost to rounding */
export const PIASTRES = 100;
/** Points of a banked combo for one dinar: a gold run pays about what as many minutes of delivering do */
export const POINTS_A_DINAR = 2000;
/** Dinars for a goal */
export const GOAL_PAYS = 5;

export interface Purse { money: number; /** Gear bought. Boards are kept with the ones that are earned */ gear: string[]; worn: Worn }

const whole = (v: unknown): number => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : 0);

/** wages: what shifts earned before there was a purse, for somebody who has none yet */
export function readPurse(kept: unknown, wages = 0): Purse {
  const p = kept as Partial<Purse> | null | undefined;
  if (!p || typeof p !== 'object') return { money: Math.round(wages * PIASTRES), gear: [], worn: {} };
  const gear = Array.isArray(p.gear) ? GEAR.filter((g) => p.gear!.includes(g.id)).map((g) => g.id) : [];
  const worn: Worn = {};
  for (const place of PLACES) { const id = p.worn?.[place]; if (id && gear.includes(id) && gearById(id)?.place === place) worn[place] = id; }
  return { money: whole(p.money), gear, worn };
}

/** What the player has to spend. Everything earned anywhere goes into it: wages, combos and goals */
export class Wallet {
  /** boards: the boards the player has, which a bought one joins */
  constructor(private readonly purse: Purse, private readonly boards: string[]) {}

  /** Dinars */
  get balance(): number { return this.purse.money / PIASTRES; }
  get worn(): Readonly<Worn> { return this.purse.worn; }

  earn(dinars: number): void { this.purse.money += Math.max(0, Math.round(dinars * PIASTRES)); }

  /** Pays for a banked combo, and returns the dinars */
  combo(score: number): number {
    const paid = Math.floor((score * PIASTRES) / POINTS_A_DINAR) / PIASTRES;
    this.earn(paid);
    return paid;
  }

  has(id: string): boolean { return this.purse.gear.includes(id) || this.boards.includes(id); }

  /** Dinars still missing for something, 0 when it can be bought */
  short(id: string): number { return Math.max(0, (priceOf(id) ?? Infinity) - this.balance); }

  buy(id: string): boolean {
    const price = priceOf(id);
    if (price === null || this.has(id) || this.short(id) > 0) return false;
    this.purse.money -= Math.round(price * PIASTRES);
    (gearById(id) ? this.purse.gear : this.boards).push(id);
    return true;
  }

  /** Puts a thing on, or off when it is on already. Only what is owned */
  wear(id: string): void {
    const gear = gearById(id);
    if (!gear || !this.has(id)) return;
    if (this.purse.worn[gear.place] === id) delete this.purse.worn[gear.place];
    else this.purse.worn[gear.place] = id;
  }
}
