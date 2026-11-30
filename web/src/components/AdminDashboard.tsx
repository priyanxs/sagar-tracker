import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Bus,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Crosshair,
  Download,
  Edit3,
  FileSpreadsheet,
  Globe,
  Info,
  Layers,
  LayoutGrid,
  LogOut,
  MapPin,
  Megaphone,
  Minus,
  Moon,
  MoreVertical,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Sun,
  Trash2,
  Upload,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { AdminExcelImportModal } from './AdminExcelImportModal';
import { AdminRouteModal } from './AdminRouteModal';
import { MpBusMap } from './MpBusMap';
import { CAMPUS, fetchRouteGeometry, haversineKm } from '../data/sagarService';
import { downloadSampleRoutesExcel, exportRoutesToExcel } from '../utils/excelRoutes';
import type {
  AdminSection,
  AdminSession,
  BusRoute,
  BusStop,
  HelpdeskContact,
  MapLayerMode,
  MapRegionMode,
  RouteGeometry,
  RouteWithTelemetry,
  ThemeMode,
  TransitAdvisory,
} from '../types/transit';

interface AdminDashboardProps {
  session: AdminSession;
  routes: RouteWithTelemetry[];
  rawRoutes: BusRoute[];
  advisories: TransitAdvisory[];
  helpdeskContacts: HelpdeskContact[];
  hasOverrides: boolean;
  theme: ThemeMode;
  mapLayer: MapLayerMode;
  isStreamLive: boolean;
  isRefreshing: boolean;
  lastSyncLabel: string;
  onToggleTheme: () => void;
  onChangeMapLayer: (layer: MapLayerMode) => void;
  onRefreshTelemetry: () => void;
  onSaveRoute: (route: BusRoute, isNew: boolean) => void;
  onDeleteRoutes: (routeIds: string[]) => void;
  onImportRoutes: (routes: BusRoute[], mode: 'MERGE' | 'REPLACE') => void;
  onSaveAdvisories: (next: TransitAdvisory[]) => void;
  onSaveHelpdesk: (next: HelpdeskContact[]) => void;
  onResetOverrides: () => void;
  onSignOut: () => void;
  onShowToast: (message: string, tone?: 'live' | 'info') => void;
}

type TrackingFilter = 'ALL' | 'MOVING' | 'LIVE' | 'OFFLINE';
type FleetFilter = 'ALL' | 'MOVING' | 'LIVE' | 'INACTIVE' | 'NO_STOPS';
type FleetSort = 'ROUTE_NO' | 'AREA' | 'MOVING_FIRST' | 'MOST_STOPS';
type TelemetryFilter = 'ALL' | 'FRESH' | 'MOVING' | 'INACTIVE';

const NAV_ITEMS: { id: AdminSection; label: string; icon: LucideIcon }[] = [
  { id: 'TRACKING', label: 'Tracking', icon: Compass },
  { id: 'OVERVIEW', label: 'Overview', icon: LayoutGrid },
  { id: 'FLEET', label: 'Routes', icon: Bus },
  { id: 'TELEMETRY', label: 'Live GPS', icon: Radio },
  { id: 'DRIVERS', label: 'Drivers & Desk', icon: Users },
  { id: 'ADVISORIES', label: 'Advisories', icon: Megaphone },
];

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'DR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function computeRouteProgressPct(route: RouteWithTelemetry): number {
  if (!route.isLive) return 0;
  const tel = route.telemetry;
  if (tel && route.stops.length >= 2) {
    let bestIdx = 0;
    let bestDist = Infinity;
    route.stops.forEach((s, i) => {
      const d = haversineKm(tel.lat, tel.lng, s.lat, s.lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    });
    const ratio = (bestIdx + 0.5) / route.stops.length;
    return Math.min(92, Math.max(14, Math.round(ratio * 100)));
  }
  return route.isMoving ? 52 : 18;
}

