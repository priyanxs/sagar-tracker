import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import mpBoundaryRaw from '../data/mp_boundary.json';
import {
  BHOPAL_BOUNDS,
  CAMPUS,
  MP_BOUNDS,
  MP_FALLBACK_POLYGON,
} from '../data/sagarService';
import type {
  BusStop,
  MapLayerMode,
  MapRegionMode,
  RouteGeometry,
  RouteWithTelemetry,
  ThemeMode,
} from '../types/transit';

interface MpBusMapProps {
  routes: RouteWithTelemetry[];
  selectedRoute: RouteWithTelemetry | null;
  selectedStop: BusStop | null;
  routeGeometry: RouteGeometry | null;
  showAllBuses: boolean;
  mapLayer: MapLayerMode;
  theme: ThemeMode;
  regionSignal: { mode: MapRegionMode; seq: number };
  zoomSignal: { delta: number; seq: number };
  focusCoordSignal: { lat: number; lng: number; zoom: number; seq: number } | null;
  userPosition: { lat: number; lng: number } | null;
  introZoom?: boolean;
  hudPadding?: boolean;
  fitPadding?: { topLeft: [number, number]; bottomRight: [number, number] };
  fitRouteSeq?: number;
  showEndpointPills?: boolean;
  onSelectRoute: (routeId: string) => void;
  onSelectStop: (stop: BusStop) => void;
  onZoomChange?: (zoom: number) => void;
}

// Light mode uses clean minimal roadmap tiles (styled in index.css);
// Dark & Satellite use keyless Leaflet tile endpoints styled in index.css.
const BASEMAPS: Record<MapLayerMode, { url: string; subdomains: string[] }> = {
  LIGHT: {
    url: 'https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
  },
  DARK: {
    url: 'https://{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
  },
  SATELLITE: {
    url: 'https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
  },
};

