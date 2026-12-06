import * as THREE from 'three';

export interface GrindPath { start: THREE.Vector3; end: THREE.Vector3 }

const PARALLEL = 0.999;
const ON_LINE = 0.05;

const _d = new THREE.Vector3();
const _p = new THREE.Vector3();

function offLine(origin: THREE.Vector3, dir: THREE.Vector3, point: THREE.Vector3): number {
  _p.copy(point).sub(origin);
  return _p.addScaledVector(dir, -_p.dot(dir)).length();
}

function tryMerge(a: GrindPath, b: GrindPath, gap: number): GrindPath | null {
  const dir = new THREE.Vector3().subVectors(a.end, a.start).normalize();
  _d.subVectors(b.end, b.start).normalize();
  if (Math.abs(dir.dot(_d)) < PARALLEL) return null;
  if (offLine(a.start, dir, b.start) > ON_LINE || offLine(a.start, dir, b.end) > ON_LINE) return null;
  const t = (v: THREE.Vector3) => _p.copy(v).sub(a.start).dot(dir);
  const aMax = a.start.distanceTo(a.end);
  const b0 = Math.min(t(b.start), t(b.end)), b1 = Math.max(t(b.start), t(b.end));
  if (b0 > aMax + gap || b1 < -gap) return null;
  const lo = Math.min(0, b0), hi = Math.max(aMax, b1);
  return { start: a.start.clone().addScaledVector(dir, lo), end: a.start.clone().addScaledVector(dir, hi) };
}

/** Joins collinear grind pieces that touch end to end, so a wall built from 2 m pieces grinds as one line */
export function mergeGrindPaths(paths: GrindPath[], gap = 0.25): GrindPath[] {
  const out = paths.map((p) => ({ start: p.start.clone(), end: p.end.clone() }));
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const m = tryMerge(out[i], out[j], gap);
      if (!m) continue;
      out[i] = m;
      out.splice(j, 1);
      j = i;
    }
  }
  return out;
}
