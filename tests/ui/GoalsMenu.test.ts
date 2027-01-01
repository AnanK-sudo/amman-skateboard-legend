import { RUN_TIERS } from '@/progression/runGoals/tiers';
import { describe, it, expect, beforeEach } from 'vitest';
import { TodayGoals, readToday } from '@/progression/today/TodayGoals';
import { GoalsMenu } from '@/ui/GoalsMenu';
import { ChallengeManager } from '@/progression/ChallengeManager';
import { CHALLENGES } from '@/progression/challenges';
import { readGoals } from '@/progression/runGoals/goalsSave';
import { ZONE_GOALS } from '@/world/zones/layouts/goals';
import { GAPS, GapTracker } from '@/world/gaps';
import { SPOTS } from '@/world/spots';

const ZONES = [{ id: 'skate_park', name: 'Skate Park' }, { id: 'street', name: 'Street Spot' }];

function open(save = readGoals(null)) {
  const goals = new ChallengeManager(CHALLENGES);
  goals.zone = 'street';
  const menu = new GoalsMenu(ZONES, goals, new GapTracker(GAPS, new Set()), save, new TodayGoals(readToday(null), () => Date.parse('2027-01-02')), () => undefined);
  menu.show();
  const chips = [...menu.root.querySelectorAll<HTMLButtonElement>('.chip')];
  return { menu, chips, text: () => menu.root.textContent! };
}

describe('GoalsMenu', () => {
  beforeEach(() => document.body.replaceChildren());

  it('opens on the part of town the player is in, and turns to another', () => {
    const { chips, text } = open();
    expect(chips.map((c) => c.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(text()).toContain('The Half-pipe');
    chips[0].click();
    expect(text()).toContain('The Bowl');
    expect(text()).not.toContain('The Half-pipe');
  });

  it('keeps the name of a tape back until it is found', () => {
    const { title, hint } = ZONE_GOALS.street.tape;
    expect(open().text()).toContain(hint);
    expect(open().text()).not.toContain(title);
    expect(open(readGoals({ tapes: ['street'] })).text()).toContain(title);
  });

  it('counts everything there is to do in a zone', () => {
    const eight = SPOTS.find((s) => s.id === 'street-eight')!;
    const all = CHALLENGES.filter((c) => c.zone === 'street').length + SPOTS.filter((s) => s.zone === 'street').length + 2 + RUN_TIERS.street.length;
    expect(open().chips[1].textContent).toContain(`0 of ${all}`);
    const { chips, text } = open(readGoals({ letters: ['street'], tapes: ['street'], tiers: { street: 2 }, spots: { [eight.id]: eight.score + 1, 'street-five': 1 } }));
    expect(chips[1].textContent).toContain(`5 of ${all}`);
    expect(text()).toContain(`You, ${(eight.score + 1).toLocaleString('en')}`);
  });
});
