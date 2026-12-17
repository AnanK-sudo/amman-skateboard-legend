import type { Skater, SkaterInput } from '@/player/Skater';

const IDLE: SkaterInput = { flipHeld: null, forward: false, backward: false, left: false, right: false, ollieHeld: false, spinLeft: false, spinRight: false };
/** On the spot, one after another */
const SHOW = ['kickflip', 'heelflip', 'impossible', 'tre_flip', 'hardflip', 'varial_flip', 'kickflip_2'];
const REST = 2.6;
const CHARGE = 0.42;

/** The rider does flips in place behind the title, instead of standing still */
export class TitleDemo {
  private wait = 1.5;
  private next = 0;

  constructor(private readonly skater: Skater) {}

  update(delta: number): void {
    const { skater } = this;
    this.wait -= delta;
    const charging = skater.isGrounded && this.wait < 0 && this.wait > -CHARGE;
    skater.update(delta, { ...IDLE, flipHeld: charging ? SHOW[this.next] : null });
    const landing = skater.consumeLanding();
    if (landing) skater.landClean(0);
    // Let go: the flip pops on its own in the update above
    if (this.wait <= -CHARGE && skater.isGrounded && landing) { this.next = (this.next + 1) % SHOW.length; this.wait = REST; }
    skater.consumeFlipPop();
    skater.consumeCatch();
    skater.consumeStarted();
  }
}
