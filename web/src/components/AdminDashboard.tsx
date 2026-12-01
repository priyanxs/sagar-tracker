import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  Bus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  Globe,
  Info,
  Layers,
  LogOut,
  MapPin,
  Megaphone,
  Minus,
  Moon,
  Navigation,
  PauseCircle,
  Phone,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Sun,
  Trash2,
  Upload,
  Users,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import { AdminExcelImportModal } from './AdminExcelImportModal';
import { AdminRouteModal } from './AdminRouteModal';
import { MpBusMap } from './MpBusMap';
import { CAMPUS, fetchRouteGeometry } from '../data/sagarService';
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
  onSetRoutesDuty: (routeIds: string[], onDuty: boolean) => void;
  onImportRoutes: (routes: BusRoute[], mode: 'MERGE' | 'REPLACE') => void;
  onSaveAdvisories: (next: TransitAdvisory[]) => void;
  onSaveHelpdesk: (next: HelpdeskContact[]) => void;
  onResetOverrides: () => void;
  onSignOut: () => void;
  onShowToast: (message: string, tone?: 'live' | 'info') => void;
}

type FleetFilter = 'ALL' | 'MOVING' | 'LIVE' | 'OFF_DUTY' | 'INACTIVE' | 'NO_STOPS';
type FleetSort = 'ROUTE_NO' | 'AREA' | 'MOVING_FIRST' | 'MOST_STOPS';
type TelemetryFilter = 'ALL' | 'FRESH' | 'MOVING' | 'INACTIVE';

const NAV_ITEMS: { id: AdminSection; label: string; shortLabel: string; icon: LucideIcon }[] = [
  { id: 'OVERVIEW', label: 'Overview', shortLabel: 'Overview', icon: Activity },
  { id: 'FLEET', label: 'Fleet & Routes', shortLabel: 'Fleet', icon: Bus },
  { id: 'TELEMETRY', label: 'Live GPS', shortLabel: 'Live GPS', icon: Radio },
  { id: 'DRIVERS', label: 'Drivers & Desk', shortLabel: 'Drivers', icon: Users },
  { id: 'ADVISORIES', label: 'Advisories', shortLabel: 'Notices', icon: Megaphone },
];

