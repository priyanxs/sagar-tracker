import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bus,
  Globe,
  GripHorizontal,
  LocateFixed,
  Minus,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useDraggable } from './hooks/useDraggable';
import { LoginView } from './components/LoginView';
import { MpBusMap } from './components/MpBusMap';
import { TopBar } from './components/TopBar';
import { TransitSheet, type MobileSheetMode } from './components/TransitSheet';
import type { PlannerSubMode } from './components/TripPlannerPanel';
import {
  CAMPUS,
  fetchLiveFleet,
  fetchLiveRoutes,
  fetchRouteGeometry,
  getSeedFleet,
  getSeedRoutes,
  mergeRoutesWithTelemetry,
  subscribeLiveBusStream,
} from './data/sagarService';
import type {
  BusRoute,
  BusStop,
  BusTelemetry,
  MapLayerMode,
  MapRegionMode,
  MpCityHub,
  PlaceCandidate,
  PlannedTrip,
  RouteGeometry,
  RouteWithTelemetry,
  ThemeMode,
  UserSession,
} from './types/transit';

const SESSION_KEY = 'sagar_tracker_session_v1';
const THEME_KEY = 'sagar_tracker_theme_v1';
const FAVS_KEY = 'sagar_tracker_favs_v1';

interface ToastState {
  id: number;
  message: string;
  tone: 'live' | 'info';
}

function loadInitialSession(): UserSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as UserSession) : null;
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

