import type { Room } from 'trystero';

export interface LineEvents {
  here(): void;
  gone(): void;
  row(data: unknown): void;
  say(data: unknown): void;
  /** The two found each other, but no connection between them was possible */
  blocked(): void;
  /** Whether the places to meet can be reached at all, told whenever that changes */
  reach(ok: boolean): void;
  /** Still asked for? The library can take a while to load */
  wanted(): boolean;
}
export interface Line { row(data: Int32Array): void; say(data: object): void; close(): void; /** Does the friend answer? */ alive(): Promise<boolean> }

/** Seconds without any place to meet before it is said: on a phone that wakes up it takes a moment */
const REACH = 4;
/** Milliseconds a friend has to answer */
const ANSWER = 2500;
const APP = 'amman-skateboard-legend';
/** Dev server only: another place to meet, for tests without internet */
const meeting = (): string[] | undefined => { const at = import.meta.env.DEV ? new URLSearchParams(location.search).get('relay') : null; return at ? [at] : undefined; };

/**
 * A direct connection between two browsers that know the same code. They find each other over public Nostr relays,
 * which see only scrambled notes; the riding goes from one to the other. The library loads when somebody asks for it.
 */
export async function openLine(code: string, on: LineEvents): Promise<Line> {
  const { clearUserIdentity, joinRoom, getRelaySockets } = await import('trystero');
  if (!on.wanted()) throw new Error('no longer wanted');
  // A new name for every call. Under the old one, a late message from the last call keeps the friend busy for 23 s with a connection that is gone
  void clearUserIdentity(APP).catch(() => {});
  const urls = meeting();
  const room: Room = joinRoom({ appId: APP, password: code, maxUsers: 2, identity: 'none', maxReceiveBytes: 4096, ...(urls && { relayConfig: { urls } }) }, code.slice(0, 6));
  const rows = room.makeAction<Int32Array>('row'), words = room.makeAction<Record<string, never>>('say');
  let peer: string | null = null, busy = false;
  room.onPeerJoin(({ peerId }) => { if (peer) return; peer = peerId; on.here(); });
  room.onPeerLeave(({ peerId }) => { if (peerId !== peer) return; peer = null; on.gone(); });
  rows.onMessage((data, { peerId }) => { if (peerId === peer) on.row(data); });
  words.onMessage((data, { peerId }) => { if (peerId === peer) on.say(data); });
  room.onError((e) => { if (e.code === 'peer-connect-failed') on.blocked(); else console.warn('[friend]', e.code); });
  let reached = true, without = 0;
  const look = (): void => {
    without = Object.values(getRelaySockets()).some((s) => s.readyState === WebSocket.OPEN) ? 0 : without + 1;
    const ok = without === 0 || (navigator.onLine && without < REACH);
    // Out of reach stays so until one is really open
    if (ok === reached || (ok && without > 0)) return;
    reached = ok;
    on.reach(ok);
  };
  const watch = setInterval(look, 1000);
  look();
  return {
    // A slow line skips moments instead of falling behind
    row(data) { if (!peer || busy) return; busy = true; rows.send(data, { target: peer }).catch(() => {}).finally(() => { busy = false; }); },
    say(data) { if (peer) words.send(data as Record<string, never>, { target: peer }).catch(() => {}); },
    alive: () => (peer ? Promise.race([room.ping(peer).then(() => true, () => false), new Promise<boolean>((r) => setTimeout(r, ANSWER, false))]) : Promise.resolve(false)),
    close() { clearInterval(watch); peer = null; void room.leave().catch(() => {}); },
  };
}
