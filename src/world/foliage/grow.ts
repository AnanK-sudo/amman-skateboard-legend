import * as THREE from 'three';

/** What a kind of tree does as it grows. Lengths in metres, angles in radians */
export interface Species {
  /** Trunk: how tall before it forks, how thick at the foot */
  trunk: number; girth: number;
  /** Times it forks, and into how many */
  forks: number; into: number;
  /** How far a branch leans away from the one it grows from, and how much shorter it is */
  lean: number; shorter: number;
  /** How crooked the wood is, and how much it turns up to the light (or hangs, below 0) */
  crooked: number; lift: number;
  /** Leaf cards: how many at each tip, how big, and how far they scatter */
  leaves: number; leaf: number; scatter: number;
}

export const SPECIES = {
  /** Short, thick, twisted trunk under a round grey-green head */
  olive: { trunk: 0.95, girth: 0.2, forks: 4, into: 3, lean: 0.72, shorter: 0.74, crooked: 0.42, lift: 0.16, leaves: 5, leaf: 0.62, scatter: 0.42 },
  /** Wide and flat on top, thin inside */
  jacaranda: { trunk: 1.7, girth: 0.17, forks: 4, into: 3, lean: 0.62, shorter: 0.79, crooked: 0.24, lift: 0.1, leaves: 6, leaf: 0.72, scatter: 0.55 },
} satisfies Record<string, Species>;

/** How finely a plant is made: 0 as seen close by, 1 across a street, 2 from the next part of town. The same seed is the same plant at each */
export type Detail = 0 | 1 | 2;
/** One leaf card in so many is kept, and how much bigger it is to fill the same crown */
const KEPT = [[1, 1], [2, 1.36], [6, 2.2]] as const;

export interface Grown { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry }

const random = (seed: number) => { let s = (seed * 7919) % 2147483647 || 1; return () => ((s = (s * 48271) % 2147483647) / 2147483647); };

/** Collects corners and faces */
class Weave {
  readonly pos: number[] = []; readonly nor: number[] = []; readonly uv: number[] = []; readonly loose: number[] = []; readonly index: number[] = [];

  /** A round, tapering length of wood along a line of points */
  tube(points: THREE.Vector3[], from: number, to: number, sides: number): void {
    const start = this.pos.length / 3, dir = new THREE.Vector3(), side = new THREE.Vector3(1, 0, 0.1), up = new THREE.Vector3(), out = new THREE.Vector3();
    let run = 0;
    points.forEach((p, i) => {
      dir.subVectors(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]).normalize();
      side.addScaledVector(dir, -side.dot(dir)).normalize();
      up.crossVectors(dir, side);
      if (i) run += p.distanceTo(points[i - 1]);
      const t = i / (points.length - 1), r = from + (to - from) * t;
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        out.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
        this.pos.push(p.x + out.x * r, p.y + out.y * r, p.z + out.z * r);
        this.nor.push(out.x, out.y, out.z);
        this.uv.push(k / sides, run);
        this.loose.push(0);
      }
      if (i) for (let k = 0; k < sides; k++) { const b = start + i * (sides + 1) + k, a = b - sides - 1; this.index.push(a, a + 1, b, b, a + 1, b + 1); }
    });
  }

  /** A flat card of leaves. Its light comes from outside the crown, not off the card, so the head of the tree shades as one round thing */
  card(at: THREE.Vector3, along: THREE.Vector3, across: THREE.Vector3, long: number, wide: number, out: THREE.Vector3, bend = 0, bends = 6): void {
    const n = this.pos.length / 3, rows = bend ? bends : 1, p = new THREE.Vector3();
    for (let r = 0; r <= rows; r++) for (const s of [-0.5, 0.5]) {
      const t = r / rows;
      p.copy(at).addScaledVector(along, long * t).addScaledVector(across, s * wide);
      p.y -= bend * t * t * long;
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(out.x, out.y, out.z);
      this.uv.push(s + 0.5, t);
      this.loose.push(bend ? t * t : 0.35 + t * 0.65);
    }
    for (let r = 0; r < rows; r++) { const a = n + r * 2; this.index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }

  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('loose', new THREE.Float32BufferAttribute(this.loose, 1));
    g.setIndex(this.index);
    return g;
  }
}

