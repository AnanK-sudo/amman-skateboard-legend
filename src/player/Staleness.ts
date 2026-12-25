/** What a trick is worth after landing it again and again, by how worn it is; the last one is the floor */
export const WORN = [1, 0.8, 0.6, 0.45, 0.3];
/** This many different other tricks take one step of wear off */
export const FRESHEN_AFTER = 4;

/** Remembers which tricks the player leans on. Five in rotation never wear at all */
export class Staleness {
  private readonly worn = new Map<string, { level: number; since: Set<string> }>();

  /** Share of its points a trick is worth right now */
  factor(id: string): number { return WORN[this.worn.get(id)?.level ?? 0]; }

  landed(id: string): void {
    for (const [other, w] of this.worn) {
      if (other === id) continue;
      w.since.add(id);
      if (w.since.size < FRESHEN_AFTER) continue;
      w.since.clear();
      if (--w.level === 0) this.worn.delete(other);
    }
    const level = this.worn.get(id)?.level ?? 0;
    this.worn.set(id, { level: Math.min(level + 1, WORN.length - 1), since: new Set() });
  }

  reset(): void { this.worn.clear(); }
}
