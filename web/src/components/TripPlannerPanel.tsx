import React, { useEffect, useMemo, useState } from 'react';
import {
  Bus,
  ChevronDown,
  Crosshair,
  Footprints,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {
  BHOPAL_PLACES,
  POPULAR_DISPERSAL_PLACES,
  estimateWalkMinutes,
  findNearbyBuses,
  formatDistanceKm,
  geocodeBhopalPlace,
  planDispersalTrips,
  searchPlaces,
} from '../data/tripPlanner';
import { CAMPUS } from '../data/sagarService';
import type {
  PlaceCandidate,
  PlannedTrip,
  RouteWithTelemetry,
} from '../types/transit';

export type PlannerSubMode = 'NEARBY' | 'DISPERSAL';

interface TripPlannerPanelProps {
  routes: RouteWithTelemetry[];
  userPosition: { lat: number; lng: number } | null;
  pickedOrigin: { lat: number; lng: number; label: string } | null;
  dispersalDestination: PlaceCandidate | null;
  activeTripPlan: PlannedTrip | null;
  mapPickMode: 'ORIGIN' | 'DEST' | null;
  initialSubMode?: PlannerSubMode;
  onChangeDispersalDestination: (place: PlaceCandidate | null) => void;
  onSelectTripPlan: (trip: PlannedTrip) => void;
  onViewTripRoute: (trip: PlannedTrip) => void;
  onRequestGps: () => void;
  onSetQuickOrigin: (origin: { lat: number; lng: number; label: string }) => void;
  onToggleMapPick: (mode: 'ORIGIN' | 'DEST' | null) => void;
}

export const TripPlannerPanel: React.FC<TripPlannerPanelProps> = ({
  routes,
  userPosition,
  pickedOrigin,
  dispersalDestination,
  activeTripPlan,
  mapPickMode,
  initialSubMode = 'NEARBY',
  onChangeDispersalDestination,
  onSelectTripPlan,
  onViewTripRoute,
  onRequestGps,
  onSetQuickOrigin,
  onToggleMapPick,
}) => {
  const [subMode, setSubMode] = useState<PlannerSubMode>(initialSubMode);
  const [destQuery, setDestQuery] = useState(dispersalDestination?.name ?? '');
  const [destFocused, setDestFocused] = useState(false);
  const [onlinePlaces, setOnlinePlaces] = useState<PlaceCandidate[]>([]);
  const [searchingOnline, setSearchingOnline] = useState(false);
  const [expandedTripStops, setExpandedTripStops] = useState<Record<string, boolean>>({});

  // Switch automatically to DISPERSAL if parent sets a dispersal destination (e.g. from TopBar search)
  useEffect(() => {
    if (dispersalDestination) {
      setSubMode('DISPERSAL');
      setDestQuery(dispersalDestination.name);
      setDestFocused(false);
    }
  }, [dispersalDestination]);

  useEffect(() => {
    if (initialSubMode) {
      setSubMode(initialSubMode);
    }
  }, [initialSubMode]);

  const effectiveOrigin = useMemo(() => {
    if (pickedOrigin) return pickedOrigin;
    if (userPosition) return { ...userPosition, label: 'Your GPS Location' };
    return null;
  }, [pickedOrigin, userPosition]);

  const nearbyTrips = useMemo(() => {
    if (!effectiveOrigin) return [];
    return findNearbyBuses(effectiveOrigin, routes, 12);
  }, [effectiveOrigin, routes]);

  const localPlaceMatches = useMemo(
    () => searchPlaces(destQuery, routes),
    [destQuery, routes]
  );

  // If user types a place not in our built-in gazetteer, gently query bounded Bhopal Nominatim
  useEffect(() => {
    const clean = destQuery.trim();
    if (clean.length < 3 || localPlaceMatches.length > 0) {
      setOnlinePlaces([]);
      setSearchingOnline(false);
      return;
    }
    let cancelled = false;
    setSearchingOnline(true);
    const timer = window.setTimeout(() => {
      void geocodeBhopalPlace(clean).then((hits) => {
        if (!cancelled) {
          setOnlinePlaces(hits);
          setSearchingOnline(false);
        }
      });
    }, 380);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [destQuery, localPlaceMatches.length]);

  const dispersalTrips = useMemo(() => {
    if (!dispersalDestination) return [];
    return planDispersalTrips(dispersalDestination, routes, 10);
  }, [dispersalDestination, routes]);

  const displayedTrips = subMode === 'NEARBY' ? nearbyTrips : dispersalTrips;

  const openWalkingDirections = (fromLat: number, fromLng: number, toLat: number, toLng: number) => {
    window.open(
      `https://www.google.com/maps/dir/?api=1&origin=${fromLat},${fromLng}&destination=${toLat},${toLng}&travelmode=walking`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const toggleStops = (tripId: string) => {
    setExpandedTripStops((prev) => ({ ...prev, [tripId]: !prev[tripId] }));
  };

  const quickOrigins = useMemo(
    () =>
      BHOPAL_PLACES.filter((p) =>
        ['New Market', 'Karond Square', 'MP Nagar Zone 1', 'Kolar Road', 'BHEL Piplani'].includes(
          p.name
        )
      ),
    []
  );

  const handleManualOnlineSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = destQuery.trim();
    if (!clean) return;
    if (localPlaceMatches.length > 0) {
      onChangeDispersalDestination(localPlaceMatches[0]);
      setDestFocused(false);
      return;
    }
    setSearchingOnline(true);
    const hits = await geocodeBhopalPlace(clean);
    setSearchingOnline(false);
    setOnlinePlaces(hits);
    if (hits.length > 0) {
      onChangeDispersalDestination(hits[0]);
      setDestFocused(false);
    }
  };

  const renderTripCard = (trip: PlannedTrip) => {
    const isSelected = activeTripPlan?.id === trip.id;
    const isStopsOpen = Boolean(expandedTripStops[trip.id]);
    const isDispersal = trip.mode === 'DISPERSAL';
    const firstLegWalkMin = isDispersal ? 0 : trip.walkToBoardMin;
    const lastLegKm = isDispersal ? trip.walkFromDropKm : 0;
    const lastLegMin = isDispersal
      ? trip.useAutoAfterDrop
        ? trip.autoFromDropMin
        : trip.walkFromDropMin
      : 0;
    const speed = Math.round(trip.route.telemetry?.speed_kmh ?? 0);

    return (
      <div
        key={trip.id}
        className="st-view-enter rounded-2xl p-3.5 transition-all duration-200"
        style={{
          background: 'var(--glass-bg-elevated)',
          border: `1px solid ${
            isSelected ? 'var(--accent-live-border)' : 'var(--glass-border)'
          }`,
          boxShadow: isSelected
            ? '0 0 0 1px var(--accent-live-border), 0 12px 26px rgba(0, 0, 0, 0.25)'
            : undefined,
        }}
      >
        {/* Top summary bar (matches screenshot: "42 min · Direct" + badge) */}
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-display text-base font-extrabold tracking-tight tabular">
              {trip.totalMin >= 60
                ? `${Math.floor(trip.totalMin / 60)}hr ${trip.totalMin % 60}min`
                : `${trip.totalMin} min`}
            </span>
            <span
              className="rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
              style={{
                background: 'var(--accent-live-soft)',
                color: 'var(--accent-live)',
                border: '1px solid var(--accent-live-border)',
              }}
            >
              Direct
            </span>
          </div>
          <span
            className="font-mono-num rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular"
            style={{
              background: 'var(--input-bg)',
              color: trip.route.isMoving ? 'var(--accent-live)' : 'var(--text-secondary)',
              border: '1px solid var(--glass-border)',
            }}
          >
            {trip.route.isMoving && speed > 0
              ? `Live · ${speed} km/h`
              : trip.busLiveDistKm !== null && !isDispersal
              ? `Bus ${formatDistanceKm(trip.busLiveDistKm)} away`
              : isDispersal
              ? `${formatDistanceKm(trip.walkFromDropKm)} from drop`
              : `${trip.intermediateStops.length} stops`}
          </span>
        </div>

        {/* Vertical multimodal spine */}
        <div className="relative space-y-2.5 pl-6">
          {/* LEG 1 FOR NEARBY: Walk to board stop */}
          {!isDispersal && (
            <div className="relative">
              <span
                className="absolute -left-[22px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full"
                style={{
                  background: 'var(--input-bg)',
                  color: 'var(--accent-warn)',
                }}
              >
                <Footprints size={11} />
              </span>
              {/* Dotted walk spine */}
              <span
                aria-hidden="true"
                className="absolute -left-[15px] top-5 bottom-[-12px] w-0 border-l-2 border-dotted"
                style={{ borderColor: 'var(--accent-warn)' }}
              />
              <div className="mb-1 flex items-center justify-between text-[11px] font-medium">
                <span style={{ color: 'var(--text-secondary)' }}>Walk to bus stop</span>
                <span className="font-mono-num font-bold tabular" style={{ color: 'var(--accent-warn)' }}>
                  {firstLegWalkMin} min ({formatDistanceKm(trip.walkToBoardKm)})
                </span>
              </div>
              <div
                className="flex items-center justify-between gap-2 rounded-xl px-3 py-2"
                style={{
                  background: 'var(--input-bg)',
                  border: '1px solid var(--glass-border)',
                }}
              >
                <div className="min-w-0">
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    Walk from {trip.originLabel} to
                  </div>
                  <div className="truncate text-xs font-bold">{trip.boardLabel}</div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openWalkingDirections(
                      trip.originLat,
                      trip.originLng,
                      trip.boardLat,
                      trip.boardLng
                    )
                  }
                  title="Open walking route in Google Maps"
                  className="liquid-pill st-press flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold"
                >
                  <Navigation size={11} style={{ color: 'var(--accent-warn)' }} />
                  <span>Walk</span>
                </button>
              </div>
            </div>
          )}

          {/* BUS LEG */}
          <div className="relative">
            <span
              className="absolute -left-[22px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full"
              style={{
                background: 'var(--accent-live)',
                color: '#000000',
              }}
            >
              <Bus size={10} strokeWidth={2.5} />
            </span>
            {/* Solid bus spine */}
            {isDispersal && (
              <span
                aria-hidden="true"
                className="absolute -left-[15px] top-5 bottom-[-10px] w-[2px]"
                style={{ background: 'var(--accent-live)' }}
              />
            )}

            <div className="mb-1 text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              {isDispersal
                ? `Board at ${trip.boardLabel}`
                : `Board at ${trip.boardLabel}`}
            </div>

            <div
              className="rounded-xl p-3"
              style={{
                background: 'var(--input-bg)',
                border: '1px solid var(--glass-border)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="font-mono-num inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
                  style={{
                    background: 'var(--cta-bg)',
                    color: 'var(--cta-fg)',
                  }}
                >
                  <Bus size={11} />
                  <span>R{trip.route.shortNo}</span>
                </span>
                <span className="text-[11px] font-medium truncate" style={{ color: 'var(--text-secondary)' }}>
                  {trip.route.area}
                </span>
              </div>

              <div className="mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {isDispersal
                  ? `Dispersal shift · ${trip.scheduledTime}`
                  : `Scheduled ${trip.scheduledTime} · ${trip.route.driver.name}`}
              </div>

              {/* Inner mini stop-to-stop corridor */}
              <div className="relative mt-2.5 pl-4">
                <span
                  aria-hidden="true"
                  className="absolute bottom-2 left-[5px] top-2 w-[2px]"
                  style={{ background: 'var(--glass-border-strong)' }}
                />
                <span
                  aria-hidden="true"
                  className="absolute left-[2px] top-1 h-2 w-2 rounded-full border-2"
                  style={{
                    borderColor: 'var(--accent-live)',
                    background: 'var(--glass-bg)',
                  }}
                />
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 left-[2px] h-2 w-2 rounded-full"
                  style={{ background: 'var(--accent-campus)' }}
                />

                <div className="text-xs font-semibold">From {trip.boardLabel}</div>

                {/* Clickable expandable stops list */}
                {trip.intermediateStops.length > 0 && (
                  <div className="my-1.5">
                    <button
                      type="button"
                      onClick={() => toggleStops(trip.id)}
                      className="st-press inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
                      style={{ color: 'var(--accent-warn)' }}
                    >
                      <span>
                        {trip.intermediateStops.length === 1
                          ? '1 Stop'
                          : `${trip.intermediateStops.length} Stops`}
                      </span>
                      <ChevronDown
                        size={12}
                        className={`transition-transform duration-200 ${
                          isStopsOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    <div className={`st-collapse-grid ${isStopsOpen ? 'is-open' : ''}`}>
                      <div className="st-collapse-inner">
                        <ul className="mt-1 space-y-0.5 border-l pl-2.5 text-[10.5px]" style={{ borderColor: 'var(--hairline)', color: 'var(--text-secondary)' }}>
                          {trip.intermediateStops.slice(0, 18).map((s, idx) => (
                            <li key={`${s.s_no}-${s.name}`} className="flex items-center justify-between gap-2 truncate">
                              <span className="truncate">{s.name}</span>
                              <span className="font-mono-num shrink-0 opacity-75">
                                {isDispersal ? `Stop ${idx + 1}` : s.time}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className="truncate">To {trip.dropLabel}</span>
                  <span className="font-mono-num shrink-0 text-[11px] tabular" style={{ color: 'var(--text-secondary)' }}>
                    ~{trip.rideMin} min
                  </span>
                </div>
              </div>

              {/* Action buttons matching screenshot */}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onViewTripRoute(trip)}
                  className="liquid-pill st-press rounded-xl py-2 text-xs font-semibold"
                >
                  View Route
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTripPlan(trip)}
                  className="uber-cta st-press rounded-xl py-2 text-xs font-semibold"
                >
                  {isDispersal ? 'Show Drop Walk' : 'Preview Walk'}
                </button>
              </div>
            </div>
          </div>

          {/* FINAL LEG FOR DISPERSAL: Walk / Auto to destination */}
          {isDispersal && (
            <div className="relative">
              <span
                className="absolute -left-[22px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full"
                style={{
                  background: 'var(--input-bg)',
                  color: 'var(--accent-warn)',
                }}
              >
                <Footprints size={11} />
              </span>
              <span
                aria-hidden="true"
                className="absolute -left-[15px] top-5 bottom-[-12px] w-0 border-l-2 border-dotted"
                style={{ borderColor: 'var(--accent-warn)' }}
              />
              <div className="mb-1 flex items-center justify-between text-[11px] font-medium">
                <span style={{ color: 'var(--text-secondary)' }}>
                  {trip.useAutoAfterDrop ? 'Walk or Auto from drop stop' : 'Walk from drop stop'}
                </span>
                <span className="font-mono-num font-bold tabular" style={{ color: 'var(--accent-warn)' }}>
                  {lastLegMin} min ({formatDistanceKm(lastLegKm)})
                </span>
              </div>
              <div
                className="flex items-center justify-between gap-2 rounded-xl px-3 py-2"
                style={{
                  background: 'var(--input-bg)',
                  border: '1px solid var(--glass-border)',
                }}
              >
                <div className="min-w-0">
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {trip.useAutoAfterDrop
                      ? `~${estimateWalkMinutes(lastLegKm)} min walk · ~${lastLegMin} min auto`
                      : `From ${trip.dropLabel} to`}
                  </div>
                  <div className="truncate text-xs font-bold">{trip.destinationLabel}</div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openWalkingDirections(
                      trip.dropLat,
                      trip.dropLng,
                      trip.destinationLat,
                      trip.destinationLng
                    )
                  }
                  title="Open final walk in Google Maps"
                  className="liquid-pill st-press flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-semibold"
                >
                  <Navigation size={11} style={{ color: 'var(--accent-warn)' }} />
                  <span>Directions</span>
                </button>
              </div>
            </div>
          )}

          {/* Destination endpoint marker matching transit spine */}
          <div className="relative flex items-center gap-2 pt-0.5 text-xs font-semibold">
            <span
              aria-hidden="true"
              className="absolute -left-[20px] top-1/2 h-3 w-3 -translate-y-1/2 rounded-full border-2"
              style={{
                borderColor: isDispersal ? 'var(--accent-warn)' : 'var(--accent-campus)',
                background: 'var(--glass-bg)',
              }}
            />
            <span className="truncate">
              {isDispersal ? `Your destination · ${trip.destinationLabel}` : `${CAMPUS.shortName} Campus`}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="st-view-enter flex min-h-0 flex-1 flex-col">
      {/* Sub-mode Sliding Toggle: Near Me (To Campus) <-> Dispersal (From SISTec GN) */}
      <div className="border-b px-4 py-2.5" style={{ borderColor: 'var(--hairline)' }}>
        <div
          className="relative grid grid-cols-2 rounded-xl p-1"
          style={{
            background: 'var(--input-bg)',
            border: '1px solid var(--glass-border)',
          }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1 top-1 left-1 rounded-lg shadow-sm"
            style={{
              width: 'calc((100% - 8px) / 2)',
              background: 'var(--cta-bg)',
              transform: subMode === 'NEARBY' ? 'translateX(0%)' : 'translateX(100%)',
              transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
          <button
            type="button"
            onClick={() => setSubMode('NEARBY')}
            className="relative z-10 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11.5px] font-semibold transition-colors duration-200"
            style={{
              color: subMode === 'NEARBY' ? 'var(--cta-fg)' : 'var(--text-secondary)',
            }}
          >
            <LocateFixed size={12} />
            <span>Nearby Buses</span>
          </button>
          <button
            type="button"
            onClick={() => setSubMode('DISPERSAL')}
            className="relative z-10 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11.5px] font-semibold transition-colors duration-200"
            style={{
              color: subMode === 'DISPERSAL' ? 'var(--cta-fg)' : 'var(--text-secondary)',
            }}
          >
            <Sparkles size={12} />
            <span>Dispersal · Go Home</span>
          </button>
        </div>

        {/* Sub-mode controls */}
        {subMode === 'NEARBY' ? (
          <div key="controls-nearby" className="st-view-enter mt-2.5 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onRequestGps}
                className="uber-cta st-press flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs"
              >
                <LocateFixed size={13} />
                <span>Use my GPS</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onToggleMapPick(mapPickMode === 'ORIGIN' ? null : 'ORIGIN')
                }
                className="liquid-pill st-press flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold"
                style={{
                  borderColor:
                    mapPickMode === 'ORIGIN' ? 'var(--accent-live)' : undefined,
                  color:
                    mapPickMode === 'ORIGIN' ? 'var(--accent-live)' : 'var(--text-primary)',
                }}
              >
                <Crosshair size={13} />
                <span>{mapPickMode === 'ORIGIN' ? 'Tap map now…' : 'Pick on map'}</span>
              </button>
            </div>

            <div className="glass-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {quickOrigins.map((place) => {
                const active = effectiveOrigin?.label === place.name;
                return (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() =>
                      onSetQuickOrigin({
                        lat: place.lat,
                        lng: place.lng,
                        label: place.name,
                      })
                    }
                    className="st-press shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all duration-150"
                    style={{
                      background: active ? 'var(--cta-bg)' : 'var(--input-bg)',
                      color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                      border: `1px solid ${active ? 'transparent' : 'var(--glass-border)'}`,
                    }}
                  >
                    {place.name}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div key="controls-dispersal" className="st-view-enter mt-2.5 space-y-2">
            <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              <span>
                Departing from <strong style={{ color: 'var(--text-primary)' }}>{CAMPUS.shortName}</strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  onToggleMapPick(mapPickMode === 'DEST' ? null : 'DEST')
                }
                className="st-press inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                style={{
                  background: 'var(--input-bg)',
                  border: `1px solid ${
                    mapPickMode === 'DEST' ? 'var(--accent-warn)' : 'var(--glass-border)'
                  }`,
                  color:
                    mapPickMode === 'DEST' ? 'var(--accent-warn)' : 'var(--text-secondary)',
                }}
              >
                <Crosshair size={11} />
                <span>{mapPickMode === 'DEST' ? 'Tap map…' : 'Drop pin'}</span>
              </button>
            </div>

            {/* Destination search input */}
            <form onSubmit={handleManualOnlineSearch} className="relative">
              <div className="glass-input flex items-center gap-2 rounded-xl px-3 py-2">
                <Search size={14} style={{ color: 'var(--accent-live)' }} />
                <input
                  type="text"
                  value={destQuery}
                  onFocus={() => setDestFocused(true)}
                  onChange={(e) => {
                    setDestQuery(e.target.value);
                    setDestFocused(true);
                  }}
                  placeholder="Where to? e.g. New Market, MP Nagar…"
                  aria-label="Search college dispersal destination"
                  className="w-full min-w-0 bg-transparent text-base outline-none placeholder:text-[var(--text-muted)] sm:text-xs"
                  style={{ color: 'var(--text-primary)' }}
                />
                {destQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setDestQuery('');
                      onChangeDispersalDestination(null);
                      setDestFocused(true);
                    }}
                    aria-label="Clear destination"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {/* Instant destination suggestions dropdown */}
              {destFocused && (destQuery.trim().length > 0 || !dispersalDestination) && (
                <div
                  className="glass-scroll mt-1.5 max-h-48 overflow-y-auto rounded-xl p-1"
                  style={{
                    background: 'var(--glass-bg)',
                    border: '1px solid var(--glass-border)',
                  }}
                >
                  {localPlaceMatches.length > 0 ? (
                    localPlaceMatches.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => {
                          onChangeDispersalDestination(place);
                          setDestQuery(place.name);
                          setDestFocused(false);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-[var(--glass-bg-hover)]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{place.name}</div>
                          <div className="truncate text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                            {place.subtitle}
                          </div>
                        </div>
                        <MapPin size={12} className="shrink-0" style={{ color: 'var(--accent-live)' }} />
                      </button>
                    ))
                  ) : searchingOnline ? (
                    <div className="px-3 py-2.5 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Searching Bhopal locations for “{destQuery}”…
                    </div>
                  ) : onlinePlaces.length > 0 ? (
                    onlinePlaces.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => {
                          onChangeDispersalDestination(place);
                          setDestQuery(place.name);
                          setDestFocused(false);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-[var(--glass-bg-hover)]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{place.name}</div>
                          <div className="truncate text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                            {place.subtitle}
                          </div>
                        </div>
                        <MapPin size={12} className="shrink-0" style={{ color: 'var(--accent-warn)' }} />
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-2.5 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Try a Bhopal area like “New Market”, “DB City Mall”, or drop a pin on the map.
                    </div>
                  )}
                </div>
              )}
            </form>

            {/* Popular dispersal destination chips */}
            {!destFocused && (
              <div className="glass-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {POPULAR_DISPERSAL_PLACES.map((place) => {
                  const active = dispersalDestination?.id === place.id;
                  return (
                    <button
                      key={place.id}
                      type="button"
                      onClick={() => {
                        onChangeDispersalDestination(place);
                        setDestQuery(place.name);
                      }}
                      className="st-press shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all duration-150"
                      style={{
                        background: active ? 'var(--cta-bg)' : 'var(--input-bg)',
                        color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                        border: `1px solid ${active ? 'transparent' : 'var(--glass-border)'}`,
                      }}
                    >
                      {place.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Results list */}
      <div className="glass-scroll min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {subMode === 'NEARBY' && !effectiveOrigin ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl p-6 text-center" style={{ background: 'var(--input-bg)', border: '1px solid var(--glass-border)' }}>
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl"
              style={{ background: 'var(--accent-live-soft)', color: 'var(--accent-live)' }}
            >
              <LocateFixed size={20} />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-bold">Find Nearby Buses &amp; Boarding Stop</div>
              <p className="max-w-[260px] text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Tap <strong>Use my GPS</strong>, pick a point on the map, or choose a Bhopal area above to see which stop to walk to and which buses pass near you.
              </p>
            </div>
            <button
              type="button"
              onClick={onRequestGps}
              className="uber-cta st-press rounded-full px-4 py-2 text-xs"
            >
              Detect my location
            </button>
          </div>
        ) : subMode === 'DISPERSAL' && !dispersalDestination ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl p-6 text-center" style={{ background: 'var(--input-bg)', border: '1px solid var(--glass-border)' }}>
            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl"
              style={{ background: 'var(--accent-live-soft)', color: 'var(--accent-live)' }}
            >
              <Sparkles size={20} />
            </div>
            <div className="space-y-1">
              <div className="text-xs font-bold">College Dispersal Route Finder</div>
              <p className="max-w-[265px] text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Search any place in Bhopal (e.g. <strong>New Market</strong>, <strong>MP Nagar</strong>, or <strong>ISBT</strong>) and we&apos;ll find all SISTec buses passing nearby plus the closest stop to walk from.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between px-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span>
                {subMode === 'NEARBY'
                  ? `From ${effectiveOrigin?.label ?? 'You'} · ${displayedTrips.length} nearest buses`
                  : `SISTec GN → ${dispersalDestination?.name} · ${displayedTrips.length} best buses`}
              </span>
            </div>
            {displayedTrips.map(renderTripCard)}
          </>
        )}
      </div>
    </div>
  );
};