/** Grows a tree from a seed: wood that forks and thins, each piece bent a little on its way, and leaves at the ends */
export function grow(kind: Species, seed: number, detail: Detail = 0): Grown {
  const [one, bigger] = KEPT[detail];
  let cards = 0;
  const rnd = random(seed), wood = new Weave(), leaves = new Weave(), tips: THREE.Vector3[] = [], both = () => rnd() * 2 - 1;
  const branch = (from: THREE.Vector3, dir: THREE.Vector3, long: number, thick: number, left: number) => {
    const points = [from.clone()], way = dir.clone(), at = from.clone(), steps = left > 1 ? 4 : 2;
    for (let i = 0; i < steps; i++) {
      way.add(new THREE.Vector3(both(), both() * 0.5, both()).multiplyScalar(kind.crooked * 0.55));
      way.y += kind.lift * 0.5;
      way.normalize();
      at.addScaledVector(way, long / steps);
      points.push(at.clone());
    }
    const end = thick * (left ? 0.72 : 0.4);
    // Twigs are lost among the leaves from further off
    if (left >= detail) wood.tube(detail === 2 ? [points[0], points[points.length - 1]] : points, left === kind.forks ? thick * 1.25 : thick, end, detail ? 5 - detail : left > 2 ? 9 : left > 0 ? 6 : 4);
    if (!left) { tips.push(at.clone()); return; }
    if (left === 1) tips.push(at.clone());
    const turn = rnd() * Math.PI * 2, side = new THREE.Vector3(1, 0, 0).cross(way).normalize();
    for (let i = 0; i < kind.into; i++) {
      const out = side.clone().applyAxisAngle(way, turn + (i / kind.into) * Math.PI * 2 + both() * 0.4), lean = kind.lean * (0.7 + rnd() * 0.6);
      branch(at, way.clone().multiplyScalar(Math.cos(lean)).addScaledVector(out, Math.sin(lean)).normalize(), long * kind.shorter * (0.8 + rnd() * 0.4), end * 0.8, left - 1);
    }
  };
  branch(new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(both() * 0.12, 1, both() * 0.12).normalize(), kind.trunk, kind.girth, kind.forks);
  const middle = tips.reduce((sum, t) => sum.add(t), new THREE.Vector3()).multiplyScalar(1 / tips.length).add(new THREE.Vector3(0, -0.4, 0));
  for (const tip of tips) for (let i = 0; i < kind.leaves; i++) {
    const at = tip.clone().add(new THREE.Vector3(both(), both() * 0.8, both()).multiplyScalar(kind.scatter));
    const out = at.clone().sub(middle).normalize(), along = out.clone().add(new THREE.Vector3(both(), both(), both()).multiplyScalar(0.9)).normalize();
    const across = new THREE.Vector3(both(), both(), both()).cross(along).normalize(), size = kind.leaf * (0.75 + rnd() * 0.5) * bigger;
    if (cards++ % one === 0) leaves.card(at.addScaledVector(along, -size / 2), along, across, size, size, out);
  }
  return { wood: wood.done(), leaves: leaves.done() };
}

