import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bus,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crosshair,
  ExternalLink,
  GripHorizontal,
  Info,
  MapPin,
  Navigation,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  RotateCcw,
  Route as RouteIcon,
  Share2,
  Star,
} from 'lucide-react';
import {
  ADVISORIES,
  CAMPUS,
  HELPDESK_CONTACTS,
  computeRouteDistanceKm,
  haversineKm,
} from '../data/sagarService';
import type {
  BusStop,
  HelpdeskContact,
  MapRegionMode,
  RouteGeometry,
  RouteWithTelemetry,
  TransitAdvisory,
} from '../types/transit';

export type MobileSheetMode = 'peek' | 'half' | 'full';

type SheetTab = 'ROUTES' | 'LIVE' | 'HELPDESK';
type AreaFilter =
  | 'ALL'
  | 'PINNED'
  | 'LIVE'
  | 'KAROND'
  | 'KOLAR'
  | 'SEHORE'
  | 'VIDISHA'
  | 'BAIRAGARH';

interface TransitSheetProps {
  routes: RouteWithTelemetry[];
  selectedRoute: RouteWithTelemetry | null;
  selectedStop: BusStop | null;
  routeGeometry: RouteGeometry | null;
  favoriteIds: string[];
  lastSyncLabel: string;
  activeRegion?: MapRegionMode;
  advisories?: TransitAdvisory[];
  helpdeskContacts?: HelpdeskContact[];
  onSelectRegion?: (region: MapRegionMode) => void;
  onSelectRoute: (routeId: string | null) => void;
  onSelectStop: (stop: BusStop) => void;
  onFocusRouteBus: (route: RouteWithTelemetry) => void;
  onToggleFavorite: (routeId: string) => void;
  onShareRoute: (route: RouteWithTelemetry) => void;
  onCopyText: (label: string, text: string) => void;
  onMobileModeChange?: (mode: MobileSheetMode) => void;
}

const AREA_FILTERS: { id: AreaFilter; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'PINNED', label: 'Pinned' },
  { id: 'LIVE', label: 'Live GPS' },
  { id: 'KAROND', label: 'Karond' },
  { id: 'KOLAR', label: 'Kolar' },
  { id: 'SEHORE', label: 'Sehore' },
  { id: 'VIDISHA', label: 'Vidisha' },
  { id: 'BAIRAGARH', label: 'Bairagarh' },
];

