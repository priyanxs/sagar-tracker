import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Compass,
  Globe,
  Layers,
  LogOut,
  MapPin,
  Moon,
  Search,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { MP_HUBS } from '../data/sagarService';
import { BHOPAL_PLACES } from '../data/tripPlanner';
import type {
  BusStop,
  MapLayerMode,
  MapRegionMode,
  MpCityHub,
  PlaceCandidate,
  RouteWithTelemetry,
  ThemeMode,
  UserSession,
} from '../types/transit';

interface TopBarProps {
  routes: RouteWithTelemetry[];
  session: UserSession;
  theme: ThemeMode;
  mapLayer: MapLayerMode;
  activeRegion: MapRegionMode;
  isStreamLive: boolean;
  onToggleTheme: () => void;
  onChangeMapLayer: (layer: MapLayerMode) => void;
  onSelectRegion: (region: MapRegionMode) => void;
  onSelectRoute: (routeId: string) => void;
  onSelectStopFromSearch: (routeId: string, stop: BusStop) => void;
  onSelectMpCity: (hub: MpCityHub) => void;
  onSelectDispersalPlace?: (place: PlaceCandidate) => void;
  onSignOut: () => void;
}

const LAYER_OPTIONS: { id: MapLayerMode; label: string; hint: string }[] = [
  { id: 'LIGHT', label: 'Light', hint: 'Minimal daytime roads' },
  { id: 'DARK', label: 'Dark', hint: 'Low-glare night roads' },
  { id: 'SATELLITE', label: 'Satellite', hint: 'Aerial with labels' },
];

