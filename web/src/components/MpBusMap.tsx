import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import mpBoundaryRaw from '../data/mp_boundary.json';
import {
  BHOPAL_BOUNDS,
  CAMPUS,
  MP_BOUNDS,
  MP_FALLBACK_POLYGON,
  MP_HUBS,
} from '../data/sagarService';
import type {
  BusStop,
  MapLayerMode,
  MapRegionMode,
  PlannedTrip,
  RouteGeometry,
  RouteWithTelemetry,
  ThemeMode,
} from '../types/transit';

interface MpBusMapProps {
  routes: RouteWithTelemetry[];
  selectedRoute: RouteWithTelemetry | null;
  selectedStop: BusStop | null;
  routeGeometry: RouteGeometry | null;
  activeTripPlan?: PlannedTrip | null;
  mapPickMode?: 'ORIGIN' | 'DEST' | null;
  showAllBuses: boolean;
  mapLayer: MapLayerMode;
  theme: ThemeMode;
  regionSignal: { mode: MapRegionMode; seq: number };
  zoomSignal: { delta: number; seq: number };
  focusCoordSignal: { lat: number; lng: number; zoom: number; seq: number } | null;
  userPosition: { lat: number; lng: number } | null;
  introZoom?: boolean;
  onSelectRoute: (routeId: string) => void;
  onSelectStop: (stop: BusStop) => void;
  onMapPickCoord?: (coord: { lat: number; lng: number }) => void;
  onZoomChange?: (zoom: number) => void;
}

