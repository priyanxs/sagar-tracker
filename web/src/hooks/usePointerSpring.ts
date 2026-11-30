import { useEffect, useRef, useState } from 'react';

const STIFFNESS = 0.055;
const DAMPING = 0.82;
const REST = 0.02;

/**
 * Follows the pointer on a damped spring: the value chases the cursor's
 * position across the window (-1…1 on each axis) and settles instead of
 * snapping, so parallax reads as weight rather than a transition.
 */
export function usePointerSpring() {
  const [value, setValue] = useState({ x: 0, y: 0 });
  const target = useRef({ x: 0, y: 0 });
  const current = useRef({ x: 0, y: 0 });
  const velocity = useRef({ x: 0, y: 0 });
  const frame = useRef<number | null>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const step = () => {
      const stiffness = STIFFNESS;
      velocity.current.x = (velocity.current.x + (target.current.x - current.current.x) * stiffness) * DAMPING;
      velocity.current.y = (velocity.current.y + (target.current.y - current.current.y) * stiffness) * DAMPING;
      current.current = {
        x: current.current.x + velocity.current.x,
        y: current.current.y + velocity.current.y,
      };
      setValue({ ...current.current });

      const atRest =
        Math.abs(velocity.current.x) < REST &&
        Math.abs(velocity.current.y) < REST &&
        Math.abs(target.current.x - current.current.x) < REST &&
        Math.abs(target.current.y - current.current.y) < REST;

      frame.current = atRest ? null : requestAnimationFrame(step);
    };

    const wake = () => {
      if (frame.current === null) frame.current = requestAnimationFrame(step);
    };

    const onMove = (event: PointerEvent) => {
      target.current = {
        x: (event.clientX / window.innerWidth) * 2 - 1,
        y: (event.clientY / window.innerHeight) * 2 - 1,
      };
      wake();
    };

    const onLeave = () => {
      target.current = { x: 0, y: 0 };
      wake();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
    };
  }, []);

  return value;
}
