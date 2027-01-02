import { trickFor, type Dir, type Family } from './catalog';

export interface Keys {
  isDown(code: string): boolean;
  justPressed(code: string): boolean;
  justReleased(code: string): boolean;
}

export interface TrickPresses {
  /** J just pressed: an instant flip, used in the air */
  flip: string | null;
  /** J held: the flip a release would throw (on the ground J charges the pop) */
  flipHeld: string | null;
  grab: string | null;
  /** The same press on a rail: the grind to change to, or null for whichever comes next */
  swap: { to: string | null } | null;
  /** A direction was held with it, so that very trick is meant */
  aimed: boolean;
  /** The same press on the ground: a trick off one foot */
  step: string | null;
  grabReleased: boolean;
  /** Grind type for the direction held right now, while F is held; read at lock-on */
  grind: string | null;
  /** The same direction, for the coping of a ramp ridden straight up */
  stall: string | null;
  /** Shift just pressed: a manual, or with S a revert */
  manual: string | null;
  /** K just pressed, with A or D held for the twisting version: 1 left, -1 right, 0 neither. forward: with S, over the front */
  move: { twist: -1 | 0 | 1; forward: boolean } | null;
}

export function heldDirection(k: Keys): Dir {
  const v = (k.isDown('KeyW') ? 1 : 0) - (k.isDown('KeyS') ? 1 : 0);
  const h = (k.isDown('KeyD') ? 1 : 0) - (k.isDown('KeyA') ? 1 : 0);
  const vs = v > 0 ? 'W' : v < 0 ? 'S' : '';
  const hs = h > 0 ? 'D' : h < 0 ? 'A' : '';
  return ((vs + hs) || 'none') as Dir;
}

/** Empty table cells fall back to the vertical part of the direction, then the horizontal, then none */
function pick(family: Family, dir: Dir): string | null {
  const tries: Dir[] = dir.length === 2 ? [dir, dir[0] as Dir, dir[1] as Dir, 'none'] : [dir, 'none'];
  for (const d of tries) {
    const t = trickFor(family, d);
    if (t) return t.id;
  }
  return null;
}

export function readTricks(k: Keys): TrickPresses {
  const dir = heldDirection(k);
  const shift = k.justPressed('ShiftLeft') || k.justPressed('ShiftRight');
  return {
    flip: k.justPressed('KeyJ') ? pick('flip', dir) : null,
    // A tap shorter than a frame still counts as held for that frame: a minimal charge, not a lost flip
    flipHeld: k.isDown('KeyJ') || k.justPressed('KeyJ') ? pick('flip', dir) : null,
    grab: k.justPressed('KeyL') ? pick('grab', dir) : null,
    swap: k.justPressed('KeyL') ? { to: dir === 'none' ? null : pick('grind', dir) } : null,
    aimed: dir !== 'none',
    step: k.justPressed('KeyL') ? pick('step', dir) : null,
    grabReleased: k.justReleased('KeyL'),
    grind: k.isDown('KeyF') ? pick('grind', dir) : null,
    stall: k.isDown('KeyF') ? pick('stall', dir) : null,
    move: k.justPressed('KeyK') ? { twist: (k.isDown('KeyA') ? 1 : 0) - (k.isDown('KeyD') ? 1 : 0) as -1 | 0 | 1, forward: dir.startsWith('S') } : null,
    manual: shift ? (dir.startsWith('W') ? 'nose_manual' : dir.startsWith('S') ? 'revert' : 'manual') : null,
  };
}
