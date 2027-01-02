import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { VERSION, codeIn, keepRide, keptRide, linkFor, newCode, pack, readCombo, readHello, unpack } from '@/online/wire';
import { FriendRide, type FriendState } from '@/online/FriendRide';
import { BEHIND, FriendRider } from '@/online/FriendRider';
import type { LineEvents } from '@/online/line';
import type { SkaterAnimState } from '@/player/SkaterModel';

const moment = (x: number, over: Partial<SkaterAnimState> = {}): SkaterAnimState => ({
  mode: 'riding', feet: new THREE.Vector3(x, 1, -3), yaw: 0.5, speed: 6, maxSpeed: 12, isGrounded: false, shock: 0,
  trick: 'kickflip', trickProgress: 0.5, pushState: { phase: 'none', phaseT: 0, contactTravel: 0, stride: 0 },
  turn: 0, braking: false, grinding: false, grindType: null, crouch: 0, manualBalance: null, spinAngle: 0, fakie: false, slopePitch: 0, slopeRoll: 0,
  bail: null, mountProgress: 0, walkSpeed: 0, stridePhase: 0,
  board: { position: new THREE.Vector3(x, 1, -3), yaw: 0.5, pitch: 0, roll: 0, wheelsUp: false, speed: 6 }, ...over,
});

describe('what two games say to each other', () => {
  it('reads back a moment, also as the plain bytes a connection gives', () => {
    const d = pack(1234, moment(20)), s = unpack(d.buffer)!;
    expect(s.t).toBe(1234);
    expect(unpack(new Uint8Array(d.buffer))!.row).toEqual(s.row);
  });

  it('throws away what is not a moment', () => {
    expect(unpack('hello')).toBeNull();
    expect(unpack(new Int32Array(3))).toBeNull();
    expect(unpack(pack(0, moment(20)).map((v, i) => (i === 1 ? 2 ** 30 : v)))).toBeNull();
    for (const bad of [null, 5, 'x', {}, { combo: 'lots' }, { combo: -4 }, { combo: 1e12 }, { combo: 0.5 }]) expect(readCombo(bad)).toBeNull();
  });

  it('takes only riders, boards and clothes this game has', () => {
    const h = readHello({ version: VERSION, skin: '../../evil', stance: 'sideways', deck: '<b>', worn: { hat: 'nope', trail: { a: 1 } } })!;
    expect(h).toMatchObject({ stance: 'regular', deck: 'default', worn: {} });
    expect(h.skin).not.toContain('evil');
    expect(readHello('hi')).toBeNull();
  });

  it('carries the code behind the # of the link', () => {
    const code = newCode(), link = linkFor(code, 'https://skate.var.it.com/?x=1#old');
    expect(link).toBe(`https://skate.var.it.com/#ride=${code}`);
    expect(codeIn(new URL(link).hash)).toBe(code);
    for (const bad of ['', '#ride=', '#ride=SHORT', `#ride=${code}x`, '#ride=<script>alert(1)']) expect(codeIn(bad)).toBeNull();
  });
});

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); sessionStorage.clear(); });

/** Two rides with a wire between them */
function pair(version = VERSION) {
  const ends: LineEvents[] = [], log: [FriendState[], number[]][] = [], answers = { now: true }, rides: FriendRide[] = [], riders = [0, 1].map(() => ({ add: vi.fn(), dress: vi.fn(), leave: vi.fn() }));
  for (const i of [0, 1]) {
    log.push([[], []]);
    rides.push(new FriendRide(riders[i], () => ({ skin: 'original', stance: 'goofy', deck: 'default', worn: {} }), { changed: (s) => log[i][0].push(s), combo: (p) => log[i][1].push(p) }, async (_code, on) => {
      ends[i] = on;
      return { row: (d) => ends[1 - i]?.row(d), say: (d) => ends[1 - i]?.say(i && 'version' in d ? { ...d, version } : d), close: () => ends[1 - i]?.gone(), alive: async () => answers.now };
    }));
  }
  return { rides, riders, log, ends, answers, meet: async () => { await rides[0].start(); await rides[1].start(rides[0].code); ends[0].here(); ends[1].here(); } };
}

