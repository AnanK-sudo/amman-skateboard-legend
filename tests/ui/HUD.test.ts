import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { HUD } from '@/ui/HUD';

const q = (s: string) => document.querySelector<HTMLElement>(s)!;
let hud: HUD;
beforeEach(() => { document.body.innerHTML = '<div id="hud"></div>'; hud = new HUD(); });

describe('HUD style parts', () => {
  it('shows the rank once there is one, pops only on the way up, and says what it pays', () => {
    expect(q('.hud-rank').hidden).toBe(true);
    hud.setStyle({ rank: 0, name: 'D', fill: 0.4, bonus: 1 });
    expect(q('.hud-rank').hidden).toBe(false);
    expect(q('.hud-rank').textContent).toBe('D');
    expect(q('.hud-rank').classList.contains('up')).toBe(false);
    hud.setStyle({ rank: 2, name: 'B', fill: 0.25, bonus: 1.1 });
    expect(q('.hud-rank').textContent).toBe('Bx 1.1');
    expect(q('.hud-rank').classList.contains('up')).toBe(true);
    hud.setStyle({ rank: 1, name: 'C', fill: 0.6, bonus: 1.05 });
    expect(q('.hud-rank').classList.contains('up')).toBe(false);
    hud.setStyle({ rank: 0, name: 'D', fill: 0, bonus: 1 });
    expect(q('.hud-rank').hidden).toBe(true);
  });

  it('shows the word only from its first letter on', () => {
    expect(q('.hud-word').hidden).toBe(true);
    hud.setWord(2, false);
    expect(q('.hud-word').hidden).toBe(false);
    expect(document.querySelectorAll('.hud-word .lit')).toHaveLength(2);
    hud.setWord(0, false);
    expect(q('.hud-word').hidden).toBe(true);
  });

  it('puts everything that makes up the banked number on the combo card', () => {
    hud.updateCombo(['Kickflip', '50-50'], 2, 700, 1, 1.2);
    expect(q('.hud-combo-score').textContent!.replace(/\s+/g, ' ')).toBe('700 x 2 x 1.2');
    hud.updateCombo(['Kickflip', '50-50'], 2, 700, 1, 1);
    expect(q('.hud-combo-score').textContent!.replace(/\s+/g, ' ')).toBe('700 x 2');
  });

  it('calls a stale trick stale', () => {
    hud.say('Kickflip', { points: 60, stale: true });
    expect(q('.hud-say small').textContent).toBe('+60 stale');
    hud.say('Kickflip', { points: 200 });
    expect(q('.hud-say small').textContent).toBe('+200');
  });
});

describe('HUD on a phone', () => {
  beforeEach(() => { vi.useFakeTimers(); document.body.innerHTML = '<div id="hud"></div>'; hud = new HUD(null, true); });
  afterEach(() => { vi.useRealTimers(); });

  it('shows lines one at a time, in the left column, and drops what piles up', () => {
    for (const t of ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven']) hud.tag(t, 'gold', 5);
    const shown = () => [...document.querySelectorAll('.hud-tl .hud-tag')].map((n) => n.textContent);
    expect(shown()).toEqual(['One']);
    vi.advanceTimersByTime(1700);
    expect(shown()).toEqual(['Two']);
    vi.advanceTimersByTime(20_000);
    expect(shown()).toEqual([]);
  });

  it('puts a goal away again after it moved', () => {
    hud.setGoals([{ id: 'a', text: 'Land 5 ollies', progress: 1, target: 5 }]);
    expect(q('.hud-goals').classList.contains('show')).toBe(true);
    vi.advanceTimersByTime(4000);
    expect(q('.hud-goals').classList.contains('show')).toBe(false);
  });
});
