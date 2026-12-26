/** Calls a minute for each address. Kept in memory only: no address is ever written down */
export class Limit {
  private window = 0;
  private counts = new Map<string, number>();

  constructor(private readonly most: number, private readonly now: () => number = Date.now) {}

  allow(who: string): boolean {
    const window = Math.floor(this.now() / 60_000);
    if (window !== this.window) { this.window = window; this.counts.clear(); }
    const n = (this.counts.get(who) ?? 0) + 1;
    this.counts.set(who, n);
    return n <= this.most;
  }
}