function loadInitialFavs(): string[] {
  try {
    const raw = localStorage.getItem(FAVS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function resolveInitialRouteId(routes: BusRoute[]): string | null {
  try {
    const q = new URLSearchParams(window.location.search).get('route')?.trim();
    if (!q) return null;
    const found = routes.find(
      (r) =>
        r.id === q ||
        r.route_no.toLowerCase() === q.toLowerCase() ||
        r.route_no.replace(/\D+/g, '').padStart(2, '0') === q.padStart(2, '0')
    );
    return found?.id ?? null;
  } catch {
    return null;
  }
}

export const App: React.FC = () => {
  const initialRoutes = useMemo(getSeedRoutes, []);
  const [session, setSession] = useState<UserSession | null>(loadInitialSession);
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [mapLayer, setMapLayer] = useState<MapLayerMode>(() =>
    loadInitialTheme() === 'dark' ? 'DARK' : 'LIGHT'
  );
  const [activeRegion, setActiveRegion] = useState<MapRegionMode>('BHOPAL');
  const [regionSignal, setRegionSignal] = useState({ mode: 'BHOPAL' as MapRegionMode, seq: 0 });
  const [zoomSignal, setZoomSignal] = useState({ delta: 0, seq: 0 });
  const [focusCoordSignal, setFocusCoordSignal] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    seq: number;
  } | null>(null);

  const [rawRoutes, setRawRoutes] = useState<BusRoute[]>(initialRoutes);
  const [fleet, setFleet] = useState<Record<string, BusTelemetry>>(getSeedFleet);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(() =>
    resolveInitialRouteId(initialRoutes)
  );
  const [selectedStop, setSelectedStop] = useState<BusStop | null>(null);
  const [routeGeometry, setRouteGeometry] = useState<RouteGeometry | null>(null);
  const [showAllBuses, setShowAllBuses] = useState(true);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(loadInitialFavs);
  const [isStreamLive, setIsStreamLive] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastSyncLabel, setLastSyncLabel] = useState('Now');
  const [userPosition, setUserPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [pickedOrigin, setPickedOrigin] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(null);
  const [dispersalDestination, setDispersalDestination] = useState<PlaceCandidate | null>(null);
  const [activeTripPlan, setActiveTripPlan] = useState<PlannedTrip | null>(null);
  const [mapPickMode, setMapPickMode] = useState<'ORIGIN' | 'DEST' | null>(null);
  const [plannerSignal, setPlannerSignal] = useState<{
    subMode: PlannerSubMode;
    seq: number;
  } | null>(null);
  const [justSignedIn, setJustSignedIn] = useState(false);
  const [mobileSheetMode, setMobileSheetMode] = useState<MobileSheetMode>('half');
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches
  );
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Desktop map controls can be parked anywhere; kept anchored on mobile to avoid accidental drags
  const mapControls = useDraggable('map-controls', isDesktop);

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

  // Sync ?route= parameter cleanly in URL when signed in
  useEffect(() => {
    if (!session) return;
    try {
      const url = new URL(window.location.href);
      if (selectedRouteId) {
        url.searchParams.set('route', selectedRouteId);
      } else {
        url.searchParams.delete('route');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
  }, [selectedRouteId, session]);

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
      setRawRoutes(routesRes.routes);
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

  // Load live data and subscribe to SSE stream when signed in
  useEffect(() => {
    if (!session) return;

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
  }, [session, refreshTelemetry]);

  const routes: RouteWithTelemetry[] = useMemo(
    () => mergeRoutesWithTelemetry(rawRoutes, fleet),
    [rawRoutes, fleet]
  );

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) ?? null,
    [routes, selectedRouteId]
  );

  // Fetch road-snapped route geometry whenever a route is selected
  useEffect(() => {
    if (!selectedRouteId) {
      setRouteGeometry(null);
      return;
    }
    let cancelled = false;
    setRouteGeometry(null);
    void fetchRouteGeometry(selectedRouteId).then((geom) => {
      if (!cancelled && geom) {
        setRouteGeometry(geom);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedRouteId]);

  const handleAuthenticated = (nextSession: UserSession) => {
    setJustSignedIn(true);
    setSession(nextSession);
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
    } catch {
      // ignore
    }
  };

  const handleSignOut = () => {
    setJustSignedIn(false);
    setSession(null);
    setSelectedRouteId(null);
    setSelectedStop(null);
    setActiveTripPlan(null);
    setMapPickMode(null);
    try {
      localStorage.removeItem(SESSION_KEY);
      const url = new URL(window.location.href);
      url.searchParams.delete('route');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
  };

  const handleSelectRoute = useCallback((routeId: string | null) => {
    setSelectedRouteId(routeId);
    setSelectedStop(null);
    if (!routeId) {
      setActiveTripPlan(null);
    }
  }, []);

  const handleSelectStop = useCallback((stop: BusStop) => {
    setSelectedStop(stop);
    setFocusCoordSignal((prev) => ({
      lat: stop.lat,
      lng: stop.lng,
      zoom: 15,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const handleSelectStopFromSearch = useCallback((routeId: string, stop: BusStop) => {
    setSelectedRouteId(routeId);
    setSelectedStop(stop);
    setActiveTripPlan(null);
    setFocusCoordSignal((prev) => ({
      lat: stop.lat,
      lng: stop.lng,
      zoom: 15,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const handleSelectRegion = useCallback((mode: MapRegionMode) => {
    setActiveRegion(mode);
    setRegionSignal((prev) => ({ mode, seq: prev.seq + 1 }));
    if (mode === 'MP') {
      setSelectedRouteId(null);
      setSelectedStop(null);
      setActiveTripPlan(null);
    }
  }, []);

  const handleSelectMpCity = useCallback((hub: MpCityHub) => {
    setSelectedRouteId(null);
    setSelectedStop(null);
    setActiveTripPlan(null);
    setFocusCoordSignal((prev) => ({
      lat: hub.lat,
      lng: hub.lng,
      zoom: hub.name === 'Bhopal' ? 12 : 10,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const handleFocusRouteBus = useCallback((route: RouteWithTelemetry) => {
    const lat = route.telemetry?.lat ?? route.stops[0]?.lat ?? CAMPUS.lat;
    const lng = route.telemetry?.lng ?? route.stops[0]?.lng ?? CAMPUS.lng;
    setFocusCoordSignal((prev) => ({
      lat,
      lng,
      zoom: 15,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const handleToggleFavorite = useCallback(
    (routeId: string) => {
      const target = rawRoutes.find((r) => r.id === routeId);
      const label = target
        ? `Route ${target.route_no.replace(/\D+/g, '').padStart(2, '0')}`
        : 'Route';
      setFavoriteIds((prev) => {
        const wasPinned = prev.includes(routeId);
        const next = wasPinned
          ? prev.filter((id) => id !== routeId)
          : [...prev, routeId];
        try {
          localStorage.setItem(FAVS_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        showToast(
          wasPinned ? `Unpinned ${label}` : `Pinned ${label} for quick access`,
          wasPinned ? 'info' : 'live'
        );
        return next;
      });
    },
    [rawRoutes, showToast]
  );

  const handleCopyText = useCallback(
    (label: string, text: string) => {
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(text).catch(() => {
          // ignore clipboard denial
        });
      }
      showToast(`${label} copied: ${text}`, 'live');
    },
    [showToast]
  );

  const handleShareRoute = useCallback(
    (route: RouteWithTelemetry) => {
      const shareUrl = new URL(window.location.href);
      shareUrl.searchParams.set('route', route.id);
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(shareUrl.toString()).catch(() => {
          // ignore clipboard denial
        });
      }
      showToast(`Route ${route.shortNo} link copied`, 'live');
    },
    [showToast]
  );

  const handleLocateMe = useCallback(() => {
    if (!navigator.geolocation) {
      handleSelectRegion('CAMPUS');
      showToast('Centered on SISTec GN Campus');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserPosition(nextPos);
        setPickedOrigin(null);
        setFocusCoordSignal((prev) => ({
          ...nextPos,
          zoom: 15,
          seq: (prev?.seq ?? 0) + 1,
        }));
        showToast('Centered on your GPS location', 'live');
      },
      () => {
        handleSelectRegion('CAMPUS');
        showToast('GPS blocked · pick an area or tap the map');
      },
      { enableHighAccuracy: true, timeout: 5000 }
    );
  }, [handleSelectRegion, showToast]);

  const handleSelectDispersalPlace = useCallback(
    (place: PlaceCandidate) => {
      setSelectedRouteId(null);
      setSelectedStop(null);
      setActiveTripPlan(null);
      setDispersalDestination(place);
      setPlannerSignal((prev) => ({ subMode: 'DISPERSAL', seq: (prev?.seq ?? 0) + 1 }));
      setFocusCoordSignal((prev) => ({
        lat: place.lat,
        lng: place.lng,
        zoom: 14,
        seq: (prev?.seq ?? 0) + 1,
      }));
      showToast(`Showing dispersal buses near ${place.name}`, 'live');
    },
    [showToast]
  );

  const handleMapPickCoord = useCallback(
    (coord: { lat: number; lng: number }) => {
      if (mapPickMode === 'ORIGIN') {
        setPickedOrigin({
          lat: coord.lat,
          lng: coord.lng,
          label: 'Selected Map Point',
        });
        setPlannerSignal((prev) => ({ subMode: 'NEARBY', seq: (prev?.seq ?? 0) + 1 }));
        showToast('Finding buses near selected point', 'live');
      } else if (mapPickMode === 'DEST') {
        const customPlace: PlaceCandidate = {
          id: `pin-${Date.now()}`,
          name: `Pinned Destination (${coord.lat.toFixed(3)}, ${coord.lng.toFixed(3)})`,
          subtitle: 'Custom map pin · Bhopal',
          lat: coord.lat,
          lng: coord.lng,
          kind: 'custom',
        };
        setDispersalDestination(customPlace);
        setPlannerSignal((prev) => ({ subMode: 'DISPERSAL', seq: (prev?.seq ?? 0) + 1 }));
        showToast('Finding dispersal buses near pinned destination', 'live');
      }
      setMapPickMode(null);
    },
    [mapPickMode, showToast]
  );

  const handleSelectTripPlan = useCallback(
    (trip: PlannedTrip) => {
      setActiveTripPlan(trip);
      showToast(
        trip.mode === 'TO_CAMPUS'
          ? `Walk ${trip.walkToBoardMin} min to ${trip.boardLabel}`
          : `Get off at ${trip.dropLabel} · ${trip.walkFromDropMin} min walk`,
        'live'
      );
    },
    [showToast]
  );

  const handleViewTripRoute = useCallback(
    (trip: PlannedTrip) => {
      setActiveTripPlan(trip);
      setSelectedRouteId(trip.route.id);
      if (trip.boardStop) {
        setSelectedStop(trip.boardStop);
      } else if (trip.dropStop) {
        setSelectedStop(trip.dropStop);
      } else {
        setSelectedStop(null);
      }
    },
    []
  );

  // Global keyboard shortcuts when authenticated
  useEffect(() => {
    if (!session) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      const isEditable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (document.activeElement as HTMLElement | null)?.isContentEditable;
      if (isEditable || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'Escape') {
        if (mapPickMode) {
          setMapPickMode(null);
        } else if (selectedStop) {
          setSelectedStop(null);
        } else if (selectedRouteId) {
          setSelectedRouteId(null);
        } else if (activeTripPlan) {
          setActiveTripPlan(null);
        }
      } else if (e.key === 't' || e.key === 'T') {
        handleToggleTheme();
      } else if (e.key === 'm' || e.key === 'M') {
        handleSelectRegion(activeRegion === 'MP' ? 'BHOPAL' : 'MP');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    session,
    mapPickMode,
    activeTripPlan,
    selectedStop,
    selectedRouteId,
    activeRegion,
    handleToggleTheme,
    handleSelectRegion,
  ]);

  if (!session) {
    return (
      <LoginView
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Full-bleed Madhya Pradesh & Bhopal Fleet Canvas */}
      <MpBusMap
        routes={routes}
        selectedRoute={selectedRoute}
        selectedStop={selectedStop}
        routeGeometry={routeGeometry}
        activeTripPlan={activeTripPlan}
        mapPickMode={mapPickMode}
        showAllBuses={showAllBuses}
        mapLayer={mapLayer}
        theme={theme}
        regionSignal={regionSignal}
        zoomSignal={zoomSignal}
        focusCoordSignal={focusCoordSignal}
        userPosition={userPosition}
        introZoom={justSignedIn}
        onSelectRoute={(id) => handleSelectRoute(id)}
        onSelectStop={handleSelectStop}
        onMapPickCoord={handleMapPickCoord}
      />

      {/* Top Floating Liquid Glass Navigation */}
      <TopBar
        routes={routes}
        session={session}
        theme={theme}
        mapLayer={mapLayer}
        activeRegion={activeRegion}
        isStreamLive={isStreamLive}
        onToggleTheme={handleToggleTheme}
        onChangeMapLayer={setMapLayer}
        onSelectRegion={handleSelectRegion}
        onSelectRoute={(id) => handleSelectRoute(id)}
        onSelectStopFromSearch={handleSelectStopFromSearch}
        onSelectMpCity={handleSelectMpCity}
        onSelectDispersalPlace={handleSelectDispersalPlace}
        onSignOut={handleSignOut}
      />

      {/* Active Map Pick Instruction Pill */}
      {mapPickMode && (
        <div className="liquid-glass st-pop-in fixed left-1/2 top-[62px] z-40 flex max-w-[calc(100vw-20px)] -translate-x-1/2 items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold shadow-lg">
          <span
            className="animate-live-dot h-2 w-2 shrink-0 rounded-full"
            style={{
              background:
                mapPickMode === 'ORIGIN' ? 'var(--accent-live)' : 'var(--accent-warn)',
            }}
          />
          <span className="truncate">
            {mapPickMode === 'ORIGIN'
              ? 'Tap map to check nearby buses'
              : 'Tap map to set dispersal destination'}
          </span>
          <button
            type="button"
            onClick={() => setMapPickMode(null)}
            className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold"
            style={{ background: 'var(--input-bg)', color: 'var(--text-secondary)' }}
          >
            Cancel
          </button>
        </div>
      )}

      {/* Left Floating Drawer (Desktop) / Bottom Sheet (Mobile) */}
      <TransitSheet
        routes={routes}
        selectedRoute={selectedRoute}
        selectedStop={selectedStop}
        routeGeometry={routeGeometry}
        favoriteIds={favoriteIds}
        lastSyncLabel={lastSyncLabel}
        activeRegion={activeRegion}
        userPosition={userPosition}
        pickedOrigin={pickedOrigin}
        dispersalDestination={dispersalDestination}
        activeTripPlan={activeTripPlan}
        mapPickMode={mapPickMode}
        plannerSignal={plannerSignal}
        onSelectRegion={handleSelectRegion}
        onSelectRoute={handleSelectRoute}
        onSelectStop={handleSelectStop}
        onFocusRouteBus={handleFocusRouteBus}
        onToggleFavorite={handleToggleFavorite}
        onShareRoute={handleShareRoute}
        onCopyText={handleCopyText}
        onMobileModeChange={setMobileSheetMode}
        onChangeDispersalDestination={(place) => {
          setDispersalDestination(place);
          if (!place) setActiveTripPlan(null);
        }}
        onSelectTripPlan={handleSelectTripPlan}
        onViewTripRoute={handleViewTripRoute}
        onRequestGps={handleLocateMe}
        onSetQuickOrigin={(origin) => {
          setPickedOrigin(origin);
          setActiveTripPlan(null);
          setFocusCoordSignal((prev) => ({
            lat: origin.lat,
            lng: origin.lng,
            zoom: 14,
            seq: (prev?.seq ?? 0) + 1,
          }));
          showToast(`Showing nearby buses around ${origin.label}`, 'live');
        }}
        onToggleMapPick={setMapPickMode}
      />

      {/* Floating Liquid-Glass Toast */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="liquid-glass st-toast-in pointer-events-none fixed left-1/2 top-[60px] z-40 flex max-w-[calc(100vw-24px)] items-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium shadow-lg md:bottom-6 md:top-auto"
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
      )}

      {/* Right Floating Liquid Glass Map Controls */}
      <div
        ref={mapControls.panelRef}
        style={mapControls.panelStyle}
        className={`st-hud-controls fixed right-2.5 z-20 flex flex-col items-end gap-1.5 transition-all duration-200 sm:right-4 sm:gap-2 md:bottom-5 ${
          mobileSheetMode === 'full'
            ? 'pointer-events-none bottom-[51vh] translate-y-2 !opacity-0 md:pointer-events-auto md:translate-y-0 md:!opacity-100'
            : mobileSheetMode === 'peek'
            ? 'bottom-[104px]'
            : 'bottom-[calc(clamp(300px,49dvh,440px)+10px)]'
        }`}
      >
        <div
          {...mapControls.handleProps}
          title="Drag to move these controls · double-click to snap back"
          className="liquid-glass hidden h-5 w-11 items-center justify-center rounded-full md:flex"
        >
          <GripHorizontal size={12} style={{ color: 'var(--text-muted)' }} />
        </div>

        {/* Quick Whole-MP toggle button (always accessible on mobile & desktop) */}
        <button
          type="button"
          onClick={() => handleSelectRegion(activeRegion === 'MP' ? 'BHOPAL' : 'MP')}
          title={activeRegion === 'MP' ? 'Zoom to Bhopal fleet (M)' : 'View all of Madhya Pradesh (M)'}
          aria-label="Toggle Madhya Pradesh overview"
          className="liquid-glass st-press flex h-9 items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-semibold sm:h-10 sm:px-3"
          style={{
            background: activeRegion === 'MP' ? 'var(--cta-bg)' : undefined,
            color: activeRegion === 'MP' ? 'var(--cta-fg)' : 'var(--text-primary)',
          }}
        >
          <Globe size={15} />
          <span className="hidden sm:inline">{activeRegion === 'MP' ? 'Bhopal' : 'All MP'}</span>
        </button>

        <div className="liquid-glass flex flex-col overflow-hidden rounded-full p-1">
          <button
            type="button"
            onClick={() => setShowAllBuses((prev) => !prev)}
            title={showAllBuses ? 'Showing all 43 buses' : 'Showing selected bus only'}
            aria-label="Toggle all buses on map"
            className="st-press flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--glass-bg-hover)] sm:h-9 sm:w-9"
            style={{ color: showAllBuses ? 'var(--accent-live)' : 'var(--text-secondary)' }}
          >
            <Bus size={15} />
          </button>

          <button
            type="button"
            onClick={handleLocateMe}
            title="My GPS Location"
            aria-label="Center on my GPS location"
            className="st-press flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--glass-bg-hover)] sm:h-9 sm:w-9"
          >
            <LocateFixed size={15} />
          </button>

          <button
            type="button"
            onClick={() => void refreshTelemetry(true)}
            title="Refresh live fleet GPS"
            aria-label="Refresh live fleet GPS"
            className="st-press flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--glass-bg-hover)] sm:h-9 sm:w-9"
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
          </button>

          <div className="mx-2 my-0.5 h-px" style={{ background: 'var(--hairline)' }} />

          <button
            type="button"
            onClick={() => setZoomSignal((prev) => ({ delta: 1, seq: prev.seq + 1 }))}
            title="Zoom in"
            aria-label="Zoom in"
            className="st-press flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--glass-bg-hover)] sm:h-9 sm:w-9"
          >
            <Plus size={15} />
          </button>

          <button
            type="button"
            onClick={() => setZoomSignal((prev) => ({ delta: -1, seq: prev.seq + 1 }))}
            title="Zoom out"
            aria-label="Zoom out"
            className="st-press flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--glass-bg-hover)] sm:h-9 sm:w-9"
          >
            <Minus size={15} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default App;
