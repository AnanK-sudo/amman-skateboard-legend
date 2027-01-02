/** The ways to watch the ride, stepped through with V and picked in Settings */
export type CameraView = 'close' | 'far' | 'film' | 'eyes';

export interface ViewShape {
  /** Metres behind the rider standing still, and how much further at full speed */
  distance: number;
  speedDistance: number;
  /** Degrees of lens, and how much wider at full speed */
  fov: number;
  speedFov: number;
  /** Radians the camera looks down from */
  pitch: number;
  /** Radians round to the chest side while just riding */
  side: number;
  /** How far in it comes for a trick */
  trick: number;
  walk: number;
}

export const VIEWS: Record<Exclude<CameraView, 'eyes'>, ViewShape> = {
  // The rider is about half the height of the picture standing and well over a third flat out
  close: { distance: 2.9, speedDistance: 0.45, fov: 56, speedFov: 8, pitch: 0.17, side: 0, trick: 2.15, walk: 2.8 },
  far: { distance: 4.2, speedDistance: 1.5, fov: 60, speedFov: 10, pitch: 0.2, side: 0, trick: 2.5, walk: 3.5 },
  // Another skater with a fisheye: low, wide, right behind the shoulder
  film: { distance: 2.1, speedDistance: 0.25, fov: 76, speedFov: 6, pitch: -0.08, side: 0.5, trick: 1.9, walk: 2.6 },
};

export const VIEW_NAMES: [CameraView, string][] = [['close', 'Close'], ['far', 'Far'], ['film', 'Film'], ['eyes', "Rider's eyes"]];

export function nextView(view: CameraView): CameraView {
  const i = VIEW_NAMES.findIndex(([v]) => v === view);
  return VIEW_NAMES[(i + 1) % VIEW_NAMES.length][0];
}
export const viewName = (view: CameraView): string => VIEW_NAMES.find(([v]) => v === view)?.[1] ?? '';
