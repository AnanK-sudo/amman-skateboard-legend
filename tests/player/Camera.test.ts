import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { FollowCamera } from '@/player/Camera';
import { nextView, VIEW_NAMES } from '@/player/cameraViews';

const target = new THREE.Vector3(0, 0.9, 0);

function run(cam: FollowCamera, seconds: number, framing: number, chestSide = 1, yaw = 0): void {
  for (let t = 0; t < seconds; t += 1 / 60) cam.update(1 / 60, target, 0, 15, yaw, framing, chestSide);
}

/** Degrees the camera sits from straight behind a rider heading at yaw, positive toward a regular rider's chest */
function angleFromBehind(cam: FollowCamera, yaw = 0): number {
  const x = cam.camera.position.x - target.x, z = cam.camera.position.z - target.z;
  const behind = yaw + Math.PI;
  const a = Math.atan2(x, z) - behind;
  return THREE.MathUtils.radToDeg(Math.atan2(Math.sin(a), Math.cos(a)));
}

function horizontalDistance(cam: FollowCamera): number {
  return Math.hypot(cam.camera.position.x - target.x, cam.camera.position.z - target.z);
}

describe('FollowCamera', () => {
  it('settles behind the skater close enough to frame the whole body', () => {
    const cam = new FollowCamera(1.5);
    run(cam, 4, 0);
    expect(cam.camera.position.z).toBeLessThan(-3.5); // travel is +Z at yaw 0, so behind is -Z
    expect(Math.abs(cam.camera.position.x)).toBeLessThan(0.05);
    expect(horizontalDistance(cam)).toBeLessThan(4.6);
    expect(cam.camera.position.y).toBeLessThan(target.y + 1.6);
  });

  it('swings out behind the back and closer at full framing, where no knee hides the board', () => {
    const cam = new FollowCamera(1.5);
    run(cam, 3, 0);
    const chase = horizontalDistance(cam);
    run(cam, 1.5, 1, 1);
    expect(horizontalDistance(cam)).toBeLessThan(chase - 0.8);
    expect(cam.camera.position.x).toBeGreaterThan(1.2); // regular faces -X (right of travel)
  });

  it('swings to the other side for goofy', () => {
    const cam = new FollowCamera(1.5);
    run(cam, 3, 0, -1);
    run(cam, 1.5, 1, -1);
    expect(cam.camera.position.x).toBeLessThan(-1.2);
  });

  it('is behind at framing 0 after a trick', () => {
    const cam = new FollowCamera(1.5);
    run(cam, 3, 0);
    run(cam, 1.5, 1);
    run(cam, 3, 0);
    expect(Math.abs(cam.camera.position.x)).toBeLessThan(0.1);
  });
});

describe('FollowCamera trick framing', () => {
  it('sits at the full swing the moment framing is full: no spring lag on top', () => {
    const cam = new FollowCamera(1.5);
    run(cam, 3, 0);
    cam.update(1 / 60, target, 0, 15, 0, 1, 1);
    expect(angleFromBehind(cam)).toBeCloseTo(-58, 0);
  });

  it('turns by half the swing at half framing', () => {
    const cam = new FollowCamera(1.5);
    run(cam, 1, 0);
    run(cam, 3, 0.5);
    expect(angleFromBehind(cam)).toBeCloseTo(-29, 0);
  });

  it('keeps the swing on the new heading after a heading flip', () => {
    const cam = new FollowCamera(1.5);
    run(cam, 1, 0);
    for (let t = 0; t < 3; t += 1 / 60) cam.update(1 / 60, target, 4, 15, 0, 1, 1);
    const swing = angleFromBehind(cam);
    for (let t = 0; t < 0.6; t += 1 / 60) cam.update(1 / 60, target, 3, 15, Math.PI, 1, 1);
    expect(Math.abs(angleFromBehind(cam, Math.PI) - swing)).toBeLessThan(20);
  });

  it('never lets the look-at point trail more than 0.5 m', () => {
    const cam = new FollowCamera(1.5);
    run(cam, 3, 0);
    const up = new THREE.Vector3(0, 3.9, 0);
    cam.update(1 / 60, up, 0, 15, 0, 0, 1);
    expect(cam.lookPoint.distanceTo(up.clone().add(new THREE.Vector3(0, 0.1, 0)))).toBeLessThan(0.5 + 1e-6);
  });

  it('still eases the look-at point over small moves', () => {
    const cam = new FollowCamera(1.5);
    run(cam, 3, 0);
    const near = new THREE.Vector3(0, 1.1, 0);
    cam.update(1 / 60, near, 0, 15, 0, 0, 1);
    expect(cam.lookPoint.y).toBeLessThan(1.15);
    expect(cam.lookPoint.y).toBeGreaterThan(1.0);
  });
});