export const TransitSheet: React.FC<TransitSheetProps> = ({
  routes,
  selectedRoute,
  selectedStop,
  routeGeometry,
  favoriteIds,
  lastSyncLabel,
  activeRegion,
  advisories = ADVISORIES,
  helpdeskContacts = HELPDESK_CONTACTS,
  onSelectRegion,
  onSelectRoute,
  onSelectStop,
  onFocusRouteBus,
  onToggleFavorite,
  onShareRoute,
  onCopyText,
  onMobileModeChange,
}) => {
  const [activeTab, setActiveTab] = useState<SheetTab>('ROUTES');
  const [areaFilter, setAreaFilter] = useState<AreaFilter>('ALL');
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [mobileMode, setMobileMode] = useState<MobileSheetMode>('half');
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const [dragAbovePeek, setDragAbovePeek] = useState(false);
  const [copiedVehicle, setCopiedVehicle] = useState(false);
  const [desktopPos, setDesktopPos] = useState<{ x: number; y: number } | null>(null);
  const [isDraggingDesktop, setIsDraggingDesktop] = useState(false);
  const dragHeightRef = useRef<number | null>(null);
  const dragRafRef = useRef<number | null>(null);
  const desktopDragRafRef = useRef<number | null>(null);
  const desktopDragPosRef = useRef<{ x: number; y: number } | null>(null);
  const desktopDragCleanupRef = useRef<(() => void) | null>(null);
  const mobileDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startHeight: number;
    currentHeight: number;
    lastY: number;
    lastT: number;
    velocityY: number;
    active: boolean;
    moved: boolean;
    threshold: number;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const sheetDomRef = useRef<HTMLElement | null>(null);
  const sheetBodyRef = useRef<HTMLDivElement | null>(null);
  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    onMobileModeChange?.(mobileMode);
  }, [mobileMode, onMobileModeChange]);

  useEffect(() => {
    setCopiedVehicle(false);
  }, [selectedRoute?.id]);

  const filteredRoutes = useMemo(() => {
    let list = routes;
    if (activeTab === 'LIVE') {
      list = list.filter((r) => r.isLive);
    }
    if (areaFilter === 'PINNED') {
      list = list.filter((r) => favoriteIds.includes(r.id));
    } else if (areaFilter === 'LIVE') {
      list = list.filter((r) => r.isLive);
    } else if (areaFilter !== 'ALL') {
      list = list.filter(
        (r) =>
          r.area.toUpperCase().includes(areaFilter) ||
          r.stops.some((s) => s.name.toUpperCase().includes(areaFilter))
      );
    }
    return list;
  }, [routes, activeTab, areaFilter, favoriteIds]);

  const liveCount = useMemo(() => routes.filter((r) => r.isLive).length, [routes]);
  const movingCount = useMemo(() => routes.filter((r) => r.isMoving).length, [routes]);
  const pinnedRoutes = useMemo(
    () => routes.filter((r) => favoriteIds.includes(r.id)),
    [routes, favoriteIds]
  );

  const selectedRouteMetrics = useMemo(() => {
    if (!selectedRoute) return null;
    const distanceKm = computeRouteDistanceKm(selectedRoute, routeGeometry);
    const estMinutes =
      routeGeometry?.duration_min && routeGeometry.duration_min > 0
        ? Math.round(routeGeometry.duration_min)
        : distanceKm > 0
        ? Math.max(12, Math.round((distanceKm / 26) * 60))
        : 0;

    let activeIdx = -1;
    let nearestStopName: string | null = null;

    if (selectedStop) {
      activeIdx = selectedRoute.stops.findIndex(
        (s) => s.s_no === selectedStop.s_no && s.name === selectedStop.name
      );
      nearestStopName = selectedStop.name;
    } else if (selectedRoute.telemetry && selectedRoute.stops.length > 0) {
      let bestDist = Infinity;
      selectedRoute.stops.forEach((s, idx) => {
        const d = haversineKm(
          selectedRoute.telemetry!.lat,
          selectedRoute.telemetry!.lng,
          s.lat,
          s.lng
        );
        if (d < bestDist) {
          bestDist = d;
          activeIdx = idx;
          nearestStopName = s.name;
        }
      });
    }

    const totalStops = selectedRoute.stops.length;
    const progressPct =
      totalStops > 1 && activeIdx >= 0
        ? Math.round(((activeIdx + 1) / totalStops) * 100)
        : selectedRoute.isMoving
        ? 35
        : 0;

    return {
      distanceKm,
      estMinutes,
      activeIdx,
      nearestStopName,
      progressPct,
    };
  }, [selectedRoute, selectedStop, routeGeometry]);

  const openDirections = (lat: number, lng: number) => {
    window.open(
      `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const handleCopyVehicle = (vehicleNo: string) => {
    onCopyText('Vehicle number', vehicleNo);
    setCopiedVehicle(true);
    window.setTimeout(() => setCopiedVehicle(false), 1800);
  };

  const handlePickRoute = (routeId: string | null) => {
    onSelectRoute(routeId);
    if (!isDesktop && routeId && mobileMode === 'full') {
      setMobileMode('half');
    }
  };

  const stepMobileUp = () =>
    setMobileMode((prev) => (prev === 'peek' ? 'half' : 'full'));

  const stepMobileDown = () =>
    setMobileMode((prev) => (prev === 'full' ? 'half' : 'peek'));

  const getMobileSnapHeights = () => {
    const vh = typeof window !== 'undefined' ? window.innerHeight : 760;
    return {
      peek: 74,
      half: Math.min(380, Math.max(250, Math.round(vh * 0.43))),
      full: Math.max(440, vh - 60),
    };
  };

  const clampMobileSheetHeight = (rawHeight: number) => {
    const snaps = getMobileSnapHeights();
    return rawHeight < snaps.peek
      ? snaps.peek - (snaps.peek - rawHeight) * 0.25
      : rawHeight > snaps.full
      ? snaps.full + (rawHeight - snaps.full) * 0.2
      : rawHeight;
  };

  const paintSheetDragHeight = (height: number) => {
    dragHeightRef.current = height;
    if (dragAbovePeek !== height > 120) {
      setDragAbovePeek(height > 120);
    }
    if (dragRafRef.current !== null) return;
    dragRafRef.current = requestAnimationFrame(() => {
      dragRafRef.current = null;
      const el = sheetDomRef.current;
      if (el && dragHeightRef.current !== null) {
        el.style.height = `${Math.round(dragHeightRef.current)}px`;
        el.style.transition = 'none';
      }
    });
  };

  const snapMobileSheet = (currentH: number, velocityY: number, startMode: MobileSheetMode) => {
    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
    dragHeightRef.current = null;
    if (sheetDomRef.current) {
      sheetDomRef.current.style.height = '';
      sheetDomRef.current.style.transition = '';
    }
    setIsDraggingSheet(false);
    setDragAbovePeek(false);

    const snaps = getMobileSnapHeights();
    const projectedH = currentH - velocityY * 150;
    const candidates: { mode: MobileSheetMode; h: number }[] = [
      { mode: 'peek', h: snaps.peek },
      { mode: 'half', h: snaps.half },
      { mode: 'full', h: snaps.full },
    ];
    let best = candidates[0];
    let bestDist = Infinity;
    for (const c of candidates) {
      const d = Math.abs(projectedH - c.h);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    // Decisive quick flicks advance at least one step in the flick direction
    if (Math.abs(velocityY) > 0.45 && best.mode === startMode) {
      if (velocityY < 0) {
        best = startMode === 'peek' ? candidates[1] : candidates[2];
      } else {
        best = startMode === 'full' ? candidates[1] : candidates[0];
      }
    }
    setMobileMode(best.mode);
  };

  const mobileDragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      mobileDragCleanupRef.current?.();
      if (dragRafRef.current !== null) {
        cancelAnimationFrame(dragRafRef.current);
      }
    },
    []
  );

  const startMobileDrag = (e: React.PointerEvent<HTMLElement>, threshold = 5) => {
    if (isDesktop || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-sheet-arrow="true"], input, textarea, select')) return;
    const rect = sheetDomRef.current?.getBoundingClientRect();
    if (!rect) return;

    mobileDragCleanupRef.current?.();

    const drag = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startHeight: rect.height,
      currentHeight: rect.height,
      lastY: e.clientY,
      lastT: performance.now(),
      velocityY: 0,
      active: true,
      moved: false,
      threshold,
    };
    mobileDragRef.current = drag;

    const cleanup = () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinEnd);
      window.removeEventListener('pointercancel', onWinEnd);
      window.removeEventListener('blur', onWinBlur);
      if (mobileDragCleanupRef.current === cleanup) {
        mobileDragCleanupRef.current = null;
      }
    };

    const onWinMove = (ev: PointerEvent) => {
      if (!drag.active || ev.pointerId !== drag.pointerId) return;
      const dx = ev.clientX - drag.startX;
      const dy = ev.clientY - drag.startY;
      if (!drag.moved) {
        if (Math.abs(dx) > drag.threshold && Math.abs(dx) > Math.abs(dy)) {
          drag.active = false;
          cleanup();
          return;
        }
        if (Math.abs(dy) < drag.threshold) return;
        drag.moved = true;
        suppressClickRef.current = true;
        setIsDraggingSheet(true);
      }
      const clampedHeight = clampMobileSheetHeight(drag.startHeight + (drag.startY - ev.clientY));
      const now = performance.now();
      const dt = Math.max(8, now - drag.lastT);
      drag.velocityY = (ev.clientY - drag.lastY) / dt; // px/ms, negative = flick up
      drag.lastY = ev.clientY;
      drag.lastT = now;
      drag.currentHeight = clampedHeight;
      paintSheetDragHeight(clampedHeight);
    };

    const finish = () => {
      if (!drag.active) return;
      drag.active = false;
      cleanup();
      if (!drag.moved) return;
      snapMobileSheet(drag.currentHeight, drag.velocityY, mobileMode);
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
    };

    const onWinEnd = (ev: PointerEvent) => {
      if (ev.pointerId !== drag.pointerId) return;
      finish();
    };

    const onWinBlur = () => finish();

    mobileDragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinEnd);
    window.addEventListener('pointercancel', onWinEnd);
    window.addEventListener('blur', onWinBlur);
  };

  const onMobileHandlePointerDown = (e: React.PointerEvent<HTMLDivElement>) =>
    startMobileDrag(e, 5);

  const onMobileHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) =>
    startMobileDrag(e, 8);

  const clampDesktopPos = (x: number, y: number, width = 392) => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 760;
    const maxX = Math.max(12, vw - width - 12);
    const maxY = Math.max(12, vh - 300);
    return {
      x: Math.min(Math.max(12, Math.round(x)), maxX),
      y: Math.min(Math.max(12, Math.round(y)), maxY),
    };
  };

  useEffect(() => {
    if (!isDesktop || !desktopPos) return;
    const onResize = () => {
      const width = sheetDomRef.current?.getBoundingClientRect().width ?? 392;
      setDesktopPos((prev) => (prev ? clampDesktopPos(prev.x, prev.y, width) : prev));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [isDesktop, desktopPos]);

  useEffect(
    () => () => {
      desktopDragCleanupRef.current?.();
      if (desktopDragRafRef.current !== null) {
        cancelAnimationFrame(desktopDragRafRef.current);
      }
    },
    []
  );

  const startDesktopDrag = (e: React.PointerEvent<HTMLElement>, threshold = 3) => {
    if (!isDesktop || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, textarea, select, [data-no-drag="true"]')) return;
    const rect = sheetDomRef.current?.getBoundingClientRect();
    if (!rect) return;

    desktopDragCleanupRef.current?.();

    const drag = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: rect.left,
      originY: rect.top,
      width: rect.width,
      currentX: rect.left,
      currentY: rect.top,
      active: true,
      moved: false,
    };

    const paintDesktopDrag = (x: number, y: number) => {
      desktopDragPosRef.current = { x, y };
      if (desktopDragRafRef.current !== null) return;
      desktopDragRafRef.current = requestAnimationFrame(() => {
        desktopDragRafRef.current = null;
        const el = sheetDomRef.current;
        const pos = desktopDragPosRef.current;
        if (el && pos) {
          el.style.left = `${pos.x}px`;
          el.style.top = `${pos.y}px`;
          el.style.bottom = 'auto';
          el.style.height = `min(660px, calc(100dvh - ${pos.y + 16}px))`;
          el.style.maxHeight = `calc(100dvh - ${pos.y + 16}px)`;
          el.style.transition = 'none';
        }
      });
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinEnd);
      window.removeEventListener('pointercancel', onWinEnd);
      window.removeEventListener('blur', onWinBlur);
      if (desktopDragCleanupRef.current === cleanup) {
        desktopDragCleanupRef.current = null;
      }
    };

    const onWinMove = (ev: PointerEvent) => {
      if (!drag.active || ev.pointerId !== drag.pointerId) return;
      const dx = ev.clientX - drag.startX;
      const dy = ev.clientY - drag.startY;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < threshold) return;
        drag.moved = true;
        suppressClickRef.current = true;
        setIsDraggingDesktop(true);
      }
      const next = clampDesktopPos(drag.originX + dx, drag.originY + dy, drag.width);
      drag.currentX = next.x;
      drag.currentY = next.y;
      paintDesktopDrag(next.x, next.y);
    };

    const finish = () => {
      if (!drag.active) return;
      drag.active = false;
      cleanup();
      if (desktopDragRafRef.current !== null) {
        cancelAnimationFrame(desktopDragRafRef.current);
        desktopDragRafRef.current = null;
      }
      desktopDragPosRef.current = null;
      if (!drag.moved) return;
      setIsDraggingDesktop(false);
      setDesktopPos({ x: drag.currentX, y: drag.currentY });
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    };

    const onWinEnd = (ev: PointerEvent) => {
      if (ev.pointerId !== drag.pointerId) return;
      finish();
    };

    const onWinBlur = () => finish();

    desktopDragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinEnd);
    window.addEventListener('pointercancel', onWinEnd);
    window.addEventListener('blur', onWinBlur);
  };

  const onDesktopHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) =>
    startDesktopDrag(e, 3);

  const resetDesktopPosition = () => {
    const el = sheetDomRef.current;
    if (el) {
      el.style.left = '';
      el.style.top = '';
      el.style.bottom = '';
      el.style.height = '';
      el.style.maxHeight = '';
      el.style.transition = '';
    }
    setDesktopPos(null);
  };

  // Allow dragging the sheet down when a mobile scrollable list is at its very top
  useEffect(() => {
    const bodyEl = sheetBodyRef.current;
    if (isDesktop || !bodyEl) return;

    let touchState: {
      startX: number;
      startY: number;
      startHeight: number;
      currentHeight: number;
      lastY: number;
      lastT: number;
      velocityY: number;
      scrollEl: HTMLElement | null;
      lockedDrag: boolean;
      aborted: boolean;
    } | null = null;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      const scrollEl = target?.closest('.glass-scroll') as HTMLElement | null;
      const isVerticalScroll =
        scrollEl !== null && scrollEl.scrollHeight > scrollEl.clientHeight + 2;
      if (!isVerticalScroll) return;
      if (scrollEl.scrollTop > 1) return;
      const rect = sheetDomRef.current?.getBoundingClientRect();
      if (!rect) return;
      const t = e.touches[0];
      touchState = {
        startX: t.clientX,
        startY: t.clientY,
        startHeight: rect.height,
        currentHeight: rect.height,
        lastY: t.clientY,
        lastT: performance.now(),
        velocityY: 0,
        scrollEl,
        lockedDrag: false,
        aborted: false,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!touchState || touchState.aborted || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - touchState.startX;
      const dy = t.clientY - touchState.startY;
      if (!touchState.lockedDrag) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
          touchState.aborted = true;
          return;
        }
        if (dy < -6) {
          // Swiping up inside list -> let list scroll normally
          touchState.aborted = true;
          return;
        }
        if (dy > 8 && (touchState.scrollEl?.scrollTop ?? 0) <= 1) {
          touchState.lockedDrag = true;
          suppressClickRef.current = true;
          setIsDraggingSheet(true);
        } else {
          return;
        }
      }
      if (e.cancelable) e.preventDefault();
      const clampedHeight = clampMobileSheetHeight(touchState.startHeight - dy);
      const now = performance.now();
      const dt = Math.max(8, now - touchState.lastT);
      touchState.velocityY = (t.clientY - touchState.lastY) / dt;
      touchState.lastY = t.clientY;
      touchState.lastT = now;
      touchState.currentHeight = clampedHeight;
      paintSheetDragHeight(clampedHeight);
    };

    const onTouchEnd = () => {
      if (!touchState) return;
      const ended = touchState;
      touchState = null;
      if (!ended.lockedDrag) return;
      snapMobileSheet(ended.currentHeight, ended.velocityY, mobileMode);
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    };

    bodyEl.addEventListener('touchstart', onTouchStart, { passive: true });
    bodyEl.addEventListener('touchmove', onTouchMove, { passive: false });
    bodyEl.addEventListener('touchend', onTouchEnd, { passive: true });
    bodyEl.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      bodyEl.removeEventListener('touchstart', onTouchStart);
      bodyEl.removeEventListener('touchmove', onTouchMove);
      bodyEl.removeEventListener('touchend', onTouchEnd);
      bodyEl.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [isDesktop, mobileMode]);

  if (desktopCollapsed) {
    return (
      <div
        className="st-hud-top fixed left-4 top-[76px] z-20 hidden md:block"
        style={
          desktopPos
            ? { left: `${desktopPos.x}px`, top: `${desktopPos.y}px` }
            : undefined
        }
      >
        <button
          type="button"
          onClick={() => setDesktopCollapsed(false)}
          className="liquid-glass st-press flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold"
        >
          <PanelLeftOpen size={15} />
          <span>Routes ({routes.length})</span>
          {movingCount > 0 && (
            <span
              className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular"
              style={{
                background: 'var(--accent-live-soft)',
                color: 'var(--accent-live)',
              }}
            >
              <span
                className="animate-live-dot h-1.5 w-1.5 rounded-full"
                style={{ background: 'var(--accent-live)' }}
              />
              {movingCount}
            </span>
          )}
        </button>
      </div>
    );
  }

  const showPeekSummary = mobileMode === 'peek' && !dragAbovePeek;

  const mobileFrameClass = isDraggingSheet
    ? 'bottom-0 left-0 right-0 rounded-t-[20px]'
    : mobileMode === 'full'
    ? 'bottom-0 left-0 right-0 top-[60px] rounded-t-[20px]'
    : mobileMode === 'peek'
    ? 'bottom-0 left-0 right-0 h-auto rounded-t-[20px] md:h-auto'
    : 'bottom-0 left-0 right-0 h-[43dvh] min-h-[250px] max-h-[380px] rounded-t-[20px] md:h-auto md:max-h-none';

  const combinedAsideStyle: React.CSSProperties | undefined = !isDesktop
    ? isDraggingSheet
      ? { transition: 'none', willChange: 'height' }
      : {
          transition:
            'height 260ms cubic-bezier(0.16, 1, 0.3, 1), top 260ms cubic-bezier(0.16, 1, 0.3, 1)',
        }
    : desktopPos
    ? {
        left: `${desktopPos.x}px`,
        top: `${desktopPos.y}px`,
        bottom: 'auto',
        height: `min(660px, calc(100dvh - ${desktopPos.y + 16}px))`,
        maxHeight: `calc(100dvh - ${desktopPos.y + 16}px)`,
        transition: isDraggingDesktop ? 'none' : undefined,
        willChange: isDraggingDesktop ? 'left, top' : undefined,
      }
    : undefined;

  return (
    <aside
      ref={sheetDomRef}
      style={combinedAsideStyle}
      onClickCapture={(e) => {
        if (suppressClickRef.current) {
          e.preventDefault();
          e.stopPropagation();
          suppressClickRef.current = false;
        }
      }}
      aria-label="Transit routes and trip details"
      className={`liquid-glass st-hud-sheet fixed z-20 flex flex-col overflow-hidden md:bottom-4 md:left-4 md:top-[76px] md:w-[392px] md:rounded-[24px] ${
        isDraggingDesktop ? 'select-none' : ''
      } ${mobileFrameClass}`}
    >
      {/* Desktop movable grip bar */}
      <div
        onPointerDown={onDesktopHeaderPointerDown}
        onDoubleClick={resetDesktopPosition}
        title="Drag to move panel · Double-click to reset position"
        className={`hidden shrink-0 items-center justify-center gap-1.5 border-b py-1 select-none transition-colors hover:bg-[var(--glass-bg-hover)] md:flex ${
          isDraggingDesktop ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{ borderColor: 'var(--hairline)', touchAction: 'none' }}
      >
        <GripHorizontal size={14} style={{ color: 'var(--text-muted)' }} />
      </div>

      {/* Mobile sheet real-time finger-tracking glide handle */}
      <div
        onPointerDown={onMobileHandlePointerDown}
        style={{ touchAction: 'none' }}
        className="shrink-0 cursor-grab select-none active:cursor-grabbing md:hidden"
      >
        <div className="flex items-center justify-between px-3 pt-1.5 pb-0.5">
          <button
            type="button"
            data-sheet-arrow="true"
            onClick={stepMobileDown}
            disabled={mobileMode === 'peek'}
            aria-label="Minimize route sheet"
            className="flex h-8 w-8 items-center justify-center rounded-full transition-opacity disabled:opacity-25"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronDown size={16} />
          </button>

          <button
            type="button"
            onClick={() =>
              setMobileMode((prev) =>
                prev === 'peek' ? 'half' : prev === 'half' ? 'full' : 'half'
              )
            }
            aria-label="Drag or tap to resize route sheet"
            className="flex flex-1 flex-col items-center gap-0.5 px-4 py-1"
          >
            <span
              className="h-1 w-10 rounded-full opacity-50"
              style={{ background: 'var(--text-muted)' }}
            />
          </button>

          <button
            type="button"
            data-sheet-arrow="true"
            onClick={stepMobileUp}
            disabled={mobileMode === 'full'}
            aria-label="Expand route sheet"
            className="flex h-8 w-8 items-center justify-center rounded-full transition-opacity disabled:opacity-25"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ChevronUp size={16} />
          </button>
        </div>

        {showPeekSummary && (
          <button
            type="button"
            onClick={() => setMobileMode('half')}
            className="flex w-full items-center justify-between gap-3 px-4 pb-[calc(0.65rem+env(safe-area-inset-bottom))] pt-0.5 text-left"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  selectedRoute?.isMoving || movingCount > 0 ? 'animate-live-dot' : ''
                }`}
                style={{ background: 'var(--accent-live)' }}
              />
              {selectedRoute ? (
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold">
                    <span className="font-mono-num">R{selectedRoute.shortNo}</span> ·{' '}
                    {selectedRoute.area}
                  </div>
                  <div className="text-[11px] tabular" style={{ color: 'var(--text-muted)' }}>
                    {selectedRoute.isMoving
                      ? `${Math.round(selectedRoute.telemetry?.speed_kmh ?? 0)} km/h · `
                      : ''}
                    {selectedRoute.stops.length} stops
                  </div>
                </div>
              ) : (
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold">
                    Campus Transit Fleet
                  </div>
                  <div className="text-[11px] tabular" style={{ color: 'var(--text-muted)' }}>
                    {routes.length} routes · {liveCount} live GPS · {movingCount} moving
                  </div>
                </div>
              )}
            </div>
            <span
              className="uber-cta shrink-0 rounded-full px-3 py-1.5 text-[11px]"
            >
              {selectedRoute ? 'Trip info' : 'Browse'}
            </span>
          </button>
        )}
      </div>

      {/* Sheet Body (hidden on mobile when minimized to 'peek') */}
      <div
        ref={sheetBodyRef}
        className={`min-h-0 flex-1 flex-col ${
          showPeekSummary ? 'hidden md:flex' : 'flex'
        }`}
      >
      {/* Selected Route Trip Detail Mode */}
      {selectedRoute ? (
        <div key={selectedRoute.id} className="st-view-enter flex min-h-0 flex-1 flex-col">
          {/* Header */}
          <div
            onPointerDown={(e) => {
              if (isDesktop) onDesktopHeaderPointerDown(e);
              else onMobileHeaderPointerDown(e);
            }}
            onDoubleClick={() => {
              if (isDesktop && desktopPos) resetDesktopPosition();
            }}
            style={{ borderColor: 'var(--hairline)', touchAction: 'none' }}
            className={`flex shrink-0 items-center justify-between gap-2 border-b px-4 py-2.5 md:select-none ${
              isDraggingDesktop ? 'md:cursor-grabbing' : 'md:cursor-grab'
            }`}
          >
            <button
              type="button"
              onClick={() => handlePickRoute(null)}
              className="st-press flex min-h-[34px] items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
            >
              <ArrowLeft size={14} />
              <span>All routes</span>
            </button>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onToggleFavorite(selectedRoute.id)}
                aria-label={favoriteIds.includes(selectedRoute.id) ? 'Unpin route' : 'Pin route'}
                title={favoriteIds.includes(selectedRoute.id) ? 'Unpin route' : 'Pin route'}
                className="st-press flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--glass-bg-hover)]"
                style={{
                  color: favoriteIds.includes(selectedRoute.id)
                    ? '#f59e0b'
                    : 'var(--text-secondary)',
                }}
              >
                <Star
                  size={15}
                  fill={favoriteIds.includes(selectedRoute.id) ? '#f59e0b' : 'none'}
                />
              </button>

              <button
                type="button"
                onClick={() => onShareRoute(selectedRoute)}
                aria-label="Copy shareable route link"
                title="Copy route link"
                className="st-press flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--glass-bg-hover)]"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Share2 size={14} />
              </button>

              <button
                type="button"
                onClick={() => onFocusRouteBus(selectedRoute)}
                title="Center map on bus"
                className="st-press flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                style={{
                  background: 'var(--input-bg)',
                  border: '1px solid var(--glass-border)',
                }}
              >
                <Crosshair size={13} />
                <span>Locate</span>
              </button>

              {desktopPos && (
                <button
                  type="button"
                  onClick={resetDesktopPosition}
                  title="Dock panel back to left"
                  aria-label="Reset panel position"
                  className="hidden h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--glass-bg-hover)] md:flex"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <RotateCcw size={13} />
                </button>
              )}

              <button
                type="button"
                onClick={() => setDesktopCollapsed(true)}
                aria-label="Hide panel"
                className="hidden h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--glass-bg-hover)] md:flex"
                style={{ color: 'var(--text-secondary)' }}
              >
                <PanelLeftClose size={15} />
              </button>
            </div>
          </div>

          {/* Unified scrollable Route Summary + Stop Timeline */}
          <div className="glass-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[calc(1rem+env(safe-area-inset-bottom))]">
          {/* Route Summary */}
          <div
            className="space-y-3 border-b px-4 py-3.5"
            style={{ borderColor: 'var(--hairline)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="font-mono-num rounded-lg px-2 py-0.5 text-xs font-bold"
                    style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                  >
                    ROUTE {selectedRoute.shortNo}
                  </span>
                  <span
                    className="flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                    style={{
                      background: selectedRoute.isLive
                        ? 'var(--accent-live-soft)'
                        : 'var(--input-bg)',
                      color: selectedRoute.isLive
                        ? 'var(--accent-live)'
                        : 'var(--text-muted)',
                      border: `1px solid ${
                        selectedRoute.isLive ? 'var(--accent-live-border)' : 'var(--glass-border)'
                      }`,
                    }}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        selectedRoute.isMoving ? 'animate-live-dot' : ''
                      }`}
                      style={{
                        background: selectedRoute.isLive
                          ? 'var(--accent-live)'
                          : 'var(--text-muted)',
                      }}
                    />
                    <span>{selectedRoute.telemetry?.status || 'Scheduled'}</span>
                  </span>
                </div>

                <h2 className="font-display mt-2 truncate text-lg font-bold tracking-tight">
                  {selectedRoute.area}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopyVehicle(selectedRoute.vehicle_no)}
                    title="Copy vehicle registration number"
                    className="font-mono-num st-press inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] transition-colors hover:bg-[var(--glass-bg-hover)]"
                    style={{
                      background: 'var(--input-bg)',
                      border: '1px solid var(--glass-border)',
                      color: copiedVehicle ? 'var(--accent-live)' : 'var(--text-secondary)',
                    }}
                  >
                    <span>{selectedRoute.vehicle_no}</span>
                    {copiedVehicle ? <Check size={10} /> : <Copy size={10} />}
                  </button>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    · {selectedRoute.stops.length} stops
                  </span>
                </div>
              </div>

              <div className="shrink-0 text-right">
                <div className="font-mono-num text-xl font-bold tabular">
                  {Math.round(selectedRoute.telemetry?.speed_kmh ?? 0)}
                  <span className="ml-0.5 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                    km/h
                  </span>
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Arrives {CAMPUS.arrivalTime}
                </div>
              </div>
            </div>

            {/* Distance, Est. Trip Duration & Progress Strip */}
            {selectedRouteMetrics && selectedRouteMetrics.distanceKm > 0 && (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="font-mono-num inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium tabular"
                    style={{
                      background: 'var(--input-bg)',
                      border: '1px solid var(--glass-border)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <RouteIcon size={11} style={{ color: 'var(--accent-live)' }} />
                    <span>
                      {routeGeometry?.distance_km ? '' : '~'}
                      {selectedRouteMetrics.distanceKm.toFixed(1)} km
                    </span>
                  </span>
                  {selectedRouteMetrics.estMinutes > 0 && (
                    <span
                      className="font-mono-num inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium tabular"
                      style={{
                        background: 'var(--input-bg)',
                        border: '1px solid var(--glass-border)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <Clock size={11} style={{ color: 'var(--accent-campus)' }} />
                      <span>~{selectedRouteMetrics.estMinutes} min</span>
                    </span>
                  )}
                  {selectedRouteMetrics.nearestStopName && (
                    <span
                      className="truncate rounded-lg px-2 py-1 text-[11px]"
                      style={{
                        background: 'var(--input-bg)',
                        border: '1px solid var(--glass-border)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {selectedStop ? 'Selected: ' : 'Near: '}
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {selectedRouteMetrics.nearestStopName}
                      </strong>
                    </span>
                  )}
                </div>

                {selectedRoute.stops.length > 1 && (
                  <div
                    className="h-1 w-full overflow-hidden rounded-full"
                    style={{ background: 'var(--input-bg)' }}
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full transition-all duration-500 ease-out"
                      style={{
                        width: `${Math.max(8, selectedRouteMetrics.progressPct)}%`,
                        background:
                          'linear-gradient(90deg, var(--accent-live), var(--accent-campus))',
                      }}
                    />
                  </div>
                )}
              </div>
            )}

            {selectedRoute.telemetry?.location && (
              <div
                className="flex items-start gap-2 rounded-xl px-3 py-2 text-xs leading-relaxed"
                style={{
                  background: 'var(--input-bg)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-secondary)',
                }}
              >
                <MapPin size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--accent-live)' }} />
                <span className="line-clamp-2">{selectedRoute.telemetry.location}</span>
              </div>
            )}

            {/* Driver & Quick Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="min-w-0">
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Driver
                </div>
                <div className="truncate text-xs font-semibold">
                  {selectedRoute.driver.name}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                <a
                  href={`tel:${selectedRoute.driver.phone}`}
                  className="liquid-pill flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Phone size={13} style={{ color: 'var(--accent-live)' }} />
                  <span>Call</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedStop
                      ? { lat: selectedStop.lat, lng: selectedStop.lng }
                      : selectedRoute.telemetry
                      ? { lat: selectedRoute.telemetry.lat, lng: selectedRoute.telemetry.lng }
                      : { lat: CAMPUS.lat, lng: CAMPUS.lng };
                    openDirections(target.lat, target.lng);
                  }}
                  className="uber-cta flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs"
                >
                  <Navigation size={13} />
                  <span>Directions</span>
                </button>
              </div>
            </div>
          </div>

          {/* Stop Timeline */}
          <div className="px-4 py-3">
            {selectedRoute.stops.length === 0 ? (
              <div
                className="rounded-2xl p-5 text-center text-xs leading-relaxed"
                style={{
                  background: 'var(--input-bg)',
                  border: '1px solid var(--glass-border)',
                  color: 'var(--text-secondary)',
                }}
              >
                Express route without fixed intermediate stops. Follow the live vehicle marker on the map.
              </div>
            ) : (
              <div className="relative pl-5">
                {/* Vertical connector */}
                <div
                  className="absolute bottom-4 left-[7px] top-3 w-[1.5px]"
                  style={{ background: 'var(--glass-border-strong)' }}
                />

                {selectedRoute.stops.map((stop, idx) => {
                  const isFirst = idx === 0;
                  const isLast = idx === selectedRoute.stops.length - 1;
                  const isActiveStop =
                    selectedStop?.s_no === stop.s_no && selectedStop?.name === stop.name;

                  return (
                    <div
                      key={`${stop.s_no}-${stop.name}`}
                      className="st-rise group relative flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 transition-colors hover:bg-[var(--glass-bg-hover)]"
                      style={{
                        background: isActiveStop ? 'var(--input-bg)' : 'transparent',
                        animationDelay: `${Math.min(idx, 12) * 16}ms`,
                      }}
                    >
                      {/* Timeline node */}
                      <span
                        className="absolute -left-[18px] top-1/2 -translate-y-1/2"
                        style={{
                          width: isActiveStop ? 12 : 9,
                          height: isActiveStop ? 12 : 9,
                          borderRadius: isLast ? 3 : '50%',
                          background: isFirst
                            ? 'var(--accent-live)'
                            : isLast
                            ? 'var(--accent-campus)'
                            : isActiveStop
                            ? 'var(--cta-bg)'
                            : 'var(--bg-canvas)',
                          border: `2px solid ${
                            isFirst
                              ? 'var(--accent-live)'
                              : isLast
                              ? 'var(--accent-campus)'
                              : 'var(--text-primary)'
                          }`,
                        }}
                      />

                      <button
                        type="button"
                        onClick={() => onSelectStop(stop)}
                        className="flex min-w-0 flex-1 items-center justify-between gap-2 py-0.5 text-left"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold">
                            {stop.name}
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            Stop {stop.s_no}
                          </div>
                        </div>

                        <div
                          className="font-mono-num flex shrink-0 items-center gap-1 text-xs font-medium tabular"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <Clock size={11} style={{ color: 'var(--text-muted)' }} />
                          <span>{stop.time}</span>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          </div>
        </div>
      ) : (
        /* Fleet Directory & Helpdesk Mode */
        <div className="flex min-h-0 flex-1 flex-col">
              {/* Header & Tabs */}
          <div
            onPointerDown={(e) => {
              if (!isDesktop) onMobileHeaderPointerDown(e);
            }}
            className="border-b px-3.5 pb-2 pt-1.5 md:px-4 md:pb-2.5 md:pt-2.5"
            style={{ borderColor: 'var(--hairline)', touchAction: isDesktop ? undefined : 'pan-x' }}
          >
            <div
              onPointerDown={onDesktopHeaderPointerDown}
              onDoubleClick={() => {
                if (isDesktop && desktopPos) resetDesktopPosition();
              }}
              className={`flex items-center justify-between gap-2 md:select-none ${
                isDraggingDesktop ? 'md:cursor-grabbing' : 'md:cursor-grab'
              }`}
              style={{ touchAction: isDesktop ? 'none' : undefined }}
            >
              <div className="min-w-0">
                <h2 className="font-display truncate text-sm font-bold tracking-tight sm:text-base">
                  Campus Transit Fleet
                </h2>
                <p className="text-[10.5px] tabular sm:text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {routes.length} routes · {liveCount} live GPS · Synced {lastSyncLabel}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                {desktopPos && (
                  <button
                    type="button"
                    onClick={resetDesktopPosition}
                    title="Dock panel back to left"
                    aria-label="Reset panel position"
                    className="hidden h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--glass-bg-hover)] md:flex"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <RotateCcw size={13} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDesktopCollapsed(true)}
                  aria-label="Hide panel"
                  className="hidden h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--glass-bg-hover)] md:flex"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <PanelLeftClose size={15} />
                </button>
              </div>
            </div>

            {/* Tablet region switcher (All MP | Bhopal | SISTec GN) — hidden on phone since map pill handles MP toggle */}
            {onSelectRegion && (
              <div
                className="relative mt-2 hidden grid-cols-3 rounded-xl p-0.5 md:grid lg:hidden"
                style={{
                  background: 'var(--input-bg)',
                  border: '1px solid var(--glass-border)',
                }}
                role="group"
                aria-label="Map region view"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-0.5 top-0.5 left-0.5 rounded-[10px] shadow-sm"
                  style={{
                    width: 'calc((100% - 4px) / 3)',
                    background: 'var(--cta-bg)',
                    transform: `translateX(${
                      activeRegion === 'MP' ? 0 : activeRegion === 'CAMPUS' ? 200 : 100
                    }%)`,
                    transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
                {(
                  [
                    { id: 'MP', label: 'All MP' },
                    { id: 'BHOPAL', label: 'Bhopal' },
                    { id: 'CAMPUS', label: 'SISTec GN' },
                  ] as { id: MapRegionMode; label: string }[]
                ).map((item) => {
                  const active = activeRegion === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectRegion(item.id)}
                      className="relative z-10 rounded-[10px] py-1 text-[11px] font-semibold transition-colors duration-200"
                      style={{
                        color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Interactive stats strip (desktop/tablet only; mobile uses clean header counts + tabs) */}
            <div className="mt-2 hidden grid-cols-3 gap-1.5 md:grid">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('LIVE');
                  setAreaFilter('ALL');
                }}
                className="st-press flex items-center justify-between rounded-xl px-2.5 py-1.5 text-left transition-all duration-200 hover:bg-[var(--glass-bg-hover)]"
                style={{
                  background:
                    activeTab === 'LIVE' ? 'var(--accent-live-soft)' : 'var(--input-bg)',
                  border: `1px solid ${
                    activeTab === 'LIVE' ? 'var(--accent-live-border)' : 'var(--glass-border)'
                  }`,
                }}
              >
                <span className="flex items-center gap-1 text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${movingCount > 0 ? 'animate-live-dot' : ''}`}
                    style={{ background: movingCount > 0 ? 'var(--accent-live)' : 'var(--text-muted)' }}
                  />
                  Moving
                </span>
                <span className="font-mono-num text-sm font-bold tabular" style={{ color: movingCount > 0 ? 'var(--accent-live)' : 'var(--text-primary)' }}>
                  {movingCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('LIVE');
                  setAreaFilter('LIVE');
                }}
                className="st-press flex items-center justify-between rounded-xl px-2.5 py-1.5 text-left transition-all duration-200 hover:bg-[var(--glass-bg-hover)]"
                style={{
                  background:
                    activeTab === 'LIVE' && areaFilter === 'LIVE'
                      ? 'rgba(59, 130, 246, 0.14)'
                      : 'var(--input-bg)',
                  border: `1px solid ${
                    activeTab === 'LIVE' && areaFilter === 'LIVE'
                      ? 'rgba(59, 130, 246, 0.36)'
                      : 'var(--glass-border)'
                  }`,
                }}
              >
                <span className="flex items-center gap-1 text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--accent-campus)' }} />
                  Live
                </span>
                <span className="font-mono-num text-sm font-bold tabular" style={{ color: 'var(--accent-campus)' }}>
                  {liveCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('ROUTES');
                  setAreaFilter('ALL');
                }}
                className="st-press flex items-center justify-between rounded-xl px-2.5 py-1.5 text-left transition-all duration-200 hover:bg-[var(--glass-bg-hover)]"
                style={{
                  background:
                    activeTab === 'ROUTES' ? 'var(--glass-bg-hover)' : 'var(--input-bg)',
                  border: `1px solid ${
                    activeTab === 'ROUTES' ? 'var(--glass-border-strong)' : 'var(--glass-border)'
                  }`,
                }}
              >
                <span className="flex items-center gap-1 text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  <Bus size={11} />
                  Fleet
                </span>
                <span className="font-mono-num text-sm font-bold tabular">
                  {routes.length}
                </span>
              </button>
            </div>

            {/* Animated Segmented Fleet Tabs with sliding thumb */}
            <div
              className="relative mt-2 grid grid-cols-3 rounded-xl p-1"
              style={{
                background: 'var(--input-bg)',
                border: '1px solid var(--glass-border)',
              }}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-1 top-1 left-1 rounded-lg shadow-sm"
                style={{
                  width: 'calc((100% - 8px) / 3)',
                  background: 'var(--cta-bg)',
                  transform: `translateX(${
                    (['ROUTES', 'LIVE', 'HELPDESK'] as SheetTab[]).indexOf(activeTab) * 100
                  }%)`,
                  transition: 'transform 240ms var(--ease-glide)',
                }}
              />
              {(
                [
                  { id: 'ROUTES', label: `All Routes` },
                  { id: 'LIVE', label: `Live (${liveCount})` },
                  { id: 'HELPDESK', label: 'Helpdesk' },
                ] as { id: SheetTab; label: string }[]
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className="relative z-10 rounded-lg py-1.5 text-[11.5px] font-semibold tabular transition-colors duration-200"
                    style={{
                      color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Pinned Quick-Jump bar (smoothly collapses when not in Routes/Live) */}
            <div
              className={`st-collapse-grid ${
                (activeTab === 'ROUTES' || activeTab === 'LIVE') && pinnedRoutes.length > 0
                  ? 'is-open'
                  : ''
              }`}
            >
              <div className="st-collapse-inner">
                <div className="glass-scroll mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {pinnedRoutes.map((pr) => (
                    <button
                      key={`pin-${pr.id}`}
                      type="button"
                      onClick={() => handlePickRoute(pr.id)}
                      className="st-press flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                      style={{
                        background: 'rgba(245, 158, 11, 0.12)',
                        color: '#fbbf24',
                        border: '1px solid rgba(245, 158, 11, 0.28)',
                      }}
                    >
                      <Star size={10} fill="#fbbf24" />
                      <span className="font-mono-num">R{pr.shortNo}</span>
                      <span className="max-w-[90px] truncate">{pr.area}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Area filter pills (smoothly collapses on Helpdesk) */}
            <div
              className={`st-collapse-grid ${
                activeTab === 'ROUTES' || activeTab === 'LIVE' ? 'is-open' : ''
              }`}
            >
              <div className="st-collapse-inner">
                <div className="glass-scroll mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {AREA_FILTERS.map((f) => {
                    const active = areaFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setAreaFilter(f.id)}
                        className="st-press shrink-0 rounded-full px-3 py-1.5 text-[11px] font-medium transition-colors duration-150 md:px-2.5 md:py-1"
                        style={{
                          background: active ? 'var(--cta-bg)' : 'var(--input-bg)',
                          color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                          border: `1px solid ${active ? 'transparent' : 'var(--glass-border)'}`,
                        }}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Tab Content */}
          {activeTab === 'HELPDESK' ? (
            <div key="tab-helpdesk" className="st-view-enter glass-scroll min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              {/* Live Advisories */}
              <div className="space-y-2">
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Transport Advisories
                </div>
                {advisories.map((adv) => (
                  <div
                    key={adv.id}
                    className="rounded-2xl p-3.5"
                    style={{
                      background: 'var(--input-bg)',
                      border: '1px solid var(--glass-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        {adv.severity === 'warning' ? (
                          <AlertTriangle size={14} style={{ color: 'var(--accent-warn)' }} />
                        ) : (
                          <Info size={14} style={{ color: 'var(--accent-campus)' }} />
                        )}
                        <span>{adv.title}</span>
                      </div>
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {adv.timeAgo}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {adv.detail}
                    </p>
                    {adv.routeHint && (
                      <button
                        type="button"
                        onClick={() => handlePickRoute(adv.routeHint!)}
                        className="mt-2 text-xs font-semibold underline underline-offset-4"
                        style={{ color: 'var(--accent-live)' }}
                      >
                        View Route on map
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Contacts */}
              <div className="space-y-2">
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  SISTec Transport Supervision
                </div>
                <div
                  className="divide-y rounded-2xl"
                  style={{
                    background: 'var(--input-bg)',
                    border: '1px solid var(--glass-border)',
                    borderColor: 'var(--glass-border)',
                  }}
                >
                  {helpdeskContacts.map((c) => (
                    <div
                      key={c.phone}
                      className="flex items-center justify-between gap-3 p-3.5"
                      style={{ borderColor: 'var(--hairline)' }}
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                          {c.role}
                        </div>
                        <div className="truncate text-xs font-semibold">{c.name}</div>
                        <div className="truncate text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          {c.subtitle}
                        </div>
                      </div>
                      <a
                        href={`tel:${c.phone}`}
                        className="uber-cta st-press flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs"
                      >
                        <Phone size={12} />
                        <span>Call</span>
                      </a>
                    </div>
                  ))}
                </div>
              </div>

              {/* Destination Campus */}
              <div
                className="flex items-center justify-between gap-3 rounded-2xl p-3.5"
                style={{
                  background: 'var(--input-bg)',
                  border: '1px solid var(--glass-border)',
                }}
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-medium" style={{ color: 'var(--accent-campus)' }}>
                    Destination Campus · {CAMPUS.arrivalTime}
                  </div>
                  <div className="text-xs font-semibold">{CAMPUS.name}</div>
                  <div className="truncate text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    Gandhi Nagar, Opposite Airport, Bhopal
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openDirections(CAMPUS.lat, CAMPUS.lng)}
                  aria-label="Open campus in Google Maps"
                  className="liquid-pill st-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                >
                  <ExternalLink size={14} />
                </button>
              </div>
            </div>
          ) : (
            <div
              key={`tab-${activeTab}-${areaFilter}`}
              className="st-view-enter glass-scroll min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain pb-[calc(1rem+env(safe-area-inset-bottom))]"
              style={{ borderColor: 'var(--hairline)' }}
            >
              {filteredRoutes.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-2xl"
                    style={{
                      background: 'var(--input-bg)',
                      border: '1px solid var(--glass-border)',
                      color: areaFilter === 'PINNED' ? '#f59e0b' : 'var(--text-muted)',
                    }}
                  >
                    {areaFilter === 'PINNED' ? <Star size={18} /> : <Bus size={18} />}
                  </div>
                  <div className="space-y-1">
                    <div className="text-xs font-semibold">
                      {areaFilter === 'PINNED' ? 'No pinned routes' : 'No matching routes'}
                    </div>
                    <p className="max-w-[240px] text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      {areaFilter === 'PINNED'
                        ? 'Star any bus route to pin it to the top of your list.'
                        : 'Clear filters to view all active SISTec campus corridors.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('ROUTES');
                      setAreaFilter('ALL');
                    }}
                    className="uber-cta st-press rounded-full px-4 py-1.5 text-xs"
                  >
                    Show all routes
                  </button>
                </div>
              ) : (
                filteredRoutes.map((route) => {
                  const origin = route.stops[0]?.name || route.area;
                  const pinned = favoriteIds.includes(route.id);
                  const speed = Math.round(route.telemetry?.speed_kmh ?? 0);

                  return (
                    <div
                      key={route.id}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-[var(--glass-bg-hover)] md:gap-3 md:px-4 md:py-3"
                      style={{ borderColor: 'var(--hairline)' }}
                    >
                      <button
                        type="button"
                        onClick={() => handlePickRoute(route.id)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left md:gap-3"
                      >
                        <span
                          className="font-mono-num flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[11.5px] font-bold md:h-10 md:w-10 md:text-xs"
                          style={{
                            background: 'var(--input-bg)',
                            border: '1px solid var(--glass-border)',
                          }}
                        >
                          R{route.shortNo}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-[13px] font-semibold">
                              {route.area}
                            </span>
                            <span
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                route.isMoving ? 'animate-live-dot' : ''
                              }`}
                              style={{
                                background: route.isMoving
                                  ? 'var(--accent-live)'
                                  : route.isLive
                                  ? 'var(--accent-campus)'
                                  : 'var(--text-muted)',
                              }}
                              title={route.telemetry?.status || 'Scheduled'}
                            />
                            {route.isMoving && speed > 0 && (
                              <span
                                className="font-mono-num ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular"
                                style={{
                                  background: 'var(--accent-live-soft)',
                                  color: 'var(--accent-live)',
                                }}
                              >
                                {speed} km/h
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            {origin} → SISTec GN
                          </div>
                          <div className="font-mono-num mt-0.5 text-[10.5px] tabular" style={{ color: 'var(--text-muted)' }}>
                            {route.vehicle_no} · {route.stops.length} stops · {route.driver.name}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleFavorite(route.id)}
                        aria-label={pinned ? 'Unpin route' : 'Pin route'}
                        className="st-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--glass-bg-hover)]"
                        style={{ color: pinned ? '#f59e0b' : 'var(--text-muted)' }}
                      >
                        <Star
                          size={15}
                          fill={pinned ? '#f59e0b' : 'none'}
                        />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}
      </div>
    </aside>
  );
};
