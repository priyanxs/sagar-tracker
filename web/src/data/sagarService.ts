import routesSeedRaw from './routes_seed.json';
import busSeedRaw from './bus_seed.json';
import type {
  AdminOverrides,
  AdminSession,
  BusRoute,
  BusTelemetry,
  HelpdeskContact,
  MpCityHub,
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

export const MP_BOUNDS: [[number, number], [number, number]] = [
  [21.08, 74.02],
  [26.87, 82.81],
];

export const BHOPAL_BOUNDS: [[number, number], [number, number]] = [
  [23.06, 76.70],
  [23.82, 77.85],
];

export const MP_HUBS: MpCityHub[] = [
  { name: 'Bhopal', lat: 23.2599, lng: 77.4126, tag: 'SISTec Fleet Hub · 43 Routes' },
  { name: 'Indore', lat: 22.7196, lng: 75.8577, tag: 'Malwa Corridor' },
  { name: 'Gwalior', lat: 26.2183, lng: 78.1828, tag: 'Northern MP' },
  { name: 'Jabalpur', lat: 23.1815, lng: 79.9864, tag: 'Mahakoshal' },
  { name: 'Ujjain', lat: 23.1765, lng: 75.7885, tag: 'Malwa West' },
  { name: 'Sagar', lat: 23.8388, lng: 78.7378, tag: 'Bundelkhand' },
  { name: 'Vidisha', lat: 23.5251, lng: 77.8081, tag: 'Active Route 32' },
  { name: 'Sehore', lat: 23.2032, lng: 77.0844, tag: 'Active Route 33' },
  { name: 'Narsinghgarh', lat: 23.7085, lng: 77.0906, tag: 'Active Route 34' },
  { name: 'Shujalpur', lat: 23.3976, lng: 76.7163, tag: 'Active Route 41' },
  { name: 'Rewa', lat: 24.5362, lng: 81.3037, tag: 'Vindhya' },
  { name: 'Satna', lat: 24.6005, lng: 80.8322, tag: 'Vindhya West' },
  { name: 'Ratlam', lat: 23.3315, lng: 75.0367, tag: 'Western MP' },
  { name: 'Narmadapuram', lat: 22.7470, lng: 77.7270, tag: 'Central MP' },
  { name: 'Chhindwara', lat: 22.0574, lng: 78.9382, tag: 'Satpura' },
  { name: 'Katni', lat: 23.8343, lng: 80.3894, tag: 'Junction' },
  { name: 'Khandwa', lat: 21.8257, lng: 76.3526, tag: 'Nimar' },
  { name: 'Singrauli', lat: 24.1992, lng: 82.6645, tag: 'Eastern MP' },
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

// Fallback simplified Madhya Pradesh polygon in case mp_boundary.json isn't present
export const MP_FALLBACK_POLYGON: [number, number][] = [
  [26.82, 77.95], [26.62, 78.78], [25.88, 79.05], [25.35, 78.42],
  [25.12, 79.12], [25.25, 80.28], [24.92, 81.25], [24.65, 82.65],
  [24.15, 82.78], [23.85, 81.95], [22.88, 81.75], [22.25, 81.08],
  [21.75, 80.72], [21.48, 80.15], [21.58, 79.15], [21.28, 78.25],
  [21.35, 76.78], [21.12, 76.12], [21.42, 74.65], [22.05, 74.05],
  [22.85, 74.38], [23.42, 74.68], [24.18, 75.05], [24.55, 75.75],
  [24.08, 76.45], [24.62, 77.15], [25.45, 76.82], [26.05, 77.45],
  [26.82, 77.95],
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
      const telemetry = fleet[route.id] ?? null;
      const m = route.route_no.match(/(\d+)/);
      const shortNo = m ? m[1].padStart(2, '0') : route.id.replace('route_', '');
      const freshness = (telemetry?.freshness ?? '').toLowerCase();
      const status = (telemetry?.status ?? '').toLowerCase();
      const isMoving = status === 'moving' || (telemetry?.speed_kmh ?? 0) > 2;
      const isLive = freshness === 'fresh' || status === 'moving' || status === 'idle' || status === 'stopped';
      return {
        ...route,
        telemetry,
        shortNo,
        isLive,
        isMoving,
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