describe('FollowCamera input and modes', () => {
  it('ignores the mouse unless free-look is held', () => {
    const a = new FollowCamera(1.5), b = new FollowCamera(1.5);
    run(a, 2, 0);
    run(b, 2, 0);
    b.freeLook(false, 400, 200);
    run(a, 0.5, 0);
    run(b, 0.5, 0);
    expect(b.camera.position.distanceTo(a.camera.position)).toBeLessThan(1e-6);
  });

  it('looks around while held, then eases back over about a second', () => {
    const cam = new FollowCamera(1.5);
    run(cam, 3, 0);
    const rest = cam.camera.position.clone();
    cam.freeLook(true, 400, 0);
    run(cam, 0.1, 0);
    expect(cam.camera.position.distanceTo(rest)).toBeGreaterThan(1);
    cam.freeLook(false, 0, 0);
    run(cam, 0.3, 0);
    expect(cam.camera.position.distanceTo(rest)).toBeGreaterThan(0.3);
    run(cam, 1.5, 0);
    expect(cam.camera.position.distanceTo(rest)).toBeLessThan(0.1);
  });

  it('follows a walker from 3.5 m', () => {
    const cam = new FollowCamera(1.5);
    for (let t = 0; t < 4; t += 1 / 60) cam.update(1 / 60, target, 0, 15, 0, 0, 1, 'walk');
    expect(horizontalDistance(cam)).toBeCloseTo(3.5 * Math.cos(0.2), 1);
  });
});

describe('FollowCamera when the rider reverses', () => {
  it('swings back behind the rider within 0.6 s when the heading flips (rolling back down a ramp)', () => {
    const cam = new FollowCamera(1.5);
    for (let t = 0; t < 3; t += 1 / 60) cam.update(1 / 60, target, 4, 15, 0);
    for (let t = 0; t < 0.6; t += 1 / 60) cam.update(1 / 60, target, 3, 15, Math.PI);
    // Heading PI travels toward -Z, so behind is +Z
    const off = new THREE.Vector2(cam.camera.position.x - target.x, cam.camera.position.z - target.z);
    const angleFromBehind = Math.abs(Math.atan2(off.x, off.y));
    expect(THREE.MathUtils.radToDeg(angleFromBehind)).toBeLessThan(20);
  });
});