function getRouteStatusMeta(route: RouteWithTelemetry): {
  label: string;
  bg: string;
  fg: string;
  barColor: string;
} {
  if (route.isMoving) {
    return {
      label: 'Transit',
      bg: 'rgba(16, 185, 129, 0.12)',
      fg: 'var(--accent-live)',
      barColor: 'var(--accent-live)',
    };
  }
  if (route.isLive) {
    return {
      label: 'Live',
      bg: 'var(--admin-accent-soft)',
      fg: 'var(--admin-accent)',
      barColor: 'var(--admin-accent)',
    };
  }
  return {
    label: 'Scheduled',
    bg: 'rgba(245, 158, 11, 0.13)',
    fg: 'var(--accent-warn)',
    barColor: 'var(--text-muted)',
  };
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  session,
  routes,
  rawRoutes,
  advisories,
  helpdeskContacts,
  hasOverrides,
  theme,
  mapLayer,
  isStreamLive,
  isRefreshing,
  lastSyncLabel,
  onToggleTheme,
  onChangeMapLayer,
  onRefreshTelemetry,
  onSaveRoute,
  onDeleteRoutes,
  onImportRoutes,
  onSaveAdvisories,
  onSaveHelpdesk,
  onResetOverrides,
  onSignOut,
  onShowToast,
}) => {
  const [section, setSection] = useState<AdminSection>('TRACKING');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [query, setQuery] = useState('');
  const [trackingFilter, setTrackingFilter] = useState<TrackingFilter>('ALL');
  const [trackingMenuOpen, setTrackingMenuOpen] = useState(false);
  const [mobileTrackingPane, setMobileTrackingPane] = useState<'LIST' | 'MAP'>('LIST');
  const [fleetFilter, setFleetFilter] = useState<FleetFilter>('ALL');
  const [fleetSort, setFleetSort] = useState<FleetSort>('ROUTE_NO');
  const [telemetryFilter, setTelemetryFilter] = useState<TelemetryFilter>('ALL');

  // Map & selected route inspector state
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(
    () => routes[0]?.id ?? null
  );
  const [selectedStop, setSelectedStop] = useState<BusStop | null>(null);
  const [routeGeometry, setRouteGeometry] = useState<RouteGeometry | null>(null);
  const [activeRegion, setActiveRegion] = useState<MapRegionMode>('BHOPAL');
  const [regionSignal, setRegionSignal] = useState({ mode: 'BHOPAL' as MapRegionMode, seq: 0 });
  const [zoomSignal, setZoomSignal] = useState({ delta: 0, seq: 0 });
  const [fitRouteSeq, setFitRouteSeq] = useState(0);
  const [mapZoom, setMapZoom] = useState(12);
  const [showAllBusesMap, setShowAllBusesMap] = useState(false);
  const [focusCoordSignal, setFocusCoordSignal] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    seq: number;
  } | null>(null);

  // Floating Activity card state in Tracking map
  const [activityOpen, setActivityOpen] = useState(true);
  const [showAllStops, setShowAllStops] = useState(false);
  const [quickNote, setQuickNote] = useState('');

  // Modals / inline editors / bulk tick-mark selection
  const [editingRoute, setEditingRoute] = useState<BusRoute | null | undefined>(undefined);
  const [showExcelImport, setShowExcelImport] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmDeleteRouteId, setConfirmDeleteRouteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const lastTickIdxRef = useRef<number | null>(null);

  // Advisory composer state
  const [advTitle, setAdvTitle] = useState('');
  const [advDetail, setAdvDetail] = useState('');
  const [advSeverity, setAdvSeverity] = useState<'info' | 'warning'>('warning');
  const [advRouteHint, setAdvRouteHint] = useState('');
  const [editingAdvId, setEditingAdvId] = useState<string | null>(null);

  // Helpdesk composer state
  const [hdRole, setHdRole] = useState('');
  const [hdName, setHdName] = useState('');
  const [hdSubtitle, setHdSubtitle] = useState('');
  const [hdPhone, setHdPhone] = useState('');
  const [editingHdIdx, setEditingHdIdx] = useState<number | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const trackingMenuRef = useRef<HTMLDivElement | null>(null);

  // Close overflow menu on outside click
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (trackingMenuRef.current && !trackingMenuRef.current.contains(e.target as Node)) {
        setTrackingMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, []);

  // Keyboard shortcuts: Cmd/Ctrl+K or / focus search, T toggle theme, Esc dismiss
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      const isEditable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (document.activeElement as HTMLElement | null)?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (sidebarCollapsed) setSidebarCollapsed(false);
        requestAnimationFrame(() => searchInputRef.current?.focus());
        return;
      }

      if (e.key === '/' && !isEditable) {
        e.preventDefault();
        if (sidebarCollapsed) setSidebarCollapsed(false);
        requestAnimationFrame(() => searchInputRef.current?.focus());
        return;
      }

      if (e.key === 'Escape') {
        if (showExcelImport) {
          setShowExcelImport(false);
        } else if (editingRoute !== undefined) {
          setEditingRoute(undefined);
        } else if (trackingMenuOpen) {
          setTrackingMenuOpen(false);
        } else if (selectedIds.size > 0) {
          setSelectedIds(new Set());
          setConfirmBulkDelete(false);
        } else if (query) {
          setQuery('');
        } else if (section === 'TRACKING' && activityOpen && !isEditable) {
          setActivityOpen(false);
        } else {
          searchInputRef.current?.blur();
        }
        return;
      }

      if (
        !isEditable &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        (e.key === 't' || e.key === 'T')
      ) {
        onToggleTheme();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showExcelImport,
    editingRoute,
    trackingMenuOpen,
    selectedIds.size,
    query,
    section,
    activityOpen,
    sidebarCollapsed,
    onToggleTheme,
  ]);

  // Prune selections & keep a valid route selected
  useEffect(() => {
    const valid = new Set(routes.map((r) => r.id));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (valid.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
    if (selectedRouteId && !valid.has(selectedRouteId)) {
      setSelectedRouteId(routes[0]?.id ?? null);
    } else if (!selectedRouteId && routes.length > 0) {
      setSelectedRouteId(routes[0].id);
    }
  }, [routes, selectedRouteId]);

  // Reset stop collapse state when switching routes
  useEffect(() => {
    setShowAllStops(false);
    setSelectedStop(null);
  }, [selectedRouteId]);

  // Fetch road geometry when inspecting a route
  useEffect(() => {
    if (!selectedRouteId) {
      setRouteGeometry(null);
      return;
    }
    let cancelled = false;
    setRouteGeometry(null);
    void fetchRouteGeometry(selectedRouteId).then((geom) => {
      if (!cancelled) setRouteGeometry(geom);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedRouteId]);

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) ?? null,
    [routes, selectedRouteId]
  );

  const stats = useMemo(() => {
    const total = routes.length;
    const live = routes.filter((r) => r.isLive).length;
    const movingRoutes = routes.filter((r) => r.isMoving);
    const moving = movingRoutes.length;
    const stoppedOrIdle = Math.max(0, live - moving);
    const inactive = Math.max(0, total - live);
    const noStops = routes.filter((r) => r.stops.length === 0).length;
    const avgSpeed =
      moving > 0
        ? Math.round(
            movingRoutes.reduce((sum, r) => sum + (r.telemetry?.speed_kmh ?? 0), 0) / moving
          )
        : 0;
    const totalStops = routes.reduce((sum, r) => sum + r.stops.length, 0);
    const livePct = Math.round((live / Math.max(1, total)) * 100);
    return { total, live, moving, stoppedOrIdle, inactive, noStops, avgSpeed, totalStops, livePct };
  }, [routes]);

  const qLower = query.trim().toLowerCase();

  const filteredTrackingRoutes = useMemo(() => {
    return routes.filter((r) => {
      if (trackingFilter === 'MOVING' && !r.isMoving) return false;
      if (trackingFilter === 'LIVE' && !r.isLive) return false;
      if (trackingFilter === 'OFFLINE' && r.isLive) return false;
      if (!qLower) return true;
      return (
        r.shortNo.includes(qLower) ||
        r.route_no.toLowerCase().includes(qLower) ||
        r.area.toLowerCase().includes(qLower) ||
        r.display_name.toLowerCase().includes(qLower) ||
        r.vehicle_no.toLowerCase().includes(qLower) ||
        r.driver.name.toLowerCase().includes(qLower) ||
        r.driver.phone.includes(qLower) ||
        r.stops.some((s) => s.name.toLowerCase().includes(qLower))
      );
    });
  }, [routes, trackingFilter, qLower]);

  const filteredRoutes = useMemo(() => {
    const matched = routes.filter((r) => {
      if (fleetFilter === 'MOVING' && !r.isMoving) return false;
      if (fleetFilter === 'LIVE' && !r.isLive) return false;
      if (fleetFilter === 'INACTIVE' && r.isLive) return false;
      if (fleetFilter === 'NO_STOPS' && r.stops.length > 0) return false;
      if (!qLower) return true;
      return (
        r.shortNo.includes(qLower) ||
        r.route_no.toLowerCase().includes(qLower) ||
        r.area.toLowerCase().includes(qLower) ||
        r.display_name.toLowerCase().includes(qLower) ||
        r.vehicle_no.toLowerCase().includes(qLower) ||
        r.driver.name.toLowerCase().includes(qLower) ||
        r.driver.phone.includes(qLower) ||
        r.stops.some((s) => s.name.toLowerCase().includes(qLower))
      );
    });
    const list = [...matched];
    if (fleetSort === 'AREA') {
      list.sort((a, b) => a.area.localeCompare(b.area));
    } else if (fleetSort === 'MOVING_FIRST') {
      list.sort((a, b) => {
        const score = (r: RouteWithTelemetry) => (r.isMoving ? 2 : r.isLive ? 1 : 0);
        const diff = score(b) - score(a);
        return diff !== 0 ? diff : a.shortNo.localeCompare(b.shortNo);
      });
    } else if (fleetSort === 'MOST_STOPS') {
      list.sort((a, b) => b.stops.length - a.stops.length || a.shortNo.localeCompare(b.shortNo));
    } else {
      list.sort((a, b) => a.shortNo.localeCompare(b.shortNo, undefined, { numeric: true }));
    }
    return list;
  }, [routes, fleetFilter, fleetSort, qLower]);

  const overviewSearchMatches = useMemo(() => {
    if (!qLower) return [];
    return routes
      .filter(
        (r) =>
          r.shortNo.includes(qLower) ||
          r.route_no.toLowerCase().includes(qLower) ||
          r.area.toLowerCase().includes(qLower) ||
          r.vehicle_no.toLowerCase().includes(qLower) ||
          r.driver.name.toLowerCase().includes(qLower) ||
          r.driver.phone.includes(qLower) ||
          r.stops.some((s) => s.name.toLowerCase().includes(qLower))
      )
      .slice(0, 6);
  }, [routes, qLower]);

  const allFilteredSelected =
    filteredRoutes.length > 0 && filteredRoutes.every((r) => selectedIds.has(r.id));

  const someFilteredSelected =
    filteredRoutes.some((r) => selectedIds.has(r.id)) && !allFilteredSelected;

  const toggleSelectRoute = useCallback(
    (routeId: string, idx: number, shiftKey: boolean) => {
      setConfirmBulkDelete(false);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (shiftKey && lastTickIdxRef.current !== null) {
          const start = Math.min(lastTickIdxRef.current, idx);
          const end = Math.max(lastTickIdxRef.current, idx);
          const shouldSelect = !prev.has(routeId);
          for (let i = start; i <= end; i++) {
            const target = filteredRoutes[i];
            if (!target) continue;
            if (shouldSelect) next.add(target.id);
            else next.delete(target.id);
          }
        } else {
          if (next.has(routeId)) next.delete(routeId);
          else next.add(routeId);
        }
        return next;
      });
      lastTickIdxRef.current = idx;
    },
    [filteredRoutes]
  );

  const toggleSelectAllFiltered = useCallback(() => {
    setConfirmBulkDelete(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const r of filteredRoutes) next.delete(r.id);
      } else {
        for (const r of filteredRoutes) next.add(r.id);
      }
      return next;
    });
  }, [allFilteredSelected, filteredRoutes]);

  const filteredTelemetry = useMemo(() => {
    return routes.filter((r) => {
      if (telemetryFilter === 'FRESH' && !r.isLive) return false;
      if (telemetryFilter === 'MOVING' && !r.isMoving) return false;
      if (telemetryFilter === 'INACTIVE' && r.isLive) return false;
      if (!qLower) return true;
      return (
        r.shortNo.includes(qLower) ||
        r.area.toLowerCase().includes(qLower) ||
        r.vehicle_no.toLowerCase().includes(qLower) ||
        r.driver.name.toLowerCase().includes(qLower) ||
        (r.telemetry?.location ?? '').toLowerCase().includes(qLower)
      );
    });
  }, [routes, telemetryFilter, qLower]);

  const filteredDrivers = useMemo(() => {
    return routes.filter((r) => {
      if (!qLower) return true;
      return (
        r.driver.name.toLowerCase().includes(qLower) ||
        r.driver.phone.includes(qLower) ||
        r.shortNo.includes(qLower) ||
        r.area.toLowerCase().includes(qLower) ||
        r.vehicle_no.toLowerCase().includes(qLower)
      );
    });
  }, [routes, qLower]);

  const handleCopy = useCallback(
    (key: string, label: string, value: string) => {
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(value).catch(() => {});
      }
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
      onShowToast(`${label} copied`, 'live');
    },
    [onShowToast]
  );

  const handleInspectOnTracking = useCallback((route: RouteWithTelemetry) => {
    setSelectedRouteId(route.id);
    setSelectedStop(null);
    setSection('TRACKING');
    setMobileTrackingPane('MAP');
    setActivityOpen(true);
    setFitRouteSeq((s) => s + 1);
  }, []);

  const handleFocusStopOnMap = useCallback((stop: BusStop) => {
    setSelectedStop(stop);
    setFocusCoordSignal((prev) => ({
      lat: stop.lat,
      lng: stop.lng,
      zoom: 15,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const cycleSelectedRoute = useCallback(
    (delta: -1 | 1) => {
      if (routes.length === 0) return;
      const idx = routes.findIndex((r) => r.id === selectedRouteId);
      const nextIdx =
        idx === -1 ? 0 : (idx + delta + routes.length) % routes.length;
      const next = routes[nextIdx];
      if (next) {
        setSelectedRouteId(next.id);
        setSelectedStop(null);
      }
    },
    [routes, selectedRouteId]
  );

  const handleQuickDispatchNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoute) return;
    const text = quickNote.trim();
    if (!text) return;
    const entry: TransitAdvisory = {
      id: `adv-${Date.now()}`,
      title: `Route ${selectedRoute.shortNo} (${selectedRoute.area})`,
      detail: text,
      severity: 'info',
      routeHint: selectedRoute.id,
      timeAgo: 'Just now',
    };
    onSaveAdvisories([entry, ...advisories]);
    setQuickNote('');
    onShowToast(`Notice posted for Route ${selectedRoute.shortNo}`, 'live');
  };

  const handleExportTelemetryCsv = () => {
    const headers = [
      'route_id',
      'route_no',
      'area',
      'vehicle_no',
      'driver_name',
      'driver_phone',
      'status',
      'freshness',
      'speed_kmh',
      'heading',
      'lat',
      'lng',
      'last_ping',
      'location',
    ];
    const escapeCsv = (val: string | number | undefined) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = routes.map((r) => [
      r.id,
      r.route_no,
      r.area,
      r.vehicle_no,
      r.driver.name,
      r.driver.phone,
      r.telemetry?.status ?? 'Scheduled',
      r.telemetry?.freshness ?? 'Offline',
      Math.round(r.telemetry?.speed_kmh ?? 0),
      Math.round(r.telemetry?.heading ?? 0),
      r.telemetry?.lat ?? '',
      r.telemetry?.lng ?? '',
      r.telemetry?.data_inserted_time ?? '',
      r.telemetry?.location ?? '',
    ]);
    const csv = [headers.join(','), ...rows.map((row) => row.map(escapeCsv).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sagartracker-telemetry-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onShowToast(`Exported telemetry CSV (${routes.length} buses)`, 'live');
  };

  const handleSubmitAdvisory = (e: React.FormEvent) => {
    e.preventDefault();
    const title = advTitle.trim();
    const detail = advDetail.trim();
    if (!title || !detail) {
      onShowToast('Enter an advisory title and message', 'info');
      return;
    }

    if (editingAdvId) {
      const next = advisories.map((a) =>
        a.id === editingAdvId
          ? {
              ...a,
              title,
              detail,
              severity: advSeverity,
              routeHint: advRouteHint || undefined,
              timeAgo: 'Just now',
            }
          : a
      );
      onSaveAdvisories(next);
      setEditingAdvId(null);
      onShowToast('Advisory updated', 'live');
    } else {
      const next: TransitAdvisory[] = [
        {
          id: `adv-${Date.now()}`,
          title,
          detail,
          severity: advSeverity,
          routeHint: advRouteHint || undefined,
          timeAgo: 'Just now',
        },
        ...advisories,
      ];
      onSaveAdvisories(next);
      onShowToast('Advisory published', 'live');
    }
    setAdvTitle('');
    setAdvDetail('');
    setAdvRouteHint('');
    setAdvSeverity('warning');
  };

  const handleSubmitHelpdesk = (e: React.FormEvent) => {
    e.preventDefault();
    const role = hdRole.trim();
    const name = hdName.trim();
    const subtitle = hdSubtitle.trim();
    const phone = hdPhone.trim();
    if (!role || !name || !phone) {
      onShowToast('Role, name, and phone are required', 'info');
      return;
    }

    const entry: HelpdeskContact = {
      role,
      name,
      subtitle: subtitle || 'SISTec Transport Operations',
      phone,
    };

    if (editingHdIdx !== null) {
      const next = helpdeskContacts.map((c, idx) => (idx === editingHdIdx ? entry : c));
      onSaveHelpdesk(next);
      setEditingHdIdx(null);
      onShowToast('Contact updated', 'live');
    } else {
      onSaveHelpdesk([...helpdeskContacts, entry]);
      onShowToast('Contact added', 'live');
    }
    setHdRole('');
    setHdName('');
    setHdSubtitle('');
    setHdPhone('');
  };

  const zoomPercent = Math.max(50, Math.round((mapZoom / 12) * 100));

  const selectedRouteStops = selectedRoute?.stops ?? [];
  const collapsedMiddleStopsCount = Math.max(0, selectedRouteStops.length - 3);
  const displayedTimelineStops = useMemo(() => {
    if (!selectedRoute) return [];
    if (showAllStops || selectedRouteStops.length <= 3) {
      return selectedRouteStops.map((s, idx) => ({ stop: s, idx, isGap: false as const }));
    }
    const lastIdx = selectedRouteStops.length - 1;
    return [
      { stop: selectedRouteStops[0], idx: 0, isGap: false as const },
      { stop: selectedRouteStops[1], idx: 1, isGap: false as const },
      { stop: selectedRouteStops[lastIdx], idx: lastIdx, isGap: true as const },
    ];
  }, [selectedRoute, selectedRouteStops, showAllStops]);

  return (
    <div className="st-admin-bg flex h-full w-full overflow-hidden lg:p-3">
      {/* Main Desktop Console Shell (Clean rounded container matching Routo workspace) */}
      <div
        className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row lg:rounded-[18px] lg:border"
        style={{
          background: 'var(--admin-shell)',
          borderColor: 'var(--hairline)',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.10)',
        }}
      >
        {/* Mobile & Tablet Compact Header */}
        <header
          className="flex shrink-0 flex-col gap-2 border-b px-3.5 pt-[max(0.65rem,env(safe-area-inset-top))] pb-2.5 lg:hidden"
          style={{
            background: 'var(--admin-sidebar)',
            borderColor: 'var(--hairline)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSection('TRACKING')}
              className="flex min-w-0 items-center gap-2.5 text-left"
            >
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border p-1"
                style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
              >
                <img
                  src="/sistec-logo.png"
                  alt="SISTec"
                  className="st-sistec-logo h-full w-full object-contain"
                />
              </span>
              <div className="min-w-0">
                <div className="font-display truncate text-sm font-bold leading-tight">
                  Sagar Tracker
                </div>
                <div className="truncate text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  {session.identifier}
                </div>
              </div>
            </button>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onRefreshTelemetry}
                aria-label="Sync GPS telemetry"
                className="flex h-8 w-8 items-center justify-center rounded-lg border transition-colors hover:bg-[var(--glass-bg-hover)]"
                style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
              >
                <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
              </button>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className="flex h-8 w-8 items-center justify-center rounded-lg border transition-colors hover:bg-[var(--glass-bg-hover)]"
                style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
              >
                {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              </button>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                className="flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors hover:bg-[var(--glass-bg-hover)]"
                style={{
                  background: 'var(--admin-card)',
                  borderColor: 'var(--hairline)',
                  color: 'var(--text-secondary)',
                }}
              >
                <LogOut size={13} />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="flex h-9 flex-1 items-center gap-2 rounded-lg border px-2.5"
              style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
            >
              <Search size={13} style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search route, stop, or driver"
                className="w-full min-w-0 bg-transparent text-base outline-none sm:text-xs"
                style={{ color: 'var(--text-primary)' }}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="flex h-6 w-6 items-center justify-center rounded-md"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X size={12} />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setEditingRoute(null)}
              className="uber-cta flex h-9 shrink-0 items-center gap-1 rounded-lg px-3 text-xs"
            >
              <Plus size={13} />
              <span>Add</span>
            </button>
          </div>

          <nav aria-label="Admin sections" className="glass-scroll flex items-center gap-1 overflow-x-auto pb-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className="st-press flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors"
                  style={{
                    background: active ? 'var(--cta-bg)' : 'var(--admin-card)',
                    color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                    border: `1px solid ${active ? 'transparent' : 'var(--hairline)'}`,
                  }}
                >
                  <Icon size={13} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </header>

        {/* ================= COLUMN 1: LEFT SIDEBAR (DESKTOP) ================= */}
        <aside
          className={`hidden shrink-0 flex-col justify-between border-r transition-[width] duration-200 lg:flex ${
            sidebarCollapsed ? 'w-[68px]' : 'w-[228px]'
          }`}
          style={{
            background: 'var(--admin-sidebar)',
            borderColor: 'var(--hairline)',
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col p-3">
            {/* Brand Header */}
            <div className={`flex items-center ${sidebarCollapsed ? 'justify-center' : 'justify-between gap-2'} pb-3`}>
              {!sidebarCollapsed && (
                <button
                  type="button"
                  onClick={() => setSection('TRACKING')}
                  className="flex min-w-0 items-center gap-2.5 text-left"
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border p-1"
                    style={{
                      background: 'var(--admin-card)',
                      borderColor: 'var(--hairline)',
                    }}
                  >
                    <img
                      src="/sistec-logo.png"
                      alt="SISTec Logo"
                      className="st-sistec-logo h-full w-full object-contain"
                    />
                  </span>
                  <div className="min-w-0">
                    <div className="font-display truncate text-[13.5px] font-bold leading-tight">
                      Sagar Tracker
                    </div>
                    <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {session.identifier}
                    </div>
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[var(--glass-bg-hover)]"
                style={{ color: 'var(--text-muted)' }}
              >
                {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
              </button>
            </div>

            {/* Sidebar Search */}
            {!sidebarCollapsed ? (
              <div
                className="mb-3 flex h-9 items-center gap-2 rounded-lg border px-2.5"
                style={{
                  background: 'var(--admin-card)',
                  borderColor: 'var(--hairline)',
                }}
              >
                <Search size={13} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search"
                  aria-label="Filter fleet data"
                  className="w-full min-w-0 bg-transparent text-xs outline-none placeholder:text-[var(--text-muted)]"
                  style={{ color: 'var(--text-primary)' }}
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-[var(--glass-bg-hover)]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <X size={12} />
                  </button>
                ) : (
                  <kbd
                    className="font-mono-num shrink-0 rounded px-1 py-0.5 text-[10px] font-semibold"
                    style={{
                      background: 'var(--input-bg)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    ⌘K
                  </kbd>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSidebarCollapsed(false);
                  requestAnimationFrame(() => searchInputRef.current?.focus());
                }}
                title="Search (⌘K)"
                aria-label="Search"
                className="mx-auto mb-3 flex h-9 w-9 items-center justify-center rounded-lg border transition-colors hover:bg-[var(--glass-bg-hover)]"
                style={{
                  background: 'var(--admin-card)',
                  borderColor: 'var(--hairline)',
                  color: 'var(--text-secondary)',
                }}
              >
                <Search size={14} />
              </button>
            )}

            {/* Navigation Items */}
            <nav aria-label="Sidebar navigation" className="space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                const badge =
                  item.id === 'FLEET'
                    ? stats.total
                    : item.id === 'TELEMETRY'
                    ? stats.live
                    : item.id === 'ADVISORIES'
                    ? advisories.length
                    : null;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={`st-press flex w-full items-center ${
                      sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-2.5'
                    } rounded-lg py-2 text-left text-[12.5px] font-medium transition-colors`}
                    style={{
                      background: active ? 'var(--admin-card)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                      border: `1px solid ${active ? 'var(--hairline)' : 'transparent'}`,
                      boxShadow: active ? '0 1px 2px rgba(0,0,0,0.05)' : 'none',
                    }}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        size={15}
                        style={{
                          color: active ? 'var(--admin-accent)' : 'var(--text-muted)',
                        }}
                      />
                      {!sidebarCollapsed && <span>{item.label}</span>}
                    </span>
                    {!sidebarCollapsed && badge !== null && (
                      <span
                        className="font-mono-num rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold tabular"
                        style={{
                          background: active ? 'var(--admin-accent-soft)' : 'var(--input-bg)',
                          color: active ? 'var(--admin-accent)' : 'var(--text-muted)',
                        }}
                      >
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Quick Theme & Sign-out Links */}
            <div className="mt-4 space-y-0.5 border-t pt-3" style={{ borderColor: 'var(--hairline)' }}>
              <button
                type="button"
                onClick={onToggleTheme}
                title={theme === 'dark' ? 'Switch to light theme (T)' : 'Switch to dark theme (T)'}
                className={`st-press flex w-full items-center ${
                  sidebarCollapsed ? 'justify-center' : 'gap-2.5 px-2.5'
                } rounded-lg py-2 text-[12.5px] font-medium transition-colors hover:bg-[var(--glass-bg-hover)]`}
                style={{ color: 'var(--text-secondary)' }}
              >
                {theme === 'dark' ? <Sun size={15} style={{ color: 'var(--text-muted)' }} /> : <Moon size={15} style={{ color: 'var(--text-muted)' }} />}
                {!sidebarCollapsed && <span>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>}
              </button>

              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                className={`st-press flex w-full items-center ${
                  sidebarCollapsed ? 'justify-center' : 'gap-2.5 px-2.5'
                } rounded-lg py-2 text-[12.5px] font-medium transition-colors hover:bg-[var(--glass-bg-hover)]`}
                style={{ color: 'var(--text-secondary)' }}
              >
                <LogOut size={15} style={{ color: 'var(--text-muted)' }} />
                {!sidebarCollapsed && <span>Sign out</span>}
              </button>
            </div>
          </div>

          {/* Bottom Live Telemetry & Excel Utility Card (replaces placeholder SaaS trial widget) */}
          {!sidebarCollapsed && (
            <div className="p-3 pt-0">
              <div
                className="space-y-2.5 rounded-xl border p-3"
                style={{
                  background: 'var(--admin-accent-soft)',
                  borderColor: 'var(--hairline)',
                }}
              >
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="font-semibold">Live Telemetry</span>
                  <span className="font-mono-num font-semibold tabular" style={{ color: 'var(--admin-accent)' }}>
                    {stats.live}/{stats.total} active
                  </span>
                </div>

                <div
                  className="h-1.5 w-full overflow-hidden rounded-full"
                  style={{ background: 'var(--input-bg)' }}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-500 ease-out"
                    style={{
                      width: `${Math.max(4, stats.livePct)}%`,
                      background: 'var(--admin-accent)',
                    }}
                  />
                </div>

                <p className="text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                  {isStreamLive ? 'Live stream connected' : 'Snapshot sync'} · {stats.moving} moving · {lastSyncLabel}
                </p>

                <button
                  type="button"
                  onClick={onRefreshTelemetry}
                  className="st-press flex w-full items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                  style={{
                    background: 'var(--admin-card)',
                    borderColor: 'var(--hairline)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <RefreshCw size={12} className={isRefreshing ? 'animate-spin' : ''} />
                  <span>Sync GPS</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    exportRoutesToExcel(rawRoutes);
                    onShowToast(`Exported ${rawRoutes.length} routes to Excel (.xlsx)`, 'live');
                  }}
                  className="w-full py-0.5 text-center text-[11px] font-medium transition-opacity hover:opacity-80"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Export Excel (.xlsx)
                </button>

                {hasOverrides && (
                  <div className="border-t pt-2" style={{ borderColor: 'var(--hairline)' }}>
                    {confirmReset ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onResetOverrides();
                            setConfirmReset(false);
                          }}
                          className="flex-1 rounded-lg py-1 text-[10.5px] font-semibold text-white"
                          style={{ background: 'var(--accent-danger)' }}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          className="rounded-lg px-2 py-1 text-[10.5px] font-semibold"
                          style={{
                            background: 'var(--admin-card)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmReset(true)}
                        className="flex w-full items-center justify-center gap-1 text-[11px] font-medium"
                        style={{ color: 'var(--accent-warn)' }}
                      >
                        <RotateCcw size={11} />
                        <span>Reset Local Edits</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </aside>

        {/* ================= MAIN WORKSPACE AREA ================= */}
        {section === 'TRACKING' ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
            {/* Mobile view switcher inside Tracking */}
            <div
              className="flex items-center justify-between gap-2 border-b px-3.5 py-2 lg:hidden"
              style={{ borderColor: 'var(--hairline)' }}
            >
              <span className="font-display text-sm font-bold">Route Tracking</span>
              <div
                className="flex items-center rounded-lg p-0.5"
                style={{ background: 'var(--input-bg)', border: '1px solid var(--hairline)' }}
              >
                <button
                  type="button"
                  onClick={() => setMobileTrackingPane('LIST')}
                  className="rounded-md px-3 py-1 text-[11px] font-semibold transition-colors"
                  style={{
                    background: mobileTrackingPane === 'LIST' ? 'var(--cta-bg)' : 'transparent',
                    color: mobileTrackingPane === 'LIST' ? 'var(--cta-fg)' : 'var(--text-secondary)',
                  }}
                >
                  Routes ({filteredTrackingRoutes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMobileTrackingPane('MAP')}
                  className="rounded-md px-3 py-1 text-[11px] font-semibold transition-colors"
                  style={{
                    background: mobileTrackingPane === 'MAP' ? 'var(--cta-bg)' : 'transparent',
                    color: mobileTrackingPane === 'MAP' ? 'var(--cta-fg)' : 'var(--text-secondary)',
                  }}
                >
                  Live Map
                </button>
              </div>
            </div>

            {/* COLUMN 2: ROUTE TRACKING CARD LIST */}
            <section
              aria-label="Route Tracking List"
              className={`min-h-0 flex-col border-r lg:flex lg:w-[356px] xl:w-[384px] lg:shrink-0 ${
                mobileTrackingPane === 'LIST' ? 'flex flex-1 lg:flex-initial' : 'hidden'
              }`}
              style={{
                background: 'var(--admin-shell)',
                borderColor: 'var(--hairline)',
              }}
            >
              {/* Tracking Header */}
              <div
                className="shrink-0 space-y-2.5 border-b px-4 py-3.5"
                style={{ borderColor: 'var(--hairline)' }}
              >
                <div className="hidden items-center justify-between gap-2 lg:flex">
                  <h1 className="font-display text-[15px] font-bold tracking-tight">
                    Route Tracking
                  </h1>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingRoute(null)}
                      title="Add new bus route"
                      aria-label="Add new bus route"
                      className="st-press flex h-7 w-7 items-center justify-center rounded-lg border transition-colors hover:bg-[var(--glass-bg-hover)]"
                      style={{
                        background: 'var(--admin-card)',
                        borderColor: 'var(--hairline)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <Plus size={14} />
                    </button>

                    <div ref={trackingMenuRef} className="relative">
                      <button
                        type="button"
                        onClick={() => setTrackingMenuOpen((o) => !o)}
                        title="Route & Excel actions"
                        aria-label="Route & Excel actions"
                        className="st-press flex h-7 w-7 items-center justify-center rounded-lg border transition-colors hover:bg-[var(--glass-bg-hover)]"
                        style={{
                          background: 'var(--admin-card)',
                          borderColor: 'var(--hairline)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <MoreVertical size={14} />
                      </button>

                      {trackingMenuOpen && (
                        <div className="liquid-glass liquid-glass-elevated st-pop-in absolute right-0 top-9 z-40 w-48 rounded-xl p-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setTrackingMenuOpen(false);
                              setShowExcelImport(true);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-[var(--glass-bg-hover)]"
                          >
                            <Upload size={13} style={{ color: 'var(--accent-live)' }} />
                            <span>Import Excel (.xlsx)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTrackingMenuOpen(false);
                              exportRoutesToExcel(rawRoutes);
                              onShowToast(`Exported ${rawRoutes.length} routes to Excel`, 'live');
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-[var(--glass-bg-hover)]"
                          >
                            <Download size={13} />
                            <span>Export Excel (.xlsx)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTrackingMenuOpen(false);
                              downloadSampleRoutesExcel();
                              onShowToast('Downloaded Excel template', 'live');
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors hover:bg-[var(--glass-bg-hover)]"
                          >
                            <FileSpreadsheet size={13} style={{ color: 'var(--admin-accent)' }} />
                            <span>Download Template</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Status Filter Pills */}
                <div className="glass-scroll flex items-center gap-1 overflow-x-auto pb-0.5">
                  {(
                    [
                      { id: 'ALL', label: `All (${stats.total})` },
                      { id: 'MOVING', label: `Moving (${stats.moving})` },
                      { id: 'LIVE', label: `Live (${stats.live})` },
                      { id: 'OFFLINE', label: `Offline (${stats.inactive})` },
                    ] as { id: TrackingFilter; label: string }[]
                  ).map((f) => {
                    const active = trackingFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTrackingFilter(f.id)}
                        className="shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors"
                        style={{
                          background: active ? 'var(--cta-bg)' : 'var(--input-bg)',
                          color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                        }}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scrollable Tracking Cards */}
              <div className="glass-scroll min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                {filteredTrackingRoutes.length === 0 ? (
                  <div
                    className="rounded-xl border p-6 text-center text-xs"
                    style={{
                      background: 'var(--admin-card)',
                      borderColor: 'var(--hairline)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    No routes match the current filter.
                  </div>
                ) : (
                  filteredTrackingRoutes.map((route) => {
                    const isSelected = route.id === selectedRouteId;
                    const meta = getRouteStatusMeta(route);
                    const pct = computeRouteProgressPct(route);
                    const originStop = route.stops[0];
                    const lastStop = route.stops[route.stops.length - 1];
                    const originLabel = originStop?.name || route.area;
                    const originTime = originStop?.time || '07:45';
                    const destTime = lastStop?.time || CAMPUS.arrivalTime;
                    const speed = Math.round(route.telemetry?.speed_kmh ?? 0);

                    return (
                      <div
                        key={route.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          setSelectedRouteId(route.id);
                          setSelectedStop(null);
                          setActivityOpen(true);
                          if (window.innerWidth < 1024) {
                            setMobileTrackingPane('MAP');
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedRouteId(route.id);
                            setSelectedStop(null);
                            setActivityOpen(true);
                          }
                        }}
                        className="rounded-xl border p-3.5 text-left transition-[border-color,box-shadow,background-color] duration-200"
                        style={{
                          background: isSelected ? 'var(--admin-card)' : 'var(--admin-card)',
                          borderColor: isSelected ? 'var(--admin-accent)' : 'var(--hairline)',
                          boxShadow: isSelected
                            ? '0 0 0 3px var(--admin-accent-soft)'
                            : '0 1px 2px rgba(0, 0, 0, 0.03)',
                        }}
                      >
                        {/* Top Card Row: #Route ID + Status Pill */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border"
                              style={{
                                background: 'var(--input-bg)',
                                borderColor: 'var(--hairline)',
                                color: isSelected ? 'var(--admin-accent)' : 'var(--text-secondary)',
                              }}
                            >
                              <Bus size={13} />
                            </span>
                            <span className="font-mono-num shrink-0 text-[13px] font-bold">
                              #R{route.shortNo}
                            </span>
                            <span
                              className="truncate text-[11.5px] font-medium"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {route.area}
                            </span>
                          </div>

                          <span
                            className="shrink-0 rounded-md px-2 py-0.5 text-[10.5px] font-semibold"
                            style={{ background: meta.bg, color: meta.fg }}
                          >
                            {route.isMoving && speed > 0 ? `${meta.label} · ${speed} km/h` : meta.label}
                          </span>
                        </div>

                        {/* Middle Progress Track Row (exact Routo visual) */}
                        <div className="mt-3">
                          <div className="relative flex h-5 items-center">
                            {/* Origin dot */}
                            <span
                              className="relative z-10 h-2 w-2 shrink-0 rounded-full"
                              style={{
                                background: route.isLive ? meta.barColor : 'var(--text-muted)',
                              }}
                            />

                            {/* Track Container */}
                            <div className="relative mx-1.5 flex h-[2px] flex-1 items-center">
                              {/* Remaining dashed track */}
                              <div
                                className="w-full border-t border-dashed"
                                style={{ borderColor: 'var(--glass-border-strong)' }}
                              />
                              {/* Completed solid progress */}
                              <div
                                className="absolute left-0 top-0 h-[2px] rounded-full transition-[width] duration-500 ease-out"
                                style={{
                                  width: `${pct}%`,
                                  background: meta.barColor,
                                }}
                              />
                              {/* Moving Bus Badge along Track */}
                              {pct > 0 && (
                                <span
                                  className="absolute top-1/2 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border shadow-sm transition-[left] duration-500 ease-out"
                                  style={{
                                    left: `${pct}%`,
                                    background: 'var(--admin-card)',
                                    borderColor: 'var(--hairline)',
                                    color: meta.barColor,
                                  }}
                                >
                                  <Bus size={11} />
                                </span>
                              )}
                            </div>

                            {/* Destination dot */}
                            <span
                              className="relative z-10 h-2 w-2 shrink-0 rounded-full"
                              style={{ background: 'var(--text-muted)', opacity: 0.6 }}
                            />
                          </div>

                          {/* Origin & Destination Labels */}
                          <div className="mt-1.5 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="truncate text-[11px] font-medium" style={{ color: 'var(--text-primary)' }}>
                                {originLabel}
                              </div>
                              <div className="font-mono-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                Departs {originTime}
                              </div>
                            </div>
                            <div className="shrink-0 text-right">
                              <div className="text-[11px] font-medium" style={{ color: 'var(--text-primary)' }}>
                                {CAMPUS.shortName}
                              </div>
                              <div className="font-mono-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                {destTime}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Bottom Driver & Action Buttons */}
                        <div
                          className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5"
                          style={{ borderColor: 'var(--hairline)' }}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold"
                              style={{
                                background: 'var(--input-bg)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {getInitials(route.driver.name)}
                            </span>
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold leading-tight">
                                {route.driver.name}
                              </div>
                              <div className="font-mono-num truncate text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                                {route.vehicle_no} · {route.stops.length} stops
                              </div>
                            </div>
                          </div>

                          <div
                            className="flex shrink-0 items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <a
                              href={`tel:${route.driver.phone}`}
                              title={`Call ${route.driver.name}`}
                              aria-label={`Call ${route.driver.name}`}
                              className="st-press flex h-7 w-7 items-center justify-center rounded-lg border transition-colors hover:bg-[var(--glass-bg-hover)]"
                              style={{
                                background: 'var(--admin-card)',
                                borderColor: 'var(--hairline)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              <Phone size={12} />
                            </a>
                            <button
                              type="button"
                              onClick={() => setEditingRoute(route)}
                              title={`Edit ${route.route_no}`}
                              aria-label={`Edit ${route.route_no}`}
                              className="st-press flex h-7 w-7 items-center justify-center rounded-lg border transition-colors hover:bg-[var(--glass-bg-hover)]"
                              style={{
                                background: 'var(--admin-card)',
                                borderColor: 'var(--hairline)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              <Edit3 size={12} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* COLUMN 3: FULL-BLEED MAP + FLOATING DRIVER & TIMELINE CARDS */}
            <section
              aria-label="Route Map Inspector"
              className={`relative min-h-0 flex-1 overflow-hidden ${
                mobileTrackingPane === 'MAP' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              <MpBusMap
                routes={routes}
                selectedRoute={selectedRoute}
                selectedStop={selectedStop}
                routeGeometry={routeGeometry}
                showAllBuses={showAllBusesMap}
                mapLayer={mapLayer}
                theme={theme}
                regionSignal={regionSignal}
                zoomSignal={zoomSignal}
                focusCoordSignal={focusCoordSignal}
                userPosition={null}
                hudPadding={false}
                showEndpointPills={true}
                fitPadding={{
                  topLeft: [44, 68],
                  bottomRight: activityOpen ? [334, 88] : [48, 88],
                }}
                fitRouteSeq={fitRouteSeq}
                onSelectRoute={(id) => {
                  setSelectedRouteId(id);
                  setSelectedStop(null);
                  setActivityOpen(true);
                }}
                onSelectStop={handleFocusStopOnMap}
                onZoomChange={setMapZoom}
              />

              {/* Top-Left Map Controls Strip (Layers & Region & All Buses) */}
              <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-wrap items-center gap-1.5">
                <div
                  className="liquid-glass liquid-glass-elevated pointer-events-auto flex items-center gap-0.5 rounded-xl p-1"
                >
                  {(
                    [
                      { id: 'BHOPAL', label: 'Bhopal' },
                      { id: 'MP', label: 'All MP' },
                      { id: 'CAMPUS', label: 'Campus' },
                    ] as { id: MapRegionMode; label: string }[]
                  ).map((r) => {
                    const active = activeRegion === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setActiveRegion(r.id);
                          setRegionSignal((prev) => ({ mode: r.id, seq: prev.seq + 1 }));
                        }}
                        className="rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors"
                        style={{
                          background: active ? 'var(--cta-bg)' : 'transparent',
                          color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                        }}
                      >
                        {r.label}
                      </button>
                    );
                  })}
                </div>

                <div className="liquid-glass liquid-glass-elevated pointer-events-auto flex items-center gap-0.5 rounded-xl p-1">
                  {(['LIGHT', 'DARK', 'SATELLITE'] as MapLayerMode[]).map((l) => {
                    const active = mapLayer === l;
                    return (
                      <button
                        key={l}
                        type="button"
                        onClick={() => onChangeMapLayer(l)}
                        className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors"
                        style={{
                          background: active ? 'var(--cta-bg)' : 'transparent',
                          color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                        }}
                      >
                        {l === 'SATELLITE' ? <Globe size={11} /> : <Layers size={11} />}
                        <span className="hidden sm:inline">{l.charAt(0) + l.slice(1).toLowerCase()}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setShowAllBusesMap((v) => !v)}
                  className="liquid-glass liquid-glass-elevated st-press pointer-events-auto flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold"
                  style={{
                    color: showAllBusesMap ? 'var(--admin-accent)' : 'var(--text-secondary)',
                  }}
                >
                  <Bus size={12} />
                  <span className="hidden sm:inline">
                    {showAllBusesMap ? 'All Buses' : 'Selected Bus'}
                  </span>
                </button>
              </div>

              {/* Top-Right Floating Inspector Cards (Driver + Activity Timeline) */}
              {selectedRoute && (
                <div className="pointer-events-none absolute right-3 top-3 z-10 flex max-h-[calc(100%-76px)] w-[288px] flex-col gap-2.5 sm:w-[306px]">
                  {/* Floating Card 1: Driver & Unit */}
                  <div
                    key={`drv-card-${selectedRoute.id}`}
                    className="liquid-glass liquid-glass-elevated st-panel-slide pointer-events-auto shrink-0 rounded-2xl p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                          style={{
                            background: 'var(--input-bg)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {getInitials(selectedRoute.driver.name)}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[13.5px] font-bold leading-tight">
                            {selectedRoute.driver.name}
                          </div>
                          <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            Driver · R{selectedRoute.shortNo} · {selectedRoute.area}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setEditingRoute(selectedRoute)}
                        title="Edit route"
                        aria-label="Edit route"
                        className="st-press flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors hover:bg-[var(--glass-bg-hover)]"
                        style={{
                          borderColor: 'var(--hairline)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <Edit3 size={12} />
                      </button>
                    </div>

                    <div className="mt-3 space-y-1.5">
                      {/* Vehicle & Route Plate Row */}
                      <div
                        className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs"
                        style={{ background: 'var(--input-bg)' }}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <Bus size={13} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
                          <span className="font-mono-num truncate font-medium">
                            {selectedRoute.vehicle_no} · R{selectedRoute.shortNo}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              `trk-veh-${selectedRoute.id}`,
                              'Vehicle no.',
                              selectedRoute.vehicle_no
                            )
                          }
                          aria-label="Copy vehicle registration"
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-[var(--glass-bg-hover)]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {copiedKey === `trk-veh-${selectedRoute.id}` ? (
                            <Check size={12} style={{ color: 'var(--accent-live)' }} />
                          ) : (
                            <Copy size={12} />
                          )}
                        </button>
                      </div>

                      {/* Driver Phone Row */}
                      <div
                        className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs"
                        style={{ background: 'var(--input-bg)' }}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <Phone size={13} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
                          <a
                            href={`tel:${selectedRoute.driver.phone}`}
                            className="font-mono-num truncate font-medium hover:underline"
                          >
                            {selectedRoute.driver.phone}
                          </a>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              `trk-ph-${selectedRoute.id}`,
                              'Driver phone',
                              selectedRoute.driver.phone
                            )
                          }
                          aria-label="Copy driver phone"
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-[var(--glass-bg-hover)]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {copiedKey === `trk-ph-${selectedRoute.id}` ? (
                            <Check size={12} style={{ color: 'var(--accent-live)' }} />
                          ) : (
                            <Copy size={12} />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Floating Card 2: Activity / Stop Timeline */}
                  {activityOpen ? (
                    <div className="liquid-glass liquid-glass-elevated st-panel-slide pointer-events-auto flex min-h-0 flex-col rounded-2xl p-3.5">
                      <div className="flex shrink-0 items-center justify-between gap-2 pb-2.5">
                        <span className="font-display text-[13.5px] font-bold">
                          Route Activity
                        </span>
                        <div className="flex items-center gap-1.5">
                          <kbd
                            className="font-mono-num rounded px-1.5 py-0.5 text-[10px] font-semibold"
                            style={{
                              background: 'var(--input-bg)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            esc
                          </kbd>
                          <button
                            type="button"
                            onClick={() => setActivityOpen(false)}
                            aria-label="Hide route activity"
                            className="flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-[var(--glass-bg-hover)]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      </div>

                      {/* Quick Dispatch Note / Advisory input */}
                      <form onSubmit={handleQuickDispatchNote} className="mb-3 shrink-0">
                        <div
                          className="flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5"
                          style={{
                            background: 'var(--input-bg)',
                            borderColor: 'var(--hairline)',
                          }}
                        >
                          <input
                            type="text"
                            value={quickNote}
                            onChange={(e) => setQuickNote(e.target.value)}
                            placeholder={`Post notice for R${selectedRoute.shortNo}…`}
                            className="w-full min-w-0 bg-transparent text-xs outline-none placeholder:text-[var(--text-muted)]"
                            style={{ color: 'var(--text-primary)' }}
                          />
                          {quickNote.trim() && (
                            <button
                              type="submit"
                              aria-label="Publish notice"
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white"
                              style={{ background: 'var(--admin-accent)' }}
                            >
                              <Send size={11} />
                            </button>
                          )}
                        </div>
                      </form>

                      {/* Stop Timeline */}
                      <div className="glass-scroll min-h-0 flex-1 overflow-y-auto pr-0.5">
                        {selectedRouteStops.length === 0 ? (
                          <div
                            className="rounded-xl p-3 text-center text-[11.5px]"
                            style={{ background: 'var(--input-bg)', color: 'var(--text-muted)' }}
                          >
                            Express route — direct GPS tracking without fixed stops.
                          </div>
                        ) : (
                          <div className="relative pl-4">
                            <div
                              className="absolute bottom-3 left-[5px] top-2.5 w-[1.5px]"
                              style={{ background: 'var(--glass-border)' }}
                            />
                            {displayedTimelineStops.map(({ stop, idx, isGap }) => {
                              const isFirst = idx === 0;
                              const isActive =
                                selectedStop?.s_no === stop.s_no &&
                                selectedStop?.name === stop.name;

                              return (
                                <React.Fragment key={`${stop.s_no}-${stop.name}`}>
                                  {isGap && collapsedMiddleStopsCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setShowAllStops(true)}
                                      className="my-1 ml-1 text-[11px] font-medium transition-opacity hover:opacity-80"
                                      style={{ color: 'var(--text-muted)' }}
                                    >
                                      Show {collapsedMiddleStopsCount} more stops
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleFocusStopOnMap(stop)}
                                    className="group relative flex w-full items-start justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--glass-bg-hover)]"
                                    style={{
                                      background: isActive ? 'var(--admin-accent-soft)' : undefined,
                                    }}
                                  >
                                    <span
                                      className="absolute -left-[14px] top-2.5 h-2.5 w-2.5 rounded-full border-2"
                                      style={{
                                        background: isFirst
                                          ? 'var(--accent-live)'
                                          : isActive
                                          ? 'var(--admin-accent)'
                                          : 'var(--admin-card)',
                                        borderColor: isFirst
                                          ? 'var(--accent-live)'
                                          : isActive
                                          ? 'var(--admin-accent)'
                                          : 'var(--text-muted)',
                                      }}
                                    />
                                    <div className="min-w-0">
                                      <div className="truncate text-xs font-semibold leading-snug">
                                        {stop.name}
                                      </div>
                                      <div className="font-mono-num text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                                        Stop #{stop.s_no} · {stop.time}
                                      </div>
                                    </div>
                                  </button>
                                </React.Fragment>
                              );
                            })}

                            {showAllStops && collapsedMiddleStopsCount > 0 && (
                              <button
                                type="button"
                                onClick={() => setShowAllStops(false)}
                                className="mt-1 ml-1 text-[11px] font-medium transition-opacity hover:opacity-80"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                Show fewer stops
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setActivityOpen(true)}
                      className="liquid-pill st-press pointer-events-auto self-end rounded-xl px-3 py-1.5 text-xs font-semibold"
                    >
                      Show Route Activity
                    </button>
                  )}
                </div>
              )}

              {/* Bottom-Right Map Zoom & Locate Bar (matches screenshot pill) */}
              <div className="liquid-glass liquid-glass-elevated pointer-events-auto absolute bottom-3 right-3 z-10 flex items-center gap-0.5 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => setFitRouteSeq((s) => s + 1)}
                  title="Fit selected route on map"
                  aria-label="Fit selected route on map"
                  className="st-press flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--glass-bg-hover)]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Crosshair size={14} />
                </button>
                <div className="mx-0.5 h-4 w-px" style={{ background: 'var(--hairline)' }} />
                <button
                  type="button"
                  onClick={() => setZoomSignal((prev) => ({ delta: -1, seq: prev.seq + 1 }))}
                  title="Zoom out"
                  aria-label="Zoom out"
                  className="st-press flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--glass-bg-hover)]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Minus size={13} />
                </button>
                <span
                  className="font-mono-num min-w-[44px] text-center text-[11.5px] font-semibold tabular"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {zoomPercent}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomSignal((prev) => ({ delta: 1, seq: prev.seq + 1 }))}
                  title="Zoom in"
                  aria-label="Zoom in"
                  className="st-press flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--glass-bg-hover)]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Plus size={13} />
                </button>
              </div>
            </section>
          </div>
        ) : (
          /* ================= OTHER ADMIN SECTIONS (OVERVIEW, FLEET, TELEMETRY, DRIVERS, ADVISORIES) ================= */
          <main className="glass-scroll min-h-0 flex-1 overflow-y-auto p-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:p-5">
            {/* ================= OVERVIEW ================= */}
            {section === 'OVERVIEW' && (
              <div key="sec-overview" className="st-view-enter space-y-4">
                {qLower && (
                  <div
                    className="rounded-xl border p-3.5"
                    style={{
                      background: 'var(--admin-card)',
                      borderColor: 'var(--admin-accent)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold">
                        Search results for &ldquo;{query.trim()}&rdquo; ({overviewSearchMatches.length}
                        {overviewSearchMatches.length === 6 ? '+' : ''})
                      </span>
                      <button
                        type="button"
                        onClick={() => setSection('FLEET')}
                        className="text-xs font-semibold underline-offset-4 hover:underline"
                        style={{ color: 'var(--admin-accent)' }}
                      >
                        View all routes →
                      </button>
                    </div>
                    {overviewSearchMatches.length === 0 ? (
                      <p className="mt-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                        No matching route, vehicle, stop, or driver found.
                      </p>
                    ) : (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {overviewSearchMatches.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => handleInspectOnTracking(r)}
                            className="glass-subcard st-press flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors hover:bg-[var(--glass-bg-hover)]"
                          >
                            <span
                              className="font-mono-num rounded px-1.5 py-0.5 text-[10px] font-bold"
                              style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                            >
                              R{r.shortNo}
                            </span>
                            <span className="font-medium">{r.area}</span>
                            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              · {r.driver.name}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 4 Clickable KPI Cards */}
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => {
                      setFleetFilter('ALL');
                      setSection('FLEET');
                    }}
                    className="st-press rounded-xl border p-4 text-left transition-colors hover:bg-[var(--admin-card-hover)]"
                    style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                        Total Routes
                      </span>
                      <Bus size={14} style={{ color: 'var(--text-muted)' }} />
                    </div>
                    <div className="font-mono-num mt-1.5 text-2xl font-bold tabular">
                      {stats.total}
                    </div>
                    <div className="mt-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {stats.totalStops} scheduled stops
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTelemetryFilter('FRESH');
                      setSection('TELEMETRY');
                    }}
                    className="st-press rounded-xl border p-4 text-left transition-colors hover:bg-[var(--admin-card-hover)]"
                    style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                        GPS Online
                      </span>
                      <span className="h-2 w-2 rounded-full" style={{ background: 'var(--admin-accent)' }} />
                    </div>
                    <div className="font-mono-num mt-1.5 text-2xl font-bold tabular">
                      {stats.live}
                    </div>
                    <div className="mt-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {stats.livePct}% of fleet reporting
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTrackingFilter('MOVING');
                      setSection('TRACKING');
                    }}
                    className="st-press rounded-xl border p-4 text-left transition-colors hover:bg-[var(--admin-card-hover)]"
                    style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                        In Transit
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full ${stats.moving > 0 ? 'animate-live-dot' : ''}`}
                        style={{ background: 'var(--accent-live)' }}
                      />
                    </div>
                    <div className="font-mono-num mt-1.5 text-2xl font-bold tabular">
                      {stats.moving}
                    </div>
                    <div className="mt-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {stats.moving > 0 ? `Avg ${stats.avgSpeed} km/h` : `${stats.stoppedOrIdle} idle`}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFleetFilter('INACTIVE');
                      setSection('FLEET');
                    }}
                    className="st-press rounded-xl border p-4 text-left transition-colors hover:bg-[var(--admin-card-hover)]"
                    style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                        Offline
                      </span>
                      <AlertTriangle
                        size={14}
                        style={{ color: stats.inactive > 0 ? 'var(--accent-warn)' : 'var(--text-muted)' }}
                      />
                    </div>
                    <div className="font-mono-num mt-1.5 text-2xl font-bold tabular">
                      {stats.inactive}
                    </div>
                    <div className="mt-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {advisories.length} active advisories
                    </div>
                  </button>
                </div>

                {/* Fleet Status Bar */}
                <div
                  className="rounded-xl border p-4"
                  style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold">Fleet Status</div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ background: 'var(--accent-live)' }} />
                        Moving ({stats.moving})
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ background: 'var(--admin-accent)' }} />
                        Idle ({stats.stoppedOrIdle})
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ background: 'var(--text-muted)' }} />
                        Offline ({stats.inactive})
                      </span>
                    </div>
                  </div>
                  <div
                    className="mt-2.5 flex h-2 w-full overflow-hidden rounded-full"
                    style={{ background: 'var(--input-bg)' }}
                  >
                    <div
                      className="h-full transition-[width] duration-500"
                      style={{
                        width: `${(stats.moving / Math.max(1, stats.total)) * 100}%`,
                        background: 'var(--accent-live)',
                      }}
                    />
                    <div
                      className="h-full transition-[width] duration-500"
                      style={{
                        width: `${(stats.stoppedOrIdle / Math.max(1, stats.total)) * 100}%`,
                        background: 'var(--admin-accent)',
                      }}
                    />
                    <div
                      className="h-full transition-[width] duration-500"
                      style={{
                        width: `${(stats.inactive / Math.max(1, stats.total)) * 100}%`,
                        background: 'var(--text-muted)',
                        opacity: 0.4,
                      }}
                    />
                  </div>
                </div>

                {/* Overview Map + Route Card */}
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                  <div
                    className="relative h-[280px] overflow-hidden rounded-xl border sm:h-[360px] xl:col-span-2 xl:h-[400px]"
                    style={{ borderColor: 'var(--hairline)' }}
                  >
                    <MpBusMap
                      routes={routes}
                      selectedRoute={selectedRoute}
                      selectedStop={selectedStop}
                      routeGeometry={routeGeometry}
                      showAllBuses={true}
                      mapLayer={mapLayer}
                      theme={theme}
                      regionSignal={regionSignal}
                      zoomSignal={zoomSignal}
                      focusCoordSignal={focusCoordSignal}
                      userPosition={null}
                      hudPadding={false}
                      showEndpointPills={true}
                      fitRouteSeq={fitRouteSeq}
                      onSelectRoute={(id) => {
                        setSelectedRouteId(id);
                        setSelectedStop(null);
                      }}
                      onSelectStop={handleFocusStopOnMap}
                      onZoomChange={setMapZoom}
                    />
                  </div>

                  <div
                    className="flex flex-col justify-between rounded-xl border p-4 xl:h-[400px]"
                    style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                  >
                    {selectedRoute ? (
                      <>
                        <div className="glass-scroll min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="font-mono-num rounded-md px-2 py-0.5 text-xs font-bold"
                                  style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                                >
                                  R{selectedRoute.shortNo}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => cycleSelectedRoute(-1)}
                                  aria-label="Previous route"
                                  className="flex h-6 w-6 items-center justify-center rounded-md border"
                                  style={{ borderColor: 'var(--hairline)' }}
                                >
                                  <ChevronLeft size={12} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => cycleSelectedRoute(1)}
                                  aria-label="Next route"
                                  className="flex h-6 w-6 items-center justify-center rounded-md border"
                                  style={{ borderColor: 'var(--hairline)' }}
                                >
                                  <ChevronRight size={12} />
                                </button>
                              </div>
                              <h3 className="font-display mt-2 truncate text-base font-bold">
                                {selectedRoute.area}
                              </h3>
                              <div className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
                                {selectedRoute.vehicle_no} · {selectedRoute.stops.length} stops
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono-num text-lg font-bold tabular">
                                {Math.round(selectedRoute.telemetry?.speed_kmh ?? 0)}{' '}
                                <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
                                  km/h
                                </span>
                              </div>
                            </div>
                          </div>

                          <div
                            className="space-y-1.5 rounded-lg p-3 text-xs"
                            style={{ background: 'var(--input-bg)' }}
                          >
                            <div className="flex items-center justify-between">
                              <span style={{ color: 'var(--text-muted)' }}>Driver</span>
                              <span className="font-semibold">{selectedRoute.driver.name}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span style={{ color: 'var(--text-muted)' }}>Phone</span>
                              <a
                                href={`tel:${selectedRoute.driver.phone}`}
                                className="font-mono-num font-semibold"
                                style={{ color: 'var(--admin-accent)' }}
                              >
                                {selectedRoute.driver.phone}
                              </a>
                            </div>
                          </div>

                          {selectedRoute.stops.length > 0 && (
                            <div className="space-y-1">
                              {selectedRoute.stops.slice(0, 5).map((st, idx) => (
                                <div key={`${st.name}-${idx}`} className="flex items-center justify-between text-[11px]">
                                  <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                                    {idx + 1}. {st.name}
                                  </span>
                                  <span className="font-mono-num shrink-0" style={{ color: 'var(--text-muted)' }}>
                                    {st.time}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div
                          className="mt-3 flex shrink-0 items-center gap-2 border-t pt-3"
                          style={{ borderColor: 'var(--hairline)' }}
                        >
                          <button
                            type="button"
                            onClick={() => handleInspectOnTracking(selectedRoute)}
                            className="uber-cta st-press flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs"
                          >
                            <Compass size={13} />
                            <span>Open in Tracking</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingRoute(selectedRoute)}
                            aria-label="Edit route"
                            className="st-press flex h-8 w-8 items-center justify-center rounded-lg border"
                            style={{ borderColor: 'var(--hairline)' }}
                          >
                            <Edit3 size={13} />
                          </button>
                        </div>
                      </>
                    ) : null}
                  </div>
                </div>

                {/* Bottom Quick Operations */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div
                    className="rounded-xl border p-4"
                    style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-semibold">Recent Advisories</div>
                      <button
                        type="button"
                        onClick={() => setSection('ADVISORIES')}
                        className="text-xs font-semibold hover:underline"
                        style={{ color: 'var(--admin-accent)' }}
                      >
                        Manage ({advisories.length})
                      </button>
                    </div>
                    <div className="mt-3 space-y-2">
                      {advisories.slice(0, 3).map((adv) => (
                        <div
                          key={adv.id}
                          className="flex items-start justify-between gap-3 rounded-lg p-3"
                          style={{ background: 'var(--input-bg)' }}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-semibold">
                              {adv.severity === 'warning' ? (
                                <AlertTriangle size={13} style={{ color: 'var(--accent-warn)' }} />
                              ) : (
                                <Info size={13} style={{ color: 'var(--admin-accent)' }} />
                              )}
                              <span className="truncate">{adv.title}</span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                              {adv.detail}
                            </p>
                          </div>
                          <span className="shrink-0 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                            {adv.timeAgo}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div
                    className="flex flex-col justify-between rounded-xl border p-4"
                    style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                  >
                    <div>
                      <div className="text-xs font-semibold">Fleet Import &amp; Export</div>
                      <p className="mt-1 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                        Import routes from .xlsx / .csv sheets, export active schedules, or add a new corridor.
                      </p>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setShowExcelImport(true)}
                        className="st-press flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                        style={{ borderColor: 'var(--hairline)' }}
                      >
                        <FileSpreadsheet size={14} style={{ color: 'var(--accent-live)' }} />
                        <span>Import Excel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingRoute(null)}
                        className="st-press flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                        style={{ borderColor: 'var(--hairline)' }}
                      >
                        <Plus size={14} style={{ color: 'var(--admin-accent)' }} />
                        <span>New Route</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          exportRoutesToExcel(rawRoutes);
                          onShowToast(`Exported ${rawRoutes.length} routes to Excel (.xlsx)`, 'live');
                        }}
                        className="st-press flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                        style={{ borderColor: 'var(--hairline)' }}
                      >
                        <Download size={14} />
                        <span>Export Excel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          downloadSampleRoutesExcel();
                          onShowToast('Downloaded starter Excel template', 'live');
                        }}
                        className="st-press flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                        style={{ borderColor: 'var(--hairline)' }}
                      >
                        <Download size={14} style={{ color: 'var(--admin-accent)' }} />
                        <span>Template .xlsx</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ================= FLEET & ROUTES DIRECTORY ================= */}
            {section === 'FLEET' && (
              <div key="sec-fleet" className="st-view-enter space-y-4">
                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
                  style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                >
                  <div>
                    <h2 className="font-display text-base font-bold tracking-tight">
                      Routes &amp; Fleet Directory
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Showing {filteredRoutes.length} of {routes.length} routes
                      {selectedIds.size > 0 ? ` · ${selectedIds.size} selected` : ''}
                    </p>
                  </div>

                  <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                    <button
                      type="button"
                      onClick={() => setShowExcelImport(true)}
                      className="st-press flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                      style={{ borderColor: 'var(--hairline)' }}
                    >
                      <Upload size={13} style={{ color: 'var(--accent-live)' }} />
                      <span>Import Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadSampleRoutesExcel();
                        onShowToast('Downloaded starter Excel template', 'live');
                      }}
                      className="st-press flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                      style={{ borderColor: 'var(--hairline)' }}
                    >
                      <FileSpreadsheet size={13} style={{ color: 'var(--admin-accent)' }} />
                      <span>Template</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportRoutesToExcel(rawRoutes);
                        onShowToast(`Exported ${rawRoutes.length} routes to Excel (.xlsx)`, 'live');
                      }}
                      className="st-press flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                      style={{ borderColor: 'var(--hairline)' }}
                    >
                      <Download size={13} />
                      <span>Export Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingRoute(null)}
                      className="uber-cta st-press col-span-2 flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs sm:col-span-1"
                    >
                      <Plus size={14} />
                      <span>Add Route</span>
                    </button>
                  </div>
                </div>

                {/* Filter chips + Sort control */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="glass-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-1">
                    {(
                      [
                        { id: 'ALL', label: `All (${stats.total})` },
                        { id: 'MOVING', label: `Moving (${stats.moving})` },
                        { id: 'LIVE', label: `Live GPS (${stats.live})` },
                        { id: 'INACTIVE', label: `Offline (${stats.inactive})` },
                        { id: 'NO_STOPS', label: `Direct (${stats.noStops})` },
                      ] as { id: FleetFilter; label: string }[]
                    ).map((f) => {
                      const active = fleetFilter === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setFleetFilter(f.id)}
                          className="st-press shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
                          style={{
                            background: active ? 'var(--cta-bg)' : 'var(--admin-card)',
                            color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                            border: `1px solid ${active ? 'transparent' : 'var(--hairline)'}`,
                          }}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>

                  <label
                    className="flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
                    style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                  >
                    <ArrowUpDown size={12} style={{ color: 'var(--text-muted)' }} />
                    <select
                      aria-label="Sort routes"
                      value={fleetSort}
                      onChange={(e) => setFleetSort(e.target.value as FleetSort)}
                      className="bg-transparent text-xs font-medium outline-none"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <option value="ROUTE_NO">Route #</option>
                      <option value="AREA">Area A–Z</option>
                      <option value="MOVING_FIRST">Moving First</option>
                      <option value="MOST_STOPS">Most Stops</option>
                    </select>
                  </label>
                </div>

                {/* Sticky Bulk Selection Toolbar */}
                {selectedIds.size > 0 && (
                  <div
                    className="st-pop-in sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-4 py-2.5 shadow-sm"
                    style={{
                      background: 'var(--admin-card)',
                      borderColor: 'var(--admin-accent)',
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="font-mono-num flex h-6 items-center rounded-md px-2.5 text-[11px] font-semibold"
                        style={{
                          background: 'var(--admin-accent-soft)',
                          color: 'var(--admin-accent)',
                        }}
                      >
                        {selectedIds.size} route{selectedIds.size === 1 ? '' : 's'} selected
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedIds(new Set());
                          setConfirmBulkDelete(false);
                        }}
                        className="text-xs font-medium underline-offset-4 hover:underline"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        Clear
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {confirmBulkDelete ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteRoutes(Array.from(selectedIds));
                              setSelectedIds(new Set());
                              setConfirmBulkDelete(false);
                            }}
                            className="st-press flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white"
                            style={{ background: 'var(--accent-danger)' }}
                          >
                            <Trash2 size={13} />
                            <span>Confirm Delete ({selectedIds.size})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmBulkDelete(false)}
                            className="rounded-lg border px-3 py-1.5 text-xs font-semibold"
                            style={{ borderColor: 'var(--hairline)' }}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmBulkDelete(true)}
                          className="st-press flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white"
                          style={{ background: 'var(--accent-danger)' }}
                        >
                          <Trash2 size={13} />
                          <span>Delete Selected ({selectedIds.size})</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Routes Table/List with Shift+Click Tick-Mark Multi-Select */}
                <div
                  className="divide-y overflow-hidden rounded-xl border"
                  style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                >
                  {filteredRoutes.length > 0 && (
                    <div
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                      style={{ background: 'var(--input-bg)', borderColor: 'var(--hairline)' }}
                    >
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={allFilteredSelected ? true : someFilteredSelected ? 'mixed' : false}
                        onClick={toggleSelectAllFiltered}
                        className="flex items-center gap-2.5 py-0.5 font-medium"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <span
                          className="flex h-5 w-5 items-center justify-center rounded-md border transition-colors"
                          style={{
                            background:
                              allFilteredSelected || someFilteredSelected
                                ? 'var(--admin-accent)'
                                : 'var(--admin-card)',
                            borderColor:
                              allFilteredSelected || someFilteredSelected
                                ? 'var(--admin-accent)'
                                : 'var(--glass-border-strong)',
                            color: '#fff',
                          }}
                        >
                          {allFilteredSelected ? (
                            <Check size={12} strokeWidth={3} />
                          ) : someFilteredSelected ? (
                            <Minus size={12} strokeWidth={3} />
                          ) : null}
                        </span>
                        <span>
                          {allFilteredSelected
                            ? `Deselect all (${filteredRoutes.length})`
                            : `Select all (${filteredRoutes.length})`}
                        </span>
                      </button>
                      <span className="hidden text-[11px] sm:inline" style={{ color: 'var(--text-muted)' }}>
                        Hold Shift + click for range selection
                      </span>
                    </div>
                  )}

                  {filteredRoutes.length === 0 ? (
                    <div className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      No routes match the current filter.
                    </div>
                  ) : (
                    filteredRoutes.map((route, idx) => {
                      const isDeleting = confirmDeleteRouteId === route.id;
                      const isTicked = selectedIds.has(route.id);
                      const meta = getRouteStatusMeta(route);
                      return (
                        <div
                          key={route.id}
                          className="flex flex-col justify-between gap-2.5 px-4 py-3 transition-colors hover:bg-[var(--glass-bg-hover)] sm:flex-row sm:items-center sm:gap-3"
                          style={{
                            borderColor: 'var(--hairline)',
                            background: isTicked ? 'var(--admin-accent-soft)' : undefined,
                          }}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={isTicked}
                              aria-label={`Select ${route.route_no}`}
                              onClick={(e) => toggleSelectRoute(route.id, idx, e.shiftKey)}
                              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors"
                              style={{
                                background: isTicked ? 'var(--admin-accent)' : 'var(--input-bg)',
                                borderColor: isTicked
                                  ? 'var(--admin-accent)'
                                  : 'var(--glass-border-strong)',
                                color: '#fff',
                              }}
                            >
                              {isTicked && <Check size={12} strokeWidth={3} />}
                            </button>

                            <span
                              className="font-mono-num flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-xs font-bold"
                              style={{
                                background: 'var(--input-bg)',
                                borderColor: 'var(--hairline)',
                              }}
                            >
                              R{route.shortNo}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-sm font-semibold">{route.area}</span>
                                <span
                                  className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                                  style={{ background: meta.bg, color: meta.fg }}
                                >
                                  {meta.label}
                                  {route.isMoving && route.telemetry?.speed_kmh
                                    ? ` · ${Math.round(route.telemetry.speed_kmh)} km/h`
                                    : ''}
                                </span>
                              </div>
                              <div className="font-mono-num mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {route.vehicle_no} · {route.stops.length} stops · {route.driver.name} ({route.driver.phone})
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() => handleInspectOnTracking(route)}
                              className="st-press flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                              style={{ borderColor: 'var(--hairline)' }}
                            >
                              <MapPin size={12} style={{ color: 'var(--admin-accent)' }} />
                              <span>Track</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setEditingRoute(route)}
                              className="st-press flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                              style={{ borderColor: 'var(--hairline)' }}
                            >
                              <Edit3 size={12} />
                              <span>Edit</span>
                            </button>

                            {isDeleting ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteRoutes([route.id]);
                                    setConfirmDeleteRouteId(null);
                                  }}
                                  className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-white"
                                  style={{ background: 'var(--accent-danger)' }}
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteRouteId(null)}
                                  className="rounded-lg px-2 py-1.5 text-[11px] font-semibold"
                                  style={{
                                    background: 'var(--input-bg)',
                                    color: 'var(--text-secondary)',
                                  }}
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRouteId(route.id)}
                                aria-label={`Delete ${route.route_no}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-red-500/15"
                                style={{ color: 'var(--accent-danger)' }}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* ================= LIVE TELEMETRY ================= */}
            {section === 'TELEMETRY' && (
              <div key="sec-telemetry" className="st-view-enter space-y-4">
                <div
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
                  style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                >
                  <div>
                    <h2 className="font-display text-base font-bold tracking-tight">
                      Live GPS Telemetry Feed
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {isStreamLive ? 'Live SSE stream active' : 'Snapshot sync'} · Last synced {lastSyncLabel}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onRefreshTelemetry}
                      className="st-press flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                      style={{ borderColor: 'var(--hairline)' }}
                    >
                      <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
                      <span>Refresh GPS</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportTelemetryCsv}
                      className="uber-cta st-press flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs"
                    >
                      <Download size={13} />
                      <span>Export CSV</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'ALL', label: `All (${stats.total})` },
                      { id: 'FRESH', label: `Online (${stats.live})` },
                      { id: 'MOVING', label: `Moving (${stats.moving})` },
                      { id: 'INACTIVE', label: `Offline (${stats.inactive})` },
                    ] as { id: TelemetryFilter; label: string }[]
                  ).map((f) => {
                    const active = telemetryFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTelemetryFilter(f.id)}
                        className="st-press rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors"
                        style={{
                          background: active ? 'var(--cta-bg)' : 'var(--admin-card)',
                          color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                          border: `1px solid ${active ? 'transparent' : 'var(--hairline)'}`,
                        }}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {filteredTelemetry.map((r) => {
                    const tel = r.telemetry;
                    const meta = getRouteStatusMeta(r);
                    return (
                      <div
                        key={r.id}
                        className="flex flex-col justify-between gap-3 rounded-xl border p-4"
                        style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className="font-mono-num rounded-md px-2 py-0.5 text-[11px] font-bold"
                                style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                              >
                                R{r.shortNo}
                              </span>
                              <span className="truncate text-sm font-semibold">{r.area}</span>
                            </div>
                            <div className="font-mono-num mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {r.vehicle_no} · {r.driver.name}
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="font-mono-num text-base font-bold tabular">
                              {Math.round(tel?.speed_kmh ?? 0)}{' '}
                              <span className="text-[11px] font-normal" style={{ color: 'var(--text-muted)' }}>
                                km/h
                              </span>
                            </div>
                            <span
                              className="inline-block rounded-md px-2 py-0.5 text-[10px] font-semibold"
                              style={{ background: meta.bg, color: meta.fg }}
                            >
                              {tel?.status || 'Offline'} · {tel?.freshness || 'N/A'}
                            </span>
                          </div>
                        </div>

                        {tel?.location && (
                          <div
                            className="rounded-lg px-3 py-2 text-[11.5px] leading-relaxed"
                            style={{ background: 'var(--input-bg)', color: 'var(--text-secondary)' }}
                          >
                            {tel.location}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono-num" style={{ color: 'var(--text-muted)' }}>
                            {tel
                              ? `${tel.lat.toFixed(4)}, ${tel.lng.toFixed(4)} · ${Math.round(tel.heading)}° · ${tel.data_inserted_time}`
                              : 'No telemetry packet'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleInspectOnTracking(r)}
                            className="font-semibold underline underline-offset-4"
                            style={{ color: 'var(--admin-accent)' }}
                          >
                            Open in Tracking
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ================= DRIVERS & TRANSPORT DESK ================= */}
            {section === 'DRIVERS' && (
              <div key="sec-drivers" className="st-view-enter grid grid-cols-1 gap-4 xl:grid-cols-3">
                <div
                  className="overflow-hidden rounded-xl border xl:col-span-2"
                  style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                >
                  <div className="border-b px-5 py-4" style={{ borderColor: 'var(--hairline)' }}>
                    <h2 className="font-display text-base font-bold tracking-tight">
                      Assigned Drivers ({filteredDrivers.length})
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Update driver assignments and contact numbers
                    </p>
                  </div>

                  <div className="divide-y" style={{ borderColor: 'var(--hairline)' }}>
                    {filteredDrivers.map((r) => {
                      const copyId = `drv-${r.id}`;
                      return (
                        <div
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-[var(--glass-bg-hover)]"
                          style={{ borderColor: 'var(--hairline)' }}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold"
                              style={{ background: 'var(--input-bg)', color: 'var(--text-secondary)' }}
                            >
                              {getInitials(r.driver.name)}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold">{r.driver.name}</span>
                                <span
                                  className="font-mono-num rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                                  style={{ background: 'var(--input-bg)' }}
                                >
                                  R{r.shortNo}
                                </span>
                              </div>
                              <div className="font-mono-num mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {r.driver.phone} · {r.area} · {r.vehicle_no}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopy(copyId, 'Driver phone', r.driver.phone)}
                              className="st-press flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                              style={{ borderColor: 'var(--hairline)' }}
                            >
                              {copiedKey === copyId ? (
                                <Check size={12} style={{ color: 'var(--accent-live)' }} />
                              ) : (
                                <Copy size={12} />
                              )}
                              <span>Copy</span>
                            </button>
                            <a
                              href={`tel:${r.driver.phone}`}
                              className="st-press flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                              style={{ borderColor: 'var(--hairline)' }}
                            >
                              <Phone size={12} style={{ color: 'var(--accent-live)' }} />
                              <span>Call</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => setEditingRoute(r)}
                              className="st-press flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                              style={{ borderColor: 'var(--hairline)' }}
                            >
                              <Edit3 size={12} />
                              <span>Edit</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Supervision Contacts */}
                <div className="space-y-4">
                  <div
                    className="rounded-xl border p-4"
                    style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                  >
                    <h3 className="font-display text-sm font-bold tracking-tight">
                      Supervision Desk
                    </h3>
                    <p className="mt-0.5 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                      Route supervision and dispatch contacts
                    </p>

                    <div className="mt-3 space-y-2.5">
                      {helpdeskContacts.map((c, idx) => (
                        <div
                          key={`${c.phone}-${idx}`}
                          className="rounded-lg p-3"
                          style={{ background: 'var(--input-bg)' }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--admin-accent)' }}>
                                {c.role}
                              </div>
                              <div className="text-xs font-semibold">{c.name}</div>
                              <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                                {c.subtitle}
                              </div>
                              <div className="font-mono-num mt-1 text-xs font-semibold">{c.phone}</div>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingHdIdx(idx);
                                  setHdRole(c.role);
                                  setHdName(c.name);
                                  setHdSubtitle(c.subtitle);
                                  setHdPhone(c.phone);
                                }}
                                aria-label="Edit supervision contact"
                                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[var(--glass-bg-hover)]"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                <Edit3 size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onSaveHelpdesk(helpdeskContacts.filter((_, i) => i !== idx));
                                  onShowToast('Contact removed', 'info');
                                }}
                                aria-label="Delete supervision contact"
                                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-red-500/15"
                                style={{ color: 'var(--accent-danger)' }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <form
                    onSubmit={handleSubmitHelpdesk}
                    className="space-y-2.5 rounded-xl border p-4"
                    style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">
                        {editingHdIdx !== null ? 'Edit Contact' : 'Add Supervision Contact'}
                      </span>
                      {editingHdIdx !== null && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingHdIdx(null);
                            setHdRole('');
                            setHdName('');
                            setHdSubtitle('');
                            setHdPhone('');
                          }}
                          className="text-[11px] underline"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={hdRole}
                      onChange={(e) => setHdRole(e.target.value)}
                      placeholder="Role (e.g. Route Coordinator)"
                      className="glass-input w-full rounded-lg px-3 py-2 text-base sm:text-xs"
                    />
                    <input
                      type="text"
                      value={hdName}
                      onChange={(e) => setHdName(e.target.value)}
                      placeholder="Full Name"
                      className="glass-input w-full rounded-lg px-3 py-2 text-base sm:text-xs"
                    />
                    <input
                      type="text"
                      value={hdSubtitle}
                      onChange={(e) => setHdSubtitle(e.target.value)}
                      placeholder="Subtitle / Shift"
                      className="glass-input w-full rounded-lg px-3 py-2 text-base sm:text-xs"
                    />
                    <input
                      type="tel"
                      value={hdPhone}
                      onChange={(e) => setHdPhone(e.target.value)}
                      placeholder="Phone Number"
                      className="glass-input font-mono-num w-full rounded-lg px-3 py-2 text-base sm:text-xs"
                    />
                    <button
                      type="submit"
                      className="uber-cta st-press w-full rounded-lg py-2 text-xs"
                    >
                      {editingHdIdx !== null ? 'Update Contact' : 'Add Contact'}
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* ================= ADVISORIES ================= */}
            {section === 'ADVISORIES' && (
              <div key="sec-advisories" className="st-view-enter grid grid-cols-1 gap-4 lg:grid-cols-3">
                <form
                  onSubmit={handleSubmitAdvisory}
                  className="h-fit space-y-3 rounded-xl border p-4 sm:p-5"
                  style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-bold tracking-tight">
                        {editingAdvId ? 'Edit Advisory' : 'Publish Advisory'}
                      </h2>
                      <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                        Post route diversions or schedule notices
                      </p>
                    </div>
                    {editingAdvId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAdvId(null);
                          setAdvTitle('');
                          setAdvDetail('');
                          setAdvRouteHint('');
                        }}
                        className="text-xs underline"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Cancel
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Headline
                    </label>
                    <input
                      type="text"
                      value={advTitle}
                      onChange={(e) => setAdvTitle(e.target.value)}
                      placeholder="e.g. Route 11 Bhanpur Diversion"
                      className="glass-input w-full rounded-lg px-3 py-2 text-base sm:text-xs"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                        Severity
                      </label>
                      <select
                        value={advSeverity}
                        onChange={(e) => setAdvSeverity(e.target.value as 'info' | 'warning')}
                        className="glass-input w-full rounded-lg px-2.5 py-2 text-base sm:text-xs"
                      >
                        <option value="warning">Warning / Delay</option>
                        <option value="info">Info / Notice</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                        Link Route
                      </label>
                      <select
                        value={advRouteHint}
                        onChange={(e) => setAdvRouteHint(e.target.value)}
                        className="glass-input w-full rounded-lg px-2.5 py-2 text-base sm:text-xs"
                      >
                        <option value="">All Routes</option>
                        {routes.map((r) => (
                          <option key={r.id} value={r.id}>
                            R{r.shortNo} · {r.area}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                      Message
                    </label>
                    <textarea
                      rows={4}
                      value={advDetail}
                      onChange={(e) => setAdvDetail(e.target.value)}
                      placeholder="Schedule changes, traffic delays, or exam shuttle timings…"
                      className="glass-input w-full resize-none rounded-lg px-3 py-2 text-base sm:text-xs"
                    />
                  </div>

                  <button
                    type="submit"
                    className="uber-cta st-press flex w-full items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs"
                  >
                    <Megaphone size={13} />
                    <span>{editingAdvId ? 'Update Advisory' : 'Publish Advisory'}</span>
                  </button>
                </form>

                <div
                  className="space-y-3 rounded-xl border p-5 lg:col-span-2"
                  style={{ background: 'var(--admin-card)', borderColor: 'var(--hairline)' }}
                >
                  <h3 className="font-display text-base font-bold tracking-tight">
                    Published Advisories ({advisories.length})
                  </h3>

                  {advisories.length === 0 ? (
                    <div
                      className="rounded-lg p-8 text-center text-xs"
                      style={{ background: 'var(--input-bg)', color: 'var(--text-muted)' }}
                    >
                      No active advisories.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {advisories.map((adv) => (
                        <div
                          key={adv.id}
                          className="rounded-lg p-4"
                          style={{ background: 'var(--input-bg)' }}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                {adv.severity === 'warning' ? (
                                  <AlertTriangle size={14} style={{ color: 'var(--accent-warn)' }} />
                                ) : (
                                  <Info size={14} style={{ color: 'var(--admin-accent)' }} />
                                )}
                                <span className="text-sm font-semibold">{adv.title}</span>
                                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                  · {adv.timeAgo}
                                </span>
                              </div>
                              <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                                {adv.detail}
                              </p>
                              {adv.routeHint && (
                                <span
                                  className="font-mono-num mt-2 inline-block rounded-md px-2 py-0.5 text-[10.5px] font-semibold"
                                  style={{
                                    background: 'var(--admin-accent-soft)',
                                    color: 'var(--admin-accent)',
                                  }}
                                >
                                  Linked: {adv.routeHint.toUpperCase()}
                                </span>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAdvId(adv.id);
                                  setAdvTitle(adv.title);
                                  setAdvDetail(adv.detail);
                                  setAdvSeverity(adv.severity);
                                  setAdvRouteHint(adv.routeHint ?? '');
                                }}
                                aria-label="Edit advisory"
                                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[var(--glass-bg-hover)]"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                <Edit3 size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onSaveAdvisories(advisories.filter((a) => a.id !== adv.id));
                                  onShowToast('Advisory deleted', 'info');
                                }}
                                aria-label="Delete advisory"
                                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-red-500/15"
                                style={{ color: 'var(--accent-danger)' }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </main>
        )}
      </div>

      {/* Route Create/Edit Modal */}
      {editingRoute !== undefined && (
        <AdminRouteModal
          route={editingRoute}
          existingIds={rawRoutes.map((r) => r.id)}
          onClose={() => setEditingRoute(undefined)}
          onSave={(saved, isNew) => {
            onSaveRoute(saved, isNew);
            setEditingRoute(undefined);
          }}
        />
      )}

      {/* Excel Route Importer Modal */}
      {showExcelImport && (
        <AdminExcelImportModal
          existingRoutes={rawRoutes}
          onClose={() => setShowExcelImport(false)}
          onImport={(imported, mode) => {
            onImportRoutes(imported, mode);
            setShowExcelImport(false);
          }}
        />
      )}
    </div>
  );
};
