import { describe, expect, it } from 'vitest';
import { displayedSize, fieldInput, fitFontSize, formatDateValue, normalizeRotation, toPdfPlacement } from './index';

const box = { x: 30, y: 50, width: 600, height: 800 };
const full = { xPct: 0, yPct: 0, wPct: 100, hPct: 100 };

describe('position conversion', () => {
  // The displayed bottom-left corner is a different physical corner for each rotation.
  it.each([
    [0, 30, 50], [90, 630, 50], [180, 630, 850], [270, 30, 850],
  ])('maps the displayed bottom-left corner at %i degrees', (rotation, x, y) => {
    const p = toPdfPlacement(full, { ...box, rotation });
    expect(p.at(0, 0)).toEqual({ x, y });
    expect({ width: p.width, height: p.height }).toEqual(displayedSize({ ...box, rotation }));
  });
  it.each([0, 90, 180, 270])('keeps every corner inside the page at %i degrees', (rotation) => {
    const p = toPdfPlacement({ xPct: 12, yPct: 34, wPct: 20, hPct: 10 }, { ...box, rotation });
    for (const [r, u] of [[0, 0], [p.width, 0], [0, p.height], [p.width, p.height]] as const) {
      const { x, y } = p.at(r, u);
      expect(x).toBeGreaterThanOrEqual(30); expect(x).toBeLessThanOrEqual(630);
      expect(y).toBeGreaterThanOrEqual(50); expect(y).toBeLessThanOrEqual(850);
    }
  });
  it('normalizes unusual rotation values', () => {
    expect([-90, 450, 360, 0].map(normalizeRotation)).toEqual([270, 90, 0, 0]);
  });
});

describe('fields', () => {
  const base = { id: '3f0e8a52-7a70-4c39-9f4f-2f3f0f3f0f3f', page: 1, xPct: 10, yPct: 10, wPct: 20, hPct: 5 };
  it('rejects fields that leave the page', () => {
    expect(fieldInput.safeParse({ ...base, type: 'TEXT', xPct: 90 }).success).toBe(false);
  });
  it('rejects impossible dates and text in a signature', () => {
    expect(fieldInput.safeParse({ ...base, type: 'DATE', value: '2026-02-30' }).success).toBe(false);
    expect(fieldInput.safeParse({ ...base, type: 'SIGNATURE', value: 'hi' }).success).toBe(false);
  });
  it('formats dates without time zone shifts', () => expect(formatDateValue('2026-12-22')).toBe('22 Dec 2026'));
  it('shrinks long text to its box', () => {
    expect(fitFontSize(12, 5, 200, 30)).toBe(12);
    expect(fitFontSize(12, 50, 204, 30)).toBe(4);
  });
});