describe('FollowCamera against walls and ramps', () => {
  it('pulls in to stay in front of anything solid between it and the rider', () => {
    const cam = new FollowCamera(1.5);
    // A wall 1.5 m behind the rider (travel +Z at yaw 0, so behind is -Z)
    cam.occluder = (from, to) => {
      if (to.z > -1.5) return null;
      return (from.z + 1.5) / (from.z - to.z) * from.distanceTo(to);
    };
    run(cam, 3, 0);
    expect(cam.camera.position.z).toBeGreaterThan(-1.5);
    expect(cam.camera.position.distanceTo(target)).toBeGreaterThan(0.5);
  });

  it('climbs over the rider when something solid is right behind them, low or tall', () => {
    for (const height of [1.6, 50]) {
      const cam = new FollowCamera(1.5);
      // Its face is 0.6 m behind
      cam.occluder = (from, to) => {
        if (to.z > -0.6) return null;
        const t = (from.z + 0.6) / (from.z - to.z);
        return from.y + (to.y - from.y) * t < height ? t * from.distanceTo(to) : null;
      };
      run(cam, 3, 0);
      const p = cam.camera.position;
      expect(p.z > -0.6 || p.y > height).toBe(true);
      expect(p.distanceTo(target)).toBeGreaterThan(1);
    }
  });

  it('comes closer and widens the lens with a wide wall behind, rather than looking straight down', () => {
    const cam = new FollowCamera(16 / 9);
    cam.view = 'close';
    let wall = true;
    cam.occluder = (from, to) => (wall && to.z < -1.2 ? (from.z + 1.2) / (from.z - to.z) * from.distanceTo(to) : null);
    run(cam, 2, 0);
    const p = cam.camera.position, steep = THREE.MathUtils.radToDeg(Math.asin((p.y - target.y) / p.distanceTo(target)));
    expect(p.z).toBeGreaterThan(-1.2);
    expect(steep).toBeLessThan(42);
    expect(cam.camera.fov).toBeGreaterThan(74);
    // All of a rider of 1.75 m is in the picture
    cam.camera.updateMatrixWorld();
    for (const y of [0, 1.75]) expect(Math.abs(new THREE.Vector3(0, y, 0).project(cam.camera).y)).toBeLessThan(1);
    // Past the end of the wall it goes back out without a jump
    wall = false;
    let last = p.distanceTo(target), worst = 0;
    for (let i = 0; i < 90; i++) { run(cam, 1 / 60, 0); const d = cam.camera.position.distanceTo(target); worst = Math.max(worst, Math.abs(d - last)); last = d; }
    expect(worst).toBeLessThan(0.2);
    expect(last).toBeGreaterThan(2.7);
  });

  it('looks round something narrow behind the rider instead of climbing, and off a wall close beside', () => {
    const at = new THREE.Vector3(0, 0.9, 0), roll = (blocks: (p: THREE.Vector3) => boolean) => {
      const cam = new FollowCamera(16 / 9);
      cam.occluder = (_, to) => (blocks(to) ? 1.2 : null);
      cam.snap(at, 0);
      for (let i = 0; i < 180; i++) cam.update(1 / 60, at, 5, 15, 0);
      return cam.camera.position;
    };
    const free = roll(() => false).clone(), post = roll((p) => Math.abs(p.x) < 0.8).clone(), bus = roll((p) => p.x > 0.7).clone();
    expect(Math.abs(post.x)).toBeGreaterThan(0.8);
    expect(post.y).toBeCloseTo(free.y, 1);
    expect(post.distanceTo(at)).toBeCloseTo(free.distanceTo(at), 1);
    expect(bus.x).toBeLessThan(-0.6);
  });

  /** Solid past that far behind the rider, who is at the origin and heads for +Z; with a corner also past that far to their sides */
  const solidBehind = (back: number, side = Infinity) => (from: THREE.Vector3, to: THREE.Vector3): number | null => {
    const way = to.clone().sub(from), hits = [way.z < 0 ? (-back - from.z) / way.z : 2, way.x !== 0 ? (Math.sign(way.x) * side - from.x) / way.x : 2].filter((t) => t >= 0 && t <= 1);
    return hits.length ? Math.min(...hits) * way.length() : null;
  };

  it.each([0.31, 0.5, 0.7])('is never in a wall %f m behind the rider, and comes round beside them', (back) => {
    const cam = new FollowCamera(16 / 9), target = new THREE.Vector3(0, 0.9, 0);
    cam.view = 'close';
    cam.occluder = solidBehind(back);
    cam.snap(target, 0);
    for (let i = 0; i < 90; i++) {
      cam.update(1 / 60, target);
      expect(cam.camera.position.z).toBeGreaterThan(-back);
    }
    expect(cam.camera.position.distanceTo(target)).toBeGreaterThan(2.5);
  });

  it('looks at a rider backed into a corner from their front', () => {
    const cam = new FollowCamera(16 / 9), target = new THREE.Vector3(0, 0.9, 0);
    cam.view = 'close';
    cam.occluder = solidBehind(0.35, 0.35);
    cam.snap(target, 0);
    for (let i = 0; i < 90; i++) {
      cam.update(1 / 60, target);
      expect(cam.camera.position.z).toBeGreaterThan(-0.35);
      expect(Math.abs(cam.camera.position.x)).toBeLessThan(0.35);
    }
  });

  it('goes back out to its chase distance once the way is clear', () => {
    const cam = new FollowCamera(1.5);
    let blocked = true;
    cam.occluder = (from, to) => (blocked ? 0.3 * from.distanceTo(to) : null);
    run(cam, 1, 0);
    blocked = false;
    run(cam, 1, 0);
    expect(horizontalDistance(cam)).toBeGreaterThan(3.5);
  });
});

