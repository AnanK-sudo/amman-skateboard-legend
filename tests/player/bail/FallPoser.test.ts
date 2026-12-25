import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'fs';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { SkaterModel, type SkaterAnimState } from '@/player/SkaterModel';
import type { BailView } from '@/player/bail/BailBody';
import { FALLS, type FallId } from '@/player/bail/falls';
import type { Stance } from '@/player/anim/mirror';

const DT = 1 / 60;
const deg = THREE.MathUtils.degToRad;
const FALL_IDS = Object.keys(FALLS) as FallId[];
const BONES = ['Head', 'Hips', ...['Left', 'Right'].flatMap((s) => ['Arm', 'ForeArm', 'Hand', 'Leg', 'Foot'].map((b) => s + b))];

const bytes = readFileSync('public/models/skater.fbx');
function rider(scale = 0.01): THREE.Group {
  const root = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
  root.scale.setScalar(scale);
  root.updateMatrixWorld(true);
  root.position.y -= new THREE.Box3().setFromObject(root).min.y;
  return root;
}

const RIDE: SkaterAnimState = {
  mode: 'riding', feet: new THREE.Vector3(), yaw: 0, speed: 5, maxSpeed: 15, isGrounded: true, shock: 0,
  trick: 'none', trickProgress: 0, pushState: { phase: 'none', phaseT: 0, contactTravel: 0, stride: 0.6 },
  turn: 0, braking: false, grinding: false, grindType: null, crouch: 0, manualBalance: null, spinAngle: 0, fakie: false, slopePitch: 0, slopeRoll: 0,
  bail: null, mountProgress: 0, walkSpeed: 0, stridePhase: 0,
  board: { position: new THREE.Vector3(2, 0, 3), yaw: 1, pitch: 0, roll: 0, wheelsUp: false, speed: 0 },
};

class Run {
  readonly model = new SkaterModel(new THREE.Scene());
  constructor(readonly root: THREE.Object3D) { this.model.setCharacter(root, true); }
  step(s: Partial<SkaterAnimState>, frames = 1): void { for (let i = 0; i < frames; i++) this.model.update(DT, { ...RIDE, ...s }); }
  at(bone: string): THREE.Vector3 {
    this.model.group.updateMatrixWorld(true);
    return this.root.getObjectByName(`mixamorig${bone}`)!.getWorldPosition(new THREE.Vector3());
  }
  turn(): THREE.Quaternion {
    this.model.group.updateMatrixWorld(true);
    return this.root.getObjectByName('mixamorigHips')!.getWorldQuaternion(new THREE.Quaternion());
  }
  /** Bone height above the surface the group lies on */
  height(bone: string): number { return this.model.group.worldToLocal(this.at(bone)).y; }
  lowest(): number { return Math.min(...BONES.map((b) => this.height(b))); }
  /** Rides, then plays a whole bail up to its last frame */
  bail(fall: FallId, side: 1 | -1, each: (v: BailView) => void = () => {}, s: Partial<SkaterAnimState> = {}, until = 1): void {
    this.step(s, 60);
    const view = (fallT: number, getupT: number | null): BailView => ({ fall, side, fallT, getupT });
    const play = (v: BailView) => { this.step({ ...s, mode: 'bailing', bail: v }); each(v); };
    for (let t = 0; t < 0.9 * until; t += DT) play(view(t / 0.9, null));
    if (until < 1) return;
    play(view(1, null));
    for (let t = 0; t <= 0.7; t += DT) play(view(1, t / 0.7));
    play(view(1, 1));
  }
}

const shared = new Run(rider());
const every = FALL_IDS.flatMap((fall) => ([1, -1] as const).flatMap((side) => (['regular', 'goofy'] as const).map((stance) => [fall, side, stance] as const)));

