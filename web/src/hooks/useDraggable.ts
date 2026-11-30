import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

interface Offset {
  x: number;
  y: number;
}

interface Limits {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const STORAGE_PREFIX = 'sagar_tracker_panel_';
/** Keep at least this much of a panel on screen so it can never be lost. */
const MIN_VISIBLE = 96;

/* Motion constants, in px per frame at 60fps. A flick glides effortlessly and
   slows under gentle friction; past an edge the panel is pulled back on a spring. */
const FRICTION = 0.96;
const EDGE_STIFFNESS = 0.12;
const EDGE_DAMPING = 0.78;
const REST_SPEED = 0.02;
const OVERSHOOT = 0.42;
const MAX_FLICK = 52;
/** Velocity is measured over this window, so one stuttered frame can't skew it. */
const VELOCITY_WINDOW_MS = 75;

/* Jelly: the panel leans and stretches with its motion, then wobbles back to
   shape on an underdamped spring. Displacement is spring travel, not screen px. */
const JIGGLE_FOLLOW = 0.32;
const JIGGLE_STIFFNESS = 0.18;
const JIGGLE_DAMPING = 0.84;
const JIGGLE_KICK = 0.45;
const JIGGLE_MAX = 32;
const JELLY_DEFORM = 0.0022;
const TILT_PER_PX = 0.052;
/* Snap-home rides the same kind of spring, so it lands with a wobble. */
const HOME_STIFFNESS = 0.11;
const HOME_DAMPING = 0.80;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function readOffset(key: string): Offset {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return { x: 0, y: 0 };
    const parsed = JSON.parse(raw) as Offset;
    return { x: Number(parsed.x) || 0, y: Number(parsed.y) || 0 };
  } catch {
    return { x: 0, y: 0 };
  }
}

/** Resist movement past an edge instead of stopping dead at it. */
function rubberBand(value: number, min: number, max: number) {
  if (value < min) return min - (min - value) * OVERSHOOT;
  if (value > max) return max + (value - max) * OVERSHOOT;
  return value;
}

/**
 * Makes a floating panel draggable with momentum: let go mid-flick and it
 * keeps gliding, slows under friction, and springs back if it overshoots the
 * screen. Where a rider parks a panel is remembered; double-click snaps it home.
 *
 * The panel's transform is written straight to the node while it moves — React
 * state only tracks whether a drag is happening, so no frame is lost to a
 * re-render and a fast flick keeps its real velocity.
 */
