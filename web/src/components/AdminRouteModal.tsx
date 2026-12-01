import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bus,
  MapPin,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { CAMPUS } from '../data/sagarService';
import type { BusRoute, BusStop } from '../types/transit';

interface AdminRouteModalProps {
  route: BusRoute | null;
  existingIds: string[];
  onClose: () => void;
  onSave: (route: BusRoute, isNew: boolean) => void;
}

function createBlankRoute(existingIds: string[]): BusRoute {
  let num = 52;
  while (existingIds.includes(`route_${String(num).padStart(2, '0')}`)) {
    num += 1;
  }
  const padded = String(num).padStart(2, '0');
  return {
    id: `route_${padded}`,
    route_no: `ROUTE NO ${padded}`,
    display_name: `Route ${padded} - New Corridor`,
    area: 'NEW CORRIDOR',
    vehicle_no: 'MP04 PA 0000',
    has_live_gps: true,
    on_duty: true,
    driver: {
      name: 'SISTec Transport Driver',
      phone: '9893837199',
    },
    stops: [
      {
        s_no: 1,
        name: 'SISTec GN',
        time: '9:15',
        lat: CAMPUS.lat,
        lng: CAMPUS.lng,
      },
    ],
  };
}

export const AdminRouteModal: React.FC<AdminRouteModalProps> = ({
  route,
  existingIds,
  onClose,
  onSave,
}) => {
  const isNew = route === null;
  const [draft, setDraft] = useState<BusRoute>(() =>
    route
      ? {
          ...route,
          driver: { ...route.driver },
          stops: route.stops.map((s) => ({ ...s })),
        }
      : createBlankRoute(existingIds)
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const updateStop = (idx: number, patch: Partial<BusStop>) => {
    setDraft((prev) => {
      const nextStops = prev.stops.map((s, i) => (i === idx ? { ...s, ...patch } : s));
      return { ...prev, stops: nextStops };
    });
  };

  const moveStop = (idx: number, dir: -1 | 1) => {
    setDraft((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.stops.length) return prev;
      const next = [...prev.stops];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return {
        ...prev,
        stops: next.map((s, i) => ({ ...s, s_no: i + 1 })),
      };
    });
  };

  const removeStop = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      stops: prev.stops
        .filter((_, i) => i !== idx)
        .map((s, i) => ({ ...s, s_no: i + 1 })),
    }));
  };

  const addStop = () => {
    setDraft((prev) => {
      const last = prev.stops[prev.stops.length - 1];
      const nextStop: BusStop = {
        s_no: prev.stops.length + 1,
        name: '',
        time: '8:30',
        lat: last ? Number((last.lat + 0.005).toFixed(5)) : CAMPUS.lat,
        lng: last ? Number((last.lng + 0.005).toFixed(5)) : CAMPUS.lng,
      };
      return { ...prev, stops: [...prev.stops, nextStop] };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const area = draft.area.trim();
    const routeNo = draft.route_no.trim();
    const vehicleNo = draft.vehicle_no.trim();
    if (!routeNo || !area || !vehicleNo) {
      setError('Route number, area, and vehicle registration are required.');
      return;
    }

    const cleanStops = draft.stops
      .filter((s) => s.name.trim().length > 0)
      .map((s, idx) => ({
        ...s,
        s_no: idx + 1,
        name: s.name.trim(),
        time: s.time.trim() || '8:30',
        lat: Number.isFinite(s.lat) ? s.lat : CAMPUS.lat,
        lng: Number.isFinite(s.lng) ? s.lng : CAMPUS.lng,
      }));

    const cleanRoute: BusRoute = {
      ...draft,
      route_no: routeNo.toUpperCase(),
      area: area.toUpperCase(),
      display_name:
        draft.display_name.trim() || `Route ${routeNo.replace(/\D+/g, '')} - ${area}`,
      vehicle_no: vehicleNo.toUpperCase(),
      driver: {
        name: draft.driver.name.trim() || 'SISTec Transport Driver',
        phone: draft.driver.phone.trim() || '9893837199',
      },
      stops: cleanStops,
    };

    onSave(cleanRoute, isNew);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-5"
      style={{ background: 'rgba(0, 0, 0, 0.58)', backdropFilter: 'blur(10px)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isNew ? 'Add Bus Route' : `Edit ${draft.route_no}`}
        className="liquid-glass liquid-glass-elevated st-pop-in flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[26px] sm:rounded-[28px]"
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-3 border-b px-5 py-4"
          style={{ borderColor: 'var(--hairline)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{
                background: 'var(--accent-live-soft)',
                color: 'var(--accent-live)',
                border: '1px solid var(--accent-live-border)',
              }}
            >
              <Bus size={17} />
            </span>
            <div className="min-w-0">
              <h2 className="font-display truncate text-base font-bold tracking-tight">
                {isNew ? 'Create New Bus Route' : `Edit ${draft.route_no}`}
              </h2>
              <p className="truncate text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                {isNew ? 'Configure corridor, driver & stop schedule' : draft.display_name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="st-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--glass-bg-hover)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="glass-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:space-y-5 sm:px-5">
            {error && (
              <div
                className="rounded-xl px-3.5 py-2.5 text-xs font-medium"
                style={{
                  background: 'rgba(239, 68, 68, 0.14)',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  color: 'var(--accent-danger)',
                }}
              >
                {error}
              </div>
            )}

            {/* Route & Vehicle Grid */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Route Number
                </label>
                <input
                  type="text"
                  value={draft.route_no}
                  onChange={(e) => setDraft({ ...draft, route_no: e.target.value })}
                  placeholder="ROUTE NO 52"
                  className="glass-input font-mono-num w-full rounded-xl px-3 py-2 text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Vehicle Registration
                </label>
                <input
                  type="text"
                  value={draft.vehicle_no}
                  onChange={(e) => setDraft({ ...draft, vehicle_no: e.target.value })}
                  placeholder="MP04 PA 3426"
                  className="glass-input font-mono-num w-full rounded-xl px-3 py-2 text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Corridor / Area
                </label>
                <input
                  type="text"
                  value={draft.area}
                  onChange={(e) => setDraft({ ...draft, area: e.target.value })}
                  placeholder="KAROND"
                  className="glass-input w-full rounded-xl px-3 py-2 text-base sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Display Title
                </label>
                <input
                  type="text"
                  value={draft.display_name}
                  onChange={(e) => setDraft({ ...draft, display_name: e.target.value })}
                  placeholder="Route 02 - Karond"
                  className="glass-input w-full rounded-xl px-3 py-2 text-base sm:text-sm"
                />
              </div>
            </div>

            {/* Driver & GPS Row */}
            <div className="glass-subcard space-y-3 rounded-2xl p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Driver &amp; GPS Hardware
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({ ...draft, on_duty: draft.on_duty === false ? true : false })
                    }
                    className="st-press flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors"
                    style={{
                      background:
                        draft.on_duty !== false ? 'var(--accent-live-soft)' : 'var(--glass-bg)',
                      color: draft.on_duty !== false ? 'var(--accent-live)' : 'var(--accent-warn)',
                      border: `1px solid ${
                        draft.on_duty !== false
                          ? 'var(--accent-live-border)'
                          : 'rgba(217, 119, 6, 0.35)'
                      }`,
                    }}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        background:
                          draft.on_duty !== false ? 'var(--accent-live)' : 'var(--accent-warn)',
                      }}
                    />
                    <span>{draft.on_duty !== false ? 'Running · On Duty' : 'Not Running · Off Duty'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, has_live_gps: !draft.has_live_gps })}
                    className="st-press flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors"
                    style={{
                      background: draft.has_live_gps
                        ? 'var(--accent-campus-soft)'
                        : 'var(--glass-bg)',
                      color: draft.has_live_gps ? 'var(--accent-campus)' : 'var(--text-muted)',
                      border: `1px solid ${
                        draft.has_live_gps ? 'var(--accent-campus-border)' : 'var(--glass-border)'
                      }`,
                    }}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        background: draft.has_live_gps
                          ? 'var(--accent-campus)'
                          : 'var(--text-muted)',
                      }}
                    />
                    <span>{draft.has_live_gps ? 'Live GPS Enabled' : 'GPS Disabled'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Driver Name
                  </label>
                  <input
                    type="text"
                    value={draft.driver.name}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        driver: { ...draft.driver, name: e.target.value },
                      })
                    }
                    className="glass-input w-full rounded-xl px-3 py-2 text-base sm:text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Driver Phone
                  </label>
                  <input
                    type="tel"
                    value={draft.driver.phone}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        driver: { ...draft.driver, phone: e.target.value },
                      })
                    }
                    className="glass-input font-mono-num w-full rounded-xl px-3 py-2 text-base sm:text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Stops Editor */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <MapPin size={14} style={{ color: 'var(--accent-live)' }} />
                  <span className="text-xs font-semibold">
                    Scheduled Stops ({draft.stops.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={addStop}
                  className="liquid-pill st-press flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold"
                >
                  <Plus size={12} />
                  <span>Add Stop</span>
                </button>
              </div>

              {draft.stops.length === 0 ? (
                <div
                  className="glass-subcard rounded-2xl p-4 text-center text-xs"
                  style={{ color: 'var(--text-muted)' }}
                >
                  No fixed stops configured (direct Bhopal Transit unit).
                </div>
              ) : (
                <div className="space-y-2.5">
                  {draft.stops.map((stop, idx) => (
                    <div
                      key={`${idx}-${stop.s_no}`}
                      className="glass-subcard rounded-2xl p-3"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold"
                          style={{
                            background: 'var(--glass-bg)',
                            border: '1px solid var(--glass-border)',
                          }}
                        >
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={stop.name}
                          onChange={(e) => updateStop(idx, { name: e.target.value })}
                          placeholder="Stop name"
                          className="glass-input min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-base sm:text-xs"
                        />
                        <input
                          type="text"
                          value={stop.time}
                          onChange={(e) => updateStop(idx, { time: e.target.value })}
                          placeholder="8:30"
                          aria-label="Scheduled time"
                          className="glass-input font-mono-num w-20 shrink-0 rounded-lg px-2.5 py-1.5 text-base sm:text-xs"
                        />
                        <div className="ml-auto flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => moveStop(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Move stop up"
                            className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--glass-bg-hover)] disabled:opacity-30 sm:h-7 sm:w-7"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveStop(idx, 1)}
                            disabled={idx === draft.stops.length - 1}
                            aria-label="Move stop down"
                            className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[var(--glass-bg-hover)] disabled:opacity-30 sm:h-7 sm:w-7"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeStop(idx)}
                            aria-label="Remove stop"
                            className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-red-500/15 sm:h-7 sm:w-7"
                            style={{ color: 'var(--accent-danger)' }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 pl-0 sm:pl-8">
                        <input
                          type="number"
                          step="0.0001"
                          value={stop.lat}
                          onChange={(e) =>
                            updateStop(idx, { lat: parseFloat(e.target.value) || 0 })
                          }
                          aria-label="Latitude"
                          placeholder="Lat"
                          className="glass-input font-mono-num min-w-0 rounded-lg px-2.5 py-1.5 text-base sm:py-1 sm:text-[11px]"
                        />
                        <input
                          type="number"
                          step="0.0001"
                          value={stop.lng}
                          onChange={(e) =>
                            updateStop(idx, { lng: parseFloat(e.target.value) || 0 })
                          }
                          aria-label="Longitude"
                          placeholder="Lng"
                          className="glass-input font-mono-num min-w-0 rounded-lg px-2.5 py-1.5 text-base sm:py-1 sm:text-[11px]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div
            className="flex items-center justify-end gap-2.5 border-t px-4 pt-3 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:px-5 sm:py-3.5"
            style={{ borderColor: 'var(--hairline)' }}
          >
            <button
              type="button"
              onClick={onClose}
              className="st-press rounded-full px-4 py-2 text-xs font-semibold transition-colors hover:bg-[var(--glass-bg-hover)]"
              style={{
                color: 'var(--text-secondary)',
                border: '1px solid var(--glass-border)',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="uber-cta st-press flex items-center gap-1.5 rounded-full px-5 py-2 text-xs"
            >
              <Save size={13} />
              <span>{isNew ? 'Create Route' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
