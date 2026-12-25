/** Seconds of plain riding a combo stays open for the next trick */
export const COMBO_WINDOW = 0.8;

/** Decides when an open combo is banked: only plain riding uses up the time */
export class ComboWindow {
  private left = COMBO_WINDOW;
  private full = COMBO_WINDOW;

  /** 1 full to 0 banked */
  get ratio(): number { return Math.min(1, Math.max(0, this.left / this.full)); }

  /**
   * open: a combo is running. linking: in the air, on a rail, in a manual or on a ramp face.
   * flow: the rider's, how much longer the combo stays open.
   * Returns true on the one frame the combo has to be banked.
   */
  update(dt: number, open: boolean, linking: boolean, flow = 1): boolean {
    this.full = COMBO_WINDOW * flow;
    if (!open || linking) { this.left = this.full; return false; }
    this.left -= dt;
    if (this.left > 0) return false;
    this.left = this.full;
    return true;
  }
}
