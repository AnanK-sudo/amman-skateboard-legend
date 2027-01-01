import { Screen } from './Screen';
import { button, el } from './dom';
import type { Clip } from '@/core/ClipRecorder';

/** The best combo of this visit as a video: to watch, keep or send on */
export class ClipScreen extends Screen {
  private readonly video = el('video.clip', { controls: true, loop: true, playsInline: true });
  private readonly about = el('p');
  private readonly share: HTMLButtonElement;
  private url = '';
  private file: File | null = null;

  /** Where Back goes */
  private onDone: () => void = () => {};

  constructor() {
    super('clip', 'Your clip');
    const back = () => { this.hide(); this.close(); this.onDone(); };
    this.setOnBack(back);
    this.share = button('Share', () => void this.send());
    const save = button('Save the video', () => this.save(), 'main');
    save.dataset.first = '';
    this.root.append(el('div.panel', null, el('h2', null, 'Your clip'), this.about, el('div.clip-row', null, this.video, el('div', null, save, this.share, button('Back', back)))));
  }

  open(clip: Clip, onDone: () => void): void {
    this.onDone = onDone;
    this.about.textContent = clip.links < 2 ? 'Gone when you close the game, so save what you like.' : `${clip.links} trick combo, ${clip.score.toLocaleString('en')} points. Gone when you close the game, so save what you like.`;
    this.file = new File([clip.blob], `amman-skate-${clip.score}.${clip.kind}`, { type: clip.blob.type.split(';')[0] || `video/${clip.kind}` });
    this.url = URL.createObjectURL(this.file);
    this.video.src = this.url;
    this.share.hidden = !navigator.canShare?.({ files: [this.file] });
    this.forgetFocus();
    this.show();
    this.video.play()?.catch(() => { /* it has a play button */ });
  }

  private close(): void {
    this.video.pause();
    this.video.removeAttribute('src');
    this.video.load();
    URL.revokeObjectURL(this.url);
  }

  private save(): void {
    const a = el('a', { href: this.url, download: this.file!.name });
    document.body.append(a);
    a.click();
    a.remove();
  }

  private async send(): Promise<void> {
    try { await navigator.share({ files: [this.file!], title: 'Amman Skateboard Legend' }); } catch { /* the player thought better of it */ }
  }
}
