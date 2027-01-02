import { Screen } from './Screen';
import { button, el } from './dom';
import type { ZoneChoice } from './MainMenu';
import { StatsTracker, type SessionStats } from '@/progression/StatsTracker';

export interface PauseMenuCallbacks {
  onResume: () => void;
  /** Starts a timed run, or the one under way again */
  onRun: () => void;
  onEndRun: () => void;
  /** Starts a coffee shift, or ends the one under way */
  onShift: () => void;
  /** The best combo as a video */
  onClip: () => void;
  /** The last trick again */
  onReplay: () => void;
  /** The screen for riding with a friend */
  onFriend: () => void;
  onBoards: () => void;
  onGoals: () => void;
  onCustomize: () => void;
  onShop: () => void;
  onTricks: () => void;
  /** Skips the lesson under way, or gives it again */
  onLesson: () => void;
  onSettings: () => void;
  onTravel: (id: string) => void;
  onQuit: () => void;
}

export class PauseMenu extends Screen {
  private readonly stats = el('div.stats');
  private readonly run: HTMLButtonElement;
  private readonly endRun: HTMLButtonElement;
  private readonly shift: HTMLButtonElement;
  private readonly lesson: HTMLButtonElement;
  private readonly clip: HTMLButtonElement;
  private readonly replay: HTMLButtonElement;

  /** Another part of town would end the run, so it is offered after it */
  private readonly go: HTMLElement[];

  constructor(zones: ZoneChoice[], cb: PauseMenuCallbacks) {
    super('pause', 'Paused');
    this.setOnBack(cb.onResume);
    const resume = button('Keep skating', cb.onResume, 'main');
    resume.dataset.first = '';
    this.run = button('', cb.onRun);
    this.endRun = button('End the run', cb.onEndRun);
    this.shift = button('', cb.onShift);
    this.lesson = button('', cb.onLesson);
    this.clip = button('Your clip', cb.onClip);
    this.replay = button('Watch the replay', cb.onReplay);
    this.go = [el('h3', null, 'Go to'), el('div.row', null, ...zones.map((z) => el('button.chip', { type: 'button', onclick: () => cb.onTravel(z.id) }, z.name)))];
    this.root.append(el('div.panel', null,
      el('h2', null, 'Paused'),
      this.stats,
      resume, this.replay, this.run, this.endRun, this.shift, this.clip,
      button('Ride with a friend', cb.onFriend),
      button('Boards', cb.onBoards),
      button('Goals', cb.onGoals),
      button('Rider and board', cb.onCustomize),
      button('Shop', cb.onShop),
      button('Tricks and controls', cb.onTricks),
      this.lesson,
      button('Settings', cb.onSettings),
      button('Main menu', cb.onQuit),
      el('div.spacer'),
      ...this.go,
    ));
  }

  open(stats: SessionStats, running: boolean, shift = false, learning = false, clip = false, replay = false): void {
    const n = (v: number) => v.toLocaleString('en');
    this.stats.replaceChildren(...([
      ['Time', StatsTracker.formatTime(stats.timePlayedMs)], ['Score', n(stats.totalScore)], ['Best combo', n(stats.bestCombo)],
      ['Tricks', n(stats.totalTricks)], ['Bails', n(stats.bails)],
    ] as const).map(([label, value]) => el('div', null, el('b', null, value), label)));
    this.run.textContent = running ? 'Restart the run' : 'Two-minute run';
    this.endRun.hidden = !running;
    this.shift.hidden = running;
    this.clip.hidden = !clip;
    this.replay.hidden = !replay;
    // The lesson is given in the Skate Park, which would end either
    this.lesson.hidden = (running || shift) && !learning;
    this.lesson.textContent = learning ? 'Skip the lesson' : 'Learn the basics';
    for (const n of this.go) n.hidden = running;
    this.shift.textContent = shift ? 'End the shift' : 'Coffee shift';
    this.forgetFocus();
    this.show();
  }
}
