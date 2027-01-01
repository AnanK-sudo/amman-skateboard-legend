import { describe, expect, it, vi } from 'vitest';
import { PauseMenu } from '@/ui/PauseMenu';
import { keyNames, partChips, sayKeys, el } from '@/ui/dom';
import { StatsTracker } from '@/progression/StatsTracker';
import { Hints } from '@/ui/Hints';

const cb = () => new Proxy({}, { get: () => vi.fn() }) as never;
const shown = (n: Element) => !(n as HTMLElement).hidden;

describe('PauseMenu', () => {
  it('offers no way out of town and no shift in the middle of a run', () => {
    const menu = new PauseMenu([{ id: 'a', name: 'Here' }], cb()), stats = new StatsTracker().getSession();
    const find = (text: string) => [...document.querySelectorAll('.screen-pause .btn')].find((b) => b.textContent === text)!;
    menu.open(stats, true);
    expect(shown(document.querySelector('.screen-pause .row')!)).toBe(false);
    expect(shown(find('Coffee shift'))).toBe(false);
    menu.open(stats, false);
    expect(shown(document.querySelector('.screen-pause .row')!)).toBe(true);
    expect(shown(find('Coffee shift'))).toBe(true);
  });

  it('offers the lesson again, or a way out of it', () => {
    const menu = new PauseMenu([], cb()), stats = new StatsTracker().getSession();
    const all = document.querySelectorAll('.screen-pause'), lesson = () => [...all[all.length - 1].querySelectorAll<HTMLElement>('.btn')].find((b) => /basics|lesson/.test(b.textContent!))!;
    menu.open(stats, false);
    expect(lesson().textContent).toBe('Learn the basics');
    menu.open(stats, false, false, true);
    expect(lesson().textContent).toBe('Skip the lesson');
    menu.open(stats, true);
    expect(lesson().hidden).toBe(true);
  });
});

describe('words on a phone', () => {
  it('names the buttons inside brackets and nowhere else', () => {
    for (const [k, v] of [['J', 'Flip'], ['S', 'down'], ['K', 'Move']]) keyNames.set(k, v);
    expect(sayKeys('Land 5 heelflips (S + J)')).toBe('Land 5 heelflips (down + Flip)');
    expect(sayKeys('Do 3 K things (K in a grind)')).toBe('Do 3 K things (Move in a grind)');
    keyNames.clear();
  });

  it('shows one part of a panel at a time', () => {
    const a = el('div'), b = el('div'), row = partChips([{ name: 'A', nodes: [a] }, { name: 'B', nodes: [b] }]);
    expect([a, b].map((n) => n.classList.contains('other-part'))).toEqual([false, true]);
    row.querySelectorAll('button')[1].click();
    expect([a, b].map((n) => n.classList.contains('other-part'))).toEqual([true, false]);
  });

  it('moves on from a hint nobody follows', () => {
    const hints = new Hints([{ text: 'one', done: () => false }, { text: 'two', done: () => false }], true, 'test_hints');
    const seen = new Set<string | null>();
    for (let t = 0; t < 70; t += 0.5) seen.add(hints.update(0.5));
    expect(seen.has('two')).toBe(true);
  });
});
