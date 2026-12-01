import routesSeedRaw from './routes_seed.json';
import busSeedRaw from './bus_seed.json';
import type {
  AdminOverrides,
  AdminSession,
  BusRoute,
  BusTelemetry,
  HelpdeskContact,
  RouteGeometry,
  RouteWithTelemetry,
  TransitAdvisory,
  UserSession,
} from '../types/transit';

export const CAMPUS = {
  name: 'SISTec GN Campus',
  shortName: 'SISTec GN',
  subtitle: 'Sagar Group of Institutions · Gandhi Nagar, Opposite Airport, Bhopal',
  lat: 23.30408,
  lng: 77.33955,
  arrivalTime: '09:15 AM',
} as const;

export const BHOPAL_BOUNDS: [[number, number], [number, number]] = [
  [23.06, 76.70],
  [23.82, 77.85],
];

export const ADVISORIES: TransitAdvisory[] = [
  {
    id: 'adv-karond',
    title: 'Route 2 (Karond) Traffic Advisory',
    timeAgo: '10m ago',
    detail: 'Congestion near Karond Square due to flyover construction. Bus running 5 minutes behind schedule.',
    severity: 'warning',
    routeHint: 'route_02',
  },
  {
    id: 'adv-exam',
    title: 'Semester Exam Special Transit',
    timeAgo: '1h ago',
    detail: 'All morning buses arrive 15 minutes before exam schedule. Return buses depart at 1:45 PM and 5:15 PM.',
    severity: 'info',
  },
];

export const HELPDESK_CONTACTS: HelpdeskContact[] = [
  {
    role: '24x7 Fleet Control Desk',
    name: 'Transport Emergency Hotline',
    subtitle: 'Instant dispatch & live route assistance',
    phone: '7880131501',
  },
  {
    role: 'Transport Supervisor',
    name: 'Afzal Alam',
    subtitle: 'Driver Operations & Tracking',
    phone: '9893837199',
  },
  {
    role: 'Transport Manager',
    name: 'Taranjeet Singh',
    subtitle: 'Route Administration',
    phone: '7987760314',
  },
];

const API_CANDIDATES = ['/sagar-api'];

const AUTH_CANDIDATES = ['/sagar-auth/login'];

async function fetchJsonWithFallback<T>(path: string, timeoutMs = 4500): Promise<T | null> {
  for (const base of API_CANDIDATES) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${base}${path}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = (await res.json()) as T;
        window.clearTimeout(timer);
        return data;
      }
    } catch {
      // ignore network error and fall back gracefully
    } finally {
      window.clearTimeout(timer);
    }
  }
  return null;
}

export function getSeedRoutes(): BusRoute[] {
  const raw = routesSeedRaw as { routes?: BusRoute[] };
  return Array.isArray(raw.routes) ? raw.routes : [];
}

export function getSeedFleet(): Record<string, BusTelemetry> {
  const raw = busSeedRaw as { fleet?: Record<string, BusTelemetry> };
  return raw.fleet ?? {};
}

export async function fetchLiveRoutes(): Promise<{ routes: BusRoute[]; fromServer: boolean }> {
  const data = await fetchJsonWithFallback<{ routes?: BusRoute[] }>('/routes');
  if (data && Array.isArray(data.routes) && data.routes.length > 0) {
    return { routes: data.routes, fromServer: true };
  }
  return { routes: getSeedRoutes(), fromServer: false };
}

export async function fetchLiveFleet(): Promise<{ fleet: Record<string, BusTelemetry>; fromServer: boolean }> {
  const data = await fetchJsonWithFallback<{ fleet?: Record<string, BusTelemetry> }>('/bus');
  if (data && data.fleet && Object.keys(data.fleet).length > 0) {
    return { fleet: data.fleet, fromServer: true };
  }
  return { fleet: getSeedFleet(), fromServer: false };
}

