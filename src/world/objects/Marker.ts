import * as THREE from 'three';

/** Fades from solid at its foot to nothing */
function fade(): THREE.DataTexture {
  const n = 64, data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) data.set([255, 255, 255, Math.round(255 * (1 - i / (n - 1)) ** 1.6)], i * 4);
  const map = new THREE.DataTexture(data, 1, n);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** A ring on the ground, a light standing in it that is seen over the roofs, and something turning over it */
export class Marker {
  readonly group = new THREE.Group();
  private readonly ring: THREE.Mesh;
  private readonly beams: { mat: THREE.MeshBasicMaterial; opacity: number }[] = [];
  private time = 0;

  constructor(radius: number, color: number, beam: number, private readonly sign: THREE.Object3D | null = null) {
    const map = fade(), look = { color, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide };
    this.ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.22, radius, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...look, opacity: 0.95 }));
    this.ring.position.y = 0.06;
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.9, 48, 1, true).translate(0, 0.45, 0), new THREE.MeshBasicMaterial({ ...look, map, opacity: 0.6 }));
    this.group.add(this.ring, skirt);
    if (sign) { this.group.add(sign); sign.scale.setScalar(0.62); }
    if (beam > 0) for (const [through, opacity] of [[false, 0.6], [true, 0.22]] as const) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, beam, 18, 1, true).translate(0, beam / 2, 0), new THREE.MeshBasicMaterial({ ...look, map, opacity, depthTest: !through }));
      m.renderOrder = 5;
      this.beams.push({ mat: m.material, opacity });
      this.group.add(m);
    }
    this.group.traverse((o) => { o.castShadow = false; });
  }

  /** away: how far off the rider is. The sign makes room for whoever stands under it */
  update(dt: number, away: number): void {
    this.time += dt;
    if (this.sign) {
      this.sign.scale.setScalar(0.62 * Math.max(0.001, Math.min(1, (away - 1.6) / 2)));
      this.sign.position.y = 1.7 + Math.sin(this.time * 2.6) * 0.14;
      this.sign.rotation.y = this.time * 1.6;
    }
    // Close up the ring says enough, and the light would stand in the way
    for (const { mat, opacity } of this.beams) mat.opacity = opacity * Math.max(0.12, Math.min(1, (away - 6) / 22));
    this.ring.scale.setScalar(1 + 0.05 * Math.sin(this.time * 5));
  }
}
