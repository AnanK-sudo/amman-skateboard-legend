import { Screen } from './Screen';
import { button, el } from './dom';
import type { ChallengeManager } from '@/progression/ChallengeManager';
import type { GapTracker } from '@/world/gaps';
import type { ZoneChoice } from './MainMenu';

export class GoalsMenu extends Screen {
  private readonly list = el('div.columns');
  private readonly total = el('p');

  constructor(private readonly zones: ZoneChoice[], private readonly goals: ChallengeManager, private readonly gaps: GapTracker, onDone: () => void) {
    super('goals', 'Goals');
    this.setOnBack(onDone);
    const done = button('Done', onDone);
    done.dataset.first = '';
    this.total.style.marginBottom = '20px';
    this.root.append(el('div.panel', null, el('h2', null, 'Goals'), this.total, this.list, el('div.spacer'), done));
  }

  override show(): void {
    const all = this.zones.flatMap((z) => this.goals.getForZone(z.id));
    this.total.textContent = `${all.filter((c) => this.goals.isCompleted(c.id)).length} of ${all.length} done. They count in their own part of town, and unlock boards.`;
    this.list.replaceChildren(...this.zones.map((z) => el('section', null, el('h3', null, z.name), ...this.goals.getForZone(z.id).map((c) => {
      const done = this.goals.isCompleted(c.id);
      const row = el('div.goal', null,
        el('strong', null, c.name),
        el('em', null, done ? 'Done' : `${Math.floor(this.goals.getProgress(c.id)).toLocaleString('en')} / ${c.target.toLocaleString('en')}`),
        el('span', null, c.description));
      row.classList.toggle('done', done);
      return row;
    }), el('div.gap-list', null, el('strong', null, 'Gaps'), ...this.gaps.ofZone(z.id).map(({ gap, found }) => el(found ? 'span.found' : 'span', null, gap.name))))));
    super.show();
  }
}
