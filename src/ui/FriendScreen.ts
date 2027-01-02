import { Screen } from './Screen';
import { button, el } from './dom';
import type { FriendState } from '@/online/FriendRide';

export interface FriendCallbacks { onInvite(): void; onJoin(): void; onGoTo(): void; onStop(): void; onBack(): void; link(): string }

export const SAYS: Record<FriendState | 'invited' | 'sending', string> = {
  off: 'Send a friend a link, and you ride in the same town and see each other. Each in your own game: points and money stay apart.',
  invited: 'A friend wants to ride with you in the same town.',
  looking: 'Waiting for your friend. Keep the game open while they come.',
  sending: 'Waiting for your friend. Once you have sent the link, come back here and keep the game open.',
  offline: 'No internet. This goes on by itself when it is back.',
  riding: 'You are riding together.',
  blocked: 'The two of you could not be connected. Try the same Wi-Fi, or another network.',
  old: 'One of you has an older version of the game. Both reload the page, then try again.',
};

/** Riding with a friend: the invitation, and how it is going */
export class FriendScreen extends Screen {
  private readonly says = el('p');
  private readonly note = el('p', null, 'Your two devices talk directly, so each can see the internet address of the other. Only send it to people you know.');
  private readonly link = el('input.link', { type: 'text', readOnly: true, onfocus: () => this.link.select() });
  private readonly main: HTMLButtonElement;
  private readonly copy: HTMLButtonElement;
  private readonly goTo: HTMLButtonElement;
  private readonly stop: HTMLButtonElement;
  private does = (): void => {};

  constructor(private readonly cb: FriendCallbacks) {
    super('friend', 'Ride with a friend');
    this.setOnBack(cb.onBack);
    this.link.setAttribute('aria-label', 'Invitation link');
    this.link.dir = 'ltr';
    this.main = button('', () => this.does(), 'main');
    this.main.dataset.first = '';
    this.copy = button('Copy the link', () => void this.toClipboard());
    this.goTo = button('Go to your friend', cb.onGoTo);
    this.stop = button('Stop riding together', cb.onStop);
    this.root.append(el('div.panel', null, el('h2', null, 'Ride with a friend'), this.says, this.link, this.main, this.copy, this.goTo, this.stop, this.note, button('Back', cb.onBack)));
  }

  /** invited: came in by somebody's link and has not answered yet. inviter: made the link */
  render(state: FriendState, invited: boolean, inviter: boolean): void {
    const asks = invited && state === 'off', waits = state === 'looking' || state === 'offline', open = inviter && waits, over = state === 'blocked' || state === 'old';
    this.says.textContent = SAYS[asks ? 'invited' : state === 'looking' && inviter ? 'sending' : state];
    this.link.hidden = !open;
    this.link.value = open ? this.cb.link() : '';
    const share = open && typeof navigator.share === 'function';
    this.copy.hidden = !open;
    this.copy.textContent = 'Copy the link';
    this.goTo.hidden = state !== 'riding';
    this.stop.hidden = state === 'off' || over;
    this.stop.textContent = state === 'riding' ? 'Stop riding together' : 'Stop waiting';
    this.note.hidden = state !== 'off';
    this.main.hidden = !(state === 'off' || over || share);
    [this.main.textContent, this.does] = asks ? ['Ride together', this.cb.onJoin] : share ? ['Send the link', () => void this.send()] : ['Invite a friend', this.cb.onInvite];
  }

  private async send(): Promise<void> {
    try { await navigator.share({ title: 'Amman Skateboard Legend', url: this.link.value }); } catch { /* the player thought better of it */ }
  }

  private async toClipboard(): Promise<void> {
    try { await navigator.clipboard.writeText(this.link.value); this.copy.textContent = 'Copied'; } catch { this.link.focus(); this.link.select(); }
  }
}
