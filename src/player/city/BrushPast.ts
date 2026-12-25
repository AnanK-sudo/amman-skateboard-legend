/** Middle of the rider to the middle of a person: nearer is straight through them, further is not close */
const NEAREST = 0.4;
const CLOSE = 1.2;
const SPEED_MIN = 5;
/** What one person pays, brush after brush, and the seconds of peace after which they start over */
const PAY = [60, 30, 10];
const FORGIVEN = 60;

interface Known { best: number; paid: number; since: number }

/** Going close past people at speed pays a little, and less each time it is the same person */
export class BrushPast {
  private readonly known = new Map<number, Known>();

  /** people: always in the same order. Returns the points of anybody just brushed past, or 0 */
  update(dt: number, passer: { x: number; y: number; z: number; speed: number } | null, people: readonly { x: number; y: number; z: number }[]): number {
    let points = 0;
    people.forEach((p, i) => {
      let k = this.known.get(i);
      if (!k) this.known.set(i, k = { best: Infinity, paid: 0, since: 0 });
      k.since += dt;
      if (k.since > FORGIVEN) k.paid = 0;
      const d = passer && Math.abs(passer.y - p.y) < 1.5 ? Math.hypot(passer.x - p.x, passer.z - p.z) : null;
      if (d !== null && d < CLOSE) {
        // Too slow at any point is stopping by, not brushing past
        k.best = passer!.speed < SPEED_MIN ? 0 : Math.min(k.best, d);
        return;
      }
      if (d !== null && k.best >= NEAREST && k.best < CLOSE) {
        points += PAY[k.paid] ?? 0;
        k.paid++;
        k.since = 0;
      }
      k.best = Infinity;
    });
    return points;
  }

  /** Fell, or was moved: nobody is being passed. Who has paid is not forgotten */
  forget(): void { for (const k of this.known.values()) k.best = Infinity; }
}