describe('FallPoser', () => {
  it.each(every)('%s side %d %s keeps every bone above the ground and ends on it', (fall, side, stance) => {
    shared.model.setStance(stance as Stance);
    let rest = NaN;
    shared.bail(fall, side, (v) => {
      for (const b of BONES) expect(shared.height(b), `${b} at fall ${v.fallT.toFixed(2)} up ${v.getupT}`).toBeGreaterThan(-0.05);
      if (v.fallT === 1 && v.getupT === null) rest = shared.lowest();
    });
    expect(rest).toBeLessThan(0.1);
    shared.model.setStance('regular');
  });

  it.each(every)('%s side %d %s starts and ends without a snap', (fall, side, stance) => {
    shared.model.setStance(stance as Stance);
    shared.step({}, 60);
    const hips = shared.at('Hips'), turn = shared.turn();
    let first = true;
    shared.bail(fall, side, () => {
      if (!first) return;
      first = false;
      expect(shared.at('Hips').distanceTo(hips)).toBeLessThan(0.1);
      expect(shared.turn().angleTo(turn)).toBeLessThan(deg(15));
    });
    const last = BONES.map((b) => shared.at(b)), lastTurn = shared.turn();
    shared.step({ mode: 'walking' });
    expect(shared.turn().angleTo(lastTurn)).toBeLessThan(deg(15));
    BONES.forEach((b, i) => expect(shared.at(b).distanceTo(last[i]), b).toBeLessThan(0.1));
    shared.model.setStance('regular');
  });

  it.each(FALL_IDS)('%s never jumps from one frame to the next', (fall) => {
    let last: THREE.Vector3 | null = null;
    shared.bail(fall, 1, () => {
      const head = shared.at('Head');
      if (last) expect(head.distanceTo(last)).toBeLessThan(0.35);
      last = head;
    });
  });

  it('starts from the spun body', () => {
    shared.step({ spinAngle: 1.5, isGrounded: false }, 60);
    const turn = shared.turn();
    shared.step({ spinAngle: 1.5, mode: 'bailing', bail: { fall: 'hipSlide', side: 1, fallT: 0.02, getupT: null } });
    expect(shared.turn().angleTo(turn)).toBeLessThan(deg(15));
  });

  it('plants the hands in a stumble', () => {
    shared.bail('stumble', 1, () => {}, {}, 0.7);
    for (const h of ['LeftHand', 'RightHand']) {
      expect(shared.height(h)).toBeGreaterThan(0);
      expect(shared.height(h)).toBeLessThan(0.08);
    }
    // Hands and knees, not flat on the face
    expect(shared.height('Hips')).toBeGreaterThan(0.3);
    expect(shared.height('Head')).toBeGreaterThan(0.3);
  });

  it('goes down on the hand at the fall side in either stance', () => {
    for (const stance of ['regular', 'goofy'] as const) for (const side of [1, -1] as const) {
      shared.model.setStance(stance);
      shared.bail('hipDrop', side, () => {}, {}, 0.7);
      const [near, far] = side === 1 ? ['LeftHand', 'RightHand'] : ['RightHand', 'LeftHand'];
      expect(shared.height(near)).toBeLessThan(shared.height(far) - 0.1);
      expect(Math.sign(shared.at('Head').x)).toBe(side);
    }
    shared.model.setStance('regular');
  });

  it('falls the same way relative to travel when riding fakie', () => {
    shared.bail('shoulderRoll', 1, () => {}, {}, 0.8);
    const head = shared.at('Head');
    shared.bail('shoulderRoll', 1, () => {}, { fakie: true }, 0.8);
    expect(shared.at('Head').distanceTo(head)).toBeLessThan(0.05);
  });

  it('lies along a 30 degree slope', () => {
    for (const fall of ['stumble', 'hipSlide', 'backSlide'] as const) {
      shared.bail(fall, 1, (v) => {
        for (const b of BONES) expect(shared.height(b), `${fall} ${b} ${v.fallT}`).toBeGreaterThan(-0.05);
        if (v.fallT === 1 && v.getupT === null) expect(shared.lowest()).toBeLessThan(0.1);
      }, { slopePitch: deg(30) });
    }
  });

  it('rides normally after a zone switch mid-bail', () => {
    const control = new Run(rider());
    shared.bail('crumpleRoll', 1, () => {}, {}, 0.5);
    shared.step({}, 120);
    control.step({}, 120);
    for (const b of BONES) expect(shared.at(b).distanceTo(control.at(b)), b).toBeLessThan(0.03);
    for (const bone of ['Hips', 'Spine', 'LeftArm', 'RightLeg'].map((b) => `mixamorig${b}`)) {
      expect(shared.root.getObjectByName(bone)!.quaternion.angleTo(control.root.getObjectByName(bone)!.quaternion)).toBeLessThan(deg(2));
    }
  });

  it('holds for a rider twice the size', () => {
    const big = new Run(rider(0.02));
    for (const fall of FALL_IDS) big.bail(fall, 1, () => expect(big.lowest()).toBeGreaterThan(-0.05));
  });

  it('lays the palms on the ground rather than pushing the fingers into it', () => {
    for (const fall of FALL_IDS) {
      let worst = Infinity;
      shared.bail(fall, 1, (v) => {
        if (v.fallT < 0.5 && v.getupT === null) return;
        worst = Math.min(worst, ...['Left', 'Right'].map((h) => shared.height(`${h}HandMiddle3`)));
      });
      expect(worst, fall).toBeGreaterThan(-0.01);
    }
  });

  it('gets up from sitting with the knees up', () => {
    let knees = 0;
    shared.bail('sitBack', 1, (v) => {
      if (v.getupT !== null && Math.abs(v.getupT - 0.35) < 0.02) knees = Math.min(shared.height('LeftLeg'), shared.height('RightLeg'));
    });
    expect(knees).toBeGreaterThan(0.25);
  });

  it('straightens the hands when a bail is cut short', () => {
    const rest = new Run(rider());
    shared.bail('stumble', 1, () => {}, {}, 0.8);
    shared.step({});
    const hand = (r: Run) => r.root.getObjectByName('mixamorigLeftHand')!.quaternion;
    expect(hand(shared).angleTo(hand(rest))).toBeLessThan(1e-3);
  });
});

describe('FallPoser on a botched transition landing', () => {
  const view: BailView = { fall: 'shoulderRoll', side: 1, fallT: 0, getupT: null };
  const bailFrame = (before: Partial<SkaterAnimState>, after: Partial<SkaterAnimState>) => {
    const r = new Run(rider());
    r.step(before, 60);
    const turn = r.turn(), hips = r.at('Hips');
    r.step({ ...after, mode: 'bailing', bail: view });
    return { turned: THREE.MathUtils.radToDeg(turn.angleTo(r.turn())), moved: hips.distanceTo(r.at('Hips')) };
  };

  it('does not spin round when the landing turns the heading and flips fakie in the same frame', () => {
    const { turned, moved } = bailFrame({ yaw: 0.4 }, { yaw: 0.4 + Math.PI, fakie: true });
    expect(turned).toBeLessThan(15);
    expect(moved).toBeLessThan(0.1);
  });

  it('eases onto the face instead of snapping to its tilt', () => {
    const { turned, moved } = bailFrame({}, { slopePitch: deg(45) });
    expect(turned).toBeLessThan(15);
    expect(moved).toBeLessThan(0.1);
  });

  it('carries the pose along with the rider: travel on the bail frame is not held back', () => {
    const { moved } = bailFrame({}, { feet: new THREE.Vector3(0, 0, 0.2) });
    expect(moved).toBeGreaterThan(0.15);
  });
});