describe('FollowCamera never cuts', () => {
  const dist = (cam: FollowCamera) => cam.camera.position.distanceTo(target);

  it('stays on its side when the chest side changes in the middle of a combo (a landed 180), and takes the new one after it', () => {
    const cam = new FollowCamera(1.5);
    run(cam, 2, 1, 1);
    let prev = angleFromBehind(cam), worst = 0;
    for (let t = 0; t < 0.6; t += 1 / 60) {
      cam.update(1 / 60, target, 0, 15, 0, 1, -1);
      const a = angleFromBehind(cam);
      worst = Math.max(worst, Math.abs(a - prev));
      prev = a;
    }
    expect(worst).toBeLessThan(0.5);
    run(cam, 1, 0, -1);
    run(cam, 1, 1, -1);
    expect(angleFromBehind(cam)).toBeCloseTo(58, 0);
  });

  it('holds where it is on a bail from full framing: no jump in angle or distance', () => {
    const cam = new FollowCamera(1.5);
    run(cam, 2, 1, 1);
    const a = angleFromBehind(cam), d = dist(cam), y = cam.camera.position.y;
    cam.update(1 / 60, target, 0, 15, 0, 0, 1, 'bail');
    expect(Math.abs(angleFromBehind(cam) - a)).toBeLessThan(1);
    expect(Math.abs(dist(cam) - d)).toBeLessThan(0.05);
    expect(Math.abs(cam.camera.position.y - y)).toBeLessThan(0.05);
  });
});

describe('FollowCamera in big moments', () => {
  const at = new THREE.Vector3(0, 5, 0);
  const run = (cam: FollowCamera, frames: number) => { for (let i = 0; i < frames; i++) cam.update(1 / 60, at, 0, 15, 0, 1); };

  it('drops below the rider and comes closer for a big move, then goes back', () => {
    const cam = new FollowCamera(1.6);
    run(cam, 120);
    const before = cam.camera.position.clone(), fov = cam.camera.fov;
    cam.hero = true;
    run(cam, 20);
    expect(cam.camera.position.y).toBeLessThan(Math.min(at.y, before.y - 0.3));
    expect(cam.camera.position.distanceTo(at)).toBeLessThan(before.distanceTo(at));
    expect(cam.camera.fov).toBeGreaterThan(fov + 8);
    cam.hero = false;
    run(cam, 60);
    expect(cam.camera.position.distanceTo(before)).toBeLessThan(0.05);
  });

  it('rises over the rider above a quarter pipe, so the landing straight below is in the picture', () => {
    const cam = new FollowCamera(1.6);
    const landing = () => { cam.camera.updateMatrixWorld(); return new THREE.Vector3(0, 0.5, -0.6).project(cam.camera); };
    run(cam, 120);
    expect(landing().y).toBeLessThan(-1);
    cam.drop = true;
    run(cam, 60);
    expect(landing().y).toBeGreaterThan(-1);
    cam.drop = false;
    run(cam, 120);
    expect(landing().y).toBeLessThan(-1);
  });

  it('pulls back on a rail and looks along it', () => {
    const cam = new FollowCamera(1.6);
    run(cam, 120);
    const before = cam.camera.position.distanceTo(at), gaze = cam.camera.getWorldDirection(new THREE.Vector3()).z;
    cam.grind = true;
    run(cam, 120);
    expect(cam.camera.position.distanceTo(at)).toBeGreaterThan(before + 0.3);
    expect(cam.camera.getWorldDirection(new THREE.Vector3()).z).toBeGreaterThan(gaze);
  });

  it('draws in a little as the combo grows, and lets go when it is banked', () => {
    const cam = new FollowCamera(1.6), far = () => { run(cam, 300); return cam.camera.position.distanceTo(at); };
    const none = far();
    cam.combo = 2;
    expect(far()).toBeCloseTo(none, 2);
    cam.combo = 3;
    expect(far()).toBeCloseTo(none - 0.15, 2);
    cam.combo = 9;
    expect(far()).toBeCloseTo(none - 0.3, 2);
    cam.combo = 0;
    expect(far()).toBeCloseTo(none, 2);
  });

  it('pushes in on a hard landing and is back within half a second', () => {
    const cam = new FollowCamera(1.6);
    run(cam, 60);
    const fov = cam.camera.fov;
    cam.kick();
    run(cam, 1);
    expect(cam.camera.fov).toBeLessThan(fov - 3);
    run(cam, 30);
    expect(cam.camera.fov).toBeCloseTo(fov, 0);
  });
});