describe('riding with a friend', () => {
  it('meets, shows each other, and tells of a combo', async () => {
    const { rides, riders, log, meet } = pair();
    await meet();
    expect(rides.map((r) => r.state)).toEqual(['riding', 'riding']);
    expect(riders[0].dress).toHaveBeenCalledWith(expect.objectContaining({ stance: 'goofy' }));
    for (let i = 0; i < 60; i++) rides[0].update(1 / 60, moment(i));
    expect(riders[1].add.mock.calls.length).toBeGreaterThan(17);
    expect(riders[1].add.mock.calls.length).toBeLessThan(22);
    rides[1].combo(900);
    expect(log[0][1]).toEqual([900]);
  });

  it('goes on waiting when the friend leaves, and lets go when this side stops', async () => {
    const { rides, riders, meet } = pair();
    await meet();
    rides[1].stop();
    expect(rides.map((r) => r.state)).toEqual(['looking', 'off']);
    expect(riders[0].leave).toHaveBeenCalled();
  });

  it('says so when one of the two has an older game', async () => {
    const { rides, meet } = pair('0.1');
    await meet();
    expect(rides[0].state).toBe('old');
  });

  it('says so when no connection is possible, keeps trying, and waits again once it is quiet', async () => {
    vi.useFakeTimers();
    const { rides, ends, log } = pair();
    await rides[0].start();
    const first = ends[0];
    first.blocked();
    expect(rides[0].state).toBe('blocked');
    await vi.advanceTimersByTimeAsync(3100);
    expect(ends[0]).not.toBe(first);
    expect(rides[0].state).toBe('blocked');
    await vi.advanceTimersByTimeAsync(31000);
    expect(log[0][0]).toEqual(['looking', 'blocked', 'looking']);
  });

  it('does not say so at once to two who already rode together', async () => {
    vi.useFakeTimers();
    const { rides, ends, meet } = pair();
    await meet();
    rides[1].stop();
    for (const state of ['looking', 'looking', 'blocked']) {
      ends[0].blocked();
      expect(rides[0].state).toBe(state);
      await vi.advanceTimersByTimeAsync(3100);
    }
    await rides[1].start(rides[0].code);
    ends[0].here(); ends[1].here();
    expect(rides.map((r) => r.state)).toEqual(['riding', 'riding']);
    await vi.advanceTimersByTimeAsync(60000);
    expect(rides[0].state).toBe('riding');
  });
});

describe('a phone that loses its friend', () => {
  it('says there is no internet, and goes on under the same code when it is back', async () => {
    const { rides, ends } = pair(), net = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await rides[0].start();
    const code = rides[0].code;
    expect(rides[0].state).toBe('offline');
    net.mockReturnValue(true);
    ends[0].reach(true);
    expect(rides[0].state).toBe('looking');
    ends[0].reach(false);
    expect(rides[0].state).toBe('offline');
    expect(rides[0].code).toBe(code);
  });

  it('tries again when not even the library could be loaded, and not after stopping', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const open = vi.fn().mockRejectedValue(new Error('no chunk')), ride = new FriendRide({ add: vi.fn(), dress: vi.fn(), leave: vi.fn() }, () => ({ skin: 'original', stance: 'goofy', deck: 'default', worn: {} }), { changed: () => {}, combo: () => {} }, open);
    await ride.start();
    expect(ride.state).toBe('offline');
    await vi.advanceTimersByTimeAsync(9000);
    expect(open).toHaveBeenCalledTimes(2);
    await ride.online();
    expect(open).toHaveBeenCalledTimes(3);
    ride.stop();
    await vi.advanceTimersByTimeAsync(30000);
    expect(open).toHaveBeenCalledTimes(3);
  });

  it('calls again after another app only if the friend no longer answers', async () => {
    const { rides, answers, log, meet } = pair();
    await meet();
    await rides[0].back(60000);
    expect(rides[0].state).toBe('riding');
    answers.now = false;
    await rides[0].back(1000);
    expect(rides[0].state).toBe('riding');
    await rides[0].back(60000);
    // Both let go and found each other again, without ever looking stopped
    expect(log[0][0].slice(-2)).toEqual(['looking', 'riding']);
    expect(rides.map((r) => r.state)).toEqual(['riding', 'riding']);
    expect(log[0][0]).not.toContain('off');
  });

  it('remembers the ride for an hour when the phone throws the page away', () => {
    const code = newCode();
    keepRide({ code, inviter: true });
    expect(keptRide()).toEqual({ code, inviter: true });
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61 * 60 * 1000);
    expect(keptRide()).toBeNull();
    vi.restoreAllMocks();
    keepRide(null);
    expect(keptRide()).toBeNull();
    sessionStorage.setItem('anan_skate_ride', '{"code":"<b>","at":9e15}');
    expect(keptRide()).toBeNull();
  });
});

describe('the friend on screen', () => {
  it('moves smoothly between the moments, a little behind, and is gone after silence', async () => {
    const scene = new THREE.Scene(), eye = new THREE.Vector3();
    const rider = new FriendRider(scene, async () => new THREE.Group());
    (rider as unknown as { model: { loaded: boolean; update(): void } }).model = { loaded: true, update: () => {} };
    let last = -1, most = 0, back = 0;
    for (let f = 0; f < 120; f++) {
      // 6 m/s, told twenty times a second
      if (f % 3 === 0) rider.add(unpack(pack(f * 1000 / 60, moment(f / 10)))!);
      rider.update(1 / 60, eye);
      const x = rider.look.feet.x;
      if (f > 30) { most = Math.max(most, x - last); back = Math.max(back, last - x); }
      last = x;
    }
    expect(back).toBeLessThan(0.001);
    expect(most).toBeLessThan(0.16);
    expect(11.9 - last).toBeGreaterThan(6 * BEHIND / 1000 - 0.45);
    expect(11.9 - last).toBeLessThan(6 * BEHIND / 1000 + 0.45);
    expect(rider.spot!.x).toBeCloseTo(11.7, 1);
    expect(rider.live).toBe(true);
    for (let f = 0; f < 300; f++) rider.update(1 / 60, eye);
    expect(rider.live).toBe(false);
    expect(rider.root.visible).toBe(false);
  });
});