export async function fetchRouteGeometry(routeId: string): Promise<RouteGeometry | null> {
  return fetchJsonWithFallback<RouteGeometry>(`/route-geometry/${encodeURIComponent(routeId)}`, 4000);
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeRouteDistanceKm(route: BusRoute, geometry?: RouteGeometry | null): number {
  if (geometry?.distance_km && geometry.distance_km > 0) {
    return geometry.distance_km;
  }
  const pts: [number, number][] =
    geometry?.polyline && geometry.polyline.length > 1
      ? geometry.polyline
      : route.stops.map((s) => [s.lat, s.lng]);
  if (pts.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += haversineKm(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
  }
  // Road factor when estimating from straight stop-to-stop chords
  return geometry?.polyline?.length ? total : total * 1.24;
}

export function subscribeLiveBusStream(
  onFleetUpdate: (fleet: Record<string, BusTelemetry>) => void,
  onStatusChange?: (connected: boolean) => void
): () => void {
  const streamUrl = '/sagar-api/bus/stream';

  let es: EventSource | null = null;
  let errorCount = 0;
  try {
    es = new EventSource(streamUrl);
    es.onopen = () => {
      errorCount = 0;
      onStatusChange?.(true);
    };
    es.onmessage = (event) => {
      if (!event.data) return;
      try {
        const parsed = JSON.parse(event.data) as { fleet?: Record<string, BusTelemetry> };
        if (parsed.fleet) {
          onFleetUpdate(parsed.fleet);
          onStatusChange?.(true);
        }
      } catch {
        // ignore malformed chunk
      }
    };
    es.onerror = () => {
      errorCount += 1;
      onStatusChange?.(false);
      // Stop noisy reconnect loops when upstream SSE is unreachable/blocked
      if (errorCount >= 2 && es) {
        es.close();
        es = null;
      }
    };
  } catch {
    onStatusChange?.(false);
  }

  return () => {
    if (es) {
      try {
        es.close();
      } catch {
        // ignore
      }
    }
  };
}

export function mergeRoutesWithTelemetry(
  routes: BusRoute[],
  fleet: Record<string, BusTelemetry>
): RouteWithTelemetry[] {
  const extractNum = (route: BusRoute) => {
    const m = route.route_no.match(/(\d+)/);
    return m ? parseInt(m[1], 10) : 999;
  };

  return [...routes]
    .sort((a, b) => extractNum(a) - extractNum(b))
    .map((route) => {
      const isOffDuty = route.on_duty === false;
      const rawTelemetry = fleet[route.id] ?? null;
      const m = route.route_no.match(/(\d+)/);
      const shortNo = m ? m[1].padStart(2, '0') : route.id.replace('route_', '');
      const freshness = (rawTelemetry?.freshness ?? '').toLowerCase();
      const status = (rawTelemetry?.status ?? '').toLowerCase();
      const isMoving = !isOffDuty && (status === 'moving' || (rawTelemetry?.speed_kmh ?? 0) > 2);
      const isLive =
        !isOffDuty &&
        (freshness === 'fresh' || status === 'moving' || status === 'idle' || status === 'stopped');
      const telemetry =
        isOffDuty && rawTelemetry
          ? {
              ...rawTelemetry,
              status: 'Off Duty',
              speed_kmh: 0,
              speed: 0,
            }
          : rawTelemetry;
      return {
        ...route,
        telemetry,
        shortNo,
        isLive,
        isMoving,
        isOffDuty,
      };
    });
}

export function formatDisplayName(identifier: string): string {
  const clean = identifier.trim();
  if (clean.includes('@')) {
    return clean
      .split('@')[0]
      .replace(/[._-]+/g, ' ')
      .split(' ')
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }
  return clean.toUpperCase();
}

export async function authenticateUser(
  identifier: string,
  password: string,
  remember: boolean
): Promise<{ ok: true; session: UserSession } | { ok: false; error: string }> {
  const user = identifier.trim();
  const pw = password;

  if (user.length < 3) {
    return { ok: false, error: 'Enter your SISTec email or enrollment number.' };
  }
  if (pw.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' };
  }

  for (const endpoint of AUTH_CANDIDATES) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ user, password: pw, remember }),
      });
      window.clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          userName?: string;
          token?: string;
        };
        return {
          ok: true,
          session: {
            identifier: user,
            displayName: data.userName || formatDisplayName(user),
            isGuest: false,
            token: data.token || `st_live_${Date.now()}`,
            signedInAt: new Date().toISOString(),
          },
        };
      }
      if (res.status === 401 || res.status === 403) {
        // Real auth rejection if live auth endpoint actively rejects
        const errData = (await res.json().catch(() => ({}))) as { message?: string };
        if (errData.message) {
          return { ok: false, error: errData.message };
        }
      }
    } catch {
      window.clearTimeout(timer);
    }
  }

  // Fallback demo/campus session when backend auth endpoint isn't exposed publicly
  return {
    ok: true,
    session: {
      identifier: user,
      displayName: formatDisplayName(user),
      isGuest: false,
      token: `st_session_${Date.now()}`,
      signedInAt: new Date().toISOString(),
    },
  };
}

