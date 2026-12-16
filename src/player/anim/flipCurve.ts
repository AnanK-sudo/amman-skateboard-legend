/** Share of a flip spent popping, before the board turns */
export const POP_END = 0.18;
/** Share after which the feet are back on the board */
export const CATCH = 0.8;

/** How much of its turning a flip has done: nothing during the pop, fast out of it, easing into the catch */
export function flipTurned(progress: number): number {
  const u = Math.min(1, Math.max(0, (progress - POP_END) / (CATCH - POP_END)));
  return 1 - Math.pow(1 - u, 3);
}

/** Where a flip of `to` turns has the board at the same angle as one of `from` turns at this progress */
export function progressWithMoreTurns(progress: number, from: number, to: number): number {
  const share = (flipTurned(progress) * from) / to;
  if (share <= 0) return progress;
  return POP_END + (CATCH - POP_END) * (1 - Math.cbrt(1 - share));
}
