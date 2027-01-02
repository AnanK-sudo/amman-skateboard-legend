import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { toArabic } from '@/ui/language';
import { AR } from '@/ui/arabic';
import { TRICK_LIST } from '@/player/tricks/catalog';
import { CHALLENGES } from '@/progression/challenges';
import { GEAR } from '@/progression/shop/items';
import { DECKS } from '@/world/decks';
import { SKINS } from '@/player/skins';
import { sheetOf } from '@/player/riderStats';
import { PRESET_STYLES } from '@/player/Customization';
import { GAPS } from '@/world/gaps';
import { SPOTS } from '@/world/spots';
import { COFFEE_STOPS } from '@/world/coffeeStops';
import { ZONE_GOALS } from '@/world/zones/layouts/goals';
import { FIRST_RIDE } from '@/progression/FirstRide';
import { TWISTS } from '@/progression/boards/daily';
import { beatText, dailyText, placeText, recordText } from '@/ui/boardText';
import { Settings } from '@/core/Settings';
import { SettingsMenu } from '@/ui/SettingsMenu';
import { PauseMenu } from '@/ui/PauseMenu';
import { MainMenu } from '@/ui/MainMenu';
import { TODAY_POOL } from '@/progression/today/TodayGoals';
import { FriendScreen, SAYS } from '@/ui/FriendScreen';
import { ReplayScreen } from '@/ui/ReplayScreen';
import { TrickList } from '@/ui/TrickList';

/** Left in Latin letters on purpose: keys, multipliers, ranks, the word to collect */
const LATIN = /\[[^\]]*\]|\((?:[KFJLWASD]|Shift)[^)]*\)|\bx ?\d|\bK\b|D لـ S\+|A-M-M-A-N|SHABAB|English/g;
const left = (texts: Iterable<string>) => [...new Set([...texts].map(toArabic).filter((t) => /[A-Za-z]/.test(t.replace(LATIN, ''))))];
const cb = () => new Proxy({}, { get: () => vi.fn() }) as never;

function wordsOf(root: Element): string[] {
  const out: string[] = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) if (!walk.currentNode.parentElement!.closest('kbd, [translate="no"]')) out.push((walk.currentNode as Text).data);
  return out;
}