export const ADMIN_OVERRIDES_KEY = 'sagar_tracker_admin_overrides_v1';

export function loadAdminOverrides(): AdminOverrides {
  try {
    const raw = localStorage.getItem(ADMIN_OVERRIDES_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as AdminOverrides;
  } catch {
    return {};
  }
}

export function saveAdminOverrides(next: AdminOverrides): AdminOverrides {
  const payload: AdminOverrides = {
    ...next,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(ADMIN_OVERRIDES_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
  return payload;
}

export function clearAdminOverrides(): void {
  try {
    localStorage.removeItem(ADMIN_OVERRIDES_KEY);
  } catch {
    // ignore
  }
}

const DEFAULT_ADMIN_IDS = ['admin@sistec.ac.in', 'transport@sistec.ac.in', 'admin'];

function getAllowedAdminIds(): string[] {
  const configured = (import.meta.env.VITE_ADMIN_EMAIL as string | undefined)?.trim();
  if (!configured) return DEFAULT_ADMIN_IDS;
  const list = configured
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.length > 0 ? list : DEFAULT_ADMIN_IDS;
}

function getExpectedAdminPassword(): string {
  const configured = (import.meta.env.VITE_ADMIN_PASSWORD as string | undefined)?.trim();
  return configured || 'Sagar@2026';
}

export async function authenticateAdmin(
  identifier: string,
  password: string,
  remember: boolean
): Promise<{ ok: true; session: AdminSession } | { ok: false; error: string }> {
  const user = identifier.trim();
  const pw = password;

  if (user.length < 3) {
    return { ok: false, error: 'Enter your Admin ID or SISTec staff email.' };
  }
  if (pw.length < 6) {
    return { ok: false, error: 'Admin password must be at least 6 characters.' };
  }

  for (const endpoint of AUTH_CANDIDATES) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ user, password: pw, remember, role: 'admin' }),
      });
      window.clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          userName?: string;
          token?: string;
          role?: string;
          isAdmin?: boolean;
        };
        if (data.isAdmin === true || data.role?.toLowerCase() === 'admin') {
          return {
            ok: true,
            session: {
              identifier: user,
              displayName: data.userName || formatDisplayName(user),
              role: 'Fleet Admin',
              token: data.token || `st_admin_live_${Date.now()}`,
              signedInAt: new Date().toISOString(),
            },
          };
        }
      }
      if (res.status === 401 || res.status === 403) {
        const errData = (await res.json().catch(() => ({}))) as { message?: string };
        if (errData.message) {
          return { ok: false, error: errData.message };
        }
      }
    } catch {
      window.clearTimeout(timer);
    }
  }

  const normalizedId = user.toLowerCase();
  const allowedIds = getAllowedAdminIds();
  const expectedPw = getExpectedAdminPassword();

  if (allowedIds.includes(normalizedId) && pw === expectedPw) {
    return {
      ok: true,
      session: {
        identifier: user,
        displayName:
          normalizedId === 'transport@sistec.ac.in'
            ? 'Transport Control'
            : normalizedId === 'admin' || normalizedId === 'admin@sistec.ac.in'
            ? 'Fleet Admin'
            : formatDisplayName(user),
        role: normalizedId === 'transport@sistec.ac.in' ? 'Transport Control' : 'Fleet Admin',
        token: `st_admin_${Date.now()}`,
        signedInAt: new Date().toISOString(),
      },
    };
  }

  return {
    ok: false,
    error: 'Invalid Admin ID or password.',
  };
}

