import { el } from './dom';

export interface MapShape { x: number; z: number; w: number; d: number; yaw: number; color: string; /** Triangles seen from above, as x, z pairs from the middle; without them it is a rectangle */ tris?: number[] }
export interface MapLine { x0: number; z0: number; x1: number; z1: number }
/** A named piece of the city, edges in the world */
export interface MapSpot { x0: number; x1: number; z0: number; z1: number; owned: boolean }
export interface MapView { canvas: HTMLCanvasElement }

const SIZE = 148;
/** Metres from the rider to the edge */
const RANGE = 34;
/** The drawn world, pixels a metre */
const SCALE = 4;

/** The streets around the rider, drawn once as a picture and then slid under them. North stays up */
export class Minimap implements MapView {
  readonly canvas = el('canvas.hud-map', { width: SIZE * 2, height: SIZE * 2 });
  private readonly ctx = this.canvas.getContext('2d');
  private picture: HTMLCanvasElement | null = null;
  private originX = 0;
  private originZ = 0;
  /** Framed on the map, in one colour when the player holds them and another when not */
  spots: MapSpot[] = [];
  /** A way to go, from the rider on; its end is marked, at the edge when it is further than the map */
  way: { x: number; z: number }[] = [];
  /** Somebody riding along, kept on the edge when they are further than the map */
  friend: { x: number; z: number } | null = null;

  /** shapes are drawn in order, lines (rails and ledges) on top */
  setWorld(bounds: { x0: number; x1: number; z0: number; z1: number }, shapes: MapShape[], lines: MapLine[]): void {
    const pic = el('canvas', { width: (bounds.x1 - bounds.x0) * SCALE, height: (bounds.z1 - bounds.z0) * SCALE });
    const c = pic.getContext('2d');
    if (!c) return;
    this.originX = bounds.x0;
    this.originZ = bounds.z0;
    for (const s of shapes) {
      c.save();
      c.translate((s.x - bounds.x0) * SCALE, (s.z - bounds.z0) * SCALE);
      c.rotate(-s.yaw);
      c.fillStyle = s.color;
      if (s.tris) {
        c.beginPath();
        for (let i = 0; i < s.tris.length; i += 6) {
          c.moveTo(s.tris[i] * SCALE, s.tris[i + 1] * SCALE);
          c.lineTo(s.tris[i + 2] * SCALE, s.tris[i + 3] * SCALE);
          c.lineTo(s.tris[i + 4] * SCALE, s.tris[i + 5] * SCALE);
          c.closePath();
        }
        c.fill();
        // Closes the hairlines between neighbours
        c.strokeStyle = s.color;
        c.lineWidth = 1;
        c.stroke();
      } else c.fillRect(-s.w * SCALE / 2, -s.d * SCALE / 2, s.w * SCALE, s.d * SCALE);
      c.restore();
    }
    c.strokeStyle = '#ff6b35';
    c.lineWidth = 3;
    c.beginPath();
    for (const l of lines) {
      c.moveTo((l.x0 - bounds.x0) * SCALE, (l.z0 - bounds.z0) * SCALE);
      c.lineTo((l.x1 - bounds.x0) * SCALE, (l.z1 - bounds.z0) * SCALE);
    }
    c.stroke();
    this.picture = pic;
  }

  /** pickups: where the ones still to find are */
  update(x: number, z: number, yaw: number, pickups: { x: number; z: number }[] = []): void {
    const c = this.ctx;
    if (!c) return;
    const s = this.canvas.width, k = s / (RANGE * 2);
    c.fillStyle = '#4a4136';
    c.fillRect(0, 0, s, s);
    if (this.picture) {
      const span = RANGE * 2 * SCALE;
      c.drawImage(this.picture, (x - RANGE - this.originX) * SCALE, (z - RANGE - this.originZ) * SCALE, span, span, 0, 0, s, s);
    }
    c.lineWidth = 4;
    for (const { x0, x1, z0, z1, owned } of this.spots) {
      const at = [s / 2 + (x0 - x) * k, s / 2 + (z0 - z) * k, (x1 - x0) * k, (z1 - z0) * k] as const;
      c.fillStyle = owned ? 'rgba(123, 214, 111, 0.3)' : 'rgba(247, 238, 220, 0.08)';
      c.fillRect(...at);
      c.strokeStyle = owned ? '#7bd66f' : 'rgba(247, 238, 220, 0.55)';
      c.strokeRect(...at);
    }
    if (this.way.length > 1) {
      const pts = [{ x, z }, ...this.way.slice(1)].map((p) => [s / 2 + (p.x - x) * k, s / 2 + (p.z - z) * k]);
      c.lineJoin = c.lineCap = 'round';
      for (const [color, wide] of [['#17130f', 13], ['#ff6b35', 7]] as const) {
        c.strokeStyle = color;
        c.lineWidth = wide;
        c.beginPath();
        pts.forEach(([px, pz], i) => (i ? c.lineTo(px, pz) : c.moveTo(px, pz)));
        c.stroke();
      }
      const [ex, ez] = pts[pts.length - 1], out = Math.max(1, Math.max(Math.abs(ex - s / 2), Math.abs(ez - s / 2)) / (s / 2 - 16));
      c.fillStyle = '#ff6b35';
      c.strokeStyle = '#17130f';
      c.lineWidth = 5;
      c.beginPath();
      c.arc(s / 2 + (ex - s / 2) / out, s / 2 + (ez - s / 2) / out, 11, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    c.fillStyle = '#ffc83d';
    for (const p of pickups) {
      const px = s / 2 + (p.x - x) * k, pz = s / 2 + (p.z - z) * k;
      if (px < 0 || pz < 0 || px > s || pz > s) continue;
      c.beginPath();
      c.arc(px, pz, 8, 0, Math.PI * 2);
      c.fill();
    }
    if (this.friend) {
      const dx = (this.friend.x - x) * k, dz = (this.friend.z - z) * k, out = Math.max(1, Math.max(Math.abs(dx), Math.abs(dz)) / (s / 2 - 16));
      c.fillStyle = '#4fd1c5';
      c.strokeStyle = '#17130f';
      c.lineWidth = 5;
      c.beginPath();
      c.arc(s / 2 + dx / out, s / 2 + dz / out, 12, 0, Math.PI * 2);
      c.stroke();
      c.fill();
    }
    c.save();
    c.translate(s / 2, s / 2);
    c.rotate(Math.PI - yaw);
    c.fillStyle = '#f7eedc';
    c.strokeStyle = '#17130f';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(0, -19);
    c.lineTo(-13, 14);
    c.lineTo(0, 7);
    c.lineTo(13, 14);
    c.closePath();
    c.stroke();
    c.fill();
    c.restore();
  }
}
