export interface LoopShape { x0: number; x1: number; z0: number; z1: number; /** Corner radius */ r: number }
export interface LoopPoint { x: number; z: number; /** 0 faces +Z, PI/2 faces +X */ yaw: number }

const QUARTER = Math.PI / 2;

/** A one-way street round a block, always turning left: west along the north side, south, east, and back north */
export class StreetLoop {
  readonly length: number;
  private readonly sides: number[];
  private readonly arc: number;

  constructor(private readonly shape: LoopShape) {
    const w = shape.x1 - shape.x0 - 2 * shape.r, d = shape.z1 - shape.z0 - 2 * shape.r;
    this.sides = [w, d, w, d];
    this.arc = QUARTER * shape.r;
    this.length = 2 * (w + d) + 4 * this.arc;
  }

  wrap(s: number): number { return ((s % this.length) + this.length) % this.length; }

  at(s: number): LoopPoint {
    const { x0, x1, z0, z1, r } = this.shape;
    // Where each side begins
    const starts = [[x1 - r, z0], [x0, z0 + r], [x0 + r, z1], [x1, z1 - r]];
    let left = this.wrap(s);
    for (let i = 0; i < 4; i++) {
      const yaw = (i - 1) * QUARTER, dx = Math.sin(yaw), dz = Math.cos(yaw);
      const [x, z] = starts[i], side = this.sides[i];
      if (left <= side) return { x: x + dx * left, z: z + dz * left, yaw };
      left -= side;
      if (left <= this.arc || i === 3) {
        const turn = left / r;
        // Left of the way it goes is (cos, -sin)
        const cx = x + dx * side + Math.cos(yaw) * r, cz = z + dz * side - Math.sin(yaw) * r;
        return { x: cx - Math.cos(yaw + turn) * r, z: cz + Math.sin(yaw + turn) * r, yaw: yaw + turn };
      }
      left -= this.arc;
    }
    throw new Error('unreachable');
  }

  /** How far round a place on one of the two long sides is */
  along(side: 'north' | 'south', x: number): number {
    const { x0, x1, r } = this.shape;
    return side === 'north' ? x1 - r - x : this.sides[0] + this.sides[1] + 2 * this.arc + x - x0 - r;
  }

  /** Metres until the next corner begins; 0 inside one */
  toCorner(s: number): number {
    let left = this.wrap(s);
    for (const side of this.sides) {
      if (left <= side) return side - left;
      left -= side;
      if (left < this.arc) return 0;
      left -= this.arc;
    }
    return 0;
  }
}
