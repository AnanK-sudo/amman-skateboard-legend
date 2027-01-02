import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'fs';

const SITE = 'https://play.test/game/', html = (body: string) => new Response(body, { headers: { 'content-type': 'text/html' } });

/** public/sw.js run with a browser made of maps */
function worker() {
  const kept = new Map<string, Response>(), on: Record<string, (e: unknown) => void> = {}, net = vi.fn<(r: unknown) => Promise<Response>>();
  const cache = {
    match: async (u: string) => kept.get(u)?.clone(), put: async (u: string, r: Response) => void kept.set(u, r),
    keys: async () => [...kept.keys()].map((url) => ({ url })), delete: async (u: string) => kept.delete(u),
  };
  const self = { location: new URL(`${SITE}sw.js`), addEventListener: (k: string, f: (e: unknown) => void) => { on[k] = f; }, skipWaiting() {}, clients: { claim() {} } };
  new Function('self', 'caches', 'fetch', new TextDecoder().decode(readFileSync('public/sw.js')))(self, { open: async () => cache }, async (r: string | { url: string }) => {
    const res = await net(typeof r === 'string' ? r : r.url);
    return Object.defineProperty(res, 'type', { value: 'basic' });
  });
  const ask = (url: string, mode = 'cors'): Promise<Response> | null => { let out: Promise<Response> | null = null; on.fetch({ request: { url, mode, method: 'GET' }, respondWith: (r: Promise<Response>) => { out = r; } }); return out; };
  const keep = async (data: object) => { let work: Promise<void> | undefined; const port = { postMessage: vi.fn() }; on.message({ data: { type: 'keep', ...data }, ports: [port], waitUntil: (w: Promise<void>) => { work = w; } }); await work; return port.postMessage.mock.calls[0][0] as { ok: boolean }; };
  return { kept, net, ask, keep };
}

describe('playing without internet', () => {
  const JS = `${SITE}assets/index-AbCd1234.js`, KIT = `${SITE}assets/kits/cars.glb?v=12ab34cd`;
  let w: ReturnType<typeof worker>;
  beforeEach(() => { w = worker(); w.net.mockImplementation(async () => new Response('file')); });

  it('only keeps files whose address changes with their contents', async () => {
    expect(w.ask(`${SITE}assets/kits/cars.glb`)).toBeNull();
    expect(w.ask('https://elsewhere.test/a.js?v=1')).toBeNull();
    await w.ask(KIT); await w.ask(KIT); await w.ask(JS);
    expect(w.net).toHaveBeenCalledTimes(2);
  });

  it('does not keep an error page in place of a file', async () => {
    w.net.mockImplementation(async () => html('not here'));
    await w.ask(KIT);
    expect(w.kept.size).toBe(0);
    expect((await w.keep({ files: [KIT], current: [], shell: 'new' })).ok).toBe(false);
    expect(w.kept.size).toBe(0);
  });

  it('opens the newest page with internet and the kept one without', async () => {
    await w.keep({ files: [JS, KIT], current: [JS, KIT], shell: 'kept page' });
    w.net.mockImplementation(async () => html('newest page'));
    expect(await (await w.ask(SITE, 'navigate'))!.text()).toBe('newest page');
    w.net.mockRejectedValue(new Error('offline'));
    expect(await (await w.ask(`${SITE}?from=home`, 'navigate'))!.text()).toBe('kept page');
    expect(await (await w.ask(KIT))!.text()).toBe('file');
  });

  it('drops old files only when everything new is there', async () => {
    const next = `${SITE}assets/index-NEWnew12.js`;
    await w.keep({ files: [JS, KIT], current: [JS, KIT], shell: 'old' });
    w.net.mockRejectedValue(new Error('gone'));
    expect((await w.keep({ files: [next, KIT], current: [next, KIT], shell: 'new' })).ok).toBe(false);
    expect([...w.kept.keys()].sort()).toEqual([JS, KIT, SITE].sort());
    expect(await w.kept.get(SITE)!.clone().text()).toBe('old');
    w.net.mockResolvedValue(new Response('file'));
    expect((await w.keep({ files: [next, KIT], current: [next, KIT], shell: 'new' })).ok).toBe(true);
    expect([...w.kept.keys()].sort()).toEqual([next, KIT, SITE].sort());
  });
});