/** A date palm: a ringed trunk that leans, and a crown of long fronds that arch over, the oldest hanging */
export function growPalm(seed: number, high = 6.2, detail: Detail = 0): Grown {
  const rnd = random(seed), wood = new Weave(), leaves = new Weave(), lean = rnd() * Math.PI * 2, by = 0.25 + rnd() * 0.5;
  const points = Array.from({ length: 13 }, (_, i) => { const t = i / 12; return new THREE.Vector3(Math.cos(lean) * by * t * t, high * t - 0.1, Math.sin(lean) * by * t * t); });
  const sides = [12, 7, 4][detail];
  wood.tube(points.filter((_, i) => i % [1, 3, 6][detail] === 0), 0.25, 0.17, sides);
  const top = points[12], up = new THREE.Vector3(0, 1, 0);
  // The stumps of old fronds under the crown
  wood.tube([top.clone().add(new THREE.Vector3(0, -0.55, 0)), top.clone().add(new THREE.Vector3(0, -0.2, 0)), top.clone().add(new THREE.Vector3(0, 0.25, 0))], 0.2, 0.3, sides);
  const count = 34;
  for (let i = 0; i < count; i++) {
    const age = i / count, a = i * 2.39996 + rnd() * 0.3, rise = 1.25 - age * 1.75, flat = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const along = flat.clone().multiplyScalar(Math.cos(rise)).addScaledVector(up, Math.sin(rise)), across = new THREE.Vector3().crossVectors(along, up).normalize();
    const long = 2.5 + rnd() * 0.7;
    if (detail === 2 && i % 2) continue;
    // Two halves folded along the rib
    for (const s of [-1, 1]) {
      const tilt = across.clone().multiplyScalar(s).addScaledVector(new THREE.Vector3().crossVectors(across, along), 0.55).normalize();
      frond(leaves, top.clone().addScaledVector(up, 0.12), along, tilt, long, 0.5, flat.clone().multiplyScalar(0.5).addScaledVector(up, 0.85).normalize(), 0.3 + age * 0.3, [6, 3, 2][detail]);
    }
  }
  return { wood: wood.done(), leaves: leaves.done() };
}

function frond(leaves: Weave, at: THREE.Vector3, along: THREE.Vector3, across: THREE.Vector3, long: number, wide: number, out: THREE.Vector3, bend: number, bends: number): void {
  leaves.card(at.clone().addScaledVector(across, wide / 2), along, across, long, wide, out, bend, bends);
}

/** A cypress: a narrow flame of small sprays, close about a thin trunk */
export function growCypress(seed: number, high = 6.5, detail: Detail = 0): Grown {
  const [one, bigger] = KEPT[detail];
  const rnd = random(seed), wood = new Weave(), leaves = new Weave(), both = () => rnd() * 2 - 1;
  wood.tube([new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0, high * 0.4, 0), new THREE.Vector3(0, high * 0.8, 0)], 0.12, 0.03, [7, 4, 3][detail]);
  const count = 520;
  for (let i = 0; i < count; i++) {
    const t = i / count, y = 0.35 + t * (high - 0.5), a = i * 2.39996, girth = 0.78 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) ** 0.7 * (1 - t * 0.45) * (0.82 + rnd() * 0.24);
    const out = new THREE.Vector3(Math.cos(a), 0.12, Math.sin(a)).normalize(), along = new THREE.Vector3(out.x * 0.35 + both() * 0.12, 1, out.z * 0.35 + both() * 0.12).normalize();
    const across = new THREE.Vector3(-out.z, 0, out.x).addScaledVector(out, both() * 0.7).normalize(), size = 0.62 * (1 - t * 0.35) * bigger;
    if (i % one === 0) leaves.card(new THREE.Vector3(out.x * girth * 0.8, y - size * 0.4, out.z * girth * 0.8), along, across, size * 1.25, size * 0.8, out);
  }
  return { wood: wood.done(), leaves: leaves.done() };
}

/** A tuft of grass: blades that curve out from one foot. From further off it has fewer and wider ones, with fewer bends */
export function growTuft(seed: number, detail: Detail = 0): THREE.BufferGeometry {
  const [blades, bends, girth] = ([[16, 3, 0.011], [8, 1, 0.022], [3, 1, 0.055]] as const)[detail];
  const rnd = random(seed), w = new Weave(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < blades; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.16, high = 0.16 + rnd() * 0.2, lean = 0.3 + rnd() * 0.6, n = w.pos.length / 3;
    const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    for (let s = 0; s <= bends; s++) {
      const t = s / bends, wide = girth * (1 - t * 0.92);
      for (const e of [-1, 1]) {
        const p = out.clone().multiplyScalar(r + lean * high * t * t).addScaledVector(up, high * t * (1 - lean * 0.25 * t)).addScaledVector(side, e * wide);
        w.pos.push(p.x, p.y, p.z);
        w.nor.push(out.x * 0.4, 0.9, out.z * 0.4);
        w.uv.push(e * 0.5 + 0.5, t);
        w.loose.push(t * t);
      }
      if (s) { const b = n + s * 2; w.index.push(b - 2, b - 1, b, b, b - 1, b + 1); }
    }
  }
  return w.done();
}
