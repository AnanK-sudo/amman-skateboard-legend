import * as THREE from 'three';
import * as CANNON from 'cannon-es';

/**
 * Extrudes a side profile (x along the climb, y up) across `width`, centred on z,
 * and builds a matching static trimesh body. Same placement convention as Ramp:
 * the body sits at `position`, turned `rotation` about Y.
 */
export function extrudeProfile(
  points: THREE.Vector2[],
  width: number,
  position: THREE.Vector3,
  rotation: number,
  world: CANNON.World,
): { geometry: THREE.ExtrudeGeometry; body: CANNON.Body } {
  const shape = new THREE.Shape(points);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 1 });
  geometry.translate(0, 0, -width / 2);

  const pos = geometry.attributes['position'] as THREE.BufferAttribute;
  const vertices: number[] = [];
  for (let i = 0; i < pos.count; i++) vertices.push(pos.getX(i), pos.getY(i), pos.getZ(i));
  const indices: number[] = [];
  if (geometry.index) for (let i = 0; i < geometry.index.count; i++) indices.push(geometry.index.getX(i));
  else for (let i = 0; i < pos.count; i++) indices.push(i);

  const body = new CANNON.Body({ type: CANNON.Body.STATIC, mass: 0 });
  body.addShape(new CANNON.Trimesh(vertices, indices));
  body.position.set(position.x, position.y, position.z);
  body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), rotation);
  // addShape sized the AABB before the turn; a static body never refreshes it on its own
  body.aabbNeedsUpdate = true;
  world.addBody(body);
  return { geometry, body };
}

/** Points along a circular transition from flat (angle 0) up to `toAngle`, starting at (x0, 0) */
export function transitionArc(x0: number, radius: number, toAngle: number, segments: number): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (toAngle * i) / segments;
    pts.push(new THREE.Vector2(x0 + radius * Math.sin(a), radius * (1 - Math.cos(a))));
  }
  return pts;
}

/** Thin grey pipe along the top edge, across the width, at local (x, y) */
export function copingMesh(x: number, y: number, width: number): THREE.Mesh {
  const pipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, width, 8),
    new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.8, roughness: 0.35 }),
  );
  pipe.name = 'coping';
  pipe.rotation.x = Math.PI / 2;
  pipe.position.set(x, y - 0.02, 0);
  pipe.castShadow = true;
  return pipe;
}
