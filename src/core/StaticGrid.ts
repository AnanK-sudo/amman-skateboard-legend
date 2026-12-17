import * as CANNON from 'cannon-es';

const CELL = 8;
/** Bodies covering more cells than this (grounds, long walls' planes) are checked by every query instead */
const MOST_CELLS = 400;

/**
 * Ray and box lookups over scenery that never moves, by grid cell. The stock broadphases walk every body
 * in the city for every ray, and the rider alone casts dozens a frame.
 */
export class StaticGrid extends CANNON.Broadphase {
  private cells = new Map<number, CANNON.Body[]>();
  private everywhere: CANNON.Body[] = [];
  private known = -1;
  private stamp = 0;
  private seen = new Map<number, number>();

  /** Nothing in the game collides through the solver */
  collisionPairs(): void {}

  /** Call after moving a static body */
  refresh(): void { this.known = -1; }

  aabbQuery(world: CANNON.World, aabb: CANNON.AABB, result: CANNON.Body[] = []): CANNON.Body[] {
    if (this.known !== world.bodies.length) this.build(world);
    for (const b of this.everywhere) this.take(b, aabb, result);
    const stamp = ++this.stamp;
    const x1 = Math.floor(aabb.upperBound.x / CELL), z1 = Math.floor(aabb.upperBound.z / CELL);
    for (let x = Math.floor(aabb.lowerBound.x / CELL); x <= x1; x++) {
      for (let z = Math.floor(aabb.lowerBound.z / CELL); z <= z1; z++) {
        const cell = this.cells.get(key(x, z));
        if (!cell) continue;
        for (const b of cell) {
          if (this.seen.get(b.id) === stamp) continue;
          this.seen.set(b.id, stamp);
          this.take(b, aabb, result);
        }
      }
    }
    return result;
  }

  private take(b: CANNON.Body, aabb: CANNON.AABB, result: CANNON.Body[]): void {
    if (b.aabbNeedsUpdate) b.updateAABB();
    if (b.aabb.overlaps(aabb)) result.push(b);
  }

  private build(world: CANNON.World): void {
    this.known = world.bodies.length;
    this.cells.clear();
    this.everywhere = [];
    for (const b of world.bodies) {
      b.updateAABB();
      const { lowerBound: lo, upperBound: hi } = b.aabb;
      const x0 = Math.floor(lo.x / CELL), x1 = Math.floor(hi.x / CELL), z0 = Math.floor(lo.z / CELL), z1 = Math.floor(hi.z / CELL);
      const cells = (x1 - x0 + 1) * (z1 - z0 + 1);
      if (b.type !== CANNON.Body.STATIC || !(cells <= MOST_CELLS)) { this.everywhere.push(b); continue; }
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const k = key(x, z), cell = this.cells.get(k);
        if (cell) cell.push(b);
        else this.cells.set(k, [b]);
      }
    }
  }
}

const key = (x: number, z: number): number => (x + 4096) * 8192 + (z + 4096);
