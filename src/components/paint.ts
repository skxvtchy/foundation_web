/** Pointer handlers for painting makeup by hand, in normalised photo coordinates (0..1). */
export interface PaintHandlers {
  begin: (u: number, v: number) => void;
  move: (u: number, v: number) => void;
  end: () => void;
}
