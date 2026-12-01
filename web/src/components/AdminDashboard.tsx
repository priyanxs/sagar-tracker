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

const NAV_ITEMS: { id: AdminSection; label: string; icon: LucideIcon }[] = [
  { id: 'OVERVIEW', label: 'Overview', icon: Activity },
  { id: 'FLEET', label: 'Fleet & Routes', icon: Bus },
  { id: 'TELEMETRY', label: 'Live GPS', icon: Radio },
  { id: 'DRIVERS', label: 'Drivers & Desk', icon: Users },
  { id: 'ADVISORIES', label: 'Advisories', icon: Megaphone },
];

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

  // Embedded Overview map state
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
    (key: string, label: string, value: string) => {
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(value).catch(() => {});
      }
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
      onShowToast(`${label} copied: ${value}`, 'live');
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
    URL.revokeObjectURL(url);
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

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden"
      style={{ background: 'var(--bg-canvas)' }}
    >
      {/* Subtle architectural grid behind frosted surfaces */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden opacity-50"
        style={{
          backgroundImage:
            theme === 'light'
              ? 'linear-gradient(rgba(15, 23, 42, 0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(15, 23, 42, 0.03) 1px, transparent 1px)'
              : 'linear-gradient(rgba(255, 255, 255, 0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.025) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
        }}
      />

      {/* Top Admin Bar */}
      <header className="st-hud-top relative z-30 flex flex-wrap items-center justify-between gap-2 px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 sm:px-5 sm:pt-4">
        <button
          type="button"
          onClick={() => setSection('OVERVIEW')}
          className="liquid-glass liquid-glass-elevated st-press order-1 flex h-10 shrink-0 items-center gap-2 rounded-full px-3 sm:h-11 sm:px-3.5"
        >
          <img
            src="/sistec-logo.png"
            alt="SISTec Logo"
            className="st-sistec-logo h-7 w-7 shrink-0 object-contain"
          />
          <span className="hidden font-display text-sm font-bold tracking-tight md:inline">
            Sagar Tracker
          </span>
          <span
            className="font-mono-num rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
            style={{
              background: 'var(--accent-campus-soft)',
              color: 'var(--accent-campus)',
              border: '1px solid var(--accent-campus-border)',
            }}
          >
            Admin
          </span>
          <span
            className="hidden items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular sm:flex"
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
            {isStreamLive ? `${stats.live} LIVE` : `${stats.running} ACTIVE`}
          </span>
        </button>

        {/* Global search: full-width second row on mobile, inline on sm+ */}
        <div className="order-3 w-full sm:order-2 sm:w-[260px] md:w-[320px]">
          <div className="liquid-glass liquid-glass-elevated flex h-10 items-center gap-2 rounded-full px-3.5 sm:h-11">
            <Search size={14} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter routes, drivers, vehicles…"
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
                  background: 'var(--input-bg)',
                  color: 'var(--text-muted)',
                  border: '1px solid var(--glass-border)',
                }}
              >
                /
              </kbd>
            )}
          </div>
        </div>

        {/* Right actions */}
        <div className="order-2 flex shrink-0 items-center gap-1.5 sm:order-3 sm:gap-2">
          <button
            type="button"
            onClick={onRefreshTelemetry}
            title="Sync live GPS telemetry"
            aria-label="Sync live GPS telemetry"
            className="liquid-glass liquid-glass-elevated st-press flex h-10 w-10 items-center justify-center rounded-full sm:h-11 sm:w-11"
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="liquid-glass liquid-glass-elevated st-press flex h-10 w-10 items-center justify-center rounded-full sm:h-11 sm:w-11"
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          <div className="liquid-glass liquid-glass-elevated flex h-10 items-center rounded-full sm:h-11 sm:gap-2 sm:pl-3 sm:pr-1.5">
            <span
              className="hidden h-2 w-2 rounded-full sm:inline-block"
              style={{ background: 'var(--accent-live)' }}
            />
            <span className="hidden max-w-[120px] truncate text-xs font-semibold sm:inline">
              {session.displayName}
            </span>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out of Admin Console"
              aria-label="Sign out"
              className="st-press flex h-10 w-10 items-center justify-center gap-1 rounded-full text-xs font-medium transition-colors hover:bg-[var(--glass-bg-hover)] sm:h-8 sm:w-auto sm:px-2.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              <LogOut size={14} />
              <span className="hidden md:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile horizontal section switcher + quick actions */}
      <div className="relative z-20 px-3.5 pb-2 lg:hidden">
        <div className="glass-scroll flex items-center gap-2 overflow-x-auto pb-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className="st-press flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all duration-200"
                style={{
                  background: active ? 'var(--cta-bg)' : 'var(--glass-bg-elevated)',
                  color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                  border: `1px solid ${active ? 'transparent' : 'var(--glass-border)'}`,
                }}
              >
                <Icon size={13} />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setEditingRoute(null)}
            className="st-press flex shrink-0 items-center gap-1 rounded-full px-3 py-2 text-xs font-semibold"
            style={{
              background: 'var(--accent-live-soft)',
              color: 'var(--accent-live)',
              border: '1px solid var(--accent-live-border)',
            }}
          >
            <Plus size={13} />
            <span>Add</span>
          </button>
          <button
            type="button"
            onClick={() => setShowExcelImport(true)}
            className="liquid-pill st-press flex shrink-0 items-center gap-1 rounded-full px-3 py-2 text-xs font-semibold"
          >
            <FileSpreadsheet size={13} style={{ color: 'var(--accent-live)' }} />
            <span>Excel</span>
          </button>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="relative z-10 flex min-h-0 flex-1 gap-4 px-3 pb-3 sm:px-5 sm:pb-5">
        {/* Desktop Floating Sidebar */}
        <aside className="st-hud-sheet hidden w-[236px] shrink-0 flex-col justify-between lg:flex">
          <div className="liquid-glass liquid-glass-elevated flex flex-col gap-1.5 rounded-[24px] p-3">
            <div className="px-2.5 pt-1 pb-2">
              <div
                className="text-[10px] font-semibold uppercase tracking-[0.14em]"
                style={{ color: 'var(--text-muted)' }}
              >
                Dispatch Console
              </div>
              <div className="mt-0.5 text-xs font-semibold">
                {session.role}
              </div>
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
                  className="st-press flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left text-xs font-semibold transition-all duration-200"
                  style={{
                    background: active ? 'var(--cta-bg)' : 'transparent',
                    color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                  }}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon size={15} />
                    <span>{item.label}</span>
                  </span>
                  {badge !== null && (
                    <span
                      className="font-mono-num rounded-full px-2 py-0.5 text-[10px] font-bold tabular"
                      style={{
                        background: active ? 'rgba(128,128,128,0.22)' : 'var(--input-bg)',
                        color: active ? 'var(--cta-fg)' : 'var(--text-muted)',
                      }}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="my-1.5 h-px" style={{ background: 'var(--hairline)' }} />

            <button
              type="button"
              onClick={() => setEditingRoute(null)}
              className="uber-cta st-press flex w-full items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs"
            >
              <Plus size={14} />
              <span>Add Bus Route</span>
            </button>

            <button
              type="button"
              onClick={() => setShowExcelImport(true)}
              className="liquid-pill st-press flex w-full items-center justify-center gap-1.5 rounded-2xl py-2 text-xs font-semibold"
            >
              <FileSpreadsheet size={14} style={{ color: 'var(--accent-live)' }} />
              <span>Import Excel</span>
            </button>
          </div>

          {/* Bottom status & reset card */}
          <div className="liquid-glass liquid-glass-elevated space-y-2.5 rounded-[24px] p-4">
            <div className="flex items-center justify-between text-[11px]">
              <span style={{ color: 'var(--text-muted)' }}>Last GPS sync</span>
              <span className="font-mono-num font-semibold">{lastSyncLabel}</span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span style={{ color: 'var(--text-muted)' }}>Total stops</span>
              <span className="font-mono-num font-semibold">{stats.totalStops}</span>
            </div>
            {hasOverrides && (
              <div className="pt-1">
                {confirmReset ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onResetOverrides();
                        setConfirmReset(false);
                      }}
                      className="flex-1 rounded-xl py-1.5 text-[11px] font-semibold text-white"
                      style={{ background: 'var(--accent-danger)' }}
                    >
                      Confirm reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="rounded-xl px-2.5 py-1.5 text-[11px] font-semibold"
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
                    className="st-press flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-[11px] font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                    style={{
                      color: 'var(--accent-warn)',
                      border: '1px solid rgba(245, 158, 11, 0.3)',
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

        {/* Active Section Canvas */}
        <main className="glass-scroll min-h-0 flex-1 overflow-y-auto pr-0.5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {/* ================= OVERVIEW ================= */}
          {section === 'OVERVIEW' && (
            <div key="sec-overview" className="st-view-enter space-y-3.5 sm:space-y-4">
              {/* Instant Search Quick-Jump Strip on Overview */}
              {qLower && (
                <div
                  className="liquid-glass liquid-glass-elevated st-pop-in rounded-[20px] p-3.5"
                  style={{ borderColor: 'var(--accent-live-border)' }}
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
                      style={{ color: 'var(--accent-live)' }}
                    >
                      Open full directory →
                    </button>
                  </div>
                  {overviewSearchMatches.length === 0 ? (
                    <p className="mt-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                      No matching route, bus, stop, or driver found.
                    </p>
                  ) : (
                    <div className="mt-2.5 flex flex-wrap gap-2">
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

              {/* 4 Clickable KPI Cards */}
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
                <button
                  type="button"
                  onClick={() => {
                    setFleetFilter('ALL');
                    setSection('FLEET');
                  }}
                  className="liquid-glass liquid-glass-elevated st-press rounded-2xl p-3.5 text-left transition-colors hover:bg-[var(--glass-bg-hover)] sm:p-4"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider sm:text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Running Fleet
                    </span>
                    <Bus size={15} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
                  </div>
                  <div className="font-mono-num mt-1.5 text-xl font-bold tabular sm:mt-2 sm:text-2xl">
                    {stats.running}
                    <span className="ml-1 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                      / {stats.total}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] leading-snug sm:text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                    {stats.offDuty > 0 ? `${stats.offDuty} off duty · ` : ''}{stats.totalStops} stops
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTelemetryFilter('FRESH');
                    setSection('TELEMETRY');
                  }}
                  className="liquid-glass liquid-glass-elevated st-press rounded-2xl p-3.5 text-left transition-colors hover:bg-[var(--glass-bg-hover)] sm:p-4"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider sm:text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Live GPS
                    </span>
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: 'var(--accent-campus)' }}
                    />
                  </div>
                  <div
                    className="font-mono-num mt-1.5 text-xl font-bold tabular sm:mt-2 sm:text-2xl"
                    style={{ color: 'var(--accent-campus)' }}
                  >
                    {stats.live}
                  </div>
                  <div className="mt-1 text-[11px] leading-snug sm:text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                    {Math.round((stats.live / Math.max(1, stats.running)) * 100)}% of running buses
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTelemetryFilter('MOVING');
                    setSection('TELEMETRY');
                  }}
                  className="liquid-glass liquid-glass-elevated st-press rounded-2xl p-3.5 text-left transition-colors hover:bg-[var(--glass-bg-hover)] sm:p-4"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider sm:text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Moving Now
                    </span>
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${stats.moving > 0 ? 'animate-live-dot' : ''}`}
                      style={{ background: 'var(--accent-live)' }}
                    />
                  </div>
                  <div
                    className="font-mono-num mt-1.5 text-xl font-bold tabular sm:mt-2 sm:text-2xl"
                    style={{ color: 'var(--accent-live)' }}
                  >
                    {stats.moving}
                  </div>
                  <div className="mt-1 text-[11px] leading-snug sm:text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                    {stats.moving > 0 ? `Avg ${stats.avgSpeed} km/h speed` : `${stats.stoppedOrIdle} parked / idle`}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFleetFilter(stats.offDuty > 0 ? 'OFF_DUTY' : 'INACTIVE');
                    setSection('FLEET');
                  }}
                  className="liquid-glass liquid-glass-elevated st-press rounded-2xl p-3.5 text-left transition-colors hover:bg-[var(--glass-bg-hover)] sm:p-4"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider sm:text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Off Duty &amp; Offline
                    </span>
                    <AlertTriangle size={15} className="shrink-0" style={{ color: 'var(--accent-warn)' }} />
                  </div>
                  <div
                    className="font-mono-num mt-1.5 text-xl font-bold tabular sm:mt-2 sm:text-2xl"
                    style={{
                      color:
                        stats.offDuty + stats.inactive > 0
                          ? 'var(--accent-warn)'
                          : 'var(--text-primary)',
                    }}
                  >
                    {stats.offDuty + stats.inactive}
                  </div>
                  <div className="mt-1 text-[11px] leading-snug sm:text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                    {stats.offDuty} off duty · {advisories.length} advisories
                  </div>
                </button>
              </div>

              {/* Fleet Health Distribution Strip */}
              <div className="liquid-glass liquid-glass-elevated rounded-2xl p-3.5 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold">Fleet Duty &amp; Telemetry Split</div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Live status across moving, idle, offline, and off-duty buses
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ background: 'var(--accent-live)' }} />
                      Moving ({stats.moving})
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ background: 'var(--accent-campus)' }} />
                      Idle ({stats.stoppedOrIdle})
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ background: 'var(--text-muted)' }} />
                      Offline ({stats.inactive})
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ background: 'var(--accent-warn)' }} />
                      Off Duty ({stats.offDuty})
                    </span>
                  </div>
                </div>

                <div
                  className="mt-3 flex h-2 w-full overflow-hidden rounded-full"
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

              {/* Interactive Live Fleet Map + Selected Route Inspector */}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                <div className="liquid-glass liquid-glass-elevated relative h-[300px] overflow-hidden rounded-2xl sm:h-[380px] xl:col-span-2 xl:h-[430px]">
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

                  {/* Embedded Map Controls */}
                  <div className="pointer-events-none absolute inset-x-2.5 top-2.5 z-10 flex flex-col items-start gap-1.5 sm:inset-x-3 sm:top-3 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                    <div
                      className="liquid-glass liquid-glass-elevated pointer-events-auto flex items-center gap-0.5 rounded-full p-1 sm:gap-1"
                    >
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
                            className="rounded-full px-2.5 py-1 text-[10.5px] font-semibold transition-colors sm:text-[11px]"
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

                    <div className="liquid-glass liquid-glass-elevated pointer-events-auto flex items-center gap-0.5 rounded-full p-1 sm:gap-1">
                      {(['LIGHT', 'DARK', 'SATELLITE'] as MapLayerMode[]).map((l) => {
                        const active = mapLayer === l;
                        return (
                          <button
                            key={l}
                            type="button"
                            onClick={() => onChangeMapLayer(l)}
                            className="flex items-center gap-1 rounded-full px-2 py-1 text-[10.5px] font-semibold transition-colors sm:px-2.5 sm:text-[11px]"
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
                </div>

                {/* Selected Route Quick Inspector (matched height + internal scroll + pinned actions) */}
                <div className="liquid-glass liquid-glass-elevated flex flex-col overflow-hidden rounded-2xl p-4 xl:h-[430px]">
                  {selectedRoute ? (
                    <>
                      <div className="glass-scroll min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="font-mono-num rounded-lg px-2 py-0.5 text-xs font-bold"
                                style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                              >
                                R{selectedRoute.shortNo}
                              </span>
                              <span
                                className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                                style={{
                                  background: selectedRoute.isOffDuty
                                    ? 'rgba(217, 119, 6, 0.14)'
                                    : selectedRoute.isLive
                                    ? 'var(--accent-live-soft)'
                                    : 'var(--input-bg)',
                                  color: selectedRoute.isOffDuty
                                    ? 'var(--accent-warn)'
                                    : selectedRoute.isLive
                                    ? 'var(--accent-live)'
                                    : 'var(--text-muted)',
                                }}
                              >
                                {selectedRoute.isOffDuty
                                  ? 'Off Duty · Not Running'
                                  : selectedRoute.telemetry?.status || 'Scheduled'}
                              </span>
                              <div className="ml-0.5 flex items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => cycleSelectedRoute(-1)}
                                  aria-label="Previous route"
                                  title="Previous route"
                                  className="glass-subcard st-press flex h-6 w-6 items-center justify-center rounded-full"
                                >
                                  <ChevronLeft size={12} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => cycleSelectedRoute(1)}
                                  aria-label="Next route"
                                  title="Next route"
                                  className="glass-subcard st-press flex h-6 w-6 items-center justify-center rounded-full"
                                >
                                  <ChevronRight size={12} />
                                </button>
                              </div>
                            </div>
                            <h3 className="font-display mt-2 truncate text-base font-bold tracking-tight">
                              {selectedRoute.area}
                            </h3>
                            <div className="font-mono-num text-xs" style={{ color: 'var(--text-secondary)' }}>
                              {selectedRoute.vehicle_no} · {selectedRoute.stops.length} stops
                            </div>
                          </div>

                          <div className="shrink-0 text-right">
                            <div className="font-mono-num text-xl font-bold tabular">
                              {selectedRoute.isOffDuty
                                ? '—'
                                : Math.round(selectedRoute.telemetry?.speed_kmh ?? 0)}
                              {!selectedRoute.isOffDuty && (
                                <span className="ml-0.5 text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
                                  km/h
                                </span>
                              )}
                            </div>
                            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                              {selectedRoute.isOffDuty
                                ? 'Off Duty'
                                : selectedRoute.telemetry?.freshness || 'Offline'}
                            </div>
                          </div>
                        </div>

                        <div className="glass-subcard space-y-2 rounded-xl p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span style={{ color: 'var(--text-muted)' }}>Driver</span>
                            <span className="font-semibold">{selectedRoute.driver.name}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span style={{ color: 'var(--text-muted)' }}>Mobile</span>
                            <a
                              href={`tel:${selectedRoute.driver.phone}`}
                              className="font-mono-num font-semibold underline underline-offset-2"
                              style={{ color: 'var(--accent-campus)' }}
                            >
                              {selectedRoute.driver.phone}
                            </a>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span style={{ color: 'var(--text-muted)' }}>Last Ping</span>
                            <span className="font-mono-num text-[11px]">
                              {selectedRoute.telemetry?.data_inserted_time || 'N/A'}
                            </span>
                          </div>
                        </div>

                        {selectedRoute.telemetry?.location && (
                          <div
                            className="glass-subcard flex items-start gap-2 rounded-xl p-3 text-xs leading-relaxed"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <MapPin size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--accent-campus)' }} />
                            <span className="line-clamp-2">{selectedRoute.telemetry.location}</span>
                          </div>
                        )}

                        {selectedRoute.stops.length > 0 && (
                          <div className="glass-subcard rounded-xl p-3 text-xs">
                            <div className="mb-1.5 flex items-center justify-between">
                              <span className="text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                                Stops ({selectedRoute.stops.length})
                              </span>
                              <span className="font-mono-num text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                                {selectedRoute.stops[0]?.time} → {selectedRoute.stops[selectedRoute.stops.length - 1]?.time}
                              </span>
                            </div>
                            <div className="space-y-1">
                              {selectedRoute.stops.slice(0, 4).map((st, idx) => (
                                <div key={`${st.name}-${idx}`} className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                                    {idx + 1}. {st.name}
                                  </span>
                                  <span className="font-mono-num shrink-0 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                                    {st.time}
                                  </span>
                                </div>
                              ))}
                              {selectedRoute.stops.length > 4 && (
                                <div className="pt-0.5 text-[10.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
                                  + {selectedRoute.stops.length - 4} more stops
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      <div
                        className="mt-3 flex shrink-0 items-center gap-1.5 border-t pt-3"
                        style={{ borderColor: 'var(--hairline)' }}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onSetRoutesDuty([selectedRoute.id], selectedRoute.isOffDuty)
                          }
                          className="st-press flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-colors"
                          style={{
                            background: selectedRoute.isOffDuty
                              ? 'var(--accent-live-soft)'
                              : 'rgba(217, 119, 6, 0.14)',
                            color: selectedRoute.isOffDuty
                              ? 'var(--accent-live)'
                              : 'var(--accent-warn)',
                            border: `1px solid ${
                              selectedRoute.isOffDuty
                                ? 'var(--accent-live-border)'
                                : 'rgba(217, 119, 6, 0.34)'
                            }`,
                          }}
                        >
                          <span>{selectedRoute.isOffDuty ? 'Turn On' : 'Off Duty'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingRoute(selectedRoute)}
                          className="uber-cta st-press flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-xs"
                        >
                          <Edit3 size={13} />
                          <span>Edit</span>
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
                      Click any bus chip on the map to inspect its live telemetry and edit its route.
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Quick Row: Active Advisories + Quick Actions */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="liquid-glass liquid-glass-elevated rounded-[24px] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold">Active Transit Advisories</div>
                    <button
                      type="button"
                      onClick={() => setSection('ADVISORIES')}
                      className="text-xs font-semibold underline-offset-4 hover:underline"
                      style={{ color: 'var(--accent-live)' }}
                    >
                      Manage ({advisories.length})
                    </button>
                  </div>
                  <div className="mt-3 space-y-2">
                    {advisories.slice(0, 3).map((adv) => (
                      <div
                        key={adv.id}
                        className="glass-subcard flex items-start justify-between gap-3 rounded-2xl p-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-semibold">
                            {adv.severity === 'warning' ? (
                              <AlertTriangle size={13} style={{ color: 'var(--accent-warn)' }} />
                            ) : (
                              <Info size={13} style={{ color: 'var(--accent-campus)' }} />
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

                <div className="liquid-glass liquid-glass-elevated flex flex-col justify-between rounded-[24px] p-4">
                  <div>
                    <div className="text-xs font-semibold">Quick Operations &amp; Excel Tools</div>
                    <p className="mt-1 text-[11.5px]" style={{ color: 'var(--text-secondary)' }}>
                      Bulk-import routes from Excel spreadsheets, download starter templates, or export live campus reports.
                    </p>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowExcelImport(true)}
                      className="liquid-pill st-press flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-semibold"
                    >
                      <FileSpreadsheet size={14} style={{ color: 'var(--accent-live)' }} />
                      <span>Import Excel (.xlsx)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingRoute(null)}
                      className="liquid-pill st-press flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-semibold"
                    >
                      <Plus size={14} style={{ color: 'var(--accent-live)' }} />
                      <span>New Route</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportRoutesToExcel(rawRoutes);
                        onShowToast(`Exported ${rawRoutes.length} routes to Excel (.xlsx)`, 'live');
                      }}
                      className="liquid-pill st-press flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-semibold"
                    >
                      <Download size={14} />
                      <span>Export Excel (.xlsx)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        downloadSampleRoutesExcel();
                        onShowToast('Downloaded starter Excel template', 'live');
                      }}
                      className="liquid-pill st-press flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-semibold"
                    >
                      <Download size={14} style={{ color: 'var(--accent-campus)' }} />
                      <span>Excel Template</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= FLEET & ROUTES ================= */}
          {section === 'FLEET' && (
            <div key="sec-fleet" className="st-view-enter space-y-3.5 sm:space-y-4">
              <div className="liquid-glass liquid-glass-elevated flex flex-wrap items-center justify-between gap-3 rounded-[20px] p-3.5 sm:rounded-[22px] sm:p-4">
                <div>
                  <h2 className="font-display text-base font-bold tracking-tight">
                    Fleet &amp; Route Directory
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Showing {filteredRoutes.length} of {routes.length} SISTec routes
                    {selectedIds.size > 0 ? ` · ${selectedIds.size} selected` : ''}
                  </p>
                </div>

                <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                  <button
                    type="button"
                    onClick={() => setShowExcelImport(true)}
                    className="liquid-pill st-press flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold sm:px-3.5"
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
                    className="liquid-pill st-press flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold sm:px-3.5"
                  >
                    <FileSpreadsheet size={13} style={{ color: 'var(--accent-campus)' }} />
                    <span>Template</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportRoutesToExcel(rawRoutes);
                      onShowToast(`Exported ${rawRoutes.length} routes to Excel (.xlsx)`, 'live');
                    }}
                    className="liquid-pill st-press flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold sm:px-3.5"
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

              {/* Filter chips + Sort control */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="glass-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-1">
                  {(
                    [
                      { id: 'ALL', label: `All (${stats.total})` },
                      { id: 'MOVING', label: `Moving (${stats.moving})` },
                      { id: 'LIVE', label: `Live GPS (${stats.live})` },
                      { id: 'OFF_DUTY', label: `Off Duty (${stats.offDuty})` },
                      { id: 'INACTIVE', label: `Inactive (${stats.inactive})` },
                      { id: 'NO_STOPS', label: `Direct / No Stops (${stats.noStops})` },
                    ] as { id: FleetFilter; label: string }[]
                  ).map((f) => {
                    const active = fleetFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFleetFilter(f.id)}
                        className="st-press shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-200"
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

                <label className="liquid-glass liquid-glass-elevated flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold">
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

              {/* Sticky Bulk Selection Toolbar */}
              {selectedIds.size > 0 && (
                <div
                  className="liquid-glass liquid-glass-elevated st-pop-in sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2.5 rounded-[18px] px-3.5 py-3 sm:px-4"
                  style={{
                    borderColor: 'var(--accent-campus-border)',
                  }}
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
                      onClick={() => {
                        onSetRoutesDuty(Array.from(selectedIds), true);
                      }}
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
                      onClick={() => {
                        onSetRoutesDuty(Array.from(selectedIds), false);
                      }}
                      className="st-press flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
                      style={{
                        background: 'rgba(217, 119, 6, 0.14)',
                        color: 'var(--accent-warn)',
                        border: '1px solid rgba(217, 119, 6, 0.32)',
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

              {/* Routes List with Tick-Mark Multi-Select + Duty Switch */}
              <div className="liquid-glass liquid-glass-elevated divide-y overflow-hidden rounded-[20px]" style={{ borderColor: 'var(--hairline)' }}>
                {filteredRoutes.length > 0 && (
                  <div
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs sm:px-4"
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
                      className="flex items-center gap-2.5 py-0.5 font-semibold transition-colors"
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
                      Toggle Running / Off Duty per bus or bulk select with Shift + click
                    </span>
                  </div>
                )}

                {filteredRoutes.length === 0 ? (
                  <div className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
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
                        className={`flex flex-col justify-between gap-2.5 px-3.5 py-3.5 transition-colors hover:bg-[var(--glass-bg-hover)] sm:flex-row sm:items-center sm:gap-3 sm:px-4 ${
                          route.isOffDuty ? 'opacity-75' : ''
                        }`}
                        style={{
                          borderColor: 'var(--hairline)',
                          background: isTicked ? 'var(--accent-campus-soft)' : undefined,
                        }}
                      >
                        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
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

                          <span className="glass-subcard font-mono-num flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold">
                            R{route.shortNo}
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                              <span className="truncate text-sm font-semibold">{route.area}</span>
                              <span
                                className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                style={{
                                  background: route.isOffDuty
                                    ? 'rgba(217, 119, 6, 0.14)'
                                    : route.isMoving
                                    ? 'var(--accent-live-soft)'
                                    : route.isLive
                                    ? 'var(--accent-campus-soft)'
                                    : 'var(--input-bg)',
                                  color: route.isOffDuty
                                    ? 'var(--accent-warn)'
                                    : route.isMoving
                                    ? 'var(--accent-live)'
                                    : route.isLive
                                    ? 'var(--accent-campus)'
                                    : 'var(--text-muted)',
                                }}
                              >
                                {route.isOffDuty
                                  ? 'Off Duty'
                                  : route.telemetry?.status || 'Scheduled'}
                                {!route.isOffDuty && route.isMoving && route.telemetry?.speed_kmh
                                  ? ` · ${Math.round(route.telemetry.speed_kmh)} km/h`
                                  : ''}
                              </span>
                            </div>
                            <div className="font-mono-num mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                              {route.vehicle_no} · {route.stops.length} stops · {route.driver.name} ({route.driver.phone})
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-1.5 self-end sm:self-center">
                          {/* Running / Not Running (Off Duty) Switch */}
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isRunning}
                            onClick={() => onSetRoutesDuty([route.id], !isRunning)}
                            title={
                              isRunning
                                ? 'Bus is Running (On Duty) — click to turn off'
                                : 'Bus is Off Duty (Not Running) — click to mark running'
                            }
                            className="st-press flex items-center gap-2 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition-colors"
                            style={{
                              background: isRunning
                                ? 'var(--accent-live-soft)'
                                : 'rgba(217, 119, 6, 0.14)',
                              color: isRunning ? 'var(--accent-live)' : 'var(--accent-warn)',
                              border: `1px solid ${
                                isRunning
                                  ? 'var(--accent-live-border)'
                                  : 'rgba(217, 119, 6, 0.34)'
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
              <div className="liquid-glass liquid-glass-elevated flex flex-wrap items-center justify-between gap-3 rounded-[22px] p-4">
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
                      className="st-press rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-200"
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

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {filteredTelemetry.map((r) => {
                  const tel = r.telemetry;
                  return (
                    <div
                      key={r.id}
                      className="liquid-glass liquid-glass-elevated flex flex-col justify-between gap-3 rounded-[22px] p-4"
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

                        <div className="text-right">
                          <div className="font-mono-num text-base font-bold tabular">
                            {r.isOffDuty ? '—' : Math.round(tel?.speed_kmh ?? 0)}{' '}
                            {!r.isOffDuty && (
                              <span className="text-[11px] font-normal" style={{ color: 'var(--text-muted)' }}>
                                km/h
                              </span>
                            )}
                          </div>
                          <span
                            className="inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold"
                            style={{
                              background: r.isOffDuty
                                ? 'rgba(217, 119, 6, 0.14)'
                                : r.isMoving
                                ? 'var(--accent-live-soft)'
                                : r.isLive
                                ? 'var(--accent-campus-soft)'
                                : 'var(--input-bg)',
                              color: r.isOffDuty
                                ? 'var(--accent-warn)'
                                : r.isMoving
                                ? 'var(--accent-live)'
                                : r.isLive
                                ? 'var(--accent-campus)'
                                : 'var(--text-muted)',
                            }}
                          >
                            {r.isOffDuty
                              ? 'Off Duty · Not Running'
                              : `${tel?.status || 'Offline'} · ${tel?.freshness || 'N/A'}`}
                          </span>
                        </div>
                      </div>

                      {tel?.location && (
                        <div
                          className="glass-subcard rounded-xl px-3 py-2 text-[11.5px] leading-relaxed"
                          style={{ color: 'var(--text-secondary)' }}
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
                          onClick={() => handleLocateOnOverview(r)}
                          className="st-press font-semibold underline underline-offset-4"
                          style={{ color: 'var(--accent-live)' }}
                        >
                          Locate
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
                      Click Edit to reassign a driver or update contact numbers
                    </p>
                  </div>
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
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold">{r.driver.name}</span>
                            <span className="glass-subcard font-mono-num rounded-md px-1.5 py-0.5 text-[10px] font-bold">
                              R{r.shortNo}
                            </span>
                          </div>
                          <div className="font-mono-num mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            {r.driver.phone} · {r.area} · {r.vehicle_no}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopy(copyId, 'Driver phone', r.driver.phone)}
                            className="liquid-pill st-press flex h-8 items-center gap-1 rounded-full px-3 text-[11px] font-semibold"
                          >
                            {copiedKey === copyId ? <Check size={12} style={{ color: 'var(--accent-live)' }} /> : <Copy size={12} />}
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
                <div className="liquid-glass liquid-glass-elevated rounded-[24px] p-4">
                  <h3 className="font-display text-sm font-bold tracking-tight">
                    Transport Supervision Contacts
                  </h3>
                  <p className="mt-0.5 text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    Emergency &amp; route supervision desk directory
                  </p>

                  <div className="mt-3 space-y-2.5">
                    {helpdeskContacts.map((c, idx) => (
                      <div
                        key={`${c.phone}-${idx}`}
                        className="glass-subcard rounded-2xl p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--accent-live)' }}>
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

                {/* Add/Edit Supervision Form */}
                <form
                  onSubmit={handleSubmitHelpdesk}
                  className="liquid-glass liquid-glass-elevated space-y-3 rounded-[24px] p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">
                      {editingHdIdx !== null ? 'Edit Supervision Contact' : 'Add Supervision Contact'}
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
                    className="glass-input w-full rounded-xl px-3 py-2 text-base sm:text-xs"
                  />
                  <input
                    type="text"
                    value={hdName}
                    onChange={(e) => setHdName(e.target.value)}
                    placeholder="Full Name"
                    className="glass-input w-full rounded-xl px-3 py-2 text-base sm:text-xs"
                  />
                  <input
                    type="text"
                    value={hdSubtitle}
                    onChange={(e) => setHdSubtitle(e.target.value)}
                    placeholder="Subtitle / Shift"
                    className="glass-input w-full rounded-xl px-3 py-2 text-base sm:text-xs"
                  />
                  <input
                    type="tel"
                    value={hdPhone}
                    onChange={(e) => setHdPhone(e.target.value)}
                    placeholder="Phone Number"
                    className="glass-input font-mono-num w-full rounded-xl px-3 py-2 text-base sm:text-xs"
                  />
                  <button
                    type="submit"
                    className="uber-cta st-press w-full rounded-full py-2.5 text-xs sm:py-2"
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
              {/* Composer */}
              <form
                onSubmit={handleSubmitAdvisory}
                className="liquid-glass liquid-glass-elevated h-fit space-y-3 rounded-[24px] p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold tracking-tight">
                      {editingAdvId ? 'Edit Advisory' : 'Broadcast Advisory'}
                    </h2>
                    <p className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                      Create and manage campus transit alerts &amp; route diversions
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
                    className="glass-input w-full rounded-xl px-3 py-2 text-base sm:text-xs"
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
                      className="glass-input w-full rounded-xl px-2.5 py-2 text-base sm:text-xs"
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
                      className="glass-input w-full rounded-xl px-2.5 py-2 text-base sm:text-xs"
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
                    className="glass-input w-full resize-none rounded-xl px-3 py-2 text-base sm:text-xs"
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
                      <div
                        key={adv.id}
                        className="glass-subcard rounded-2xl p-4"
                      >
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
          )}
        </main>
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