describe('FollowCamera views', () => {
  /** Share of the picture's height a 1.75 m rider fills */
  const fills = (view: 'close' | 'far' | 'film', speed: number) => {
    const cam = new FollowCamera(1.6);
    cam.view = view;
    for (let t = 0; t < 4; t += 1 / 60) cam.update(1 / 60, target, speed, 15, 0);
    return 1.75 / (2 * cam.camera.position.distanceTo(target) * Math.tan(THREE.MathUtils.degToRad(cam.camera.fov / 2)));
  };

  it('fills far more of the picture with the rider up close, at any speed', () => {
    expect(fills('close', 0)).toBeGreaterThan(0.5);
    expect(fills('close', 15)).toBeGreaterThan(0.38);
    expect(fills('close', 15)).toBeGreaterThan(1.6 * fills('far', 15));
  });

  it('steps through every view and back', () => {
    let v = nextView('close');
    const seen = [v];
    while (v !== 'close') seen.push(v = nextView(v));
    expect(seen.length).toBe(VIEW_NAMES.length);
  });

  it('films from the chest side, for both stances', () => {
    for (const chest of [1, -1]) {
      const cam = new FollowCamera(1.5);
      cam.view = 'film';
      run(cam, 3, 0, chest);
      expect(angleFromBehind(cam) * chest).toBeGreaterThan(20);
    }
  });

  it('looks the way the board points, and up the wall of a ramp', () => {
    const cam = new FollowCamera(1.5);
    cam.view = 'eyes';
    cam.update(1 / 60, target);
    const gaze = (body: THREE.Quaternion) => { cam.snap(target, 0); cam.throughEyes(1 / 60, target, body, 0); return cam.camera.getWorldDirection(new THREE.Vector3()); };
    expect(gaze(new THREE.Quaternion()).z).toBeGreaterThan(0.95);
    expect(gaze(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0))).y).toBeGreaterThan(0.95);
  });
});

describe('FollowCamera settings and screens', () => {
  it('swings less to the side on a phone held upright', () => {
    const swing = (aspect: number) => { const cam = new FollowCamera(aspect); run(cam, 2, 1); return Math.abs(angleFromBehind(cam)); };
    expect(swing(16 / 9)).toBeCloseTo(58, 0);
    expect(swing(0.46)).toBeCloseTo(26, 0);
  });

  it('takes the width and the height from the settings', () => {
    const plain = new FollowCamera(1.6), set = new FollowCamera(1.6);
    set.widen = 10;
    set.raise = 0.15;
    run(plain, 3, 0);
    run(set, 3, 0);
    expect(set.camera.fov).toBeCloseTo(plain.camera.fov + 10, 1);
    expect(set.camera.position.y).toBeGreaterThan(plain.camera.position.y + 0.3);
  });
});
