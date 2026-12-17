import * as CANNON from 'cannon-es';
import type { MapShape } from '@/ui/Minimap';

/** Wider and deeper than this it is ground, not a thing on it */
const GROUND = 60;

const COLORS = { floor: '#6a5d4b', ride: '#b9a380', low: '#8d7d64', tall: '#2b241c' };

/** Every solid thing seen from above, for the minimap: ridden surfaces light, buildings dark */
export function mapShapes(world: CANNON.World): MapShape[] {
  const out: (MapShape & { order: number })[] = [];
  const euler = new CANNON.Vec3();
  for (const b of world.bodies) {
    b.quaternion.toEuler(euler, 'YZX');
    const yaw = euler.y, cos = Math.cos(yaw), sin = Math.sin(yaw);
    b.shapes.forEach((s, i) => {
      const o = b.shapeOffsets[i];
      let tris: number[] | undefined;
      let w = 0, d = 0, top = 0, cx = o.x, cz = o.z;
      if (s instanceof CANNON.Box) {
        [w, d, top] = [s.halfExtents.x * 2, s.halfExtents.z * 2, b.position.y + o.y + s.halfExtents.y];
      } else if (s instanceof CANNON.Trimesh) {
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y1 = -Infinity;
        for (let v = 0; v < s.vertices.length; v += 3) {
          x0 = Math.min(x0, s.vertices[v]); x1 = Math.max(x1, s.vertices[v]);
          y1 = Math.max(y1, s.vertices[v + 1]);
          z0 = Math.min(z0, s.vertices[v + 2]); z1 = Math.max(z1, s.vertices[v + 2]);
        }
        [w, d, top, cx, cz] = [x1 - x0, z1 - z0, b.position.y + y1, cx + (x0 + x1) / 2, cz + (z0 + z1) / 2];
        const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
        tris = [];
        for (let t = 0; t < s.indices.length; t += 3) {
          const [ax, az, bx, bz, cx, cz] = [0, 1, 2].flatMap((k) => [s.vertices[s.indices[t + k] * 3] - mx, s.vertices[s.indices[t + k] * 3 + 2] - mz]);
          // Only what faces up: undersides are wound the other way and would cut holes in it
          if ((bz - az) * (cx - ax) - (bx - ax) * (cz - az) > 1e-6) tris.push(ax, az, bx, bz, cx, cz);
        }
      } else return;
      if (w > GROUND && d > GROUND) return;
      const ramp = s instanceof CANNON.Trimesh;
      const order = top <= 0.15 ? 0 : ramp || top < 1.3 ? 1 : top < 2.2 ? 2 : 3;
      out.push({
        x: b.position.x + cx * cos + cz * sin, z: b.position.z - cx * sin + cz * cos, w, d, yaw, order, ...(tris ? { tris } : {}),
        color: order === 0 ? COLORS.floor : order === 1 ? COLORS.ride : order === 2 && !ramp ? COLORS.low : ramp ? COLORS.ride : COLORS.tall,
      });
    });
  }
  return out.sort((a, b) => a.order - b.order);
}
