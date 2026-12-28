/** What a phone needs from the browser around the game. Every part is a wish: a browser that refuses changes nothing */

let lock: { release(): Promise<void> } | null = null;

/** The whole screen, held sideways. Only answers to a tap, and never on an iPhone, where the home-screen icon does it */
export async function fillScreen(): Promise<void> {
  const page = document.documentElement;
  if (document.fullscreenElement || !page.requestFullscreen) return;
  try {
    await page.requestFullscreen({ navigationUI: 'hide' });
    await (screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> }).lock?.('landscape');
  } catch { /* played in the page instead */ }
}

let caught = false, back = (): void => {};

/** The phone's back button does this once instead of leaving the game */
export function catchBack(does: () => void): void {
  back = does;
  if (caught) return;
  caught = true;
  history.pushState({ playing: true }, '');
  window.addEventListener('popstate', () => { caught = false; back(); }, { once: true });
}

/** The screen stays on while riding: a thumb resting on the glass does not always count as use */
export async function keepAwake(on: boolean): Promise<void> {
  try {
    if (!on) { const was = lock; lock = null; await was?.release(); return; }
    lock ??= await (navigator as Navigator & { wakeLock?: { request(kind: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen') ?? null;
  } catch { lock = null; }
}
