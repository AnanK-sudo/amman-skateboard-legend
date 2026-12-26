// Mock canvas getContext. The score server's tests run without a browser
if (typeof HTMLCanvasElement !== 'undefined') HTMLCanvasElement.prototype.getContext = function () {
  return {
    fillRect: () => {},
    clearRect: () => {},
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Array(w * h * 4),
    }),
    putImageData: () => {},
    createImageData: () => [],
    setTransform: () => {},
    drawImage: () => {},
    save: () => {},
    fillText: () => {},
    restore: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    ellipse: () => {},
    createLinearGradient: () => ({ addColorStop: () => {} }),
    closePath: () => {},
    stroke: () => {},
    translate: () => {},
    scale: () => {},
    rotate: () => {},
    arc: () => {},
    fill: () => {},
    measureText: () => ({ width: 0 }),
    transform: () => {},
    rect: () => {},
    clip: () => {},
  } as unknown as RenderingContext
} as typeof HTMLCanvasElement.prototype.getContext

// Mock requestAnimationFrame / cancelAnimationFrame
let rafId = 0
globalThis.requestAnimationFrame = (cb: FrameRequestCallback): number => {
  rafId++
  setTimeout(() => cb(performance.now()), 0)
  return rafId
}

globalThis.cancelAnimationFrame = (_id: number): void => {
  // no-op in test environment
}

// Node 25+ defines its own localStorage/sessionStorage, which are undefined without
// --localstorage-file and shadow jsdom's. Point them back at jsdom's storage.
const jsdomWindow = (globalThis as unknown as { jsdom?: { window: Window } }).jsdom?.window
for (const key of ['localStorage', 'sessionStorage'] as const) {
  if (globalThis[key] === undefined && jsdomWindow) {
    Object.defineProperty(globalThis, key, { value: jsdomWindow[key], configurable: true, writable: true })
  }
}