export function useDraggable(key: string, enabled = true) {
  const nodeRef = useRef<HTMLElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isMoved, setIsMoved] = useState(() => {
    const stored = readOffset(key);
    return stored.x !== 0 || stored.y !== 0;
  });

  const offsetRef = useRef<Offset>(readOffset(key));
  const draggingRef = useRef(false);
  const velocityRef = useRef<Offset>({ x: 0, y: 0 });
  const jiggleRef = useRef({ x: 0, y: 0, vx: 0, vy: 0 });
  const reduceMotionRef = useRef(false);
  const limitsRef = useRef<Limits | null>(null);
  const frameRef = useRef<number | null>(null);
  const samplesRef = useRef<{ t: number; x: number; y: number }[]>([]);
  const originRef = useRef({ pointerX: 0, pointerY: 0, startX: 0, startY: 0 });

  const paint = useCallback((dragging: boolean) => {
    const node = nodeRef.current;
    if (!node) return;
    const { x, y } = offsetRef.current;
    const jig = jiggleRef.current;
    const atOrigin = Math.abs(x) < 0.01 && Math.abs(y) < 0.01;
    const noJiggle = Math.abs(jig.x) < 0.05 && Math.abs(jig.y) < 0.05;

    if (!dragging && atOrigin && noJiggle) {
      node.style.transform = '';
      return;
    }

    const lift = dragging ? 1.015 : 1;
    // Squash & stretch: lean along the axis of travel, thin across it.
    const sx = clamp(1 + (Math.abs(jig.x) - Math.abs(jig.y)) * JELLY_DEFORM, 0.94, 1.06) * lift;
    const sy = clamp(1 + (Math.abs(jig.y) - Math.abs(jig.x)) * JELLY_DEFORM, 0.94, 1.06) * lift;
    const tilt = clamp(jig.x * TILT_PER_PX, -2, 2);
    node.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)}) rotate(${tilt.toFixed(3)}deg)`;
  }, []);

  const persist = useCallback(
    (next: Offset) => {
      try {
        if (next.x === 0 && next.y === 0) {
          localStorage.removeItem(STORAGE_PREFIX + key);
        } else {
          localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(next));
        }
      } catch {
        // ignore
      }
      setIsMoved(next.x !== 0 || next.y !== 0);
    },
    [key]
  );

  const stopAnimation = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  /** Travel the panel is allowed, measured from where CSS anchors it. */
  const measureLimits = useCallback((): Limits | null => {
    const rect = nodeRef.current?.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) return null;
    const { x, y } = offsetRef.current;
    const anchorLeft = rect.left - x;
    const anchorTop = rect.top - y;
    return {
      minX: MIN_VISIBLE - rect.width - anchorLeft,
      maxX: window.innerWidth - MIN_VISIBLE - anchorLeft,
      minY: -anchorTop,
      maxY: window.innerHeight - MIN_VISIBLE - anchorTop,
    };
  }, []);

  const reset = useCallback(() => {
    stopAnimation();
    velocityRef.current = { x: 0, y: 0 };
    if (prefersReducedMotion() || !nodeRef.current) {
      offsetRef.current = { x: 0, y: 0 };
      jiggleRef.current = { x: 0, y: 0, vx: 0, vy: 0 };
      paint(false);
      persist({ x: 0, y: 0 });
      return;
    }
    // Ride home on an underdamped spring, leaning into the travel,
    // so the panel overshoots a touch and settles with a wobble.
    const vel = { x: 0, y: 0 };
    const step = () => {
      const pos = offsetRef.current;
      vel.x = (vel.x - pos.x * HOME_STIFFNESS) * HOME_DAMPING;
      vel.y = (vel.y - pos.y * HOME_STIFFNESS) * HOME_DAMPING;
      pos.x += vel.x;
      pos.y += vel.y;
      const jig = jiggleRef.current;
      jig.x = clamp(vel.x * 1.2, -JIGGLE_MAX, JIGGLE_MAX);
      jig.y = clamp(vel.y * 1.2, -JIGGLE_MAX, JIGGLE_MAX);
      paint(false);
      const home =
        Math.abs(pos.x) < 0.4 &&
        Math.abs(pos.y) < 0.4 &&
        Math.abs(vel.x) < 0.08 &&
        Math.abs(vel.y) < 0.08;
      if (home) {
        offsetRef.current = { x: 0, y: 0 };
        jiggleRef.current = { x: 0, y: 0, vx: 0, vy: 0 };
        frameRef.current = null;
        paint(false);
        persist({ x: 0, y: 0 });
        return;
      }
      frameRef.current = requestAnimationFrame(step);
    };
    frameRef.current = requestAnimationFrame(step);
  }, [paint, persist, stopAnimation]);

  // Callback ref so panels that collapse/unmount (like TransitSheet) immediately
  // restore & clamp their stored transform as soon as they mount back into the DOM.
  const panelRef = useCallback(
    (node: HTMLElement | null) => {
      nodeRef.current = node;
      if (!node || !enabled) return;
      paint(false);
      const limits = measureLimits();
      if (limits) {
        const clampedX = clamp(offsetRef.current.x, limits.minX, limits.maxX);
        const clampedY = clamp(offsetRef.current.y, limits.minY, limits.maxY);
        if (clampedX !== offsetRef.current.x || clampedY !== offsetRef.current.y) {
          offsetRef.current = { x: clampedX, y: clampedY };
          paint(false);
          persist(offsetRef.current);
        }
      }
    },
    [enabled, measureLimits, paint, persist]
  );

  // Glide after release: momentum, friction, then a spring at the edges.
  const glide = useCallback(() => {
    const step = () => {
      const limits = limitsRef.current;
      const velocity = velocityRef.current;
      let { x, y } = offsetRef.current;

      x += velocity.x;
      y += velocity.y;
      velocity.x *= FRICTION;
      velocity.y *= FRICTION;

      let settled = true;
      if (limits) {
        if (x < limits.minX || x > limits.maxX) {
          const edge = x < limits.minX ? limits.minX : limits.maxX;
          velocity.x = (velocity.x + (edge - x) * EDGE_STIFFNESS) * EDGE_DAMPING;
          settled = false;
        }
        if (y < limits.minY || y > limits.maxY) {
          const edge = y < limits.minY ? limits.minY : limits.maxY;
          velocity.y = (velocity.y + (edge - y) * EDGE_STIFFNESS) * EDGE_DAMPING;
          settled = false;
        }
      }

      // The jelly spring: deformation left over from the drag oscillates
      // back to rest, so a released panel visibly wobbles into shape.
      const jig = jiggleRef.current;
      jig.vx = (jig.vx - jig.x * JIGGLE_STIFFNESS) * JIGGLE_DAMPING;
      jig.vy = (jig.vy - jig.y * JIGGLE_STIFFNESS) * JIGGLE_DAMPING;
      jig.x += jig.vx;
      jig.y += jig.vy;

      offsetRef.current = { x, y };
      paint(false);

      const slow = Math.abs(velocity.x) < REST_SPEED && Math.abs(velocity.y) < REST_SPEED;
      const wobbling =
        Math.abs(jig.x) > 0.4 ||
        Math.abs(jig.y) > 0.4 ||
        Math.abs(jig.vx) > 0.1 ||
        Math.abs(jig.vy) > 0.1;
      if (slow && settled && !wobbling) {
        velocityRef.current = { x: 0, y: 0 };
        jiggleRef.current = { x: 0, y: 0, vx: 0, vy: 0 };
        frameRef.current = null;
        paint(false);
        persist(offsetRef.current);
        return;
      }
      frameRef.current = requestAnimationFrame(step);
    };

    stopAnimation();
    frameRef.current = requestAnimationFrame(step);
  }, [paint, persist, stopAnimation]);

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      if (!enabled || event.button !== 0) return;
      stopAnimation();
      velocityRef.current = { x: 0, y: 0 };
      reduceMotionRef.current = prefersReducedMotion();
      limitsRef.current = measureLimits();
      originRef.current = {
        pointerX: event.clientX,
        pointerY: event.clientY,
        startX: offsetRef.current.x,
        startY: offsetRef.current.y,
      };
      samplesRef.current = [{ t: performance.now(), ...offsetRef.current }];
      draggingRef.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setIsDragging(true);
    },
    [enabled, measureLimits, stopAnimation]
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      if (!draggingRef.current) return;
      const { pointerX, pointerY, startX, startY } = originRef.current;
      const limits = limitsRef.current;

      let x = startX + (event.clientX - pointerX);
      let y = startY + (event.clientY - pointerY);
      if (limits) {
        x = rubberBand(x, limits.minX, limits.maxX);
        y = rubberBand(y, limits.minY, limits.maxY);
      }

      offsetRef.current = { x, y };

      const now = performance.now();
      const samples = samplesRef.current;
      samples.push({ t: now, x, y });
      while (samples.length > 2 && now - samples[0].t > VELOCITY_WINDOW_MS) samples.shift();

      const first = samples[0];
      const elapsed = Math.max(now - first.t, 8);
      const frames = elapsed / 16.67;
      velocityRef.current = {
        x: Math.max(Math.min((x - first.x) / frames, MAX_FLICK), -MAX_FLICK),
        y: Math.max(Math.min((y - first.y) / frames, MAX_FLICK), -MAX_FLICK),
      };

      // The jelly lags the hand a little: deformation chases velocity.
      if (!reduceMotionRef.current) {
        const jig = jiggleRef.current;
        jig.x += (clamp(velocityRef.current.x * 1.5, -JIGGLE_MAX, JIGGLE_MAX) - jig.x) * JIGGLE_FOLLOW;
        jig.y += (clamp(velocityRef.current.y * 1.5, -JIGGLE_MAX, JIGGLE_MAX) - jig.y) * JIGGLE_FOLLOW;
        jig.vx = 0;
        jig.vy = 0;
      }
      paint(true);
    },
    [paint]
  );

  const stopDrag = useCallback(() => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
    // A flick leaves the jelly with momentum of its own, so the wobble
    // starts from the throw instead of appearing from nowhere.
    if (!reduceMotionRef.current) {
      const jig = jiggleRef.current;
      jig.vx += clamp(velocityRef.current.x * JIGGLE_KICK, -JIGGLE_MAX, JIGGLE_MAX);
      jig.vy += clamp(velocityRef.current.y * JIGGLE_KICK, -JIGGLE_MAX, JIGGLE_MAX);
    }
    glide();
  }, [glide]);

  const endDrag = useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      stopDrag();
    },
    [stopDrag]
  );

  // A pointerup swallowed by the window (pointer left the page, tab blurred)
  // would otherwise leave the panel glued to the cursor.
  useEffect(() => {
    if (!isDragging) return;
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
    window.addEventListener('blur', stopDrag);
    return () => {
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
      window.removeEventListener('blur', stopDrag);
    };
  }, [isDragging, stopDrag]);

  // Clear transform when dragging is disabled (e.g. switching to mobile layout)
  useEffect(() => {
    if (!enabled) {
      stopAnimation();
      if (nodeRef.current) {
        nodeRef.current.style.transform = '';
      }
    } else {
      paint(false);
    }
  }, [enabled, paint, stopAnimation]);

  // A window resize can strand a panel off screen — bring it home.
  useEffect(() => {
    if (!enabled) return;
    const onResize = () => {
      const rect = nodeRef.current?.getBoundingClientRect();
      if (!rect) return;
      const offScreen =
        rect.right < MIN_VISIBLE ||
        rect.left > window.innerWidth - MIN_VISIBLE ||
        rect.top > window.innerHeight - MIN_VISIBLE;
      if (offScreen) reset();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [enabled, reset]);

  useEffect(() => () => stopAnimation(), [stopAnimation]);

  const handleProps = {
    onPointerDown,
    onPointerMove,
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onDoubleClick: reset,
    style: {
      cursor: enabled ? (isDragging ? 'grabbing' : 'grab') : undefined,
      touchAction: 'none' as const,
    },
  };

  const panelStyle = enabled
    ? {
        willChange: isDragging ? ('transform' as const) : ('auto' as const),
        transition: 'none',
      }
    : undefined;

  return { panelRef, handleProps, panelStyle, isDragging, isMoved, reset };
}
