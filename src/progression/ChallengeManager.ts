export interface Challenge {
  id: string;
  zone: string;
  name: string;
  description: string;
  type: 'trick_count' | 'combo_score' | 'grind_distance' | 'gap';
  target: number;
  trickName?: string;
}

export class ChallengeManager {
  private progress = new Map<string, number>();
  private completed = new Set<string>();
  private fresh: Challenge[] = [];
  /** Only this zone's challenges count; null counts them all */
  zone: string | null = null;

  constructor(private readonly challenges: Challenge[]) {}

  getForZone(zone: string): Challenge[] { return this.challenges.filter((c) => c.zone === zone); }
  getProgress(id: string): number { return this.progress.get(id) ?? 0; }
  isCompleted(id: string): boolean { return this.completed.has(id); }
  get completedIds(): string[] { return [...this.completed]; }

  loadCompleted(ids: string[]): void {
    for (const id of ids) {
      this.completed.add(id);
      const challenge = this.challenges.find((c) => c.id === id);
      if (challenge) this.progress.set(id, challenge.target);
    }
  }

  /** Finished since the last call */
  consumeCompleted(): Challenge[] {
    const done = this.fresh;
    this.fresh = [];
    return done;
  }

  onTrickLanded(trickName: string): void { this.advance('trick_count', (c, was) => c.trickName === trickName ? was + 1 : was); }
  onComboCashed(score: number): void { this.advance('combo_score', (_, was) => Math.max(was, score)); }
  onGrindDistance(distance: number): void { this.advance('grind_distance', (_, was) => Math.max(was, distance)); }
  /** found: how many different gaps of the zone have been cleared so far */
  onGap(found: number): void { this.advance('gap', (_, was) => Math.max(was, found)); }

  private advance(type: Challenge['type'], next: (c: Challenge, was: number) => number): void {
    for (const c of this.challenges) {
      if (c.type !== type || this.completed.has(c.id) || (this.zone !== null && c.zone !== this.zone)) continue;
      const value = next(c, this.getProgress(c.id));
      this.progress.set(c.id, value);
      if (value < c.target) continue;
      this.completed.add(c.id);
      this.fresh.push(c);
    }
  }
}