describe('Arabic', () => {
  it('has every name in the game', () => {
    expect(left([
      ...TRICK_LIST.map((t) => t.name), ...CHALLENGES.flatMap((c) => [c.name, c.description]), ...GEAR.map((g) => g.name), ...DECKS.flatMap((d) => [d.name, d.hint]),
      ...SKINS.flatMap((s) => [s.name, sheetOf(s.id).trait.text]), ...Object.keys(PRESET_STYLES).map((n) => n[0].toUpperCase() + n.slice(1)), ...GAPS.map((g) => g.name), ...SPOTS.map((s) => s.name),
      ...COFFEE_STOPS.map((s) => s.name), ...TODAY_POOL.flat().flatMap((g) => [g.text, `Today: ${g.text}`]), ...Object.values(ZONE_GOALS).flatMap((z) => [z.tape.title, z.tape.hint]), ...TWISTS.map((t) => t.rule), ...FIRST_RIDE.flatMap((s, i) => [s.keys, s.thumbs, s.open?.keys ?? '', s.open?.thumbs ?? ''].flatMap((t) => (t ? [t, `${i + 1}/8: ${t}`] : []))),
    ])).toEqual([]);
  });

  it('says every step of the lesson with its number in front', () => {
    const steps = FIRST_RIDE.flatMap((s) => [s.keys, s.thumbs, s.open?.keys, s.open?.thumbs]).filter((t) => t !== undefined);
    expect(left(steps.map((t) => `3/8: ${t}`))).toEqual([]);
    for (const t of steps) expect(toArabic(`3/8: ${t}`)).toBe(`3/8: ${AR[t]}`);
  });

  it('has every word on the menus', () => {
    const zones = [{ id: 'street', name: 'Street Spot' }];
    const screens = [new SettingsMenu(new Settings(), vi.fn()), new PauseMenu(zones, cb()), new MainMenu(zones, 'street', cb()), new TrickList(vi.fn()), new TrickList(vi.fn(), true), new ReplayScreen(cb(), true), new FriendScreen(cb())];
    // Said whole, with the key in it, before it comes apart
    const around = new Set([' again', 'Let go of ']);
    expect(left(screens.flatMap((s) => wordsOf(s.root)).filter((t) => !around.has(t)))).toEqual([]);
    expect(left([...Object.values(SAYS), 'Ride together', 'Invite a friend', 'Send the link', 'Copied', 'Stop waiting', 'Invitation link', 'Your friend: 1,200', 'Pause', 'Your last trick', 'Your last fall', 'Your last ride', 'Try it shakes the phone after a second. If you feel nothing, your iPhone does not let games do it.', 'Goal of the day: JD 3', 'Today, anywhere in town', '[R] to try that again, [P] to see it', 'Again', 'Gone when you close the game, so save what you like.'])).toEqual([]);
    expect(left(['[J] again', 'Let go of [F]'])).toEqual([]);
  });

  it('has every line written in the code of the game and its screens', () => {
    const texts: string[] = [];
    for (const file of ['src/main.ts', 'src/progression/coffee/CoffeeLayer.ts', 'src/progression/runGoals/GoalsLayer.ts', 'src/player/city/CityTricks.ts']) {
      const code = new TextDecoder().decode(readFileSync(file));
      for (const [, , text] of code.matchAll(/(?:hud\.(?:tag|say)|hooks\.(?:tag|say)|this\.tell)\([^;]*?(['"])((?:(?!\1).)+)\1/g)) texts.push(text);
      for (const [, text] of code.matchAll(/(?:text|name): '([^']+)'/g)) texts.push(text);
    }
    const ids = new Set(['gold', 'green', 'plain', 'special', 'bail', 'delivered', 'spill', 'order', 'tick', 'letter', 'taken']);
    expect(texts.length).toBeGreaterThan(40);
    expect(left(texts.filter((t) => !ids.has(t)))).toEqual([]);
  });

  it('puts sentences with numbers and names together', () => {
    expect(toArabic('2 trick combo')).toBe('كومبو حركتين');
    expect(toArabic('5 trick combo')).toBe('كومبو 5 حركات');
    expect(toArabic('12 trick combo')).toBe('كومبو 12 حركة');
    expect(toArabic('Goal done: Flip It, JD 5')).toBe('خلّصت الهدف: اقلبها، 5 دينار');
    expect(toArabic('Double Kickflip + 50-50 + Manual')).toBe('كيك فليب دبل + 50-50 + مانيوال');
    expect(toArabic('1/8: Hold [W] to push off')).toBe(`1/8: ${AR['Hold [W] to push off']}`);
    expect(toArabic('12,000')).toBe('12,000');
    expect(toArabic('ABDOUN42')).toBe('ABDOUN42');
  });

  it('says what the boards say', () => {
    const plan = { day: '2027-01-01', zone: 'street', time: 'sunset', twist: TWISTS[0], at: 0 } as never;
    const before = { run: 1000, combo: 500 };
    expect(left([
      dailyText('Street Spot', plan), recordText('Street Spot', { run: 0, combo: 0, medal: null, next: { medal: 'bronze', points: 500 } } as never), recordText('Old Amman', { run: 9000, combo: 3000, medal: 'silver', next: { medal: 'legend', points: 1500 } } as never), recordText('The Wadi', { run: 0, combo: 3000, medal: null, next: null } as never),
      placeText({ made: null } as never), placeText({ made: { rank: 2, period: 'week' }, ahead: { points: 300, mine: false, name: 'Teta' } } as never), placeText({ made: { rank: 3, period: 'all' }, ahead: { points: 300, mine: true } } as never),
      beatText(0, 0, { run: 0, combo: 0 } as never, false), beatText(500, 0, before as never, true), beatText(5000, 900, before as never, false), beatText(5000, 900, { run: 0, combo: 0 } as never, true),
    ])).toEqual([]);
  });

  it('speaks as people do in Amman, not as a book does', () => {
    const fusha = /(?<![\u0600-\u06FF])(?:الآن|سوف|لم|لن|ليس|ليست|هذا|هذه|ذلك|الذي|التي|حيث|أين|ماذا|لماذا|اضغط|المس|نفّذ|انعطف|اذهب|أيضاً|فقط|أفضل|شيء|شيئاً|جدار|الجدار|من دون|يمكنك|عندما|لكي)(?![\u0600-\u06FF])/;
    expect(Object.values(AR).filter((ar) => fusha.test(ar))).toEqual([]);
  });

  it('leaves no gap in a translation', () => {
    for (const [en, ar] of Object.entries(AR)) {
      expect(ar.trim(), en).not.toBe('');
      const holes = (en.match(/\{\}/g) ?? []).length, said = (ar.match(/\{[^}]*\}/g) ?? []).length;
      expect(said, en).toBe(holes);
      expect((ar.match(/\[[^\]]+\]/g) ?? []).sort(), en).toEqual((en.match(/\[[^\]]+\]/g) ?? []).sort());
    }
  });
});

describe('the page in Arabic', () => {
  beforeEach(() => { localStorage.setItem('anan_skate_language', 'ar'); vi.resetModules(); });
  afterEach(() => { localStorage.clear(); document.documentElement.lang = 'en'; document.body.replaceChildren(); });

  it('turns words over as they come, but not what a player typed', async () => {
    const { startLanguage } = await import('@/ui/language'), { withKeys } = await import('@/ui/dom');
    document.body.innerHTML = '<p>Settings</p><bdi>Settings</bdi>';
    startLanguage();
    expect(document.body.textContent).toBe('الإعداداتSettings');
    const line = document.createElement('div');
    line.append(...withKeys('Hold [W] to push off'));
    document.body.append(line);
    document.querySelector('p')!.textContent = 'Shop';
    await Promise.resolve();
    expect(line.textContent).toBe('ضلّك كابس W عشان تمشي');
    expect(document.querySelector('p')!.textContent).toBe('المحل');
    expect(document.documentElement.lang).toBe('ar');
  });
});
