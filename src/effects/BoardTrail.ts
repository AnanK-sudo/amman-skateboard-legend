import * as THREE from 'three';

const POINTS = 36;
/** Metres between two points of the ribbon */
const SPACING = 0.16;
const HALF_WIDTH = 0.09;

const PLAIN = new THREE.Color(0xff9a5c);
const SPECIAL = new THREE.Color(0xffc21f);

/** A ribbon behind the board: faint while rolling fast, bright through air and grinds, gold while a special is ready */
export class BoardTrail {
  special = false;
  private readonly at = Array.from({ length: POINTS }, () => new THREE.Vector3());
  private readonly glow = new Float32Array(POINTS);
  private count = 0;
  private brightness = 0;
  private readonly geo = new THREE.BufferGeometry();
  private readonly pos = new Float32Array(POINTS * 6);
  private readonly col = new Float32Array(POINTS * 6);

  constructor(scene: THREE.Scene) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const index: number[] = [];
    for (let i = 0; i < POINTS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.geo.setIndex(index);
    const mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    }));
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  /** lit: in the air or on a rail. The ribbon lies flat across the way the board travels */
  update(dt: number, board: THREE.Vector3, speed: number, lit: boolean): void {
    const want = speed < 0.8 ? 0 : lit ? 0.75 : Math.max(0, speed / 13 - 0.55) * 0.5;
    this.brightness += (want - this.brightness) * (1 - Math.exp(-9 * dt));
    const far = this.count > 1 && this.at[0].distanceToSquared(board) > 9;
    if (this.count === 0 || far) {
      this.count = 2;
      this.at[0].copy(board);
      this.at[1].copy(board);
      this.glow.fill(0);
    }
    if (this.at[1].distanceToSquared(board) > SPACING * SPACING) {
      const last = this.at.pop()!;
      this.at.unshift(last);
      this.glow.copyWithin(1, 0, POINTS - 1);
      this.count = Math.min(POINTS, this.count + 1);
    }
    this.at[0].copy(board);
    this.glow[0] = this.brightness;

    const c = this.special ? SPECIAL : PLAIN, decay = Math.exp(-2.2 * dt);
    for (let i = 0; i < this.count; i++) {
      if (i > 0) this.glow[i] *= decay;
      const p = this.at[i], a = this.at[Math.max(0, i - 1)], b = this.at[Math.min(this.count - 1, i + 1)];
      let sx = a.z - b.z, sz = b.x - a.x;
      const len = Math.hypot(sx, sz) || 1;
      const taper = 1 - i / (this.count - 1 || 1), w = HALF_WIDTH * (0.3 + 0.7 * taper) / len, g = this.glow[i] * taper;
      sx *= w; sz *= w;
      this.pos[i * 6] = p.x + sx; this.pos[i * 6 + 1] = p.y + 0.05; this.pos[i * 6 + 2] = p.z + sz;
      this.pos[i * 6 + 3] = p.x - sx; this.pos[i * 6 + 4] = p.y + 0.05; this.pos[i * 6 + 5] = p.z - sz;
      for (let k = 0; k < 6; k += 3) { this.col[i * 6 + k] = c.r * g; this.col[i * 6 + k + 1] = c.g * g; this.col[i * 6 + k + 2] = c.b * g; }
    }
    this.geo.setDrawRange(0, (this.count - 1) * 6);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }

  clear(): void { this.count = 0; this.geo.setDrawRange(0, 0); }
}
