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
  User,
} from 'lucide-react';
import {
  authenticateUser,
  BHOPAL_BOUNDS,
  CAMPUS,
  getSeedFleet,
} from '../data/sagarService';
import type { ThemeMode, UserSession } from '../types/transit';

interface LoginViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onAuthenticated: (session: UserSession) => void;
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const LoginView: React.FC<LoginViewProps> = ({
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

  // Bhopal map backdrop behind the frosted sign-in sheet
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
        iconSize: [20, 20],
        iconAnchor: [10, 10],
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
          iconSize: [14, 14],
          iconAnchor: [7, 7],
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
    (nextSession: UserSession) => {
      if (entering) return;
      if (prefersReducedMotion()) {
        onAuthenticated(nextSession);
        return;
      }
      setEntering(true);
      leafletMapRef.current?.flyTo([23.285, 77.38], 11.4, {
        duration: 0.65,
        easeLinearity: 0.25,
      });
      enterTimerRef.current = window.setTimeout(() => {
        onAuthenticated(nextSession);
      }, 380);
    },
    [entering, onAuthenticated]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (entering) return;
    const cleanId = identifier.trim();

    let valid = true;
    if (cleanId.length < 3) {
      setIdError('Enter your enrollment number or SISTec email.');
      valid = false;
    } else {
      setIdError(null);
    }

    if (password.length < 6) {
      setPwError('Password must be at least 6 characters.');
      valid = false;
    } else {
      setPwError(null);
    }

    if (!valid) return;

    setSubmitting(true);
    const result = await authenticateUser(cleanId, password, rememberMe);
    setSubmitting(false);

    if (!result.ok) {
      setPwError(result.error);
      return;
    }

    triggerEnter(result.session);
  };

  return (
    <div className="glass-scroll relative flex h-full w-full items-start justify-center overflow-x-hidden overflow-y-auto px-3.5 pt-14 pb-6 sm:items-center sm:p-6">
      {/* Static frosted Bhopal map canvas */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className={`st-login-map absolute inset-0 ${
            theme === 'dark' ? 'map-mode-dark' : 'map-mode-light'
          } ${entering ? 'is-clearing' : ''}`}
          style={{
            transform: entering ? 'scale(1.12)' : 'scale(1.04)',
            transition: entering
              ? 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1), filter 520ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms ease'
              : undefined,
          }}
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
        className={`liquid-glass st-press fixed right-3.5 top-3.5 z-20 flex h-10 w-10 shrink-0 items-center justify-center rounded-full p-0 transition-all duration-200 sm:right-6 sm:top-6 ${
          entering ? 'pointer-events-none scale-90 opacity-0' : ''
        }`}
        style={{ color: 'var(--text-primary)' }}
      >
        {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
      </button>

      {/* Anchored frosted-glass sign-in card */}
      <div
        className={`relative z-10 my-auto w-full max-w-[408px] ${
          entering ? 'st-card-zoom-out' : 'st-card-in'
        }`}
      >
        <main
          aria-label="Sign in to Sagar Tracker"
          className="liquid-glass relative w-full overflow-hidden rounded-[24px] px-5 py-5 sm:rounded-[26px] sm:px-7 sm:py-6"
        >
          {/* Brand bar */}
          <div className="flex items-center gap-3">
            <span className="glass-subcard flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] p-1">
              <img
                src="/sistec-logo.png"
                alt="SISTec Logo"
                className="st-sistec-logo h-8 w-8 object-contain"
              />
            </span>
            <div className="min-w-0">
              <div className="font-display text-[15.5px] font-bold tracking-tight">
                Sagar Tracker
              </div>
              <div className="truncate text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                SISTec Gandhi Nagar · Bhopal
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
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: 'var(--accent-live)' }}
              />
              43 routes
            </span>
          </div>

          <h1 className="font-display mt-5 text-[22px] font-bold leading-[1.16] tracking-[-0.025em] sm:text-[24px]">
            Campus Bus Tracking
          </h1>
          <p className="mt-1 text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Sign in with your SISTec account to view live bus locations and schedules.
          </p>

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-3.5">
            <div>
              <label
                htmlFor="login-identifier"
                className="mb-1.5 block text-[11.5px] font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                Enrollment number or SISTec email
              </label>
              <div className={`relative ${idError ? 'st-shake' : ''}`}>
                <User
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors duration-150"
                  style={{
                    color: focusedField === 'id' ? 'var(--accent-campus)' : 'var(--text-muted)',
                  }}
                />
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  placeholder="0187CS231001"
                  value={identifier}
                  onFocus={() => setFocusedField('id')}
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
                <p className="mt-1.5 text-[11.5px] font-medium" style={{ color: 'var(--accent-danger)' }}>
                  {idError}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-[11.5px] font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                Password
              </label>
              <div className={`relative ${pwError ? 'st-shake' : ''}`}>
                <Lock
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors duration-150"
                  style={{
                    color: focusedField === 'pw' ? 'var(--accent-campus)' : 'var(--text-muted)',
                  }}
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onFocus={() => setFocusedField('pw')}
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
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg transition-colors hover:bg-[var(--glass-bg-hover)]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
              {pwError && (
                <p className="mt-1.5 text-[11.5px] font-medium" style={{ color: 'var(--accent-danger)' }}>
                  {pwError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between pt-0.5 text-[12px]">
              <label className="group flex cursor-pointer select-none items-center gap-2">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="flex h-4 w-4 items-center justify-center rounded-[5px] transition-all duration-150 peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--focus-ring)]"
                  style={{
                    background: rememberMe ? 'var(--accent-campus)' : 'var(--input-bg)',
                    border: `1px solid ${
                      rememberMe ? 'var(--accent-campus)' : 'var(--glass-border-strong)'
                    }`,
                  }}
                >
                  {rememberMe && <Check size={11} strokeWidth={3} className="text-white" />}
                </span>
                <span style={{ color: 'var(--text-secondary)' }}>Stay signed in</span>
              </label>

              <button
                type="button"
                onClick={() => setShowRecovery((prev) => !prev)}
                className="font-medium underline-offset-4 transition-opacity hover:opacity-80 hover:underline"
                style={{ color: 'var(--text-primary)' }}
              >
                Forgot password?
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
                    style={{ color: 'var(--accent-campus)' }}
                  />
                  <div>
                    Ask the Transport Desk at{' '}
                    <a
                      href="tel:7880131501"
                      className="font-mono-num font-semibold underline underline-offset-2"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      +91 78801 31501
                    </a>{' '}
                    to reset your account password.
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className={`uber-cta st-press relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl py-3 text-sm ${
                submitting ? 'st-progress' : ''
              }`}
            >
              <span>{submitting ? 'Signing in' : 'Sign in'}</span>
              {!submitting && <ArrowRight size={16} />}
            </button>
          </form>

          <div
            className="mt-4 flex flex-col items-center gap-1 text-center text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>Sagar Institute of Science &amp; Technology · Transport Cell</span>
          </div>
        </main>
      </div>
    </div>
  );
};
