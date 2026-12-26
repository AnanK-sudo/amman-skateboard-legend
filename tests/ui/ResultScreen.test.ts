import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ResultScreen } from '@/ui/ResultScreen';
import { standing } from '@/progression/boards/medals';
import type { RunPlace } from '@/progression/boards/RunBoards';

const RUN = { score: 13000, bestCombo: 4000, tricks: 20, bails: 2 };
const PLACE: RunPlace = { made: { period: 'all', rank: 3 }, ahead: { name: 'Jiddo', mine: false, points: 1240 }, before: { run: 9000, combo: 5000 } };
const settle = () => new Promise((r) => setTimeout(r));

describe('ResultScreen', () => {
  let screen: ResultScreen, tags: string[];
  const cb = { onAgain: vi.fn(), onDone: vi.fn(), onTag: async (t: string) => { tags.push(t); return t || 'ANAN'; } };
  const field = () => document.querySelector<HTMLInputElement>('.tag-input')!;
  const press = (code: string, target: EventTarget = field()) => {
    const e = new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true });
    target.dispatchEvent(e);
    return e;
  };
  const type = (text: string) => { field().value = text; field().dispatchEvent(new Event('input')); };

  beforeEach(() => {
    document.body.replaceChildren();
    vi.clearAllMocks();
    tags = [];
    screen = new ResultScreen(cb);
    screen.open('Skate Park', RUN, standing('skate_park', RUN.score));
    screen.setPlace(PLACE, 'ANAN');
  });

  it('says the score, the medal, the way to the next, the rank and what it beat', () => {
    const text = screen.root.textContent!;
    for (const part of ['13,000', 'Silver', '22,000 to gold', '3rd all time. Jiddo is 1,240 ahead.', 'New best here, up from 9,000.']) expect(text).toContain(part);
    expect(text).not.toContain('Best combo too');
  });

  it('is one press from the next run, with nothing typed', () => {
    expect(document.activeElement?.textContent).toBe('Go again');
    (document.activeElement as HTMLElement).click();
    expect(cb.onAgain).toHaveBeenCalledTimes(1);
    expect(tags).toEqual([]);
  });

  it('keeps letters typed in the tag to itself, W, A, S and D too', () => {
    const outside = vi.fn();
    document.addEventListener('keydown', outside);
    field().focus();
    for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyT', 'ArrowLeft']) press(k);
    document.removeEventListener('keydown', outside);
    expect(outside).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field());
  });

  it('Enter keeps the tag without pushing the button it lands on', async () => {
    field().focus();
    type('jabal 7');
    expect(field().value).toBe('JABAL7');
    expect(press('Enter').defaultPrevented).toBe(true);
    await settle();
    expect(tags).toEqual(['JABAL7']);
    expect(document.activeElement?.textContent).toBe('Go again');
    expect(cb.onAgain).not.toHaveBeenCalled();
  });

  it('Escape in the field puts the old tag back; the next one leaves', async () => {
    field().focus();
    type('OOPS');
    press('Escape');
    await settle();
    expect([field().value, tags, cb.onDone.mock.calls.length]).toEqual(['ANAN', [], 0]);
    press('Escape', document);
    expect(cb.onDone).toHaveBeenCalledTimes(1);
  });

  it('keeps a tag typed right before leaving', async () => {
    field().focus();
    type('JABAL');
    screen.hide();
    await settle();
    expect(tags).toEqual(['JABAL']);
  });

  it('gives a pad other tags to pick from', async () => {
    [...document.querySelectorAll('button')].find((b) => b.textContent === 'Another tag')!.click();
    await settle();
    expect(tags).toHaveLength(1);
    expect(field().value).toBe(tags[0]);
  });

  it('asks for no tag when the run is not on a board, and shows no medal for a daily run', () => {
    screen.open('Daily run', { ...RUN, score: 0 }, null);
    screen.setPlace({ made: null, ahead: null, before: { run: 0, combo: 0 } }, 'ANAN');
    expect(document.querySelector<HTMLElement>('.tag-row')!.hidden).toBe(true);
    expect(document.querySelector<HTMLElement>('.result-medal')!.hidden).toBe(true);
    expect(screen.root.textContent).toContain('No new place on the board.');
  });
});