export const MpBusMap: React.FC<MpBusMapProps> = ({
  routes,
  selectedRoute,
  selectedStop,
  routeGeometry,
  showAllBuses,
  mapLayer,
  theme,
  regionSignal,
  zoomSignal,
  focusCoordSignal,
  userPosition,
  introZoom = false,
  hudPadding = true,
  fitPadding,
  fitRouteSeq = 0,
  showEndpointPills = false,
  onSelectRoute,
  onSelectStop,
  onZoomChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const labelLayerRef = useRef<L.TileLayer | null>(null);
  const mpLayerRef = useRef<L.LayerGroup | null>(null);
  const mpHubLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const fleetLayerRef = useRef<L.LayerGroup | null>(null);
  const fleetMarkersRef = useRef<
    Map<string, { marker: L.Marker; visualKey: string; tooltipKey: string }>
  >(new Map());
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const hasRenderedFleetRef = useRef(false);
  const introZoomRef = useRef(introZoom);
  const hudPaddingRef = useRef(hudPadding);
  hudPaddingRef.current = hudPadding;
  const fitPaddingRef = useRef(fitPadding);
  fitPaddingRef.current = fitPadding;
  const fittedRouteKeyRef = useRef<string | null>(null);
  const animatedRouteIdRef = useRef<string | null>(null);
  const lastFocusAtRef = useRef<number>(0);

  const onSelectRouteRef = useRef(onSelectRoute);
  const onSelectStopRef = useRef(onSelectStop);
  const onZoomChangeRef = useRef(onZoomChange);
  onSelectRouteRef.current = onSelectRoute;
  onSelectStopRef.current = onSelectStop;
  onZoomChangeRef.current = onZoomChange;

  // Initialize Leaflet map once
  useEffect(() => {
    const containerEl = containerRef.current;
    if (!containerEl || mapRef.current) return;

    const shouldZoomIn =
      introZoomRef.current &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const map = L.map(containerEl, {
      center: [23.285, 77.38],
      zoom: shouldZoomIn ? 11.4 : 12,
      minZoom: 5,
      maxZoom: 19,
      zoomControl: false,
      attributionControl: false,
      preferCanvas: true,
      markerZoomAnimation: false,
    });

    if (shouldZoomIn) {
      requestAnimationFrame(() => {
        if (mapRef.current !== map) return;
        map.flyTo([23.285, 77.38], 12, {
          duration: 0.45,
          easeLinearity: 0.25,
        });
      });
    }

    const mpLayer = L.layerGroup().addTo(map);
    const mpHubLayer = L.layerGroup().addTo(map);
    const routeLayer = L.layerGroup().addTo(map);
    const fleetLayer = L.layerGroup().addTo(map);
    const userLayer = L.layerGroup().addTo(map);

    // Subtle Madhya Pradesh outer border outline only (no area/district fill highlight)
    try {
      L.geoJSON(mpBoundaryRaw as GeoJSON.GeoJsonObject, {
        style: {
          color: '#64748b',
          weight: 1.25,
          opacity: 0.28,
          dashArray: '5 5',
          fill: false,
          fillOpacity: 0,
        },
        interactive: false,
      }).addTo(mpLayer);
    } catch {
      L.polygon(MP_FALLBACK_POLYGON, {
        color: '#64748b',
        weight: 1.25,
        opacity: 0.28,
        dashArray: '5 5',
        fill: false,
        fillOpacity: 0,
        interactive: false,
      }).addTo(mpLayer);
    }

    // SISTec GN Campus perimeter & beacon
    L.circle([CAMPUS.lat, CAMPUS.lng], {
      radius: 260,
      color: '#2563eb',
      weight: 1.5,
      opacity: 0.45,
      fillColor: '#3b82f6',
      fillOpacity: 0.09,
      interactive: false,
    }).addTo(mpLayer);

    const campusMarker = L.marker([CAMPUS.lat, CAMPUS.lng], {
      zIndexOffset: 600,
      icon: L.divIcon({
        className: '',
        html: `<div class="st-campus-marker"><span class="st-campus-dot"></span><span class="st-campus-pill">SISTec GN · 09:15 AM</span></div>`,
        iconSize: [165, 28],
        iconAnchor: [8, 14],
      }),
    }).addTo(mpLayer);

    campusMarker.on('click', () => {
      map.flyTo([CAMPUS.lat, CAMPUS.lng], 15, { duration: 0.5 });
    });

    // Notify zoom changes without highlighting MP districts/cities over the basemap
    const syncZoomState = () => {
      mpHubLayer.clearLayers();
      onZoomChangeRef.current?.(map.getZoom());
    };

    map.on('zoomend', syncZoomState);
    syncZoomState();

    // Keep Leaflet viewport aligned when embedded panels/mobile viewports resize
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        map.invalidateSize({ animate: false });
      });
      ro.observe(containerEl);
    }

    mapRef.current = map;
    mpLayerRef.current = mpLayer;
    mpHubLayerRef.current = mpHubLayer;
    routeLayerRef.current = routeLayer;
    fleetLayerRef.current = fleetLayer;
    userLayerRef.current = userLayer;

    return () => {
      ro?.disconnect();
      map.off('zoomend', syncZoomState);
      fleetMarkersRef.current.clear();
      hasRenderedFleetRef.current = false;
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      labelLayerRef.current = null;
    };
  }, []);

  // Switch basemap (Light = minimal roadmap / Dark / Satellite)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const cfg = BASEMAPS[mapLayer] || BASEMAPS.DARK;
    const previousTiles = tileLayerRef.current;
    const previousLabels = labelLayerRef.current;

    const nextTiles = L.tileLayer(cfg.url, {
      subdomains: cfg.subdomains,
      maxZoom: 20,
      updateWhenIdle: false,
      updateWhenZooming: true,
      keepBuffer: 2,
      className: 'st-basemap-tiles',
    }).addTo(map);
    tileLayerRef.current = nextTiles;

    let dropped = false;
    const dropPrevious = () => {
      if (dropped || mapRef.current !== map) return;
      dropped = true;
      if (previousTiles && map.hasLayer(previousTiles)) map.removeLayer(previousTiles);
      if (previousLabels && map.hasLayer(previousLabels)) map.removeLayer(previousLabels);
    };

    let timer: number | null = null;
    if (previousTiles) {
      nextTiles.once('load', dropPrevious);
      timer = window.setTimeout(dropPrevious, 900);
    }

    return () => {
      if (timer !== null) window.clearTimeout(timer);
      nextTiles.off('load', dropPrevious);
      dropPrevious();
    };
  }, [mapLayer]);

  // Re-style map overlays on theme change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.fire('zoomend');
  }, [theme]);

  const getBoundsPadding = (): { topLeft: [number, number]; bottomRight: [number, number] } => {
    const isDesktop = window.innerWidth >= 768;
    if (isDesktop && fitPaddingRef.current) {
      return fitPaddingRef.current;
    }
    if (hudPaddingRef.current) {
      return isDesktop
        ? { topLeft: [425, 88], bottomRight: [64, 42] }
        : { topLeft: [24, 76], bottomRight: [24, 240] };
    }
    return { topLeft: [28, 44], bottomRight: [28, 36] };
  };

  // Handle MP / Bhopal / Campus region focus switches
  useEffect(() => {
    const map = mapRef.current;
    if (!map || regionSignal.seq === 0) return;

    const { topLeft, bottomRight } = getBoundsPadding();

    if (regionSignal.mode === 'MP') {
      map.flyToBounds(MP_BOUNDS, {
        paddingTopLeft: topLeft,
        paddingBottomRight: bottomRight,
        duration: 0.55,
      });
    } else if (regionSignal.mode === 'BHOPAL') {
      map.flyToBounds(BHOPAL_BOUNDS, {
        paddingTopLeft: topLeft,
        paddingBottomRight: bottomRight,
        duration: 0.5,
      });
    } else {
      map.flyTo([CAMPUS.lat, CAMPUS.lng], 15, { duration: 0.5 });
    }
  }, [regionSignal]);

  // Handle zoom +/- controls
  useEffect(() => {
    const map = mapRef.current;
    if (!map || zoomSignal.seq === 0) return;
    if (zoomSignal.delta > 0) map.zoomIn();
    else map.zoomOut();
  }, [zoomSignal]);

  // Fly to searched city / stop / bus coordinates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusCoordSignal) return;
    lastFocusAtRef.current = performance.now();
    map.flyTo([focusCoordSignal.lat, focusCoordSignal.lng], focusCoordSignal.zoom, {
      duration: 0.58,
    });
  }, [focusCoordSignal]);

  const selectedRouteRef = useRef(selectedRoute);
  selectedRouteRef.current = selectedRoute;

  // Render selected route polyline, endpoint pills & stops
  useEffect(() => {
    const map = mapRef.current;
    const layer = routeLayerRef.current;
    const activeRoute = selectedRouteRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (!activeRoute) {
      fittedRouteKeyRef.current = null;
      animatedRouteIdRef.current = null;
      return;
    }

    const stopPoints: [number, number][] = activeRoute.stops.map((s) => [s.lat, s.lng]);
    const hasRoadGeometry = Boolean(
      routeGeometry && routeGeometry.polyline && routeGeometry.polyline.length > 1
    );
    const polyPoints = hasRoadGeometry ? routeGeometry!.polyline : stopPoints;

    // Draw clean crisp blue route path (solid casing + vibrant primary line)
    if (polyPoints.length > 1) {
      L.polyline(polyPoints, {
        color: theme === 'dark' ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.92)',
        weight: 7,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(layer);

      L.polyline(polyPoints, {
        color: theme === 'dark' ? '#3b82f6' : '#2563eb',
        weight: 4,
        opacity: 0.94,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(layer);
    }

    const animateNodes = animatedRouteIdRef.current !== activeRoute.id;
    animatedRouteIdRef.current = activeRoute.id;

    activeRoute.stops.forEach((stop, index) => {
      const isSelected =
        selectedStop &&
        selectedStop.s_no === stop.s_no &&
        selectedStop.name === stop.name;
      const isStart = index === 0;
      const isLast = index === activeRoute.stops.length - 1;
      if (isLast && stop.name.toUpperCase().includes('SISTEC')) return;

      const nodeDelay = animateNodes
        ? `animation-delay:${Math.min(index, 12) * 16}ms`
        : 'animation:none';
      const nodeMarker = L.marker([stop.lat, stop.lng], {
        zIndexOffset: isSelected ? 820 : isStart ? 620 : 520,
        icon: L.divIcon({
          className: '',
          html: `<div class="st-stop-node ${isStart ? 'is-start' : ''} ${
            isSelected ? 'is-selected' : ''
          }" style="${nodeDelay}"></div>`,
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        }),
      }).addTo(layer);

      const safeStopName = stop.name
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

      nodeMarker.bindPopup(
        `<div style="min-width:155px;font-size:12px;line-height:1.45">
          <div style="font-weight:700">${safeStopName}</div>
          <div style="opacity:0.75;font-size:11px;margin-top:2px">Stop #${stop.s_no} · Scheduled ${stop.time}</div>
        </div>`,
        { className: 'st-popup', closeButton: false }
      );

      nodeMarker.on('click', () => {
        onSelectStopRef.current(stop);
      });

      if (showEndpointPills && isStart) {
        L.marker([stop.lat, stop.lng], {
          interactive: false,
          zIndexOffset: 650,
          icon: L.divIcon({
            className: '',
            html: `<div class="st-route-pill ${theme === 'dark' ? 'is-dark' : ''}">Origin · ${safeStopName}</div>`,
            iconSize: [0, 0],
          }),
        }).addTo(layer);
      }
    });

    // Fit map bounds when a new route is selected, its road geometry arrives, or Locate is pressed
    const fitKey = `${activeRoute.id}:${hasRoadGeometry ? 'road' : 'stops'}:${fitRouteSeq}`;
    if (fittedRouteKeyRef.current !== fitKey) {
      fittedRouteKeyRef.current = fitKey;
      if (performance.now() - lastFocusAtRef.current < 260) {
        return;
      }
      const boundsCoords: [number, number][] = [...polyPoints];
      if (activeRoute.telemetry) {
        boundsCoords.push([activeRoute.telemetry.lat, activeRoute.telemetry.lng]);
      }
      if (boundsCoords.length > 1) {
        const { topLeft, bottomRight } = getBoundsPadding();
        map.flyToBounds(boundsCoords, {
          paddingTopLeft: topLeft,
          paddingBottomRight: bottomRight,
          maxZoom: 14,
          duration: 0.5,
        });
      } else if (activeRoute.telemetry) {
        map.flyTo([activeRoute.telemetry.lat, activeRoute.telemetry.lng], 14, { duration: 0.5 });
      }
    }
  }, [selectedRoute?.id, selectedRoute?.stops, selectedStop, routeGeometry, theme, showEndpointPills, fitRouteSeq]);

  // Diff & update live bus chips in place so 43 DOM markers aren't rebuilt on every telemetry tick
  useEffect(() => {
    const layer = fleetLayerRef.current;
    if (!layer) return;

    const isLight = theme === 'light';
    const isFirstFleetPaint = !hasRenderedFleetRef.current;
    hasRenderedFleetRef.current = true;

    const visibleRoutes = showAllBuses
      ? routes
      : selectedRoute
      ? routes.filter((r) => r.id === selectedRoute.id)
      : routes;

    const visibleMap = new Map<string, RouteWithTelemetry>();
    for (const r of visibleRoutes) {
      if (r.telemetry && r.telemetry.lat && r.telemetry.lng) {
        visibleMap.set(r.id, r);
      }
    }

    // Remove stale markers no longer in view
    for (const [id, entry] of fleetMarkersRef.current.entries()) {
      if (!visibleMap.has(id)) {
        layer.removeLayer(entry.marker);
        fleetMarkersRef.current.delete(id);
      }
    }

    let idx = 0;
    for (const route of visibleMap.values()) {
      const tel = route.telemetry!;
      const isSelected = selectedRoute?.id === route.id;
      const dotColor = route.isMoving
        ? '#06c167'
        : route.isLive
        ? '#3b82f6'
        : '#71717a';
      const headingDeg = route.isMoving ? Math.round(tel.heading || 0) : -1;
      const stateChar = route.isMoving ? 'M' : route.isLive ? 'A' : 'O';
      const visualKey = `${isLight ? 'L' : 'D'}|${isSelected ? 'S' : ''}|${stateChar}|${route.shortNo}|${headingDeg}`;
      const speedInfo = route.isMoving
        ? `${Math.round(tel.speed_kmh)} km/h`
        : tel.status || 'Scheduled';
      const tooltipKey = `${route.shortNo}|${route.area}|${speedInfo}|${route.driver.name}`;
      const zIndex = isSelected ? 950 : route.isLive ? 450 : 300;

      const buildIcon = (withIntroDelay: boolean) => {
        const delayStyle = withIntroDelay
          ? `animation-delay:${Math.min(idx, 18) * 14}ms`
          : 'animation:none';
        const headingArrow = route.isMoving
          ? `<span style="display:inline-block;font-size:9px;line-height:1;opacity:0.85;transform:rotate(${headingDeg}deg)">▲</span>`
          : '';
        return L.divIcon({
          className: '',
          html: `<div class="st-bus-chip ${isLight ? 'is-light' : ''} ${
            isSelected ? 'is-selected' : ''
          }" style="${delayStyle}"><span class="st-bus-dot ${
            route.isMoving ? 'is-moving' : ''
          }" style="background:${dotColor}"></span><span>R${route.shortNo}</span>${headingArrow}</div>`,
          iconSize: [0, 0],
        });
      };

      const buildTooltipHtml = () => {
        const safeArea = route.area
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
        const safeDriver = route.driver.name
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
        return `<div style="font-weight:700">Route ${route.shortNo} · ${safeArea}</div><div style="opacity:0.78;font-size:10.5px">${speedInfo} · ${safeDriver}</div>`;
      };

      const existing = fleetMarkersRef.current.get(route.id);
      if (existing) {
        const pos = existing.marker.getLatLng();
        if (pos.lat !== tel.lat || pos.lng !== tel.lng) {
          existing.marker.setLatLng([tel.lat, tel.lng]);
        }
        existing.marker.setZIndexOffset(zIndex);
        if (existing.visualKey !== visualKey) {
          existing.marker.setIcon(buildIcon(false));
          existing.visualKey = visualKey;
        }
        if (existing.tooltipKey !== tooltipKey) {
          existing.marker.setTooltipContent(buildTooltipHtml());
          existing.tooltipKey = tooltipKey;
        }
      } else {
        const marker = L.marker([tel.lat, tel.lng], {
          zIndexOffset: zIndex,
          icon: buildIcon(isFirstFleetPaint),
        }).addTo(layer);

        marker.bindTooltip(buildTooltipHtml(), {
          className: 'st-tooltip',
          direction: 'top',
          offset: [0, -12],
        });

        const routeId = route.id;
        marker.on('click', () => {
          onSelectRouteRef.current(routeId);
        });

        fleetMarkersRef.current.set(route.id, { marker, visualKey, tooltipKey });
      }
      idx += 1;
    }
  }, [routes, selectedRoute, showAllBuses, theme]);

  // Render user's current GPS dot
  useEffect(() => {
    const layer = userLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!userPosition) return;

    L.circle([userPosition.lat, userPosition.lng], {
      radius: 120,
      color: '#06c167',
      weight: 1.5,
      fillColor: '#06c167',
      fillOpacity: 0.14,
      interactive: false,
    }).addTo(layer);

    L.circleMarker([userPosition.lat, userPosition.lng], {
      radius: 6.5,
      color: '#ffffff',
      weight: 2.5,
      fillColor: '#06c167',
      fillOpacity: 1,
    }).addTo(layer);
  }, [userPosition]);

  return (
    <div
      className={`relative h-full w-full map-mode-${mapLayer.toLowerCase()} ${
        introZoom ? 'st-map-enter' : ''
      }`}
    >
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
};