const RouteStatusBadge: React.FC<{ route: RouteWithTelemetry; showSpeed?: boolean }> = ({
  route,
  showSpeed = false,
}) => {
  if (route.isOffDuty) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold"
        style={{
          background: 'var(--accent-warn-soft)',
          color: 'var(--accent-warn)',
          border: '1px solid var(--accent-warn-border)',
        }}
      >
        <PauseCircle size={11} className="shrink-0" />
        <span>Off Duty</span>
      </span>
    );
  }

  if (route.isMoving) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular"
        style={{
          background: 'var(--accent-live-soft)',
          color: 'var(--accent-live)',
          border: '1px solid var(--accent-live-border)',
        }}
      >
        <span
          className="animate-live-dot h-1.5 w-1.5 shrink-0 rounded-full"
          style={{ background: 'var(--accent-live)' }}
        />
        <Navigation size={10} className="shrink-0" />
        <span>
          Moving
          {showSpeed && route.telemetry?.speed_kmh
            ? ` · ${Math.round(route.telemetry.speed_kmh)} km/h`
            : ''}
        </span>
      </span>
    );
  }

  if (route.isLive) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold"
        style={{
          background: 'var(--accent-campus-soft)',
          color: 'var(--accent-campus)',
          border: '1px solid var(--accent-campus-border)',
        }}
      >
        <Radio size={10} className="shrink-0" />
        <span>{route.telemetry?.status || 'Live GPS'}</span>
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold"
      style={{
        background: 'var(--input-bg)',
        color: 'var(--text-muted)',
        border: '1px solid var(--glass-border)',
      }}
    >
      <WifiOff size={10} className="shrink-0" />
      <span>{route.telemetry?.status || 'Scheduled'}</span>
    </span>
  );
};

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
  onSetRoutesDuty,
  onImportRoutes,
  onSaveAdvisories,
  onSaveHelpdesk,
  onResetOverrides,
  onSignOut,
  onShowToast,
}) => {
  const [section, setSection] = useState<AdminSection>('OVERVIEW');
  const [query, setQuery] = useState('');
  const [fleetFilter, setFleetFilter] = useState<FleetFilter>('ALL');
  const [fleetSort, setFleetSort] = useState<FleetSort>('ROUTE_NO');
  const [telemetryFilter, setTelemetryFilter] = useState<TelemetryFilter>('ALL');

  // Overview map state
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(
    () => routes[0]?.id ?? null
  );
  const [selectedStop, setSelectedStop] = useState<BusStop | null>(null);
  const [routeGeometry, setRouteGeometry] = useState<RouteGeometry | null>(null);
  const [activeRegion, setActiveRegion] = useState<MapRegionMode>('BHOPAL');
  const [regionSignal, setRegionSignal] = useState({ mode: 'BHOPAL' as MapRegionMode, seq: 0 });
  const [focusCoordSignal, setFocusCoordSignal] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    seq: number;
  } | null>(null);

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

  const runExcelDownload = useCallback(
    (download: () => Promise<void>, successMessage: string) => {
      void download()
        .then(() => onShowToast(successMessage, 'live'))
        .catch((error: unknown) => {
          console.error('Excel workbook download failed', error);
          onShowToast('Could not create the Excel file. Please try again.', 'info');
        });
    },
    [onShowToast]
  );

  // Keyboard shortcuts: / focus search, T toggle theme, Esc clear modal/search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      const isEditable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (document.activeElement as HTMLElement | null)?.isContentEditable;

      if (e.key === '/' && !isEditable) {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (e.key === 'Escape') {
        if (showExcelImport) {
          setShowExcelImport(false);
        } else if (editingRoute !== undefined) {
          setEditingRoute(undefined);
        } else if (selectedIds.size > 0) {
          setSelectedIds(new Set());
          setConfirmBulkDelete(false);
        } else if (query) {
          setQuery('');
        } else {
          searchInputRef.current?.blur();
        }
        return;
      }
      if (!isEditable && !e.metaKey && !e.ctrlKey && !e.altKey && (e.key === 't' || e.key === 'T')) {
        onToggleTheme();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showExcelImport, editingRoute, selectedIds.size, query, onToggleTheme]);

  // Keep selectedIds pruned when routes change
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
    }
  }, [routes, selectedRouteId]);

  // Fetch road geometry when inspecting a route on Overview map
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
    const offDuty = routes.filter((r) => r.isOffDuty).length;
    const running = Math.max(0, total - offDuty);
    const live = routes.filter((r) => r.isLive && !r.isOffDuty).length;
    const movingRoutes = routes.filter((r) => r.isMoving && !r.isOffDuty);
    const moving = movingRoutes.length;
    const stoppedOrIdle = Math.max(0, live - moving);
    const inactive = Math.max(0, running - live);
    const noStops = routes.filter((r) => r.stops.length === 0).length;
    const avgSpeed =
      moving > 0
        ? Math.round(
            movingRoutes.reduce((sum, r) => sum + (r.telemetry?.speed_kmh ?? 0), 0) / moving
          )
        : 0;
    const totalStops = routes.reduce((sum, r) => sum + r.stops.length, 0);
    return {
      total,
      running,
      offDuty,
      live,
      moving,
      stoppedOrIdle,
      inactive,
      noStops,
      avgSpeed,
      totalStops,
    };
  }, [routes]);

  const qLower = query.trim().toLowerCase();

  const filteredRoutes = useMemo(() => {
    const matched = routes.filter((r) => {
      if (fleetFilter === 'MOVING' && !r.isMoving) return false;
      if (fleetFilter === 'LIVE' && !r.isLive) return false;
      if (fleetFilter === 'OFF_DUTY' && !r.isOffDuty) return false;
      if (fleetFilter === 'INACTIVE' && (r.isLive || r.isOffDuty)) return false;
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
        const score = (r: RouteWithTelemetry) =>
          r.isOffDuty ? -1 : r.isMoving ? 2 : r.isLive ? 1 : 0;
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
    async (key: string, label: string, value: string) => {
      try {
        if (!navigator.clipboard?.writeText) {
          throw new Error('Clipboard access is unavailable in this browser.');
        }
        await navigator.clipboard.writeText(value);
        setCopiedKey(key);
        window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
        onShowToast(`${label} copied: ${value}`, 'live');
      } catch (error) {
        console.error('Clipboard copy failed', error);
        onShowToast(`Could not copy ${label.toLowerCase()}. Check browser permissions.`, 'info');
      }
    },
    [onShowToast]
  );

  const handleLocateOnOverview = useCallback((route: RouteWithTelemetry) => {
    setSelectedRouteId(route.id);
    setSelectedStop(null);
    setSection('OVERVIEW');
    const lat = route.telemetry?.lat ?? route.stops[0]?.lat ?? CAMPUS.lat;
    const lng = route.telemetry?.lng ?? route.stops[0]?.lng ?? CAMPUS.lng;
    setFocusCoordSignal((prev) => ({
      lat,
      lng,
      zoom: 14,
      seq: (prev?.seq ?? 0) + 1,
    }));
  }, []);

  const handleFocusStop = useCallback((stop: BusStop) => {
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
      const nextIdx = idx === -1 ? 0 : (idx + delta + routes.length) % routes.length;
      const next = routes[nextIdx];
      if (next) {
        setSelectedRouteId(next.id);
        setSelectedStop(null);
      }
    },
    [routes, selectedRouteId]
  );

  const handleExportRoutesJson = () => {
    const blob = new Blob(
      [JSON.stringify({ count: rawRoutes.length, status: 'ok', routes: rawRoutes }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sagartracker-routes-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    onShowToast(`Exported ${rawRoutes.length} routes JSON`, 'live');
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
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
      onShowToast('Supervision contact updated', 'live');
    } else {
      onSaveHelpdesk([...helpdeskContacts, entry]);
      onShowToast('Supervision contact added', 'live');
    }
    setHdRole('');
    setHdName('');
    setHdSubtitle('');
    setHdPhone('');
  };

  const activeNavItem = NAV_ITEMS.find((n) => n.id === section) ?? NAV_ITEMS[0];

  return (
    <div
      className="admin-console relative flex h-full w-full overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Desktop Anchored Frosted Navigation Rail */}
      <aside className="admin-sidebar-rail hidden w-[256px] shrink-0 flex-col justify-between p-4 lg:flex">
        <div className="space-y-5">
          {/* Brand Lockup */}
          <button
            type="button"
            onClick={() => setSection('OVERVIEW')}
            className="st-press flex w-full items-center gap-3 rounded-2xl p-1.5 text-left transition-colors hover:bg-[var(--glass-bg-hover)]"
          >
            <span className="glass-subcard flex h-10 w-10 shrink-0 items-center justify-center rounded-xl p-1.5">
              <img
                src="/sistec-logo.png"
                alt="SISTec Logo"
                className="st-sistec-logo h-full w-full object-contain"
              />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-display truncate text-[15px] font-bold tracking-tight">
                  Sagar Tracker
                </span>
                <span
                  className="font-mono-num rounded-md px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider"
                  style={{
                    background: 'var(--accent-campus-soft)',
                    color: 'var(--accent-campus)',
                    border: '1px solid var(--accent-campus-border)',
                  }}
                >
                  Admin
                </span>
              </div>
              <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                SISTec · {session.role}
              </div>
            </div>
          </button>

          {/* Primary Navigation */}
          <nav aria-label="Admin sections" className="space-y-1">
            <div
              className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em]"
              style={{ color: 'var(--text-muted)' }}
            >
              Control Desk
            </div>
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
                  className="st-press flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-[13px] font-semibold transition-all duration-150"
                  style={{
                    background: active ? 'var(--cta-bg)' : 'transparent',
                    color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                  }}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon size={16} strokeWidth={active ? 2.2 : 1.9} />
                    <span>{item.label}</span>
                  </span>
                  {badge !== null && (
                    <span
                      className="font-mono-num rounded-full px-2 py-0.5 text-[10px] font-bold tabular"
                      style={{
                        background: active ? 'rgba(128, 128, 128, 0.24)' : 'var(--input-bg)',
                        color: active ? 'var(--cta-fg)' : 'var(--text-muted)',
                      }}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Direct Dispatch Actions */}
          <div className="space-y-2 border-t pt-4" style={{ borderColor: 'var(--hairline)' }}>
            <button
              type="button"
              onClick={() => setEditingRoute(null)}
              className="uber-cta st-press flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-[12.5px]"
            >
              <Plus size={15} />
              <span>Add Bus Route</span>
            </button>

            <button
              type="button"
              onClick={() => setShowExcelImport(true)}
              className="liquid-pill st-press flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-[12.5px] font-semibold"
            >
              <FileSpreadsheet size={15} style={{ color: 'var(--accent-live)' }} />
              <span>Import Excel</span>
            </button>
          </div>
        </div>

        {/* Bottom Telemetry & Reset Status */}
        <div className="glass-subcard space-y-2.5 rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="flex items-center gap-1.5 font-semibold">
              <span
                className={`h-2 w-2 rounded-full ${isStreamLive ? 'animate-live-dot' : ''}`}
                style={{ background: isStreamLive ? 'var(--accent-live)' : 'var(--text-muted)' }}
              />
              <span>{isStreamLive ? 'Live Stream' : 'Snapshot'}</span>
            </span>
            <span className="font-mono-num text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              {lastSyncLabel}
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px]">
            <span style={{ color: 'var(--text-muted)' }}>Scheduled stops</span>
            <span className="font-mono-num font-semibold">{stats.totalStops}</span>
          </div>

          {hasOverrides && (
            <div className="border-t pt-2.5" style={{ borderColor: 'var(--hairline)' }}>
              {confirmReset ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onResetOverrides();
                      setConfirmReset(false);
                    }}
                    className="flex-1 rounded-lg py-1.5 text-[11px] font-semibold text-white"
                    style={{ background: 'var(--accent-danger)' }}
                  >
                    Confirm reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
                    style={{
                      background: 'var(--input-bg)',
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
                  className="st-press flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                  style={{
                    color: 'var(--accent-warn)',
                    border: '1px solid var(--accent-warn-border)',
                  }}
                >
                  <RotateCcw size={12} />
                  <span>Reset Local Edits</span>
                </button>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Sticky Frosted Command Topbar */}
        <header className="admin-topbar relative z-30 flex flex-wrap items-center justify-between gap-2.5 px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 sm:px-6 sm:py-3">
          {/* Mobile Brand Lockup / Desktop Section Breadcrumb */}
          <div className="order-1 flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSection('OVERVIEW')}
              className="st-press flex items-center gap-2 lg:hidden"
            >
              <span className="glass-subcard flex h-9 w-9 shrink-0 items-center justify-center rounded-xl p-1">
                <img
                  src="/sistec-logo.png"
                  alt="SISTec Logo"
                  className="st-sistec-logo h-full w-full object-contain"
                />
              </span>
              <div className="min-w-0 text-left">
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-sm font-bold tracking-tight">
                    Sagar Tracker
                  </span>
                  <span
                    className="font-mono-num rounded px-1.5 py-0.5 text-[9px] font-bold uppercase"
                    style={{
                      background: 'var(--accent-campus-soft)',
                      color: 'var(--accent-campus)',
                    }}
                  >
                    Admin
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ background: isStreamLive ? 'var(--accent-live)' : 'var(--text-muted)' }}
                  />
                  <span>{isStreamLive ? `${stats.live} live` : `${stats.running} running`} · {lastSyncLabel}</span>
                </div>
              </div>
            </button>

            <div className="hidden items-center gap-2 text-xs lg:flex">
              <span style={{ color: 'var(--text-muted)' }}>SISTec Transport</span>
              <span style={{ color: 'var(--text-muted)' }}>/</span>
              <span className="font-semibold">{activeNavItem.label}</span>
              <span
                className="ml-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold tabular"
                style={{
                  background: 'var(--accent-live-soft)',
                  color: 'var(--accent-live)',
                  border: '1px solid var(--accent-live-border)',
                }}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${isStreamLive ? 'animate-live-dot' : ''}`}
                  style={{ background: 'var(--accent-live)' }}
                />
                <span>{isStreamLive ? `${stats.live} LIVE` : `${stats.running} ACTIVE`}</span>
              </span>
            </div>
          </div>

          {/* Search Bar */}
          <div className="order-3 w-full sm:order-2 sm:w-[270px] md:w-[340px]">
            <div className="glass-input flex h-10 items-center gap-2 rounded-full px-3.5 transition-all">
              <Search size={14} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search routes, stops, drivers…"
                aria-label="Filter fleet data"
                className="w-full min-w-0 bg-transparent text-base outline-none placeholder:text-[var(--text-muted)] sm:text-[13px]"
                style={{ color: 'var(--text-primary)' }}
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear filter"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-[var(--glass-bg-hover)]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <X size={13} />
                </button>
              ) : (
                <kbd
                  className="hidden rounded-md px-1.5 py-0.5 font-mono-num text-[10px] font-semibold sm:inline-block"
                  style={{
                    background: 'var(--glass-sub-bg)',
                    color: 'var(--text-muted)',
                    border: '1px solid var(--glass-border)',
                  }}
                >
                  /
                </kbd>
              )}
            </div>
          </div>

          {/* Right Header Controls */}
          <div className="order-2 flex shrink-0 items-center gap-1.5 sm:order-3 sm:gap-2">
            <button
              type="button"
              onClick={onRefreshTelemetry}
              title="Sync live GPS telemetry"
              aria-label="Sync live GPS telemetry"
              className="liquid-pill st-press flex h-9 w-9 items-center justify-center rounded-full sm:h-10 sm:w-auto sm:gap-1.5 sm:px-3.5"
            >
              <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
              <span className="hidden text-xs font-semibold xl:inline">Sync</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Switch to light theme (T)' : 'Switch to dark theme (T)'}
              className="liquid-pill st-press flex h-9 w-9 items-center justify-center rounded-full sm:h-10 sm:w-10"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>

            <div className="liquid-pill flex h-9 items-center rounded-full sm:h-10 sm:gap-2 sm:pl-3 sm:pr-1.5">
              <span
                className="hidden h-2 w-2 rounded-full sm:inline-block"
                style={{ background: 'var(--accent-live)' }}
              />
              <span className="hidden max-w-[110px] truncate text-xs font-semibold md:inline">
                {session.displayName}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out of Admin Console"
                aria-label="Sign out"
                className="st-press flex h-9 w-9 items-center justify-center gap-1 rounded-full text-xs font-medium transition-colors hover:bg-[var(--glass-bg-hover)] sm:h-7 sm:w-auto sm:px-2.5"
                style={{ color: 'var(--text-secondary)' }}
              >
                <LogOut size={14} />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>
        </header>

        {/* Main Scrollable Workspace */}
        <main className="admin-content glass-scroll min-h-0 flex-1 overflow-y-auto px-3.5 pt-4 pb-[calc(5.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-6 lg:pb-8">
          <div className="mx-auto w-full max-w-[1440px]">
            {/* ================= OVERVIEW ================= */}
            {section === 'OVERVIEW' && (
              <div key="sec-overview" className="st-view-enter space-y-5">
                {/* Editorial Title & Quick Actions */}
                <div className="admin-page-title flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                  <div>
                    <h1 className="font-display">Campus operations</h1>
                    <p>Live fleet status, dispatch map, and schedule control across SISTec.</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowExcelImport(true)}
                      className="liquid-pill st-press flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
                    >
                      <FileSpreadsheet size={14} style={{ color: 'var(--accent-live)' }} />
                      <span>Import Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingRoute(null)}
                      className="uber-cta st-press flex items-center gap-1.5 rounded-full px-4 py-2 text-xs"
                    >
                      <Plus size={14} />
                      <span>New Route</span>
                    </button>
                  </div>
                </div>

                {/* Instant Search Quick-Jump Strip */}
                {qLower && (
                  <div
                    className="liquid-glass liquid-glass-elevated st-pop-in rounded-2xl p-4"
                    style={{ borderColor: 'var(--accent-campus-border)' }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold">
                        Matches for &ldquo;{query.trim()}&rdquo; ({overviewSearchMatches.length}
                        {overviewSearchMatches.length === 6 ? '+' : ''})
                      </span>
                      <button
                        type="button"
                        onClick={() => setSection('FLEET')}
                        className="text-xs font-semibold underline-offset-4 hover:underline"
                        style={{ color: 'var(--accent-campus)' }}
                      >
                        Open full directory →
                      </button>
                    </div>
                    {overviewSearchMatches.length === 0 ? (
                      <p className="mt-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                        No matching route, bus, stop, or driver found.
                      </p>
                    ) : (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {overviewSearchMatches.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => handleLocateOnOverview(r)}
                            className="glass-subcard st-press flex items-center gap-2 rounded-full px-3 py-1.5 text-xs transition-colors hover:bg-[var(--glass-bg-hover)]"
                          >
                            <span
                              className="font-mono-num rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                              style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                            >
                              R{r.shortNo}
                            </span>
                            <span className="font-semibold">{r.area}</span>
                            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              · {r.driver.name}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 4 Clickable KPI Metric Cards */}
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => {
                      setFleetFilter('ALL');
                      setSection('FLEET');
                    }}
                    className="liquid-glass liquid-glass-elevated admin-kpi-card rounded-2xl p-4 text-left sm:p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Running Fleet
                      </span>
                      <Bus size={16} style={{ color: 'var(--text-muted)' }} />
                    </div>
                    <div className="font-display font-mono-num mt-2.5 text-2xl font-bold tracking-tight tabular sm:text-[28px]">
                      {stats.running}
                      <span className="ml-1 text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
                        / {stats.total}
                      </span>
                    </div>
                    <div className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {stats.offDuty > 0 ? `${stats.offDuty} off duty · ` : ''}
                      {stats.totalStops} scheduled stops
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTelemetryFilter('FRESH');
                      setSection('TELEMETRY');
                    }}
                    className="liquid-glass liquid-glass-elevated admin-kpi-card rounded-2xl p-4 text-left sm:p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Live GPS
                      </span>
                      <Radio size={16} style={{ color: 'var(--accent-campus)' }} />
                    </div>
                    <div
                      className="font-display font-mono-num mt-2.5 text-2xl font-bold tracking-tight tabular sm:text-[28px]"
                      style={{ color: 'var(--accent-campus)' }}
                    >
                      {stats.live}
                    </div>
                    <div className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {Math.round((stats.live / Math.max(1, stats.running)) * 100)}% of active fleet
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTelemetryFilter('MOVING');
                      setSection('TELEMETRY');
                    }}
                    className="liquid-glass liquid-glass-elevated admin-kpi-card rounded-2xl p-4 text-left sm:p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Moving Now
                      </span>
                      <Navigation size={16} style={{ color: 'var(--accent-live)' }} />
                    </div>
                    <div
                      className="font-display font-mono-num mt-2.5 text-2xl font-bold tracking-tight tabular sm:text-[28px]"
                      style={{ color: 'var(--accent-live)' }}
                    >
                      {stats.moving}
                    </div>
                    <div className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {stats.moving > 0
                        ? `Avg ${stats.avgSpeed} km/h speed`
                        : `${stats.stoppedOrIdle} idle / parked`}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFleetFilter(stats.offDuty > 0 ? 'OFF_DUTY' : 'INACTIVE');
                      setSection('FLEET');
                    }}
                    className="liquid-glass liquid-glass-elevated admin-kpi-card rounded-2xl p-4 text-left sm:p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Off Duty &amp; Offline
                      </span>
                      <PauseCircle size={16} style={{ color: 'var(--accent-warn)' }} />
                    </div>
                    <div
                      className="font-display font-mono-num mt-2.5 text-2xl font-bold tracking-tight tabular sm:text-[28px]"
                      style={{
                        color:
                          stats.offDuty + stats.inactive > 0
                            ? 'var(--accent-warn)'
                            : 'var(--text-primary)',
                      }}
                    >
                      {stats.offDuty + stats.inactive}
                    </div>
                    <div className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {stats.offDuty} off duty · {advisories.length} advisories
                    </div>
                  </button>
                </div>

                {/* Primary Dispatch Split: Interactive Map (7 cols) + Route Inspector (5 cols) */}
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                  {/* Live Fleet Map */}
                  <div className="liquid-glass liquid-glass-elevated relative h-[340px] overflow-hidden rounded-[24px] sm:h-[430px] xl:col-span-7 xl:h-[clamp(390px,54vh,490px)]">
                    <MpBusMap
                      routes={routes}
                      selectedRoute={selectedRoute}
                      selectedStop={selectedStop}
                      routeGeometry={routeGeometry}
                      showAllBuses={true}
                      mapLayer={mapLayer}
                      theme={theme}
                      regionSignal={regionSignal}
                      zoomSignal={{ delta: 0, seq: 0 }}
                      focusCoordSignal={focusCoordSignal}
                      userPosition={null}
                      hudPadding={false}
                      onSelectRoute={(id) => {
                        setSelectedRouteId(id);
                        setSelectedStop(null);
                      }}
                      onSelectStop={setSelectedStop}
                    />

                    {/* Floating Apple Maps-style Top Segmented Controls */}
                    <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2">
                      <div className="liquid-glass liquid-glass-elevated pointer-events-auto flex items-center gap-0.5 rounded-full p-1">
                        {(
                          [
                            { id: 'BHOPAL', label: 'Bhopal' },
                            { id: 'CAMPUS', label: 'SISTec GN' },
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
                              className="rounded-full px-3 py-1 text-[11px] font-semibold transition-all duration-150"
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

                      <div className="liquid-glass liquid-glass-elevated pointer-events-auto flex items-center gap-0.5 rounded-full p-1">
                        {(['LIGHT', 'DARK', 'SATELLITE'] as MapLayerMode[]).map((l) => {
                          const active = mapLayer === l;
                          return (
                            <button
                              key={l}
                              type="button"
                              onClick={() => onChangeMapLayer(l)}
                              className="flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all duration-150"
                              style={{
                                background: active ? 'var(--cta-bg)' : 'transparent',
                                color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                              }}
                            >
                              {l === 'SATELLITE' ? <Globe size={11} /> : <Layers size={11} />}
                              <span>{l.charAt(0) + l.slice(1).toLowerCase()}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Floating Bottom-Left Compact Map Key */}
                    <div className="liquid-glass liquid-glass-elevated pointer-events-none absolute bottom-3 left-3 z-10 hidden items-center gap-3 rounded-full px-3 py-1.5 text-[10.5px] font-medium sm:flex">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ background: '#15803d' }} />
                        <span>Moving</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ background: '#1e40af' }} />
                        <span>Live</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ background: '#64748b' }} />
                        <span>Scheduled</span>
                      </span>
                    </div>
                  </div>

                  {/* Selected Route Inspector */}
                  <div className="liquid-glass liquid-glass-elevated flex flex-col overflow-hidden rounded-[24px] p-4 sm:p-5 xl:col-span-5 xl:h-[clamp(390px,54vh,490px)]">
                    {selectedRoute ? (
                      <>
                        {/* Inspector Header */}
                        <div className="flex items-start justify-between gap-3 border-b pb-3.5" style={{ borderColor: 'var(--hairline)' }}>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="font-mono-num rounded-lg px-2 py-0.5 text-xs font-bold"
                                style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                              >
                                R{selectedRoute.shortNo}
                              </span>
                              <RouteStatusBadge route={selectedRoute} />
                              <div className="ml-1 flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => cycleSelectedRoute(-1)}
                                  aria-label="Previous route"
                                  title="Previous route"
                                  className="liquid-pill st-press flex h-6 w-6 items-center justify-center rounded-full"
                                >
                                  <ChevronLeft size={12} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => cycleSelectedRoute(1)}
                                  aria-label="Next route"
                                  title="Next route"
                                  className="liquid-pill st-press flex h-6 w-6 items-center justify-center rounded-full"
                                >
                                  <ChevronRight size={12} />
                                </button>
                              </div>
                            </div>
                            <h2 className="font-display mt-2 truncate text-lg font-bold tracking-tight">
                              {selectedRoute.area}
                            </h2>
                            <div className="font-mono-num text-xs" style={{ color: 'var(--text-secondary)' }}>
                              {selectedRoute.vehicle_no} · {selectedRoute.stops.length} stops
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            <div className="font-display font-mono-num text-2xl font-bold tabular">
                              {selectedRoute.isOffDuty
                                ? '—'
                                : Math.round(selectedRoute.telemetry?.speed_kmh ?? 0)}
                              {!selectedRoute.isOffDuty && (
                                <span className="ml-1 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                                  km/h
                                </span>
                              )}
                            </div>
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {selectedRoute.isOffDuty
                                ? 'Off Duty'
                                : selectedRoute.telemetry?.freshness || 'Offline'}
                            </div>
                          </div>
                        </div>

                        {/* Scrollable Details + Stop Timeline */}
                        <div className="glass-scroll min-h-0 flex-1 space-y-3.5 overflow-y-auto py-3.5 pr-1">
                          {/* Driver & Ping Details */}
                          <div className="glass-subcard divide-y rounded-2xl text-xs" style={{ borderColor: 'var(--hairline)' }}>
                            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                              <span style={{ color: 'var(--text-muted)' }}>Driver</span>
                              <span className="font-semibold">{selectedRoute.driver.name}</span>
                            </div>
                            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5" style={{ borderColor: 'var(--hairline)' }}>
                              <span style={{ color: 'var(--text-muted)' }}>Mobile</span>
                              <a
                                href={`tel:${selectedRoute.driver.phone}`}
                                className="font-mono-num font-semibold underline underline-offset-2"
                                style={{ color: 'var(--accent-campus)' }}
                              >
                                {selectedRoute.driver.phone}
                              </a>
                            </div>
                            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5" style={{ borderColor: 'var(--hairline)' }}>
                              <span style={{ color: 'var(--text-muted)' }}>Last GPS ping</span>
                              <span className="font-mono-num text-[11px]">
                                {selectedRoute.telemetry?.data_inserted_time || 'N/A'}
                              </span>
                            </div>
                            {selectedRoute.telemetry?.location && (
                              <div
                                className="flex items-start gap-2 px-3.5 py-2.5 text-[11.5px] leading-relaxed"
                                style={{ borderColor: 'var(--hairline)', color: 'var(--text-secondary)' }}
                              >
                                <MapPin size={13} className="mt-0.5 shrink-0" style={{ color: 'var(--accent-campus)' }} />
                                <span className="line-clamp-2">{selectedRoute.telemetry.location}</span>
                              </div>
                            )}
                          </div>

                          {/* Stop Sequence Timeline */}
                          <div>
                            <div className="mb-2 flex items-center justify-between px-0.5">
                              <span
                                className="text-[10.5px] font-semibold uppercase tracking-wider"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                Stop Schedule ({selectedRoute.stops.length})
                              </span>
                              {selectedRoute.stops.length > 0 && (
                                <span className="font-mono-num text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                                  {selectedRoute.stops[0]?.time} → {selectedRoute.stops[selectedRoute.stops.length - 1]?.time}
                                </span>
                              )}
                            </div>

                            {selectedRoute.stops.length === 0 ? (
                              <div className="glass-subcard rounded-2xl p-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                                Direct express corridor — no intermediate scheduled stops.
                              </div>
                            ) : (
                              <div className="glass-subcard divide-y overflow-hidden rounded-2xl" style={{ borderColor: 'var(--hairline)' }}>
                                {selectedRoute.stops.map((st, idx) => {
                                  const isStopSelected =
                                    selectedStop?.s_no === st.s_no && selectedStop?.name === st.name;
                                  return (
                                    <button
                                      key={`${st.name}-${idx}`}
                                      type="button"
                                      onClick={() => handleFocusStop(st)}
                                      className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs transition-colors hover:bg-[var(--glass-bg-hover)]"
                                      style={{
                                        borderColor: 'var(--hairline)',
                                        background: isStopSelected ? 'var(--accent-campus-soft)' : undefined,
                                      }}
                                    >
                                      <span className="flex min-w-0 items-center gap-2.5">
                                        <span
                                          className="font-mono-num flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] font-bold"
                                          style={{
                                            background: isStopSelected ? 'var(--accent-campus)' : 'var(--input-bg)',
                                            color: isStopSelected ? '#ffffff' : 'var(--text-muted)',
                                          }}
                                        >
                                          {String(idx + 1).padStart(2, '0')}
                                        </span>
                                        <span
                                          className="truncate font-medium"
                                          style={{
                                            color: isStopSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                                          }}
                                        >
                                          {st.name}
                                        </span>
                                      </span>
                                      <span className="font-mono-num shrink-0 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                                        {st.time}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Pinned Inspector Command Bar */}
                        <div
                          className="flex shrink-0 items-center gap-2 border-t pt-3.5"
                          style={{ borderColor: 'var(--hairline)' }}
                        >
                          <button
                            type="button"
                            onClick={() => onSetRoutesDuty([selectedRoute.id], selectedRoute.isOffDuty)}
                            className="st-press flex items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors"
                            style={{
                              background: selectedRoute.isOffDuty
                                ? 'var(--accent-live-soft)'
                                : 'var(--accent-warn-soft)',
                              color: selectedRoute.isOffDuty
                                ? 'var(--accent-live)'
                                : 'var(--accent-warn)',
                              border: `1px solid ${
                                selectedRoute.isOffDuty
                                  ? 'var(--accent-live-border)'
                                  : 'var(--accent-warn-border)'
                              }`,
                            }}
                          >
                            <span>{selectedRoute.isOffDuty ? 'Mark Running' : 'Off Duty'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingRoute(selectedRoute)}
                            className="uber-cta st-press flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-xs"
                          >
                            <Edit3 size={13} />
                            <span>Edit Route</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLocateOnOverview(selectedRoute)}
                            className="liquid-pill st-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                            title="Focus bus on map"
                            aria-label="Focus bus on map"
                          >
                            <Navigation size={13} />
                          </button>
                          <a
                            href={`tel:${selectedRoute.driver.phone}`}
                            className="liquid-pill st-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                            title="Call driver"
                            aria-label="Call driver"
                          >
                            <Phone size={13} style={{ color: 'var(--accent-live)' }} />
                          </a>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-1 items-center justify-center text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                        Select any bus marker on the map to inspect telemetry and stop times.
                      </div>
                    )}
                  </div>
                </div>

                {/* Fleet Health Split Strip */}
                <div className="liquid-glass liquid-glass-elevated rounded-2xl p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold">Fleet Readiness Distribution</div>
                      <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                        Click any segment label to inspect matching buses
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() => {
                          setFleetFilter('MOVING');
                          setSection('FLEET');
                        }}
                        className="glass-subcard st-press flex items-center gap-1.5 rounded-full px-2.5 py-1 hover:bg-[var(--glass-bg-hover)]"
                      >
                        <span className="h-2 w-2 rounded-full" style={{ background: 'var(--accent-live)' }} />
                        <span>Moving ({stats.moving})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFleetFilter('LIVE');
                          setSection('FLEET');
                        }}
                        className="glass-subcard st-press flex items-center gap-1.5 rounded-full px-2.5 py-1 hover:bg-[var(--glass-bg-hover)]"
                      >
                        <span className="h-2 w-2 rounded-full" style={{ background: 'var(--accent-campus)' }} />
                        <span>Idle ({stats.stoppedOrIdle})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFleetFilter('INACTIVE');
                          setSection('FLEET');
                        }}
                        className="glass-subcard st-press flex items-center gap-1.5 rounded-full px-2.5 py-1 hover:bg-[var(--glass-bg-hover)]"
                      >
                        <span className="h-2 w-2 rounded-full" style={{ background: 'var(--text-muted)' }} />
                        <span>Offline ({stats.inactive})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFleetFilter('OFF_DUTY');
                          setSection('FLEET');
                        }}
                        className="glass-subcard st-press flex items-center gap-1.5 rounded-full px-2.5 py-1 hover:bg-[var(--glass-bg-hover)]"
                      >
                        <span className="h-2 w-2 rounded-full" style={{ background: 'var(--accent-warn)' }} />
                        <span>Off Duty ({stats.offDuty})</span>
                      </button>
                    </div>
                  </div>

                  <div
                    className="mt-3.5 flex h-2.5 w-full overflow-hidden rounded-full"
                    style={{ background: 'var(--input-bg)' }}
                  >
                    <div
                      className="h-full transition-all duration-500"
                      style={{
                        width: `${(stats.moving / Math.max(1, stats.total)) * 100}%`,
                        background: 'var(--accent-live)',
                      }}
                    />
                    <div
                      className="h-full transition-all duration-500"
                      style={{
                        width: `${(stats.stoppedOrIdle / Math.max(1, stats.total)) * 100}%`,
                        background: 'var(--accent-campus)',
                      }}
                    />
                    <div
                      className="h-full transition-all duration-500"
                      style={{
                        width: `${(stats.inactive / Math.max(1, stats.total)) * 100}%`,
                        background: 'var(--text-muted)',
                        opacity: 0.45,
                      }}
                    />
                    <div
                      className="h-full transition-all duration-500"
                      style={{
                        width: `${(stats.offDuty / Math.max(1, stats.total)) * 100}%`,
                        background: 'var(--accent-warn)',
                      }}
                    />
                  </div>
                </div>

                {/* Bottom Split: Advisories + Workbook Operations */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="liquid-glass liquid-glass-elevated rounded-[24px] p-5 lg:col-span-7">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-bold tracking-tight">
                          Service Advisories
                        </h3>
                        <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                          Active campus transit notices visible to riders
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSection('ADVISORIES')}
                        className="text-xs font-semibold underline-offset-4 hover:underline"
                        style={{ color: 'var(--accent-campus)' }}
                      >
                        Manage ({advisories.length}) →
                      </button>
                    </div>

                    <div className="mt-3.5 space-y-2.5">
                      {advisories.length === 0 ? (
                        <div className="glass-subcard rounded-2xl p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                          No active transit advisories.
                        </div>
                      ) : (
                        advisories.slice(0, 3).map((adv) => (
                          <div
                            key={adv.id}
                            className="glass-subcard flex items-start justify-between gap-3 rounded-2xl p-3.5"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 text-xs font-semibold">
                                {adv.severity === 'warning' ? (
                                  <AlertTriangle size={14} style={{ color: 'var(--accent-warn)' }} />
                                ) : (
                                  <Info size={14} style={{ color: 'var(--accent-campus)' }} />
                                )}
                                <span className="truncate">{adv.title}</span>
                              </div>
                              <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                                {adv.detail}
                              </p>
                            </div>
                            <span className="shrink-0 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                              {adv.timeAgo}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="liquid-glass liquid-glass-elevated flex flex-col justify-between rounded-[24px] p-5 lg:col-span-5">
                    <div>
                      <h3 className="font-display text-sm font-bold tracking-tight">
                        Fleet Operations &amp; Excel
                      </h3>
                      <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        Import route schedules from Excel spreadsheets, download starter templates, or export branded campus workbooks.
                      </p>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setShowExcelImport(true)}
                        className="liquid-pill st-press flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-semibold"
                      >
                        <Upload size={14} style={{ color: 'var(--accent-live)' }} />
                        <span>Import .xlsx</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingRoute(null)}
                        className="uber-cta st-press flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs"
                      >
                        <Plus size={14} />
                        <span>New Route</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runExcelDownload(
                            () => exportRoutesToExcel(rawRoutes),
                            `Exported ${rawRoutes.length} routes to Excel (.xlsx)`
                          )
                        }
                        className="liquid-pill st-press flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-semibold"
                      >
                        <Download size={14} />
                        <span>Export .xlsx</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runExcelDownload(downloadSampleRoutesExcel, 'Downloaded starter Excel template')
                        }
                        className="liquid-pill st-press flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-semibold"
                      >
                        <FileSpreadsheet size={14} style={{ color: 'var(--accent-campus)' }} />
                        <span>Template</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ================= FLEET & ROUTES ================= */}
            {section === 'FLEET' && (
              <div key="sec-fleet" className="st-view-enter space-y-4">
                <div className="admin-page-title flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h1 className="font-display">Fleet &amp; routes</h1>
                    <p>
                      Showing {filteredRoutes.length} of {routes.length} SISTec routes
                      {selectedIds.size > 0 ? ` · ${selectedIds.size} selected` : ''}
                    </p>
                  </div>

                  <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                    <button
                      type="button"
                      onClick={() => setShowExcelImport(true)}
                      className="liquid-pill st-press flex items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
                    >
                      <Upload size={13} style={{ color: 'var(--accent-live)' }} />
                      <span>Import Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runExcelDownload(downloadSampleRoutesExcel, 'Downloaded starter Excel template')
                      }
                      className="liquid-pill st-press flex items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
                    >
                      <FileSpreadsheet size={13} style={{ color: 'var(--accent-campus)' }} />
                      <span>Template</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runExcelDownload(
                          () => exportRoutesToExcel(rawRoutes),
                          `Exported ${rawRoutes.length} routes to Excel (.xlsx)`
                        )
                      }
                      className="liquid-pill st-press flex items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
                    >
                      <Download size={13} />
                      <span>Export Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportRoutesJson}
                      className="liquid-pill st-press hidden items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold sm:flex"
                    >
                      <Download size={13} />
                      <span>JSON</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingRoute(null)}
                      className="uber-cta st-press col-span-2 flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs sm:col-span-1"
                    >
                      <Plus size={14} />
                      <span>Add Route</span>
                    </button>
                  </div>
                </div>

                {/* Filter Chips + Sort Selector */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="glass-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-1">
                    {(
                      [
                        { id: 'ALL', label: `All (${stats.total})` },
                        { id: 'MOVING', label: `Moving (${stats.moving})` },
                        { id: 'LIVE', label: `Live GPS (${stats.live})` },
                        { id: 'OFF_DUTY', label: `Off Duty (${stats.offDuty})` },
                        { id: 'INACTIVE', label: `Inactive (${stats.inactive})` },
                        { id: 'NO_STOPS', label: `Direct (${stats.noStops})` },
                      ] as { id: FleetFilter; label: string }[]
                    ).map((f) => {
                      const active = fleetFilter === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setFleetFilter(f.id)}
                          className="st-press shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-150"
                          style={{
                            background: active ? 'var(--cta-bg)' : 'var(--glass-bg-elevated)',
                            color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                            border: `1px solid ${active ? 'transparent' : 'var(--glass-border)'}`,
                          }}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>

                  <label className="liquid-glass liquid-glass-elevated flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold">
                    <ArrowUpDown size={12} style={{ color: 'var(--text-muted)' }} />
                    <select
                      aria-label="Sort routes"
                      value={fleetSort}
                      onChange={(e) => setFleetSort(e.target.value as FleetSort)}
                      className="bg-transparent text-xs font-semibold outline-none"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <option value="ROUTE_NO">Route #</option>
                      <option value="AREA">Area A–Z</option>
                      <option value="MOVING_FIRST">Moving First</option>
                      <option value="MOST_STOPS">Most Stops</option>
                    </select>
                  </label>
                </div>

                {/* Sticky Frosted Bulk Selection Toolbar */}
                {selectedIds.size > 0 && (
                  <div
                    className="liquid-glass liquid-glass-elevated st-pop-in sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl px-4 py-3"
                    style={{ borderColor: 'var(--accent-campus-border)' }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="font-mono-num flex h-6 items-center rounded-full px-2.5 text-[11px] font-bold"
                        style={{
                          background: 'var(--accent-campus-soft)',
                          color: 'var(--accent-campus)',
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
                        className="text-xs font-semibold underline-offset-4 hover:underline"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        Clear
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSetRoutesDuty(Array.from(selectedIds), true)}
                        className="st-press flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
                        style={{
                          background: 'var(--accent-live-soft)',
                          color: 'var(--accent-live)',
                          border: '1px solid var(--accent-live-border)',
                        }}
                      >
                        <span>Mark Running</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetRoutesDuty(Array.from(selectedIds), false)}
                        className="st-press flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
                        style={{
                          background: 'var(--accent-warn-soft)',
                          color: 'var(--accent-warn)',
                          border: '1px solid var(--accent-warn-border)',
                        }}
                      >
                        <span>Mark Off Duty</span>
                      </button>

                      {confirmBulkDelete ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteRoutes(Array.from(selectedIds));
                              setSelectedIds(new Set());
                              setConfirmBulkDelete(false);
                            }}
                            className="st-press flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white"
                            style={{ background: 'var(--accent-danger)' }}
                          >
                            <Trash2 size={13} />
                            <span>Confirm Delete ({selectedIds.size})</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmBulkDelete(false)}
                            className="liquid-pill st-press rounded-full px-3 py-1.5 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmBulkDelete(true)}
                          className="st-press flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white"
                          style={{ background: 'var(--accent-danger)' }}
                        >
                          <Trash2 size={13} />
                          <span>Delete ({selectedIds.size})</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Route Directory List */}
                <div className="liquid-glass liquid-glass-elevated divide-y overflow-hidden rounded-[22px]" style={{ borderColor: 'var(--hairline)' }}>
                  {filteredRoutes.length > 0 && (
                    <div
                      className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                      style={{
                        background: 'var(--glass-sub-bg)',
                        borderColor: 'var(--hairline)',
                      }}
                    >
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={allFilteredSelected ? true : someFilteredSelected ? 'mixed' : false}
                        onClick={toggleSelectAllFiltered}
                        className="flex items-center gap-2.5 py-0.5 font-semibold"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <span
                          className="flex h-5 w-5 items-center justify-center rounded-md border transition-all duration-150"
                          style={{
                            background:
                              allFilteredSelected || someFilteredSelected
                                ? 'var(--accent-campus)'
                                : 'var(--input-bg)',
                            borderColor:
                              allFilteredSelected || someFilteredSelected
                                ? 'var(--accent-campus)'
                                : 'var(--glass-border-strong)',
                            color: '#fff',
                          }}
                        >
                          {allFilteredSelected ? (
                            <Check size={12} strokeWidth={3} className="st-check-pop" />
                          ) : someFilteredSelected ? (
                            <Minus size={12} strokeWidth={3} />
                          ) : null}
                        </span>
                        <span>
                          {allFilteredSelected
                            ? `Deselect all filtered (${filteredRoutes.length})`
                            : `Select all filtered (${filteredRoutes.length})`}
                        </span>
                      </button>
                      <span className="hidden text-[11px] sm:inline" style={{ color: 'var(--text-muted)' }}>
                        Shift + click to select a range
                      </span>
                    </div>
                  )}

                  {filteredRoutes.length === 0 ? (
                    <div className="p-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      No routes match the current filter or search query.
                    </div>
                  ) : (
                    filteredRoutes.map((route, idx) => {
                      const isDeleting = confirmDeleteRouteId === route.id;
                      const isTicked = selectedIds.has(route.id);
                      const isRunning = !route.isOffDuty;
                      return (
                        <div
                          key={route.id}
                          className={`flex flex-col justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--glass-bg-hover)] sm:flex-row sm:items-center ${
                            route.isOffDuty ? 'opacity-80' : ''
                          }`}
                          style={{
                            borderColor: 'var(--hairline)',
                            background: isTicked ? 'var(--accent-campus-soft)' : undefined,
                          }}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={isTicked}
                              aria-label={`Select ${route.route_no}`}
                              onClick={(e) => toggleSelectRoute(route.id, idx, e.shiftKey)}
                              className="st-press flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-all duration-150 sm:h-5 sm:w-5"
                              style={{
                                background: isTicked ? 'var(--accent-campus)' : 'var(--input-bg)',
                                borderColor: isTicked ? 'var(--accent-campus)' : 'var(--glass-border-strong)',
                                color: '#fff',
                              }}
                            >
                              {isTicked && <Check size={12} strokeWidth={3} className="st-check-pop" />}
                            </button>

                            <span
                              className="font-mono-num flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold"
                              style={{
                                background: 'var(--glass-sub-bg)',
                                border: '1px solid var(--glass-border)',
                              }}
                            >
                              R{route.shortNo}
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-sm font-semibold">{route.area}</span>
                                <RouteStatusBadge route={route} showSpeed />
                              </div>
                              <div className="font-mono-num mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                                {route.vehicle_no} · {route.stops.length} stops · {route.driver.name} ({route.driver.phone})
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-1.5 self-end sm:self-center">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isRunning}
                              onClick={() => onSetRoutesDuty([route.id], !isRunning)}
                              title={
                                isRunning
                                  ? 'Bus is Running (On Duty) — click to mark off duty'
                                  : 'Bus is Off Duty — click to mark running'
                              }
                              className="st-press flex items-center gap-2 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition-colors"
                              style={{
                                background: isRunning
                                  ? 'var(--accent-live-soft)'
                                  : 'var(--accent-warn-soft)',
                                color: isRunning ? 'var(--accent-live)' : 'var(--accent-warn)',
                                border: `1px solid ${
                                  isRunning
                                    ? 'var(--accent-live-border)'
                                    : 'var(--accent-warn-border)'
                                }`,
                              }}
                            >
                              <span
                                className="relative inline-flex h-3.5 w-6 items-center rounded-full transition-colors"
                                style={{
                                  background: isRunning ? 'var(--accent-live)' : 'var(--text-muted)',
                                }}
                              >
                                <span
                                  className="inline-block h-2.5 w-2.5 rounded-full bg-white transition-transform duration-150"
                                  style={{
                                    transform: isRunning ? 'translateX(12px)' : 'translateX(2px)',
                                  }}
                                />
                              </span>
                              <span>{isRunning ? 'Running' : 'Off Duty'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleLocateOnOverview(route)}
                              title="Inspect on map"
                              className="liquid-pill st-press flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold"
                            >
                              <MapPin size={12} style={{ color: 'var(--accent-campus)' }} />
                              <span>Map</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setEditingRoute(route)}
                              className="liquid-pill st-press flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold"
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
                                  className="rounded-full px-2.5 py-1.5 text-[11px] font-semibold text-white"
                                  style={{ background: 'var(--accent-danger)' }}
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteRouteId(null)}
                                  className="rounded-full px-2 py-1.5 text-[11px] font-semibold"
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
                                className="st-press flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-red-500/15"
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
                <div className="admin-page-title flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h1 className="font-display">Live GPS feed</h1>
                    <p>
                      {isStreamLive ? 'Live SSE stream active' : 'Snapshot sync'} · Last updated {lastSyncLabel}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onRefreshTelemetry}
                      className="liquid-pill st-press flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
                    >
                      <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
                      <span>Refresh GPS</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportTelemetryCsv}
                      className="uber-cta st-press flex items-center gap-1.5 rounded-full px-4 py-2 text-xs"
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
                      { id: 'FRESH', label: `Fresh GPS (${stats.live})` },
                      { id: 'MOVING', label: `Moving (${stats.moving})` },
                      { id: 'INACTIVE', label: `Inactive (${stats.inactive})` },
                    ] as { id: TelemetryFilter; label: string }[]
                  ).map((f) => {
                    const active = telemetryFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTelemetryFilter(f.id)}
                        className="st-press rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-150"
                        style={{
                          background: active ? 'var(--cta-bg)' : 'var(--glass-bg-elevated)',
                          color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                          border: `1px solid ${active ? 'transparent' : 'var(--glass-border)'}`,
                        }}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>

                {filteredTelemetry.length === 0 ? (
                  <div className="liquid-glass liquid-glass-elevated rounded-2xl p-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    No telemetry records match the active filter.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 2xl:grid-cols-3">
                    {filteredTelemetry.map((r) => {
                      const tel = r.telemetry;
                      return (
                        <div
                          key={r.id}
                          className="liquid-glass liquid-glass-elevated flex flex-col justify-between gap-3 rounded-[22px] p-4 sm:p-5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className="font-mono-num rounded-lg px-2 py-0.5 text-[11px] font-bold"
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

                            <div className="shrink-0 text-right">
                              <div className="font-display font-mono-num text-lg font-bold tabular">
                                {r.isOffDuty ? '—' : Math.round(tel?.speed_kmh ?? 0)}{' '}
                                {!r.isOffDuty && (
                                  <span className="text-[11px] font-normal" style={{ color: 'var(--text-muted)' }}>
                                    km/h
                                  </span>
                                )}
                              </div>
                              <div className="mt-1">
                                <RouteStatusBadge route={r} />
                              </div>
                            </div>
                          </div>

                          {tel?.location && (
                            <div
                              className="glass-subcard flex items-start gap-2 rounded-xl px-3 py-2.5 text-[11.5px] leading-relaxed"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              <MapPin size={13} className="mt-0.5 shrink-0" style={{ color: 'var(--accent-campus)' }} />
                              <span>{tel.location}</span>
                            </div>
                          )}

                          <div
                            className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[11px]"
                            style={{ borderColor: 'var(--hairline)' }}
                          >
                            <span className="font-mono-num" style={{ color: 'var(--text-muted)' }}>
                              {tel
                                ? `${tel.lat.toFixed(4)}, ${tel.lng.toFixed(4)} · ${Math.round(tel.heading)}° · ${tel.data_inserted_time}`
                                : 'No telemetry packet'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleLocateOnOverview(r)}
                              className="st-press font-semibold underline-offset-4 hover:underline"
                              style={{ color: 'var(--accent-campus)' }}
                            >
                              Locate on map →
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ================= DRIVERS & TRANSPORT DESK ================= */}
            {section === 'DRIVERS' && (
              <div key="sec-drivers" className="st-view-enter space-y-4">
                <div className="admin-page-title">
                  <h1 className="font-display">Drivers &amp; transport desk</h1>
                  <p>Assigned route operators and campus transport supervision directory.</p>
                </div>

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                  {/* Driver Roster */}
                  <div className="liquid-glass liquid-glass-elevated overflow-hidden rounded-[24px] xl:col-span-2">
                    <div
                      className="flex items-center justify-between gap-2 border-b px-5 py-4"
                      style={{ borderColor: 'var(--hairline)' }}
                    >
                      <div>
                        <h2 className="font-display text-base font-bold tracking-tight">
                          Assigned Drivers ({filteredDrivers.length})
                        </h2>
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          Reassign drivers or update phone numbers per route
                        </p>
                      </div>
                    </div>

                    <div className="divide-y" style={{ borderColor: 'var(--hairline)' }}>
                      {filteredDrivers.map((r) => {
                        const copyId = `drv-${r.id}`;
                        const initials = r.driver.name
                          .split(' ')
                          .filter(Boolean)
                          .slice(0, 2)
                          .map((w) => w[0]?.toUpperCase() ?? '')
                          .join('');
                        return (
                          <div
                            key={r.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--glass-bg-hover)]"
                            style={{ borderColor: 'var(--hairline)' }}
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span
                                className="font-display flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                                style={{
                                  background: 'var(--glass-sub-bg)',
                                  border: '1px solid var(--glass-border)',
                                }}
                              >
                                {initials || 'DR'}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="truncate text-sm font-semibold">{r.driver.name}</span>
                                  <span
                                    className="font-mono-num rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                                    style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                                  >
                                    R{r.shortNo}
                                  </span>
                                </div>
                                <div className="font-mono-num mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                                  {r.driver.phone} · {r.area} · {r.vehicle_no}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleCopy(copyId, 'Driver phone', r.driver.phone)}
                                className="liquid-pill st-press flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-semibold"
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
                                className="liquid-pill st-press flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-semibold"
                              >
                                <Phone size={12} style={{ color: 'var(--accent-live)' }} />
                                <span>Call</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => setEditingRoute(r)}
                                className="liquid-pill st-press flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-semibold"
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

                  {/* Supervision / Helpdesk Contacts */}
                  <div className="space-y-4">
                    <div className="liquid-glass liquid-glass-elevated rounded-[24px] p-5">
                      <h3 className="font-display text-sm font-bold tracking-tight">
                        Supervision Contacts
                      </h3>
                      <p className="mt-0.5 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                        Emergency &amp; route supervision desk directory
                      </p>

                      <div className="mt-3.5 space-y-2.5">
                        {helpdeskContacts.map((c, idx) => (
                          <div
                            key={`${c.phone}-${idx}`}
                            className="glass-subcard rounded-2xl p-3.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div
                                  className="text-[10px] font-semibold uppercase tracking-wider"
                                  style={{ color: 'var(--accent-live)' }}
                                >
                                  {c.role}
                                </div>
                                <div className="mt-0.5 text-xs font-semibold">{c.name}</div>
                                <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                                  {c.subtitle}
                                </div>
                                <a
                                  href={`tel:${c.phone}`}
                                  className="font-mono-num mt-1 inline-block text-xs font-semibold underline-offset-2 hover:underline"
                                  style={{ color: 'var(--accent-campus)' }}
                                >
                                  {c.phone}
                                </a>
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

                    {/* Add/Edit Supervision Form */}
                    <form
                      onSubmit={handleSubmitHelpdesk}
                      className="liquid-glass liquid-glass-elevated space-y-3 rounded-[24px] p-5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm font-bold tracking-tight">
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
                        className="glass-input w-full rounded-xl px-3.5 py-2.5 text-base sm:text-xs"
                      />
                      <input
                        type="text"
                        value={hdName}
                        onChange={(e) => setHdName(e.target.value)}
                        placeholder="Full Name"
                        className="glass-input w-full rounded-xl px-3.5 py-2.5 text-base sm:text-xs"
                      />
                      <input
                        type="text"
                        value={hdSubtitle}
                        onChange={(e) => setHdSubtitle(e.target.value)}
                        placeholder="Subtitle / Shift"
                        className="glass-input w-full rounded-xl px-3.5 py-2.5 text-base sm:text-xs"
                      />
                      <input
                        type="tel"
                        value={hdPhone}
                        onChange={(e) => setHdPhone(e.target.value)}
                        placeholder="Phone Number"
                        className="glass-input font-mono-num w-full rounded-xl px-3.5 py-2.5 text-base sm:text-xs"
                      />
                      <button
                        type="submit"
                        className="uber-cta st-press w-full rounded-full py-2.5 text-xs"
                      >
                        {editingHdIdx !== null ? 'Update Contact' : 'Add Contact'}
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            )}

            {/* ================= ADVISORIES ================= */}
            {section === 'ADVISORIES' && (
              <div key="sec-advisories" className="st-view-enter space-y-4">
                <div className="admin-page-title">
                  <h1 className="font-display">Service advisories</h1>
                  <p>Publish route diversions, traffic delays, and exam shuttle updates.</p>
                </div>

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  {/* Composer */}
                  <form
                    onSubmit={handleSubmitAdvisory}
                    className="liquid-glass liquid-glass-elevated h-fit space-y-3.5 rounded-[24px] p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="font-display text-base font-bold tracking-tight">
                          {editingAdvId ? 'Edit Advisory' : 'Broadcast Advisory'}
                        </h2>
                        <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                          Visible immediately across rider views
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
                        className="glass-input w-full rounded-xl px-3.5 py-2.5 text-base sm:text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 min-[400px]:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                          Severity
                        </label>
                        <select
                          value={advSeverity}
                          onChange={(e) => setAdvSeverity(e.target.value as 'info' | 'warning')}
                          className="glass-input w-full rounded-xl px-3 py-2.5 text-base sm:text-xs"
                        >
                          <option value="warning">Warning / Delay</option>
                          <option value="info">Info / Notice</option>
                        </select>
                      </div>

                      <div>
                        <label className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                          Link Route (optional)
                        </label>
                        <select
                          value={advRouteHint}
                          onChange={(e) => setAdvRouteHint(e.target.value)}
                          className="glass-input w-full rounded-xl px-3 py-2.5 text-base sm:text-xs"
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
                        Advisory Message
                      </label>
                      <textarea
                        rows={4}
                        value={advDetail}
                        onChange={(e) => setAdvDetail(e.target.value)}
                        placeholder="Describe schedule adjustments, traffic delays, or exam shuttle timings…"
                        className="glass-input w-full resize-none rounded-xl px-3.5 py-2.5 text-base sm:text-xs"
                      />
                    </div>

                    <button
                      type="submit"
                      className="uber-cta st-press flex w-full items-center justify-center gap-1.5 rounded-full py-2.5 text-xs"
                    >
                      <Megaphone size={13} />
                      <span>{editingAdvId ? 'Update Advisory' : 'Publish Advisory'}</span>
                    </button>
                  </form>

                  {/* Advisory List */}
                  <div className="liquid-glass liquid-glass-elevated space-y-3 rounded-[24px] p-5 lg:col-span-2">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-base font-bold tracking-tight">
                        Published Advisories ({advisories.length})
                      </h3>
                    </div>

                    {advisories.length === 0 ? (
                      <div
                        className="glass-subcard rounded-2xl p-8 text-center text-xs"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        No active advisories. Use the composer to log campus transit alerts.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {advisories.map((adv) => (
                          <div key={adv.id} className="glass-subcard rounded-2xl p-4">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  {adv.severity === 'warning' ? (
                                    <AlertTriangle size={14} style={{ color: 'var(--accent-warn)' }} />
                                  ) : (
                                    <Info size={14} style={{ color: 'var(--accent-campus)' }} />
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
                                      background: 'var(--accent-live-soft)',
                                      color: 'var(--accent-live)',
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
                                  className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--glass-bg-hover)]"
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
                                  className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-red-500/15"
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
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Mobile Frosted Bottom Navigation Dock */}
      <nav
        aria-label="Mobile section navigation"
        className="admin-mobile-dock fixed inset-x-0 bottom-0 z-30 flex items-center justify-around px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className="st-press flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl py-1.5 transition-colors"
              style={{
                color: active ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <span
                className="flex h-7 w-11 items-center justify-center rounded-full transition-colors"
                style={{
                  background: active ? 'var(--cta-bg)' : 'transparent',
                  color: active ? 'var(--cta-fg)' : 'inherit',
                }}
              >
                <Icon size={15} strokeWidth={active ? 2.2 : 1.8} />
              </span>
              <span className={`truncate text-[10px] ${active ? 'font-bold' : 'font-medium'}`}>
                {item.shortLabel}
              </span>
            </button>
          );
        })}
      </nav>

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
