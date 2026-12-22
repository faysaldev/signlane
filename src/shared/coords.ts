/** Unrotated visible page box in PDF points, plus the page's /Rotate value. */
export interface PageBox {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}
/** Percentages (0-100) of the page as displayed, measured from its top-left corner. */
export interface PctRect {
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}
export type Rotation = 0 | 90 | 180 | 270;

export function normalizeRotation(deg: number): Rotation {
  return ((((Math.round(deg / 90) * 90) % 360) + 360) % 360) as Rotation;
}

/** Page size as the reader sees it, after rotation. */
export function displayedSize(page: PageBox): { width: number; height: number } {
  return normalizeRotation(page.rotation) % 180 === 0
    ? { width: page.width, height: page.height }
    : { width: page.height, height: page.width };
}

export interface PdfPlacement {
  /** Size in points along the displayed axes. */
  width: number;
  height: number;
  /** Counter-clockwise angle that makes drawn content look upright. */
  rotate: Rotation;
  /** PDF user-space point for an offset from the field's displayed bottom-left corner. */
  at(right: number, up: number): { x: number; y: number };
}

export function toPdfPlacement(rect: PctRect, page: PageBox): PdfPlacement {
  const rotate = normalizeRotation(page.rotation);
  const shown = displayedSize(page);
  const left = (rect.xPct / 100) * shown.width;
  const bottom = ((rect.yPct + rect.hPct) / 100) * shown.height;
  const { x: cx, y: cy, width: W, height: H } = page;
  return {
    width: (rect.wPct / 100) * shown.width,
    height: (rect.hPct / 100) * shown.height,
    rotate,
    at(right, up) {
      const u = left + right;
      const v = bottom - up;
      switch (rotate) {
        case 0: return { x: cx + u, y: cy + H - v };
        case 90: return { x: cx + v, y: cy + u };
        case 180: return { x: cx + W - u, y: cy + v };
        case 270: return { x: cx + W - v, y: cy + H - u };
      }
    },
  };
}
