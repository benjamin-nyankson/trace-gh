'use client';

import { useCallback, useEffect, useRef, type PointerEvent, type RefObject } from 'react';

/**
 * Pointer-driven 3D tilt. Writes CSS variables on the element (no re-renders):
 * --rx / --ry (degrees) for rotation and --mx / --my (percent) for a spotlight.
 * Does nothing for touch input or when the user prefers reduced motion.
 */
export function useTilt<T extends HTMLElement>(
  maxDeg: number,
): {
  ref: RefObject<T | null>;
  onPointerMove: (event: PointerEvent<T>) => void;
  onPointerLeave: () => void;
} {
  const ref = useRef<T | null>(null);
  const frame = useRef(0);
  const enabled = useRef(false);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = (): void => {
      enabled.current = !query.matches;
    };
    update();
    query.addEventListener('change', update);
    return () => {
      query.removeEventListener('change', update);
      cancelAnimationFrame(frame.current);
    };
  }, []);

  const set = useCallback((rx: number, ry: number, mx: number, my: number) => {
    const el = ref.current;
    if (!el) return;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
      el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
      el.style.setProperty('--mx', `${mx.toFixed(1)}%`);
      el.style.setProperty('--my', `${my.toFixed(1)}%`);
    });
  }, []);

  const onPointerMove = useCallback(
    (event: PointerEvent<T>) => {
      if (!enabled.current || event.pointerType === 'touch') return;
      const rect = event.currentTarget.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      set((0.5 - y) * maxDeg * 2, (x - 0.5) * maxDeg * 2, x * 100, y * 100);
    },
    [maxDeg, set],
  );

  const onPointerLeave = useCallback(() => {
    set(0, 0, 50, 50);
  }, [set]);

  return { ref, onPointerMove, onPointerLeave };
}