// Google tiles, toned down to the flat Uber-style basemap by CSS in index.css
// (.map-mode-light / .map-mode-dark). Keyless, so no watermark or quota.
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
  activeTripPlan = null,
  mapPickMode = null,
  showAllBuses,
  mapLayer,
  theme,
  regionSignal,
  zoomSignal,
  focusCoordSignal,
  userPosition,
  introZoom = false,
  onSelectRoute,
  onSelectStop,
  onMapPickCoord,
  onZoomChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const labelLayerRef = useRef<L.TileLayer | null>(null);
  const mpLayerRef = useRef<L.LayerGroup | null>(null);
  const mpHubLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const tripLayerRef = useRef<L.LayerGroup | null>(null);
  const fleetLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const hasRenderedFleetRef = useRef(false);
  const introZoomRef = useRef(introZoom);
  const fittedRouteKeyRef = useRef<string | null>(null);
  const animatedRouteIdRef = useRef<string | null>(null);

  const onSelectRouteRef = useRef(onSelectRoute);
  const onSelectStopRef = useRef(onSelectStop);
  const onMapPickCoordRef = useRef(onMapPickCoord);
  const mapPickModeRef = useRef(mapPickMode);
  const onZoomChangeRef = useRef(onZoomChange);
  onSelectRouteRef.current = onSelectRoute;
  onSelectStopRef.current = onSelectStop;
  onMapPickCoordRef.current = onMapPickCoord;
  mapPickModeRef.current = mapPickMode;
  onZoomChangeRef.current = onZoomChange;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const shouldZoomIn =
      introZoomRef.current &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const map = L.map(containerRef.current, {
      center: [23.285, 77.38],
      zoom: shouldZoomIn ? 10.8 : 12,
      minZoom: 5,
      maxZoom: 19,
      zoomControl: false,
      attributionControl: false,
    });

    if (shouldZoomIn) {
      requestAnimationFrame(() => {
        map.flyTo([23.285, 77.38], 12, {
          duration: 0.9,
          easeLinearity: 0.22,
        });
      });
    }

    const mpLayer = L.layerGroup().addTo(map);
    const mpHubLayer = L.layerGroup().addTo(map);
    const routeLayer = L.layerGroup().addTo(map);
    const tripLayer = L.layerGroup().addTo(map);
    const fleetLayer = L.layerGroup().addTo(map);
    const userLayer = L.layerGroup().addTo(map);

    // Draw Madhya Pradesh state border
    try {
      L.geoJSON(mpBoundaryRaw as GeoJSON.GeoJsonObject, {
        style: {
          color: '#06c167',
          weight: 2,
          opacity: 0.48,
          dashArray: '6 5',
          fillColor: '#06c167',
          fillOpacity: 0.03,
        },
        interactive: false,
      }).addTo(mpLayer);
    } catch {
      L.polygon(MP_FALLBACK_POLYGON, {
        color: '#06c167',
        weight: 2,
        opacity: 0.45,
        dashArray: '6 5',
        fillColor: '#06c167',
        fillOpacity: 0.03,
        interactive: false,
      }).addTo(mpLayer);
    }

    // SISTec GN Campus perimeter & beacon
    L.circle([CAMPUS.lat, CAMPUS.lng], {
      radius: 260,
      color: '#3b82f6',
      weight: 1.5,
      opacity: 0.5,
      fillColor: '#3b82f6',
      fillOpacity: 0.1,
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
      map.flyTo([CAMPUS.lat, CAMPUS.lng], 15, { duration: 0.7 });
    });

    // MP Major City Hubs (shown cleanly when zoomed out across MP)
    const syncHubVisibility = () => {
      const z = map.getZoom();
      onZoomChangeRef.current?.(z);
      mpHubLayer.clearLayers();
      if (z <= 10) {
        const isLight = document.documentElement.classList.contains('light');
        MP_HUBS.forEach((hub) => {
          const marker = L.marker([hub.lat, hub.lng], {
            zIndexOffset: 250,
            icon: L.divIcon({
              className: '',
              html: `<div class="st-mp-city ${isLight ? 'is-light' : ''}"><span>${hub.name}</span></div>`,
              iconSize: [0, 0],
            }),
          }).addTo(mpHubLayer);

          marker.bindPopup(
            `<div style="min-width:140px;font-size:12px;line-height:1.45">
              <div style="font-weight:700;margin-bottom:2px">${hub.name}, MP</div>
              <div style="opacity:0.75;font-size:11px">${hub.tag}</div>
            </div>`,
            { className: 'st-popup', closeButton: false }
          );

          marker.on('click', () => {
            map.flyTo([hub.lat, hub.lng], hub.name === 'Bhopal' ? 12 : 10, { duration: 0.7 });
          });
        });
      }
    };

    const onMapClick = (ev: L.LeafletMouseEvent) => {
      if (mapPickModeRef.current && onMapPickCoordRef.current) {
        onMapPickCoordRef.current({ lat: ev.latlng.lat, lng: ev.latlng.lng });
      }
    };

    map.on('zoomend', syncHubVisibility);
    map.on('click', onMapClick);
    syncHubVisibility();

    mapRef.current = map;
    mpLayerRef.current = mpLayer;
    mpHubLayerRef.current = mpHubLayer;
    routeLayerRef.current = routeLayer;
    tripLayerRef.current = tripLayer;
    fleetLayerRef.current = fleetLayer;
    userLayerRef.current = userLayer;

    return () => {
      map.off('zoomend', syncHubVisibility);
      map.off('click', onMapClick);
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Switch basemap (Light / Dark / Satellite)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const cfg = BASEMAPS[mapLayer] || BASEMAPS.DARK;
    const previousTiles = tileLayerRef.current;
    const previousLabels = labelLayerRef.current;

    const nextTiles = L.tileLayer(cfg.url, {
      subdomains: cfg.subdomains,
      maxZoom: 20,
      className: 'st-basemap-tiles',
    }).addTo(map);
    tileLayerRef.current = nextTiles;

    // Cross-fade so switching basemaps never flashes the empty canvas
    const dropPrevious = () => {
      if (previousTiles) map.removeLayer(previousTiles);
      if (previousLabels) map.removeLayer(previousLabels);
    };
    if (previousTiles) {
      nextTiles.once('load', dropPrevious);
      window.setTimeout(dropPrevious, 900);
    }
  }, [mapLayer]);

  // Re-style MP city hub pills on theme change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.fire('zoomend');
  }, [theme]);

  // Handle MP / Bhopal / Campus region focus switches
  useEffect(() => {
    const map = mapRef.current;
    if (!map || regionSignal.seq === 0) return;

    const isDesktop = window.innerWidth >= 768;
    if (regionSignal.mode === 'MP') {
      map.flyToBounds(MP_BOUNDS, {
        paddingTopLeft: isDesktop ? [425, 86] : [28, 86],
        paddingBottomRight: isDesktop ? [54, 36] : [28, 280],
        duration: 0.85,
      });
    } else if (regionSignal.mode === 'BHOPAL') {
      map.flyToBounds(BHOPAL_BOUNDS, {
        paddingTopLeft: isDesktop ? [425, 86] : [28, 86],
        paddingBottomRight: isDesktop ? [54, 36] : [28, 280],
        duration: 0.8,
      });
    } else {
      map.flyTo([CAMPUS.lat, CAMPUS.lng], 15, { duration: 0.7 });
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
    map.flyTo([focusCoordSignal.lat, focusCoordSignal.lng], focusCoordSignal.zoom, {
      duration: 0.75,
    });
  }, [focusCoordSignal]);

  const selectedRouteRef = useRef(selectedRoute);
  selectedRouteRef.current = selectedRoute;

  // Render selected route polyline & stops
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

    if (polyPoints.length > 1) {
      // Soft ambient outer glow + crisp Uber inner path
      L.polyline(polyPoints, {
        color: '#06c167',
        weight: 10,
        opacity: 0.22,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(layer);

      L.polyline(polyPoints, {
        color: theme === 'dark' ? '#ffffff' : '#09090b',
        weight: 3.5,
        opacity: 0.92,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(layer);

      L.polyline(polyPoints, {
        color: '#06c167',
        weight: 2,
        opacity: 0.9,
        dashArray: '4 8',
        lineCap: 'round',
        className: 'st-route-flow',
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
        ? `animation-delay:${Math.min(index, 14) * 26}ms`
        : 'animation:none';
      const nodeMarker = L.marker([stop.lat, stop.lng], {
        zIndexOffset: isSelected ? 820 : 520,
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
    });

    // Only fit map bounds when a new route is selected or its road geometry arrives,
    // never when clicking an individual stop or toggling theme.
    const fitKey = `${activeRoute.id}:${hasRoadGeometry ? 'road' : 'stops'}`;
    if (fittedRouteKeyRef.current !== fitKey) {
      fittedRouteKeyRef.current = fitKey;
      const boundsCoords: [number, number][] = [...polyPoints];
      if (activeRoute.telemetry) {
        boundsCoords.push([activeRoute.telemetry.lat, activeRoute.telemetry.lng]);
      }
      if (boundsCoords.length > 1) {
        const isDesktop = window.innerWidth >= 768;
        map.flyToBounds(boundsCoords, {
          paddingTopLeft: isDesktop ? [430, 96] : [36, 96],
          paddingBottomRight: isDesktop ? [72, 48] : [36, 320],
          maxZoom: 14,
          duration: 0.7,
        });
      } else if (activeRoute.telemetry) {
        map.flyTo([activeRoute.telemetry.lat, activeRoute.telemetry.lng], 14, { duration: 0.7 });
      }
    }
  }, [selectedRoute?.id, selectedRoute?.stops, selectedStop, routeGeometry, theme]);

  // Render active Nearby / Dispersal multimodal walk leg & pins
  useEffect(() => {
    const map = mapRef.current;
    const layer = tripLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (!activeTripPlan) return;

    const escapeHtml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    if (activeTripPlan.mode === 'TO_CAMPUS') {
      const originPt: [number, number] = [activeTripPlan.originLat, activeTripPlan.originLng];
      const boardPt: [number, number] = [activeTripPlan.boardLat, activeTripPlan.boardLng];

      L.polyline([originPt, boardPt], {
        color: '#f59e0b',
        weight: 4,
        opacity: 0.92,
        dashArray: '6 8',
        lineCap: 'round',
        interactive: false,
      }).addTo(layer);

      L.marker(originPt, {
        zIndexOffset: 980,
        icon: L.divIcon({
          className: '',
          html: `<div class="st-trip-pin is-origin"><span>${escapeHtml(
            activeTripPlan.originLabel
          )}</span></div>`,
          iconSize: [0, 0],
        }),
      }).addTo(layer);

      L.marker(boardPt, {
        zIndexOffset: 970,
        icon: L.divIcon({
          className: '',
          html: `<div class="st-trip-pin is-stop-highlight"><span>Board · ${escapeHtml(
            activeTripPlan.boardLabel
          )}</span></div>`,
          iconSize: [0, 0],
        }),
      }).addTo(layer);

      const isDesktop = window.innerWidth >= 768;
      map.flyToBounds([originPt, boardPt], {
        paddingTopLeft: isDesktop ? [430, 100] : [40, 100],
        paddingBottomRight: isDesktop ? [80, 60] : [40, 320],
        maxZoom: 15,
        duration: 0.7,
      });
    } else {
      const dropPt: [number, number] = [activeTripPlan.dropLat, activeTripPlan.dropLng];
      const destPt: [number, number] = [
        activeTripPlan.destinationLat,
        activeTripPlan.destinationLng,
      ];

      L.polyline([dropPt, destPt], {
        color: '#f59e0b',
        weight: 4,
        opacity: 0.92,
        dashArray: '6 8',
        lineCap: 'round',
        interactive: false,
      }).addTo(layer);

      L.marker(dropPt, {
        zIndexOffset: 970,
        icon: L.divIcon({
          className: '',
          html: `<div class="st-trip-pin is-stop-highlight"><span>Get off · ${escapeHtml(
            activeTripPlan.dropLabel
          )}</span></div>`,
          iconSize: [0, 0],
        }),
      }).addTo(layer);

      L.marker(destPt, {
        zIndexOffset: 985,
        icon: L.divIcon({
          className: '',
          html: `<div class="st-trip-pin is-dest"><span>${escapeHtml(
            activeTripPlan.destinationLabel
          )}</span></div>`,
          iconSize: [0, 0],
        }),
      }).addTo(layer);

      const isDesktop = window.innerWidth >= 768;
      map.flyToBounds([dropPt, destPt], {
        paddingTopLeft: isDesktop ? [430, 100] : [40, 100],
        paddingBottomRight: isDesktop ? [80, 60] : [40, 320],
        maxZoom: 15,
        duration: 0.7,
      });
    }
  }, [activeTripPlan]);

  // Render live bus chips
  useEffect(() => {
    const layer = fleetLayerRef.current;
    if (!layer) return;

    layer.clearLayers();
    const isLight = theme === 'light';
    const isFirstFleetPaint = !hasRenderedFleetRef.current;
    hasRenderedFleetRef.current = true;

    const visibleRoutes = showAllBuses
      ? routes
      : selectedRoute
      ? routes.filter((r) => r.id === selectedRoute.id)
      : routes;

    visibleRoutes.forEach((route, idx) => {
      const tel = route.telemetry;
      if (!tel || !tel.lat || !tel.lng) return;

      const isSelected = selectedRoute?.id === route.id;
      const dotColor = route.isMoving
        ? '#06c167'
        : route.isLive
        ? '#3b82f6'
        : '#71717a';
      const delayStyle = isFirstFleetPaint
        ? `animation-delay:${Math.min(idx, 20) * 16}ms`
        : 'animation:none';
      const headingArrow = route.isMoving
        ? `<span style="display:inline-block;font-size:9px;line-height:1;opacity:0.85;transform:rotate(${Math.round(
            tel.heading || 0
          )}deg)">▲</span>`
        : '';

      const marker = L.marker([tel.lat, tel.lng], {
        zIndexOffset: isSelected ? 950 : route.isLive ? 450 : 300,
        icon: L.divIcon({
          className: '',
          html: `<div class="st-bus-chip ${isLight ? 'is-light' : ''} ${
            isSelected ? 'is-selected' : ''
          }" style="${delayStyle}"><span class="st-bus-dot ${
            route.isMoving ? 'is-moving' : ''
          }" style="background:${dotColor}"></span><span>R${route.shortNo}</span>${headingArrow}</div>`,
          iconSize: [0, 0],
        }),
      }).addTo(layer);

      const speedInfo = route.isMoving
        ? `${Math.round(tel.speed_kmh)} km/h`
        : tel.status || 'Scheduled';
      marker.bindTooltip(
        `<div style="font-weight:700">Route ${route.shortNo} · ${route.area}</div><div style="opacity:0.78;font-size:10.5px">${speedInfo} · ${route.driver.name}</div>`,
        {
          className: 'st-tooltip',
          direction: 'top',
          offset: [0, -12],
        }
      );

      marker.on('click', () => {
        onSelectRouteRef.current(route.id);
      });
    });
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
      } ${mapPickMode ? '[&_.leaflet-container]:!cursor-crosshair' : ''}`}
    >
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
};
