import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'fs';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { SkaterModel, type SkaterAnimState } from '@/player/SkaterModel';
import { gripOf, gripPoint, type Spot } from '@/player/anim/grips';
import { BOARD } from '@/player/board/BoardMesh';
import { TRICKS } from '@/player/tricks/catalog';

const GRABS = Object.values(TRICKS).filter((t) => t.family === 'grab');

describe('hands on the board', () => {
  it('lets go of every trick before it ends, and only ever holds with the hand the trick names', () => {
    for (const { id, grab } of GRABS) {
      const other = grab!.hand === 'front' ? 'back' : 'front';
      expect(gripOf(id, 0.5, grab!.hand), id).toEqual({ spot: grab!.spot, weight: 1 });
      expect(gripOf(id, 0.5, other), id).toBeNull();
      for (const t of [0, 1]) expect(gripOf(id, t, grab!.hand), id).toBeNull();
    }
    expect(gripOf('kickflip', 0.5, 'front')).toBeNull();
    expect(gripOf('none', 0, 'back')).toBeNull();
  });

  describe('on the original rider', () => {
    const bytes = readFileSync('public/models/skater.fbx');
    let scene: THREE.Scene, model: SkaterModel, rig: { hand: number; handWorld(l: string, out: THREE.Vector3): THREE.Vector3; hips: { bone: THREE.Object3D } }, deck: THREE.Object3D, character: THREE.Object3D;
    const state = (trick: string, trickProgress: number): SkaterAnimState => ({
      mode: 'riding', feet: new THREE.Vector3(0, 1, 0), yaw: 0, speed: 6, maxSpeed: 15, isGrounded: trick === 'none', shock: 0, trick, trickProgress,
      pushState: { phase: 'none', phaseT: 0, contactTravel: 0, stride: 0.6 }, turn: 0, braking: false, grinding: false, grindType: null, crouch: 0, manualBalance: null,
      spinAngle: 0, fakie: false, slopePitch: 0, slopeRoll: 0, bail: null, mountProgress: 0, walkSpeed: 0, stridePhase: 0,
      board: { position: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0, wheelsUp: false, speed: 0 },
    });
    const gap = (hand: 'front' | 'back', spot: Spot, goofy: boolean): number => {
      scene.updateMatrixWorld(true);
      const [x, y, z] = gripPoint(spot, hand, rig.hand).wrist;
      return rig.handWorld(hand, new THREE.Vector3()).distanceTo(deck.localToWorld(new THREE.Vector3(x, y, goofy ? -z : z)));
    };
    /** How far the lowest skin of the hips is above the deck, where it is over it */
    const seated = (): number => {
      let low = Infinity;
      const v = new THREE.Vector3(), inv = deck.matrixWorld.clone().invert();
      character.traverse((o) => {
        const mesh = o as THREE.SkinnedMesh;
        if (!mesh.isSkinnedMesh) return;
        const { skinIndex, skinWeight, position } = mesh.geometry.attributes, at = mesh.skeleton.bones.findIndex((b) => b.name === 'mixamorigHips');
        mesh.skeleton.update();
        for (let i = 0; i < position.count; i += 3) {
          if (skinIndex.getX(i) !== at || skinWeight.getX(i) < 0.6) continue;
          mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
          if (Math.abs(v.x) < BOARD.LENGTH / 2 && Math.abs(v.z) < BOARD.WIDTH / 2) low = Math.min(low, v.y - BOARD.DECK_TOP);
        }
      });
      return low;
    };
    const wear = (size: number): void => {
      character = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
      character.scale.setScalar(0.01 * size); character.updateMatrixWorld(true);
      model.setCharacter(character, true);
      const inside = model as unknown as { rig: typeof rig; boardFlip: THREE.Object3D };
      rig = inside.rig; deck = inside.boardFlip;
    };

    beforeAll(() => { scene = new THREE.Scene(); model = new SkaterModel(scene); wear(1); });

    it.each([0.78, 0.9, 1, 1.25])('puts the hand on the board in every grab, in both stances, without sitting through it, for a rider %s times the size', (size) => {
      wear(size);
      for (const stance of ['regular', 'goofy'] as const) {
        model.setStance(stance);
        for (const { id, grab } of GRABS) {
          for (let i = 0; i <= 30; i++) model.update(1 / 60, state(id, 0.5 * i / 30));
          expect.soft(gap(grab!.hand, grab!.spot, stance === 'goofy'), `${stance} ${id} hand`).toBeLessThan(0.02);
          expect.soft(seated(), `${stance} ${id} seat`).toBeGreaterThan(0);
        }
      }
      wear(1);
    });

    it('goes down to the board and comes off it without a jump, also when the grab is cut short', () => {
      model.setStance('regular');
      for (let i = 0; i < 30; i++) model.update(1 / 60, state('none', 0));
      const was = new THREE.Vector3(), now = new THREE.Vector3();
      let most = 0;
      rig.handWorld('back', was);
      for (let i = 0; i <= 70; i++) {
        model.update(1 / 60, i <= 20 ? state('indy', i / 40) : state('none', 0));
        scene.updateMatrixWorld(true);
        const step = rig.handWorld('back', now).distanceTo(was); most = Math.max(most, step);
        was.copy(now);
      }
      // Metres a frame at 60 a second: about the speed of a fast reach
      expect(most).toBeLessThan(0.16);
    });
  });
});
