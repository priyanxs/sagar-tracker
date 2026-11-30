import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Lock,
  Moon,
  Phone,
  ShieldCheck,
  Sun,
  UserCog,
} from 'lucide-react';
import {
  authenticateAdmin,
  BHOPAL_BOUNDS,
  CAMPUS,
  getSeedFleet,
} from '../data/sagarService';
import { usePointerSpring } from '../hooks/usePointerSpring';
import type { AdminSession, ThemeMode } from '../types/transit';

interface AdminLoginViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onAuthenticated: (session: AdminSession) => void;
  onBackToRider: () => void;
}

const TRACE_PATH =
  'M6 25 C 54 25, 68 8, 120 8 S 190 27, 242 12 S 312 7, 362 19';
const TRACE_BEADS: { cx: number; cy: number; delay: string }[] = [
  { cx: 6, cy: 25, delay: '0s' },
  { cx: 120, cy: 8, delay: '0.8s' },
  { cx: 242, cy: 12, delay: '1.7s' },
  { cx: 362, cy: 19, delay: '2.65s' },
];

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest('input, button, a, label, textarea, select'));
}

export const AdminLoginView: React.FC<AdminLoginViewProps> = ({
  theme,
  onToggleTheme,
  onAuthenticated,
  onBackToRider,
}) => {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showRecovery, setShowRecovery] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [focusedField, setFocusedField] = useState<'id' | 'pw' | null>(null);
  const [idError, setIdError] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [isPulling, setIsPulling] = useState(false);
  const [entering, setEntering] = useState(false);

  const [isFinePointer, setIsFinePointer] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = (e: MediaQueryListEvent) => setIsFinePointer(e.matches);
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const pointer = usePointerSpring();

  const pullRef = useRef({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    rz: 0,
    vrz: 0,
    squash: 0,
    vsquash: 0,
  });
  const dragOriginRef = useRef({ px: 0, py: 0, active: false });
  const springFrameRef = useRef<number | null>(null);
  const enterTimerRef = useRef<number | null>(null);
  const pointerRef = useRef(pointer);
  pointerRef.current = pointer;

  const paintCardTransform = useCallback((pulling: boolean) => {
    const node = cardRef.current;
    if (!node) return;
    if (prefersReducedMotion()) {
      node.style.transform = '';
      return;
    }

    const p = pointerRef.current;
    const { x, y, vx, vy, rz, squash } = pullRef.current;

    const rotX = -p.y * 3.8 + clamp(y * 0.08, -6, 6);
    const rotY = p.x * 4.4 + clamp(-x * 0.08, -6, 6);
    const shiftX = p.x * -7 + x;
    const shiftY = p.y * -7 + y;

    const deformX = clamp((Math.abs(vx) - Math.abs(vy)) * 0.0036 + squash, -0.055, 0.055);
    const deformY = clamp((Math.abs(vy) - Math.abs(vx)) * 0.0036 - squash, -0.055, 0.055);
    const lift = pulling ? 1.015 : 1;
    const sx = (1 + deformX) * lift;
    const sy = (1 + deformY) * lift;
    const tiltZ = clamp(vx * 0.08 + x * 0.02 + rz, -4.5, 4.5);

    node.style.transform = `perspective(1100px) translate3d(${shiftX.toFixed(2)}px, ${shiftY.toFixed(2)}px, 0) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) rotateZ(${tiltZ.toFixed(2)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
  }, []);

  useEffect(() => {
    if (!dragOriginRef.current.active) {
      paintCardTransform(false);
    }
  }, [pointer, paintCardTransform]);

  const stopCardSpring = useCallback(() => {
    if (springFrameRef.current !== null) {
      cancelAnimationFrame(springFrameRef.current);
      springFrameRef.current = null;
    }
  }, []);

  const runTetherSpring = useCallback(() => {
    stopCardSpring();
    if (prefersReducedMotion()) {
      pullRef.current = { x: 0, y: 0, vx: 0, vy: 0, rz: 0, vrz: 0, squash: 0, vsquash: 0 };
      paintCardTransform(false);
      return;
    }

    const step = () => {
      const s = pullRef.current;
      s.vx = (s.vx - s.x * 0.19) * 0.78;
      s.vy = (s.vy - s.y * 0.19) * 0.78;
      s.vrz = (s.vrz - s.rz * 0.24) * 0.77;
      s.vsquash = (s.vsquash - s.squash * 0.28) * 0.75;

      s.x += s.vx;
      s.y += s.vy;
      s.rz += s.vrz;
      s.squash += s.vsquash;

      paintCardTransform(false);

      const atRest =
        Math.abs(s.x) < 0.2 &&
        Math.abs(s.y) < 0.2 &&
        Math.abs(s.vx) < 0.06 &&
        Math.abs(s.vy) < 0.06 &&
        Math.abs(s.rz) < 0.04 &&
        Math.abs(s.vrz) < 0.02 &&
        Math.abs(s.squash) < 0.001 &&
        Math.abs(s.vsquash) < 0.001;

      if (atRest) {
        pullRef.current = { x: 0, y: 0, vx: 0, vy: 0, rz: 0, vrz: 0, squash: 0, vsquash: 0 };
        springFrameRef.current = null;
        paintCardTransform(false);
        return;
      }
      springFrameRef.current = requestAnimationFrame(step);
    };

    springFrameRef.current = requestAnimationFrame(step);
  }, [paintCardTransform, stopCardSpring]);

  const impulseJiggle = useCallback(
    (vx: number, vy: number, vrz: number, vsquash = 0.014) => {
      if (prefersReducedMotion() || dragOriginRef.current.active) return;
      pullRef.current.vx += vx;
      pullRef.current.vy += vy;
      pullRef.current.vrz += vrz;
      pullRef.current.vsquash += vsquash;
      runTetherSpring();
    },
    [runTetherSpring]
  );

  const onCardPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 || isInteractiveTarget(e.target) || prefersReducedMotion()) {
        return;
      }
      stopCardSpring();
      dragOriginRef.current = {
        px: e.clientX - pullRef.current.x,
        py: e.clientY - pullRef.current.y,
        active: true,
      };
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setIsPulling(true);
    },
    [stopCardSpring]
  );

  const onCardPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!dragOriginRef.current.active) return;
      const rawX = e.clientX - dragOriginRef.current.px;
      const rawY = e.clientY - dragOriginRef.current.py;
      const nextX = clamp(rawX * 0.56, -96, 96);
      const nextY = clamp(rawY * 0.56, -72, 72);
      pullRef.current.vx = nextX - pullRef.current.x;
      pullRef.current.vy = nextY - pullRef.current.y;
      pullRef.current.x = nextX;
      pullRef.current.y = nextY;
      pullRef.current.rz = clamp(nextX * 0.028, -2.5, 2.5);
      paintCardTransform(true);
    },
    [paintCardTransform]
  );

  const endCardPull = useCallback(
    (e?: React.PointerEvent<HTMLElement>) => {
      if (!dragOriginRef.current.active) return;
      dragOriginRef.current.active = false;
      if (e && e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setIsPulling(false);
      pullRef.current.vsquash += 0.018;
      runTetherSpring();
    },
    [runTetherSpring]
  );

  useEffect(() => {
    if (!isPulling) return;
    const finish = () => endCardPull();
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    window.addEventListener('blur', finish);
    return () => {
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      window.removeEventListener('blur', finish);
    };
  }, [isPulling, endCardPull]);

  useEffect(() => {
    const settleTimer = window.setTimeout(() => {
      impulseJiggle(2.2, -3.5, 1.1, 0.018);
    }, 640);
    return () => {
      window.clearTimeout(settleTimer);
      stopCardSpring();
      if (enterTimerRef.current !== null) {
        window.clearTimeout(enterTimerRef.current);
      }
    };
  }, [stopCardSpring, impulseJiggle]);

  useEffect(() => {
    if (!mapRef.current || leafletMapRef.current) return;

    const map = L.map(mapRef.current, {
      center: [CAMPUS.lat - 0.04, CAMPUS.lng + 0.05],
      zoom: 12,
      zoomControl: false,
      attributionControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      keyboard: false,
      touchZoom: false,
    });

    requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
      map.fitBounds(BHOPAL_BOUNDS, { padding: [24, 24], animate: false });
      map.setZoom(Math.max(map.getZoom(), 11));
    });

    L.marker([CAMPUS.lat, CAMPUS.lng], {
      interactive: false,
      icon: L.divIcon({
        className: '',
        html: '<div class="st-backdrop-campus"></div>',
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      }),
    }).addTo(map);

    const fleet = Object.values(getSeedFleet()).slice(0, 16);
    fleet.forEach((bus, idx) => {
      if (!bus.lat || !bus.lng) return;
      const delay = ((idx % 6) * 0.45).toFixed(2);
      L.marker([bus.lat, bus.lng], {
        interactive: false,
        icon: L.divIcon({
          className: '',
          html: `<div class="st-backdrop-bus" style="animation-delay:${delay}s"></div>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        }),
      }).addTo(map);
    });

    leafletMapRef.current = map;

    return () => {
      map.remove();
      leafletMapRef.current = null;
      tileRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map || tileRef.current) return;
    tileRef.current = L.tileLayer('https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      maxZoom: 18,
    }).addTo(map);
  }, []);

  const triggerEnter = useCallback(
    (nextSession: AdminSession) => {
      if (entering) return;
      if (prefersReducedMotion()) {
        onAuthenticated(nextSession);
        return;
      }
      setEntering(true);
      leafletMapRef.current?.flyTo([23.285, 77.38], 11.4, {
        duration: 0.7,
        easeLinearity: 0.25,
      });
      enterTimerRef.current = window.setTimeout(() => {
        onAuthenticated(nextSession);
      }, 420);
    },
    [entering, onAuthenticated]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (entering) return;
    const cleanId = identifier.trim();

    let valid = true;
    if (cleanId.length < 3) {
      setIdError('Enter your admin ID or SISTec staff email.');
      valid = false;
    } else {
      setIdError(null);
    }

    if (password.length < 6) {
      setPwError('Admin password must be at least 6 characters.');
      valid = false;
    } else {
      setPwError(null);
    }

    if (!valid) {
      impulseJiggle(-9.5, 1.5, -2.4, 0.028);
      return;
    }

    setSubmitting(true);
    const result = await authenticateAdmin(cleanId, password, rememberMe);
    setSubmitting(false);

    if (!result.ok) {
      setPwError(result.error);
      impulseJiggle(9.5, 1.5, 2.4, 0.028);
      return;
    }

    triggerEnter(result.session);
  };

  const handleDemoAdmin = () => {
    impulseJiggle(0, 4.5, 0.7, 0.02);
    triggerEnter({
      identifier: 'transport@sistec.ac.in',
      displayName: 'Transport Control',
      role: 'Transport Control',
      isDemo: true,
      token: `st_admin_demo_${Date.now()}`,
      signedInAt: new Date().toISOString(),
    });
  };

  const rise = (delay: number): React.CSSProperties => ({ animationDelay: `${delay}ms` });
  const glintX = `${(50 + pointer.x * 38).toFixed(1)}%`;
  const glintY = `${(26 + pointer.y * 34).toFixed(1)}%`;

  return (
    <div className="glass-scroll relative flex h-full w-full items-start justify-center overflow-x-hidden overflow-y-auto px-3.5 py-5 sm:items-center sm:p-6">
      {/* Living drifting Bhopal map backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="st-drift absolute inset-0">
          <div
            className={`st-login-map absolute inset-0 ${
              theme === 'dark' ? 'map-mode-dark' : 'map-mode-light'
            } ${entering ? 'is-clearing' : ''}`}
            style={{
              transform: entering
                ? 'scale(1.18) translate3d(0, 0, 0)'
                : `scale(1.08) translate3d(${pointer.x * 16}px, ${pointer.y * 16}px, 0)`,
              transition: entering
                ? 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1), filter 580ms cubic-bezier(0.22, 1, 0.36, 1), opacity 480ms ease'
                : undefined,
            }}
          >
            <div ref={mapRef} className="h-full w-full" />
          </div>
        </div>
      </div>

      <div
        aria-hidden="true"
        className={`st-login-veil pointer-events-none fixed inset-0 ${
          entering ? 'is-clearing' : ''
        }`}
      />

      <div
        aria-hidden="true"
        className="st-bloom pointer-events-none fixed left-1/2 top-1/2 h-[420px] w-[420px] transition-opacity duration-400 sm:h-[540px] sm:w-[540px]"
        style={{
          opacity: entering ? 0 : 1,
          transform: `translate(-50%, -50%) translate3d(${pointer.x * 38}px, ${pointer.y * 30}px, 0)`,
        }}
      />

      {/* Top-left: Back to Rider App */}
      <button
        type="button"
        onClick={onBackToRider}
        className={`liquid-glass st-press fixed left-3.5 top-3.5 z-20 flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-all duration-300 hover:scale-[1.03] sm:left-6 sm:top-6 ${
          entering ? 'pointer-events-none scale-90 opacity-0' : ''
        }`}
        style={{ color: 'var(--text-primary)' }}
      >
        <ArrowLeft size={14} />
        <span>Rider App</span>
      </button>

      {/* Top-right: Theme switch */}
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        className={`liquid-glass st-press fixed right-3.5 top-3.5 z-20 flex h-10 w-10 shrink-0 items-center justify-center rounded-full p-0 transition-all duration-300 hover:scale-105 sm:right-6 sm:top-6 ${
          entering ? 'pointer-events-none scale-90 opacity-0' : ''
        }`}
        style={{ color: 'var(--text-primary)' }}
      >
        {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
      </button>

      {/* Spring-tethered liquid glass admin card */}
      <div
        className={`relative z-10 my-auto w-full max-w-[420px] ${
          entering ? 'st-card-zoom-out' : 'st-card-in'
        }`}
      >
        <main
          ref={cardRef}
          onPointerEnter={() =>
            impulseJiggle(pointer.x * 3.5, pointer.y * 3.5, pointer.x * 1.1, 0.015)
          }
          onPointerDown={onCardPointerDown}
          onPointerMove={onCardPointerMove}
          onPointerUp={endCardPull}
          onPointerCancel={endCardPull}
          aria-label="Sign in to Sagar Tracker Admin Console"
          className="liquid-glass relative w-full overflow-hidden rounded-[26px] px-5 pb-4 pt-3.5 sm:rounded-[28px] sm:px-7 sm:pb-6 sm:pt-5"
          style={{
            cursor: isFinePointer ? (isPulling ? 'grabbing' : 'grab') : 'default',
            touchAction: isFinePointer ? 'none' : 'pan-y',
            willChange: 'transform',
            ['--glint-x' as string]: glintX,
            ['--glint-y' as string]: glintY,
          }}
        >
          <div
            aria-hidden="true"
            className="st-glass-glint pointer-events-none absolute inset-0"
          />

          <div className="relative z-10">
            {/* Grab bar + animated route trace */}
            <div className="mb-3 flex flex-col items-center sm:mb-3.5">
              <div
                aria-hidden="true"
                className="mb-2 h-1 w-9 rounded-full opacity-40 sm:mb-2.5"
                style={{ background: 'var(--text-muted)' }}
              />
              <svg
                aria-hidden="true"
                viewBox="0 0 368 32"
                className="pointer-events-none h-[26px] w-full sm:h-[30px]"
                style={{ ['--trace-length' as string]: '520' }}
              >
                <defs>
                  <linearGradient id="stAdminTraceGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="var(--accent-campus)" />
                    <stop offset="55%" stopColor="var(--accent-live)" />
                    <stop offset="100%" stopColor="#34d399" />
                  </linearGradient>
                </defs>
                <path
                  d={TRACE_PATH}
                  fill="none"
                  stroke="var(--hairline)"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <path
                  className="st-route-trace"
                  d={TRACE_PATH}
                  fill="none"
                  stroke="url(#stAdminTraceGrad)"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
                {TRACE_BEADS.map((bead) => (
                  <circle
                    key={`${bead.cx}-${bead.cy}`}
                    className="st-route-bead"
                    cx={bead.cx}
                    cy={bead.cy}
                    r="2.8"
                    fill="var(--accent-live)"
                    style={{ animationDelay: bead.delay }}
                  />
                ))}
                <circle
                  className="st-route-runner"
                  r="3.8"
                  fill="var(--text-primary)"
                  style={{ offsetPath: `path("${TRACE_PATH}")`, offsetRotate: '0deg' }}
                />
              </svg>
            </div>

            {/* Brand bar */}
            <div className="st-rise flex items-center gap-3" style={rise(60)}>
              <span className="st-brand-badge flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]">
                <ShieldCheck size={19} strokeWidth={2.2} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-[15.5px] font-bold tracking-tight">
                    Sagar Tracker
                  </span>
                  <span
                    className="font-mono-num rounded-md px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider"
                    style={{
                      background: 'rgba(59, 130, 246, 0.16)',
                      color: 'var(--accent-campus)',
                      border: '1px solid rgba(59, 130, 246, 0.34)',
                    }}
                  >
                    Admin
                  </span>
                </div>
                <div className="truncate text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                  SISTec Transport Control Desk
                </div>
              </div>
              <span
                className="ml-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold tabular"
                style={{
                  background: 'var(--accent-live-soft)',
                  color: 'var(--accent-live)',
                  border: '1px solid var(--accent-live-border)',
                }}
              >
                <span
                  className="animate-live-dot h-1.5 w-1.5 rounded-full"
                  style={{ background: 'var(--accent-live)' }}
                />
                43 buses
              </span>
            </div>

            {/* Headline */}
            <h1
              className="st-rise font-display mt-4 text-[22px] font-bold leading-[1.14] tracking-[-0.03em] sm:mt-5 sm:text-[25px]"
              style={rise(120)}
            >
              Fleet command &amp; dispatch.
            </h1>
            <p
              className="st-rise mt-1 text-[13px] leading-relaxed sm:mt-1.5"
              style={{ color: 'var(--text-secondary)', ...rise(170) }}
            >
              Manage routes, stops, drivers, live GPS &amp; campus advisories.
            </p>

            {/* Sign-in form */}
            <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3 sm:mt-5">
              <div className="st-rise" style={rise(220)}>
                <label
                  htmlFor="admin-identifier"
                  className="mb-1.5 block text-[11.5px] font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Admin ID or SISTec staff email
                </label>
                <div className={`relative ${idError ? 'st-shake' : ''}`}>
                  <UserCog
                    size={15}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors duration-150"
                    style={{
                      color:
                        focusedField === 'id'
                          ? 'var(--accent-live)'
                          : 'var(--text-muted)',
                    }}
                  />
                  <input
                    id="admin-identifier"
                    type="text"
                    autoComplete="username"
                    placeholder="transport@sistec.ac.in"
                    value={identifier}
                    onFocus={() => {
                      setFocusedField('id');
                      impulseJiggle(-2.2, 2.2, -0.7, 0.01);
                    }}
                    onBlur={() => setFocusedField((f) => (f === 'id' ? null : f))}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (idError) setIdError(null);
                    }}
                    className={`glass-input w-full rounded-xl py-2.5 pl-10 pr-4 text-base sm:text-sm ${
                      idError ? 'is-error' : ''
                    }`}
                  />
                </div>
                {idError && (
                  <p
                    className="mt-1.5 text-[11.5px] font-medium"
                    style={{ color: 'var(--accent-danger)' }}
                  >
                    {idError}
                  </p>
                )}
              </div>

              <div className="st-rise" style={rise(270)}>
                <label
                  htmlFor="admin-password"
                  className="mb-1.5 block text-[11.5px] font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Admin password
                </label>
                <div className={`relative ${pwError ? 'st-shake' : ''}`}>
                  <Lock
                    size={15}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors duration-150"
                    style={{
                      color:
                        focusedField === 'pw'
                          ? 'var(--accent-live)'
                          : 'var(--text-muted)',
                    }}
                  />
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onFocus={() => {
                      setFocusedField('pw');
                      impulseJiggle(2.2, 2.2, 0.7, 0.01);
                    }}
                    onBlur={() => setFocusedField((f) => (f === 'pw' ? null : f))}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (pwError) setPwError(null);
                    }}
                    className={`glass-input w-full rounded-xl py-2.5 pl-10 pr-11 text-base sm:text-sm ${
                      pwError ? 'is-error' : ''
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setShowPassword((prev) => !prev);
                      impulseJiggle(2.5, -1.5, 0.6, 0.008);
                    }}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg transition-colors hover:bg-[var(--glass-bg-hover)]"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                {pwError && (
                  <p
                    className="mt-1.5 text-[11.5px] font-medium"
                    style={{ color: 'var(--accent-danger)' }}
                  >
                    {pwError}
                  </p>
                )}
              </div>

              <div
                className="st-rise flex items-center justify-between pt-0.5 text-[12px]"
                style={rise(320)}
              >
                <label className="group flex cursor-pointer select-none items-center gap-2">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => {
                      setRememberMe(e.target.checked);
                      impulseJiggle(-2.4, 2, -0.5, 0.008);
                    }}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="flex h-4 w-4 items-center justify-center rounded-[5px] transition-all duration-150 group-active:scale-90 peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--focus-ring)]"
                    style={{
                      background: rememberMe ? 'var(--accent-live)' : 'var(--input-bg)',
                      border: `1px solid ${
                        rememberMe ? 'var(--accent-live)' : 'var(--glass-border-strong)'
                      }`,
                    }}
                  >
                    {rememberMe && (
                      <Check
                        size={11}
                        strokeWidth={3}
                        className="st-check-pop text-white"
                      />
                    )}
                  </span>
                  <span style={{ color: 'var(--text-secondary)' }}>Keep admin session</span>
                </label>

                <button
                  type="button"
                  onClick={() => {
                    setShowRecovery((prev) => !prev);
                    impulseJiggle(2.4, 2.5, 0.7, 0.01);
                  }}
                  className="font-medium underline-offset-4 transition-opacity hover:opacity-80 hover:underline"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Reset access?
                </button>
              </div>

              <div
                aria-hidden={!showRecovery}
                className="grid transition-all duration-300 ease-out"
                style={{
                  gridTemplateRows: showRecovery ? '1fr' : '0fr',
                  opacity: showRecovery ? 1 : 0,
                }}
              >
                <div className="overflow-hidden">
                  <div
                    className="flex items-start gap-2.5 rounded-xl p-3 text-[12px] leading-relaxed"
                    style={{
                      background: 'var(--input-bg)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <Phone
                      size={14}
                      className="mt-0.5 shrink-0"
                      style={{ color: 'var(--accent-live)' }}
                    />
                    <div>
                      Contact Transport Manager{' '}
                      <strong style={{ color: 'var(--text-primary)' }}>Taranjeet Singh</strong> at{' '}
                      <a
                        href="tel:7987760314"
                        className="font-mono-num font-semibold underline underline-offset-2"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        +91 79877 60314
                      </a>{' '}
                      to reset supervisor credentials.
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`uber-cta st-rise st-press relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl py-3 text-sm ${
                  submitting ? 'st-progress' : ''
                }`}
                style={rise(370)}
              >
                <span>{submitting ? 'Verifying console access' : 'Sign in to Admin Console'}</span>
                {!submitting && <ArrowRight size={16} />}
              </button>
            </form>

            <button
              type="button"
              onClick={handleDemoAdmin}
              className="st-rise st-press mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-[13px] font-medium transition-colors hover:bg-[var(--glass-bg-hover)]"
              style={{
                color: 'var(--text-secondary)',
                border: '1px solid var(--glass-border)',
                ...rise(420),
              }}
            >
              <ShieldCheck size={15} style={{ color: 'var(--accent-live)' }} />
              <span>Open Transport Control Demo</span>
            </button>

            <p
              className="st-rise mt-4 text-center text-[11px]"
              style={{ color: 'var(--text-muted)', ...rise(470) }}
            >
              Sagar Group of Institutions · Fleet Operations Portal
            </p>
          </div>
        </main>
      </div>
    </div>
  );
};
