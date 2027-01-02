import { allAssets } from './assetUrl';

/** Browsers stop counting loaded files at 250, and the people alone can be more than half of that */
export function countLoads(): void { performance.setResourceTimingBufferSize?.(800); }

/**
 * Once the game has loaded, has it and the files named in `also` kept on the device for when there is no internet (public/sw.js).
 * Resolves to true only the first time it is all there, to tell the player once.
 */
export async function keepForOffline(also: string[] = []): Promise<boolean> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return false;
  try {
    const base = new URL(import.meta.env.BASE_URL, location.href).href;
    await navigator.serviceWorker.register(`${base}sw.js`);
    const worker = (await navigator.serviceWorker.ready).active;
    const [shell, built] = await Promise.all([fetch(base).then((r) => (r.ok ? r.text() : '')), fetch(`${base}offline.json`).then((r) => r.json() as Promise<string[]>)]);
    // A new version went live since this page opened: that one is kept the next time it is played
    const main = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src.split('/').pop();
    if (!worker || !main || !shell.includes(main)) return false;
    const bundle = built.map((f) => base + f), used = performance.getEntriesByType('resource').map((e) => e.name);
    // Only what this build really has: one missing file and nothing would be kept
    const all = allAssets(), more = also.filter((u) => all.includes(u)).map((u) => new URL(u, base).href);
    const first = !(await caches.match(base));
    const ok = await new Promise<boolean>((done) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = (e) => { if (!e.data.ok) console.warn('[offline]', e.data.why); done(e.data.ok); };
      worker.postMessage({ type: 'keep', files: [...new Set([...used, ...bundle, ...more])], current: [...bundle, ...all.map((u) => new URL(u, base).href)], shell }, [port2]);
    });
    if (ok && first) void navigator.storage?.persist?.().catch(() => false);
    return ok && first;
  } catch (err) {
    console.warn('[offline]', String(err));
    return false;
  }
}
