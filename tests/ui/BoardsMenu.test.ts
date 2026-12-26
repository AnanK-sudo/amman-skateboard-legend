import { describe, it, expect, beforeEach } from 'vitest';
import { BoardsMenu } from '@/ui/BoardsMenu';
import { dailyPlan } from '@/progression/boards/daily';
import type { BoardKey, LeaderboardStore, Row } from '@/progression/boards/types';

const ZONES = [{ id: 'skate_park', name: 'Skate Park' }, { id: 'street', name: 'Street Spot' }, { id: 'old_amman', name: 'Old Amman' }];
const row = (over: Partial<Row>): Row => ({ id: 'a', name: 'ANAN', rider: 'teta', score: 1234, bestCombo: 0, tricks: 0, bails: 0, date: Date.parse('2026-12-24T22:00:00Z'), rank: 1, mine: true, house: false, ...over });
const settle = () => new Promise((r) => setTimeout(r));
const PLAN = dailyPlan(new Date('2026-12-25T12:00:00Z'));

describe('BoardsMenu', () => {
  let asked: BoardKey[], answer: (b: BoardKey) => Promise<Row[]>;
  const store: LeaderboardStore = { shared: true, start: () => {}, mine: async () => 0, submit: async () => ({ rank: 1, total: 1, best: 0 }), around: async () => [], top: (b) => { asked.push(b); return answer(b); } };
  const chip = (text: string) => [...document.querySelectorAll<HTMLElement>('.chip')].find((c) => c.textContent === text)!;
  const cells = () => [...document.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((td) => td.textContent));
  beforeEach(() => {
    document.body.replaceChildren();
    asked = [];
    answer = async () => [row({}), row({ id: 'h', name: 'Jiddo', rank: 2, score: 900, date: 0, mine: false, house: true }), row({ id: 'o', rank: 3, score: 5, date: 0, rider: '' })];
    new BoardsMenu(ZONES, { store, here: () => 'street', today: () => PLAN, riderName: (id) => (id === 'teta' ? 'Teta' : '') }, () => {}).show();
  });

  it('opens on the board of where you are, and lists it', async () => {
    await settle();
    expect(asked).toMatchObject([{ zone: 'street', mode: 'run', period: 'all' }]);
    expect(cells()).toEqual([
      ['1', 'ANAN', 'Teta', '1,234', '2026-12-25'],
      ['2', 'Jiddo', 'House score', '900', ''],
      ['3', 'ANAN', '', '5', 'Earlier'],
    ]);
    expect([...document.querySelectorAll('tbody tr')].map((r) => r.className)).toEqual(['mine', 'house', 'mine']);
  });

  it('says whose scores they are, and sets a place further down apart', async () => {
    answer = async () => [row({ name: 'TETA', mine: false }), row({ rank: 34 })];
    chip('Combo').click();
    await settle();
    expect(document.querySelector('.board-note')!.textContent).toBe('The best single combo. Everyone who plays is on it.');
    expect([...document.querySelectorAll('tbody tr')].map((r) => r.className)).toEqual(['', 'mine further']);
  });

  it('changes zone, kind and period one at a time', () => {
    chip('Old Amman').click();
    chip('Combo').click();
    chip('This week').click();
    expect(asked[asked.length - 1]).toMatchObject({ zone: 'old_amman', mode: 'combo', period: 'week' });
    expect([...document.querySelectorAll('.chip[aria-pressed=true]')].map((c) => c.textContent)).toEqual(['Combo', 'Old Amman', 'This week']);
  });

  it('shows the daily board of today, where zone and period are no choice', () => {
    chip('Daily run').click();
    expect(asked[asked.length - 1]).toMatchObject({ zone: PLAN.zone, mode: 'daily', period: 'day' });
    expect(chip('Old Amman').parentElement!.hidden).toBe(true);
    expect(document.querySelector('.board-note')!.textContent).toContain(PLAN.twist.rule);
  });

  it('a slow answer does not cover a newer one', async () => {
    const waiting: ((r: Row[]) => void)[] = [];
    answer = () => new Promise((r) => waiting.push(r));
    chip('Combo').click();
    chip('Two-minute run').click();
    waiting[1]([row({ name: 'NEW' })]);
    waiting[0]([row({ name: 'OLD' })]);
    await settle();
    expect(cells()[0][1]).toBe('NEW');
  });

  it('says so when a board is empty or does not answer', async () => {
    answer = async () => [];
    chip('Combo').click();
    await settle();
    expect(cells()).toEqual([['Nobody yet.']]);
    answer = () => Promise.reject(new Error('down'));
    chip('Combo').click();
    await settle();
    expect(cells()).toEqual([['The board did not answer.']]);
  });
});