export const TopBar: React.FC<TopBarProps> = ({
  routes,
  session,
  theme,
  mapLayer,
  activeRegion,
  isStreamLive,
  onToggleTheme,
  onChangeMapLayer,
  onSelectRegion,
  onSelectRoute,
  onSelectStopFromSearch,
  onSelectMpCity,
  onSelectDispersalPlace,
  onSignOut,
}) => {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const layerBoxRef = useRef<HTMLDivElement | null>(null);

  // Keyboard "/" focuses search, "Escape" dismisses popovers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setSearchFocused(false);
        setLayersOpen(false);
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Outside click closes dropdowns
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
      if (layerBoxRef.current && !layerBoxRef.current.contains(e.target as Node)) {
        setLayersOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, []);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;

    const matchedRoutes = routes
      .filter(
        (r) =>
          r.shortNo.includes(q) ||
          r.route_no.toLowerCase().includes(q) ||
          r.area.toLowerCase().includes(q) ||
          r.display_name.toLowerCase().includes(q) ||
          r.vehicle_no.toLowerCase().includes(q) ||
          r.driver.name.toLowerCase().includes(q)
      )
      .slice(0, 5);

    const matchedStops: { route: RouteWithTelemetry; stop: BusStop }[] = [];
    for (const r of routes) {
      for (const s of r.stops) {
        if (s.name.toLowerCase().includes(q)) {
          matchedStops.push({ route: r, stop: s });
          if (matchedStops.length >= 6) break;
        }
      }
      if (matchedStops.length >= 6) break;
    }

    const matchedPlaces = BHOPAL_PLACES.filter(
      (p) => p.name.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q)
    ).slice(0, 4);

    const matchedCities = MP_HUBS.filter((h) => h.name.toLowerCase().includes(q)).slice(0, 4);

    return { matchedRoutes, matchedStops, matchedPlaces, matchedCities };
  }, [query, routes]);

  const activeCount = useMemo(
    () => routes.filter((r) => r.isLive).length,
    [routes]
  );

  return (
    <header className="st-hud-top pointer-events-none fixed left-0 right-0 top-0 z-30 flex flex-nowrap items-center justify-between gap-2 p-2.5 sm:flex-wrap sm:gap-2.5 sm:p-4">
      {/* Left: Brand & Search */}
      <div className="pointer-events-auto flex min-w-0 flex-1 items-center gap-2 sm:flex-initial sm:gap-2.5">
        {/* Brand pill */}
        <button
          type="button"
          onClick={() => onSelectRegion('BHOPAL')}
          className="liquid-glass st-press flex h-10 shrink-0 items-center gap-1.5 rounded-full px-2 sm:h-11 sm:gap-2.5 sm:px-3"
          title="Center Bhopal fleet"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full sm:h-7.5 sm:w-7.5">
            <img
              src="/logo.png"
              alt="Sagar Tracker"
              className="h-full w-full object-cover"
            />
          </span>
          <span className="hidden font-display text-sm font-bold tracking-tight md:inline">
            Sagar Tracker
          </span>
          <span
            className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular sm:gap-1.5 sm:px-2 sm:text-[11px]"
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
            <span>{isStreamLive ? `${activeCount} LIVE` : `${routes.length}`}</span>
          </span>
        </button>

        {/* Search input pill */}
        <div ref={searchBoxRef} className="relative min-w-0 flex-1 sm:w-[300px] sm:flex-initial md:w-[330px]">
          <div className="liquid-glass flex h-10 items-center gap-2 rounded-full px-3 transition-shadow duration-200 focus-within:border-[var(--accent-live-border)] sm:h-11 sm:px-3.5">
            <Search size={15} className="shrink-0 transition-colors duration-150" style={{ color: searchFocused ? 'var(--accent-live)' : 'var(--text-muted)' }} />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="Search route, stop, city…"
              aria-label="Search routes, stops, drivers, or Madhya Pradesh cities"
              className="w-full min-w-0 bg-transparent text-base outline-none placeholder:text-[var(--text-muted)] sm:text-[13px]"
              style={{ color: 'var(--text-primary)' }}
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
                style={{ color: 'var(--text-secondary)' }}
              >
                <X size={14} />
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

          {/* Search Dropdown — spans viewport width on mobile for readability */}
          {searchFocused && searchResults && (
            <div className="liquid-glass st-pop-in glass-scroll fixed left-2.5 right-2.5 top-[58px] z-50 max-h-[60dvh] overflow-y-auto rounded-2xl p-2 sm:absolute sm:left-0 sm:right-0 sm:top-13 sm:max-h-[380px]">
              {searchResults.matchedRoutes.length === 0 &&
              searchResults.matchedStops.length === 0 &&
              searchResults.matchedPlaces.length === 0 &&
              searchResults.matchedCities.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  No routes, stops, or Bhopal places match “{query}”.
                </div>
              ) : (
                <div className="space-y-2">
                  {onSelectDispersalPlace && searchResults.matchedPlaces.length > 0 && (
                    <div>
                      <div
                        className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Find Buses Near Destination (Dispersal)
                      </div>
                      {searchResults.matchedPlaces.map((place) => (
                        <button
                          key={place.id}
                          type="button"
                          onClick={() => {
                            onSelectDispersalPlace(place);
                            setSearchFocused(false);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left text-xs transition-colors hover:bg-[var(--glass-bg-hover)] sm:py-2"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <Compass size={13} className="shrink-0" style={{ color: 'var(--accent-warn)' }} />
                            <span className="truncate font-semibold">{place.name}</span>
                          </div>
                          <span className="shrink-0 text-[11px]" style={{ color: 'var(--accent-live)' }}>
                            Plan trip →
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.matchedRoutes.length > 0 && (
                    <div>
                      <div
                        className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Bus Routes
                      </div>
                      {searchResults.matchedRoutes.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            onSelectRoute(r.id);
                            setSearchFocused(false);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left text-xs transition-colors hover:bg-[var(--glass-bg-hover)] sm:py-2"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="font-mono-num rounded-lg px-2 py-0.5 text-[11px] font-bold"
                              style={{
                                background: 'var(--input-bg)',
                                border: '1px solid var(--glass-border)',
                              }}
                            >
                              R{r.shortNo}
                            </span>
                            <span className="truncate font-medium">{r.area}</span>
                          </div>
                          <span className="shrink-0 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {r.driver.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.matchedStops.length > 0 && (
                    <div>
                      <div
                        className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Bus Stops
                      </div>
                      {searchResults.matchedStops.map(({ route, stop }) => (
                        <button
                          key={`${route.id}-${stop.s_no}-${stop.name}`}
                          type="button"
                          onClick={() => {
                            onSelectStopFromSearch(route.id, stop);
                            setSearchFocused(false);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left text-xs transition-colors hover:bg-[var(--glass-bg-hover)] sm:py-2"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <MapPin size={13} className="shrink-0" style={{ color: 'var(--accent-live)' }} />
                            <span className="truncate font-medium">{stop.name}</span>
                          </div>
                          <span className="font-mono-num shrink-0 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            R{route.shortNo} · {stop.time}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.matchedCities.length > 0 && (
                    <div>
                      <div
                        className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Madhya Pradesh Hubs
                      </div>
                      {searchResults.matchedCities.map((hub) => (
                        <button
                          key={hub.name}
                          type="button"
                          onClick={() => {
                            onSelectMpCity(hub);
                            setSearchFocused(false);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2.5 text-left text-xs transition-colors hover:bg-[var(--glass-bg-hover)] sm:py-2"
                        >
                          <div className="flex items-center gap-2">
                            <Globe size={13} style={{ color: 'var(--accent-campus)' }} />
                            <span className="font-medium">{hub.name}, MP</span>
                          </div>
                          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {hub.tag}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: MP Scope + Map Layer + Theme + Account */}
      <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
        {/* Region switcher: All MP | Bhopal | Campus */}
        <div
          className="liquid-glass hidden h-11 items-center gap-1 rounded-full p-1 lg:flex"
          role="group"
          aria-label="Map region view"
        >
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
                className="rounded-full px-3 py-1.5 text-xs font-semibold transition-all"
                style={{
                  background: active ? 'var(--cta-bg)' : 'transparent',
                  color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Map Layer selector */}
        <div ref={layerBoxRef} className="relative">
          <button
            type="button"
            onClick={() => setLayersOpen((prev) => !prev)}
            className="liquid-glass st-press flex h-10 items-center gap-1 rounded-full px-2.5 text-xs font-semibold sm:h-11 sm:gap-1.5 sm:px-3.5"
            aria-expanded={layersOpen}
            aria-label="Map layer"
          >
            <Layers size={14} />
            <span className="hidden sm:inline">
              {LAYER_OPTIONS.find((l) => l.id === mapLayer)?.label}
            </span>
            <ChevronDown
              size={12}
              className={`hidden transition-transform duration-200 sm:inline ${layersOpen ? 'rotate-180' : ''}`}
              style={{ color: 'var(--text-muted)' }}
            />
          </button>

          {layersOpen && (
            <div className="liquid-glass st-pop-in absolute right-0 top-12 z-50 w-52 rounded-2xl p-1.5 sm:top-13">
              {LAYER_OPTIONS.map((layer) => {
                const active = mapLayer === layer.id;
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => {
                      onChangeMapLayer(layer.id);
                      setLayersOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-[var(--glass-bg-hover)] sm:py-2"
                  >
                    <div>
                      <div className="text-xs font-semibold">{layer.label}</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {layer.hint}
                      </div>
                    </div>
                    {active && (
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: 'var(--accent-live)' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Theme toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="liquid-glass st-press flex h-10 w-10 items-center justify-center rounded-full hover:scale-105 sm:h-11 sm:w-11"
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>

        {/* Session / Sign out pill */}
        <div className="liquid-glass flex h-10 items-center rounded-full sm:h-11 sm:gap-2 sm:pl-3 sm:pr-1.5">
          <UserCheck size={14} className="hidden sm:inline" style={{ color: 'var(--accent-live)' }} />
          <span className="hidden max-w-[110px] truncate text-xs font-semibold sm:inline">
            {session.displayName}
          </span>
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out to login screen"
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
  );
};
