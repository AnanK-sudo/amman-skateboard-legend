import { Screen } from './Screen';
import { button, el, sayKeys } from './dom';
import { TOWN, type ChallengeManager } from '@/progression/ChallengeManager';
import type { GoalsSave } from '@/progression/runGoals/goalsSave';
import { WORD } from '@/progression/runGoals/LetterHunt';
import { RUN_TIERS } from '@/progression/runGoals/tiers';
import { SpotBattles } from '@/progression/runGoals/SpotBattles';
import { SPOTS } from '@/world/spots';
import { ZONE_GOALS } from '@/world/zones/layouts/goals';
import { SKINS } from '@/player/skins';
import type { TodayGoals } from '@/progression/today/TodayGoals';
import type { GapTracker } from '@/world/gaps';
import type { ZoneChoice } from './MainMenu';

const n = (v: number) => Math.floor(v).toLocaleString('en');

/** One part of town at a time, so all of it is in view: what to do on the left, what to find, reach and hold on the right */
export class GoalsMenu extends Screen {
  private readonly body = el('div.goals-body');
  private readonly note = el('p');
  private readonly today = el('section.goals-today');
  private readonly chips: HTMLButtonElement[];
  private readonly spots: SpotBattles;
  private zone: string;

  constructor(private readonly zones: ZoneChoice[], private readonly goals: ChallengeManager, private readonly gaps: GapTracker, private readonly save: GoalsSave, private readonly day: TodayGoals, onDone: () => void) {
    super('goals', 'Goals');
    this.setOnBack(onDone);
    this.zone = zones[0].id;
    this.spots = new SpotBattles(save.spots);
    this.chips = zones.map((z) => el('button.chip', { type: 'button', onclick: () => this.open(z.id) }));
    this.root.append(el('div.panel', null, el('h2', null, 'Goals'), this.today, el('div.row', null, ...this.chips), this.note, this.body, el('div.spacer'), button('Done', onDone)));
  }

  /** Opens on the part of town the player is in */
  override show(): void {
    this.open(this.zones.some((z) => z.id === this.goals.zone) ? this.goals.zone! : this.zone);
    this.forgetFocus();
    super.show();
  }

  private open(zone: string): void {
    this.zone = zone;
    this.today.replaceChildren(el('h3', null, 'Today, anywhere in town'), ...this.day.list.map(({ goal, progress, done }) =>
      this.line(goal.text, done ? 'Done' : `${n(progress)} / ${n(goal.target)}`, done, `JD ${goal.pays}`)));
    this.zones.forEach((z, i) => {
      const [done, all] = this.count(z.id), here = z.id === zone;
      this.chips[i].replaceChildren(z.name, el('small', null, `${done} of ${all}`));
      this.chips[i].setAttribute('aria-pressed', String(here));
      this.chips[i].toggleAttribute('data-first', here);
    });
    const run = RUN_TIERS[zone] ?? [], tier = this.save.tiers[zone] ?? 0, tape = ZONE_GOALS[zone]?.tape;
    const word = this.save.letters.includes(zone), found = this.save.tapes.includes(zone);
    this.note.textContent = zone === TOWN ? 'These count wherever you are in town, and unlock boards.' : 'Goals count in their own part of town, and unlock boards.';
    this.body.replaceChildren(
      el('section', null, el('h3', null, 'Tricks'), ...this.goals.getForZone(zone).map((c) => {
        const done = this.goals.isCompleted(c.id);
        return this.line(sayKeys(c.description), done ? 'Done' : `${n(this.goals.getProgress(c.id))} / ${n(c.target)}`, done);
      }), this.tags('Gaps', this.gaps.ofZone(zone).map(({ gap, found: cleared }) => [gap.name, cleared]))),
      el('section', null, zone === TOWN ? null : el('h3', null, 'In a two-minute run'),
        zone === TOWN ? null : this.line(`Collect ${WORD.join('-')}`, word ? 'Done' : 'Open', word),
        tape ? this.line(found ? `Lost tape: ${tape.title}` : `Lost tape. ${tape.hint}`, found ? 'Found' : 'Open', found) : null,
        run.length ? this.tags('Medals', run.map((t, i) => [n(t), i < tier])) : null,
        el('h3', null, 'Spots to hold'),
        ...SPOTS.filter((s) => s.zone === zone).map((s) => {
          const mine = this.spots.owned(s);
          return this.line(s.name, mine ? `You, ${n(this.spots.bestAt(s))}` : `${SKINS.find((r) => r.id === s.holder)?.name ?? s.holder}, ${n(s.score)}`, mine);
        })),
    );
  }

  private count(zone: string): [done: number, all: number] {
    const tricks = this.goals.getForZone(zone), spots = SPOTS.filter((s) => s.zone === zone);
    const done = tricks.filter((c) => this.goals.isCompleted(c.id)).length + spots.filter((s) => this.spots.owned(s)).length
      + Number(this.save.letters.includes(zone)) + Number(this.save.tapes.includes(zone)) + (this.save.tiers[zone] ?? 0);
    return [done, tricks.length + spots.length + (zone === TOWN ? 0 : 2) + (RUN_TIERS[zone]?.length ?? 0)];
  }

  private line(text: string, state: string, done: boolean, pays: string | null = null): HTMLElement {
    const row = el('div.goal-line', null, el('span', null, text), pays === null ? null : el('b', null, pays), el('em', null, state));
    row.classList.toggle('done', done);
    return row;
  }

  private tags(title: string, items: [text: string, done: boolean][]): HTMLElement {
    return el('div.goal-tags', null, el('span', null, title), ...items.map(([text, done]) => el(done ? 'b.found' : 'b', null, text)));
  }
}
