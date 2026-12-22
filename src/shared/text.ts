export const FIELD_TEXT_PADDING = 2;
export const MIN_FONT_SIZE = 4;

/** Largest size up to `wanted` at which text fits its box. Browser preview and final PDF both use this. */
export function fitFontSize(wanted: number, widthAtSize1: number, boxWidth: number, boxHeight: number): number {
  const byWidth = widthAtSize1 > 0 ? (boxWidth - FIELD_TEXT_PADDING * 2) / widthAtSize1 : wanted;
  return Math.max(MIN_FONT_SIZE, Math.min(wanted, byWidth, boxHeight * 0.8));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** '2026-12-22' becomes '22 Dec 2026'. Works on the string so time zones cannot shift the day. */
export function formatDateValue(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d} ${MONTHS[Number(m) - 1]} ${y}`;
}
