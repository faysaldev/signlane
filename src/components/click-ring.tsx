'use client';
import { useEffect } from 'react';
/** Draws the thin ring that grows from the pointer when something is clicked. */
export function ClickRing() {
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (!(e.target as Element).closest?.('button:not(:disabled), a[href]')) return;
      const ring = document.createElement('div');
      ring.className = 'click-ring';
      ring.style.left = `${e.clientX}px`; ring.style.top = `${e.clientY}px`;
      ring.onanimationend = () => ring.remove();
      document.body.append(ring);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, []);
  return null;
}
