import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Lock,
  Moon,
  Phone,
  Sun,
  UserCog,
} from 'lucide-react';
import {
  authenticateAdmin,
  BHOPAL_BOUNDS,
  CAMPUS,
  getSeedFleet,
} from '../data/sagarService';
import type { AdminSession, ThemeMode } from '../types/transit';

interface AdminLoginViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onAuthenticated: (session: AdminSession) => void;
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const AdminLoginView: React.FC<AdminLoginViewProps> = ({
  theme,
  onToggleTheme,
  onAuthenticated,
}) => {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const enterTimerRef = useRef<number | null>(null);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showRecovery, setShowRecovery] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [focusedField, setFocusedField] = useState<'id' | 'pw' | null>(null);
  const [idError, setIdError] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);
  const [entering, setEntering] = useState(false);

  useEffect(() => {
    return () => {
      if (enterTimerRef.current !== null) {
        window.clearTimeout(enterTimerRef.current);
      }
    };
  }, []);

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

    L.tileLayer('https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}', {
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      maxZoom: 18,
    }).addTo(map);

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
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      }),
    }).addTo(map);

    const fleet = Object.values(getSeedFleet()).slice(0, 14);
    fleet.forEach((bus) => {
      if (!bus.lat || !bus.lng) return;
      L.marker([bus.lat, bus.lng], {
        interactive: false,
        icon: L.divIcon({
          className: '',
          html: '<div class="st-backdrop-bus"></div>',
          iconSize: [9, 9],
          iconAnchor: [4.5, 4.5],
        }),
      }).addTo(map);
    });

    leafletMapRef.current = map;

    return () => {
      map.remove();
      leafletMapRef.current = null;
    };
  }, []);

  const triggerEnter = useCallback(
    (nextSession: AdminSession) => {
      if (entering) return;
      if (prefersReducedMotion()) {
        onAuthenticated(nextSession);
        return;
      }
      setEntering(true);
      enterTimerRef.current = window.setTimeout(() => {
        onAuthenticated(nextSession);
      }, 320);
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

    if (!valid) return;

    setSubmitting(true);
    const result = await authenticateAdmin(cleanId, password, rememberMe);
    setSubmitting(false);

    if (!result.ok) {
      setPwError(result.error);
      return;
    }

    triggerEnter(result.session);
  };

  return (
    <div className="glass-scroll relative flex h-full w-full items-center justify-center overflow-x-hidden overflow-y-auto px-4 py-6 sm:p-6">
      {/* Live Bhopal map backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className={`st-login-map absolute inset-0 ${
            theme === 'dark' ? 'map-mode-dark' : 'map-mode-light'
          } ${entering ? 'is-clearing' : ''}`}
        >
          <div ref={mapRef} className="h-full w-full" />
        </div>
      </div>

      <div
        aria-hidden="true"
        className={`st-login-veil pointer-events-none fixed inset-0 ${
          entering ? 'is-clearing' : ''
        }`}
      />

      {/* Theme switch */}
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        className={`liquid-glass st-press fixed right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full transition-opacity duration-200 sm:right-6 sm:top-6 ${
          entering ? 'pointer-events-none opacity-0' : ''
        }`}
      >
        {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
      </button>

      {/* Admin Sign-in Card */}
      <div
        className={`relative z-10 w-full max-w-[396px] ${
          entering ? 'st-card-zoom-out' : 'st-card-in'
        }`}
      >
        <main
          aria-label="Sign in to Sagar Tracker Admin Console"
          className="liquid-glass liquid-glass-elevated w-full rounded-2xl p-6 sm:p-7"
        >
          {/* Header Lockup */}
          <div
            className="flex items-center justify-between gap-3 pb-5"
            style={{ borderBottom: '1px solid var(--hairline)' }}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="glass-subcard flex h-11 w-11 shrink-0 items-center justify-center rounded-xl p-1.5">
                <img
                  src="/sistec-logo.png"
                  alt="SISTec Logo"
                  className="st-sistec-logo h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="font-display truncate text-[15px] font-semibold tracking-tight">
                  Sagar Tracker
                </div>
                <div className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                  SISTec Transport Control Desk
                </div>
              </div>
            </div>

            <span
              className="font-mono-num shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
              style={{
                background: 'var(--input-bg)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--glass-border)',
              }}
            >
              Admin
            </span>
          </div>

          <div className="mt-5">
            <h1 className="font-display text-xl font-semibold tracking-tight sm:text-[22px]">
              Fleet &amp; Route Operations
            </h1>
            <p className="mt-1 text-[13px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
              Sign in to manage bus routes, Excel schedules, live GPS, and advisories.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-3.5">
            <div>
              <label
                htmlFor="admin-identifier"
                className="mb-1.5 block text-xs font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                Admin ID or SISTec staff email
              </label>
              <div className={`relative ${idError ? 'st-error-settle' : ''}`}>
                <UserCog
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors duration-150"
                  style={{
                    color: focusedField === 'id' ? 'var(--accent-live)' : 'var(--text-muted)',
                  }}
                />
                <input
                  id="admin-identifier"
                  type="text"
                  autoComplete="username"
                  placeholder="admin@sistec.ac.in"
                  value={identifier}
                  onFocus={() => setFocusedField('id')}
                  onBlur={() => setFocusedField((f) => (f === 'id' ? null : f))}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (idError) setIdError(null);
                  }}
                  className={`glass-input h-11 w-full rounded-xl pl-10 pr-4 text-base sm:text-sm ${
                    idError ? 'is-error' : ''
                  }`}
                />
              </div>
              {idError && (
                <p className="mt-1.5 text-xs font-medium" style={{ color: 'var(--accent-danger)' }}>
                  {idError}
                </p>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="admin-password"
                  className="text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowRecovery((prev) => !prev)}
                  className="text-xs font-medium underline-offset-4 transition-opacity hover:opacity-80 hover:underline"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Reset access?
                </button>
              </div>
              <div className={`relative ${pwError ? 'st-error-settle' : ''}`}>
                <Lock
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors duration-150"
                  style={{
                    color: focusedField === 'pw' ? 'var(--accent-live)' : 'var(--text-muted)',
                  }}
                />
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter admin password"
                  value={password}
                  onFocus={() => setFocusedField('pw')}
                  onBlur={() => setFocusedField((f) => (f === 'pw' ? null : f))}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (pwError) setPwError(null);
                  }}
                  className={`glass-input h-11 w-full rounded-xl pl-10 pr-11 text-base sm:text-sm ${
                    pwError ? 'is-error' : ''
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg transition-colors hover:bg-[var(--glass-bg-hover)]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              {pwError && (
                <p className="mt-1.5 text-xs font-medium" style={{ color: 'var(--accent-danger)' }}>
                  {pwError}
                </p>
              )}
            </div>

            <label className="group flex cursor-pointer select-none items-center gap-2 pt-0.5 text-xs">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className="flex h-4 w-4 items-center justify-center rounded-[5px] transition-colors duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--focus-ring)]"
                style={{
                  background: rememberMe ? 'var(--accent-live)' : 'var(--input-bg)',
                  border: `1px solid ${
                    rememberMe ? 'var(--accent-live)' : 'var(--glass-border-strong)'
                  }`,
                }}
              >
                {rememberMe && (
                  <Check size={11} strokeWidth={3} className="st-check-pop text-white" />
                )}
              </span>
              <span style={{ color: 'var(--text-secondary)' }}>Keep admin session</span>
            </label>

            {showRecovery && (
              <div
                className="st-pop-in flex items-start gap-2.5 rounded-xl p-3 text-xs leading-relaxed"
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
                  for supervisor credential resets.
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className={`uber-cta st-press relative flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-xl text-sm ${
                submitting ? 'st-progress' : ''
              }`}
            >
              <span>{submitting ? 'Verifying…' : 'Sign in to Admin Console'}</span>
              {!submitting && <ArrowRight size={16} />}
            </button>
          </form>

          <p className="mt-5 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
            SISTec Gandhi Nagar · Transport Control
          </p>
        </main>
      </div>
    </div>
  );
};
