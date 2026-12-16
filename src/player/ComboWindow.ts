/** Seconds of plain riding a combo stays open for the next trick */
export const COMBO_WINDOW = 0.8;

/** Decides when an open combo is banked: only plain riding uses up the time */
export class ComboWindow {
  private left = COMBO_WINDOW;

  /** 1 full to 0 banked */
  get ratio(): number { return Math.max(0, this.left / COMBO_WINDOW); }

  /**
   * open: a combo is running. linking: in the air, on a rail, in a manual or on a ramp face.
   * Returns true on the one frame the combo has to be banked.
   */
  update(dt: number, open: boolean, linking: boolean): boolean {
    if (!open || linking) { this.left = COMBO_WINDOW; return false; }
    this.left -= dt;
    if (this.left > 0) return false;
    this.left = COMBO_WINDOW;
    return true;
  }
}
