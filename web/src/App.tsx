import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminLoginView } from './components/AdminLoginView';
import {
  ADVISORIES,
  HELPDESK_CONTACTS,
  clearAdminOverrides,
  fetchLiveFleet,
  fetchLiveRoutes,
  getSeedFleet,
  getSeedRoutes,
  loadAdminOverrides,
  mergeRoutesWithTelemetry,
  saveAdminOverrides,
  subscribeLiveBusStream,
} from './data/sagarService';
import type {
  AdminOverrides,
  AdminSession,
  BusRoute,
  BusTelemetry,
  HelpdeskContact,
  MapLayerMode,
  RouteWithTelemetry,
  ThemeMode,
  TransitAdvisory,
} from './types/transit';

const ADMIN_SESSION_KEY = 'sagar_tracker_admin_session_v1';
const THEME_KEY = 'sagar_tracker_theme_v1';

interface ToastState {
  id: number;
  message: string;
  tone: 'live' | 'info';
}

function loadInitialAdminSession(): AdminSession | null {
  try {
    const raw = localStorage.getItem(ADMIN_SESSION_KEY);
    return raw ? (JSON.parse(raw) as AdminSession) : null;
  } catch {
    return null;
  }
}

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export const App: React.FC = () => {
  const initialRoutes = useMemo(getSeedRoutes, []);
  const [adminSession, setAdminSession] = useState<AdminSession | null>(loadInitialAdminSession);
  const [adminOverrides, setAdminOverrides] = useState<AdminOverrides>(loadAdminOverrides);
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [mapLayer, setMapLayer] = useState<MapLayerMode>(() =>
    loadInitialTheme() === 'dark' ? 'DARK' : 'LIGHT'
  );

  const [serverRawRoutes, setServerRawRoutes] = useState<BusRoute[]>(initialRoutes);
  const [fleet, setFleet] = useState<Record<string, BusTelemetry>>(getSeedFleet);
  const [isStreamLive, setIsStreamLive] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSyncLabel, setLastSyncLabel] = useState('Now');
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: 'live' | 'info' = 'info') => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Sync theme to document root & localStorage
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.add('light');
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      setMapLayer((currLayer) => {
        if (currLayer === 'SATELLITE') return currLayer;
        return next === 'dark' ? 'DARK' : 'LIGHT';
      });
      return next;
    });
  }, []);

  const refreshTelemetry = useCallback(
    async (manual = false) => {
      setIsRefreshing(true);
      const [routesRes, fleetRes] = await Promise.all([
        fetchLiveRoutes(),
        fetchLiveFleet(),
      ]);
      setServerRawRoutes(routesRes.routes);
      setFleet(fleetRes.fleet);
      if (fleetRes.fromServer) {
        setIsStreamLive(true);
      }
      setLastSyncLabel(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
      setIsRefreshing(false);
      if (manual) {
        showToast(
          fleetRes.fromServer
            ? 'Live GPS telemetry refreshed'
            : 'Synced local campus fleet snapshot',
          fleetRes.fromServer ? 'live' : 'info'
        );
      }
    },
    [showToast]
  );

  const hasActiveConsole = Boolean(adminSession);

  // Load live data and subscribe to SSE stream when signed into Admin Console
  useEffect(() => {
    if (!hasActiveConsole) return;

    void refreshTelemetry(false);

    const unsubscribe = subscribeLiveBusStream(
      (incomingFleet) => {
        setFleet((prev) => ({ ...prev, ...incomingFleet }));
        setLastSyncLabel(
          new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        );
      },
      (connected) => setIsStreamLive(connected)
    );

    const pollTimer = window.setInterval(() => {
      void fetchLiveFleet().then((res) => {
        if (res.fromServer) {
          setFleet(res.fleet);
          setLastSyncLabel(
            new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          );
        }
      });
    }, 12000);

    return () => {
      unsubscribe();
      window.clearInterval(pollTimer);
    };
  }, [hasActiveConsole, refreshTelemetry]);

  const rawRoutes = useMemo(
    () => adminOverrides.routes ?? serverRawRoutes,
    [adminOverrides.routes, serverRawRoutes]
  );

  const effectiveAdvisories = useMemo(
    () => adminOverrides.advisories ?? ADVISORIES,
    [adminOverrides.advisories]
  );

  const effectiveHelpdeskContacts = useMemo(
    () => adminOverrides.helpdesk ?? HELPDESK_CONTACTS,
    [adminOverrides.helpdesk]
  );

  const hasOverrides = Boolean(
    adminOverrides.routes || adminOverrides.advisories || adminOverrides.helpdesk
  );

  const routes: RouteWithTelemetry[] = useMemo(
    () => mergeRoutesWithTelemetry(rawRoutes, fleet),
    [rawRoutes, fleet]
  );

  const handleAdminAuthenticated = (nextSession: AdminSession) => {
    setAdminSession(nextSession);
    try {
      localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(nextSession));
    } catch {
      // ignore
    }
    showToast(`Signed in as ${nextSession.displayName}`, 'live');
  };

  const handleAdminSignOut = () => {
    setAdminSession(null);
    try {
      localStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
  };

  const handleSaveAdminRoute = useCallback(
    (saved: BusRoute, isNew: boolean) => {
      const base = adminOverrides.routes ?? serverRawRoutes;
      const nextRoutes = isNew
        ? [...base, saved]
        : base.map((r) => (r.id === saved.id ? saved : r));
      setAdminOverrides(saveAdminOverrides({ ...adminOverrides, routes: nextRoutes }));
      showToast(
        isNew ? `Created ${saved.route_no}` : `Saved changes to ${saved.route_no}`,
        'live'
      );
    },
    [adminOverrides, serverRawRoutes, showToast]
  );

  const handleDeleteAdminRoutes = useCallback(
    (routeIds: string[]) => {
      if (routeIds.length === 0) return;
      const base = adminOverrides.routes ?? serverRawRoutes;
      const toDelete = new Set(routeIds);
      const nextRoutes = base.filter((r) => !toDelete.has(r.id));
      const removedCount = base.length - nextRoutes.length;
      setAdminOverrides(saveAdminOverrides({ ...adminOverrides, routes: nextRoutes }));
      if (removedCount === 1) {
        const target = base.find((r) => r.id === routeIds[0]);
        showToast(`Deleted ${target?.route_no ?? routeIds[0]}`, 'info');
      } else {
        showToast(`Deleted ${removedCount} selected routes`, 'info');
      }
    },
    [adminOverrides, serverRawRoutes, showToast]
  );

  const handleImportAdminRoutes = useCallback(
    (imported: BusRoute[], mode: 'MERGE' | 'REPLACE') => {
      const base = adminOverrides.routes ?? serverRawRoutes;
      if (mode === 'REPLACE') {
        setAdminOverrides(saveAdminOverrides({ ...adminOverrides, routes: imported }));
        showToast(`Replaced fleet with ${imported.length} Excel routes`, 'live');
        return;
      }

      const byId = new Map<string, BusRoute>();
      const order: string[] = [];
      for (const r of base) {
        const key = r.id.toLowerCase();
        byId.set(key, r);
        order.push(key);
      }

      let created = 0;
      let updated = 0;
      for (const r of imported) {
        const key = r.id.toLowerCase();
        if (byId.has(key)) {
          updated += 1;
        } else {
          created += 1;
          order.push(key);
        }
        byId.set(key, r);
      }

      const merged = order.map((k) => byId.get(k)!);
      setAdminOverrides(saveAdminOverrides({ ...adminOverrides, routes: merged }));
      showToast(
        `Excel import complete: ${created} added, ${updated} updated`,
        'live'
      );
    },
    [adminOverrides, serverRawRoutes, showToast]
  );

  const handleSaveAdvisories = useCallback(
    (next: TransitAdvisory[]) => {
      setAdminOverrides(saveAdminOverrides({ ...adminOverrides, advisories: next }));
    },
    [adminOverrides]
  );

  const handleSaveHelpdesk = useCallback(
    (next: HelpdeskContact[]) => {
      setAdminOverrides(saveAdminOverrides({ ...adminOverrides, helpdesk: next }));
    },
    [adminOverrides]
  );

  const handleResetOverrides = useCallback(() => {
    clearAdminOverrides();
    setAdminOverrides({});
    showToast('Restored default fleet, contacts & advisories', 'info');
  }, [showToast]);

  const toastOverlay = toast ? (
    <div
      key={toast.id}
      role="status"
      aria-live="polite"
      className="liquid-glass st-toast-in pointer-events-none fixed left-1/2 top-[60px] z-50 flex max-w-[calc(100vw-24px)] items-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium shadow-lg md:bottom-6 md:top-auto"
    >
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={{
          background:
            toast.tone === 'live' ? 'var(--accent-live)' : 'var(--accent-campus)',
        }}
      />
      <span className="truncate">{toast.message}</span>
    </div>
  ) : null;

  if (!adminSession) {
    return (
      <>
        <AdminLoginView
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onAuthenticated={handleAdminAuthenticated}
        />
        {toastOverlay}
      </>
    );
  }

  return (
    <>
      <AdminDashboard
        session={adminSession}
        routes={routes}
        rawRoutes={rawRoutes}
        advisories={effectiveAdvisories}
        helpdeskContacts={effectiveHelpdeskContacts}
        hasOverrides={hasOverrides}
        theme={theme}
        mapLayer={mapLayer}
        isStreamLive={isStreamLive}
        isRefreshing={isRefreshing}
        lastSyncLabel={lastSyncLabel}
        onToggleTheme={handleToggleTheme}
        onChangeMapLayer={setMapLayer}
        onRefreshTelemetry={() => void refreshTelemetry(true)}
        onSaveRoute={handleSaveAdminRoute}
        onDeleteRoutes={handleDeleteAdminRoutes}
        onImportRoutes={handleImportAdminRoutes}
        onSaveAdvisories={handleSaveAdvisories}
        onSaveHelpdesk={handleSaveHelpdesk}
        onResetOverrides={handleResetOverrides}
        onSignOut={handleAdminSignOut}
        onShowToast={showToast}
      />
      {toastOverlay}
    </>
  );
};

export default App;
