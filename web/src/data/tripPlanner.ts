import { CAMPUS, MP_HUBS, haversineKm } from './sagarService';
import type {
  BusStop,
  PlaceCandidate,
  PlannedTrip,
  RouteWithTelemetry,
} from '../types/transit';

const ROAD_DETOUR_FACTOR = 1.24;
const WALK_KM_PER_HOUR = 4.8;
const AUTO_KM_PER_HOUR = 24;
const BUS_KM_PER_HOUR = 26;

export const BHOPAL_PLACES: PlaceCandidate[] = [
  { id: 'place-new-market', name: 'New Market', subtitle: 'TT Nagar · Major shopping hub', lat: 23.2356, lng: 77.4017, kind: 'landmark' },
  { id: 'place-db-mall', name: 'DB City Mall', subtitle: 'MP Nagar Zone 1 · Arera Hills', lat: 23.2332, lng: 77.4344, kind: 'landmark' },
  { id: 'place-mp-nagar-1', name: 'MP Nagar Zone 1', subtitle: 'Maharana Pratap Nagar', lat: 23.2334, lng: 77.4316, kind: 'landmark' },
  { id: 'place-mp-nagar-2', name: 'MP Nagar Zone 2', subtitle: 'Coaching & Commercial Hub', lat: 23.2303, lng: 77.4368, kind: 'landmark' },
  { id: 'place-rkmp', name: 'Rani Kamlapati Station', subtitle: 'Habibganj Railway Station', lat: 23.2297, lng: 77.4388, kind: 'landmark' },
  { id: 'place-bhopal-jn', name: 'Bhopal Junction', subtitle: 'Main Railway Station · Platform 1–6', lat: 23.2683, lng: 77.4133, kind: 'landmark' },
  { id: 'place-isbt', name: 'ISBT Bhopal', subtitle: 'Inter-State Bus Terminal · Habibganj Naka', lat: 23.2266, lng: 77.4426, kind: 'landmark' },
  { id: 'place-nadra', name: 'Nadra Bus Stand', subtitle: 'Old Bhopal · Hamidia Road', lat: 23.2669, lng: 77.4063, kind: 'landmark' },
  { id: 'place-bittan', name: 'Bittan Market', subtitle: 'Arera Colony · Haat Bazar', lat: 23.2186, lng: 77.4307, kind: 'landmark' },
  { id: 'place-10-no', name: '10 No. Market', subtitle: 'Arera Colony E-4', lat: 23.2165, lng: 77.4375, kind: 'landmark' },
  { id: 'place-aiims', name: 'AIIMS Bhopal', subtitle: 'Saket Nagar · Medical Institute', lat: 23.2069, lng: 77.4609, kind: 'landmark' },
  { id: 'place-manit', name: 'MANIT Square', subtitle: 'Mata Mandir · Maulana Azad NIT', lat: 23.2186, lng: 77.4061, kind: 'landmark' },
  { id: 'place-tt-nagar', name: 'TT Nagar Stadium', subtitle: 'Tatya Tope Nagar', lat: 23.2367, lng: 77.3992, kind: 'landmark' },
  { id: 'place-polytechnic', name: 'Polytechnic Square', subtitle: 'Smart City · Shyamla Hills', lat: 23.2428, lng: 77.3968, kind: 'landmark' },
  { id: 'place-roshanpura', name: 'Roshanpura Square', subtitle: 'Near New Market & Raj Bhavan', lat: 23.2425, lng: 77.4015, kind: 'landmark' },
  { id: 'place-board-office', name: 'Board Office Square', subtitle: 'MP Nagar Metro Hub', lat: 23.2356, lng: 77.4302, kind: 'landmark' },
  { id: 'place-boat-club', name: 'Boat Club / Upper Lake', subtitle: 'Bada Talab · Van Vihar Road', lat: 23.2464, lng: 77.3908, kind: 'landmark' },
  { id: 'place-vip-road', name: 'VIP Road', subtitle: 'Raja Bhoj Statue · Kohefiza', lat: 23.2572, lng: 77.3863, kind: 'landmark' },
  { id: 'place-lalghati', name: 'Lalghati Square', subtitle: 'Airport Road Junction', lat: 23.2747, lng: 77.3679, kind: 'landmark' },
  { id: 'place-bairagarh', name: 'Bairagarh / Sant Hirdaram Nagar', subtitle: 'West Bhopal Commercial Strip', lat: 23.2712, lng: 77.3389, kind: 'landmark' },
  { id: 'place-gandhi-nagar', name: 'Gandhi Nagar / Raja Bhoj Airport', subtitle: 'Near SISTec GN Campus', lat: 23.2932, lng: 77.3435, kind: 'landmark' },
  { id: 'place-rgpv', name: 'RGPV Campus', subtitle: 'Airport Bypass · Karond Kalan', lat: 23.3105, lng: 77.3616, kind: 'landmark' },
  { id: 'place-peoples-mall', name: 'Peoples Mall', subtitle: 'Karond Bypass · Bhanpur', lat: 23.3016, lng: 77.4024, kind: 'landmark' },
  { id: 'place-karond', name: 'Karond Square', subtitle: 'North Bhopal Transit Hub', lat: 23.2923, lng: 77.4044, kind: 'landmark' },
  { id: 'place-ashoka-garden', name: 'Ashoka Garden', subtitle: '80 Feet Road · Govindpura', lat: 23.2564, lng: 77.4357, kind: 'landmark' },
  { id: 'place-indrapuri', name: 'Indrapuri', subtitle: 'BHEL · Sector A–C', lat: 23.2454, lng: 77.4607, kind: 'landmark' },
  { id: 'place-piplani', name: 'BHEL Piplani', subtitle: 'Piplani Petrol Pump · Kalpana Nagar', lat: 23.2371, lng: 77.4706, kind: 'landmark' },
  { id: 'place-anand-nagar', name: 'Anand Nagar', subtitle: 'Raisen Road East', lat: 23.2455, lng: 77.4926, kind: 'landmark' },
  { id: 'place-awadhpuri', name: 'Awadhpuri', subtitle: 'BHEL East Residential Hub', lat: 23.2279, lng: 77.4847, kind: 'landmark' },
  { id: 'place-ayodhya', name: 'Ayodhya Nagar', subtitle: 'Ayodhya Bypass Road', lat: 23.2722, lng: 77.4628, kind: 'landmark' },
  { id: 'place-minal', name: 'Minal Residency', subtitle: 'JK Road · Ayodhya Bypass', lat: 23.2683, lng: 77.4547, kind: 'landmark' },
  { id: 'place-kolar', name: 'Kolar Road', subtitle: 'Kolar Tiraha · Chuna Bhatti', lat: 23.1892, lng: 77.4192, kind: 'landmark' },
  { id: 'place-shahpura', name: 'Shahpura / Aura Mall', subtitle: 'Trilanga · Bansal Hospital', lat: 23.2044, lng: 77.4309, kind: 'landmark' },
  { id: 'place-ashima', name: 'Ashima Mall', subtitle: 'Hoshangabad Road', lat: 23.1951, lng: 77.4547, kind: 'landmark' },
  { id: 'place-bagsewania', name: 'Bagsewania', subtitle: 'Narmadapuram Road', lat: 23.2007, lng: 77.4535, kind: 'landmark' },
  { id: 'place-misrod', name: 'Misrod', subtitle: 'South Bhopal · NH-46', lat: 23.1731, lng: 77.4685, kind: 'landmark' },
  { id: 'place-katara', name: 'Katara Hills', subtitle: 'Laharpur · South-East Bhopal', lat: 23.1958, lng: 77.4952, kind: 'landmark' },
  { id: 'place-arera', name: 'Arera Colony', subtitle: 'E-1 to E-8 Sectors', lat: 23.2185, lng: 77.4328, kind: 'landmark' },
  { id: 'place-jahangirabad', name: 'Jahangirabad / Lily Talkies', subtitle: 'Central Old Bhopal', lat: 23.2496, lng: 77.4152, kind: 'landmark' },
  { id: 'place-hamidia', name: 'Hamidia Hospital / Kamla Park', subtitle: 'Royal Market · Peer Gate', lat: 23.2579, lng: 77.3977, kind: 'landmark' },
  { id: 'place-kohefiza', name: 'Kohefiza', subtitle: 'Collectorate · VIP Guest House', lat: 23.2663, lng: 77.3812, kind: 'landmark' },
  { id: 'place-mandideep', name: 'Mandideep', subtitle: 'Industrial Estate · NH-46', lat: 23.0977, lng: 77.5159, kind: 'landmark' },
  { id: 'place-raisen', name: 'Raisen', subtitle: 'Raisen District Corridor', lat: 23.3316, lng: 77.7824, kind: 'landmark' },
  { id: 'place-sehore', name: 'Sehore', subtitle: 'Route 33 Corridor', lat: 23.2032, lng: 77.0844, kind: 'hub' },
  { id: 'place-vidisha', name: 'Vidisha', subtitle: 'Route 32 Corridor', lat: 23.5251, lng: 77.8081, kind: 'hub' },
  { id: 'place-berasia', name: 'Berasia', subtitle: 'North Bhopal Corridor', lat: 23.6341, lng: 77.4348, kind: 'hub' },
];

export const POPULAR_DISPERSAL_PLACES: PlaceCandidate[] = BHOPAL_PLACES.slice(0, 8);

export function formatDistanceKm(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '0 m';
  if (km < 1) {
    const meters = Math.max(50, Math.round((km * 1000) / 10) * 10);
    return `${meters} m`;
  }
  return `${km.toFixed(1)} km`;
}

export function estimateWalkMinutes(km: number): number {
  return Math.max(1, Math.round((km / WALK_KM_PER_HOUR) * 60));
}

export function estimateAutoMinutes(km: number): number {
  return Math.max(3, Math.round((km / AUTO_KM_PER_HOUR) * 60));
}

function isCampusStop(stop: BusStop): boolean {
  const name = stop.name.toUpperCase();
  if (name.includes('SISTEC')) return true;
  return haversineKm(stop.lat, stop.lng, CAMPUS.lat, CAMPUS.lng) < 0.25;
}

export function searchPlaces(query: string, routes: RouteWithTelemetry[]): PlaceCandidate[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return POPULAR_DISPERSAL_PLACES;
  }

  const seen = new Set<string>();
  const results: PlaceCandidate[] = [];

  const pushCandidate = (c: PlaceCandidate) => {
    const key = c.name.trim().toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    results.push(c);
  };

  // 1. Score Bhopal landmarks & popular areas first
  for (const place of BHOPAL_PLACES) {
    if (
      place.name.toLowerCase().includes(q) ||
      place.subtitle.toLowerCase().includes(q)
    ) {
      pushCandidate(place);
    }
  }

  // 2. Match existing bus stops
  for (const route of routes) {
    for (const stop of route.stops) {
      if (isCampusStop(stop)) continue;
      if (stop.name.toLowerCase().includes(q)) {
        pushCandidate({
          id: `stop-${route.id}-${stop.s_no}`,
          name: stop.name,
          subtitle: `Bus stop · Route ${route.shortNo} (${route.area})`,
          lat: stop.lat,
          lng: stop.lng,
          kind: 'stop',
        });
      }
    }
  }

  // 3. Match MP hubs
  for (const hub of MP_HUBS) {
    if (hub.name.toLowerCase().includes(q)) {
      pushCandidate({
        id: `hub-${hub.name.toLowerCase()}`,
        name: hub.name,
        subtitle: hub.tag,
        lat: hub.lat,
        lng: hub.lng,
        kind: 'hub',
      });
    }
  }

  // Prioritize exact/prefix matches cleanly
  results.sort((a, b) => {
    const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
    const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
    if (aStarts !== bStarts) return aStarts - bStarts;
    const kindRank = (k: PlaceCandidate['kind']) =>
      k === 'landmark' ? 0 : k === 'stop' ? 1 : 2;
    return kindRank(a.kind) - kindRank(b.kind);
  });

  return results.slice(0, 10);
}

export async function geocodeBhopalPlace(query: string): Promise<PlaceCandidate[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4500);
  try {
    const url =
      `https://nominatim.openstreetmap.org/search?format=json&limit=5` +
      `&viewbox=76.6,23.9,78.1,22.9&bounded=1&countrycodes=in` +
      `&q=${encodeURIComponent(`${clean}, Bhopal, Madhya Pradesh`)}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      place_id: number;
      display_name: string;
      lat: string;
      lon: string;
    }[];
    return data
      .map((item) => {
        const parts = item.display_name.split(',').map((s) => s.trim());
        const name = parts[0] || clean;
        const subtitle = parts.slice(1, 3).join(', ') || 'Bhopal, MP';
        return {
          id: `osm-${item.place_id}`,
          name,
          subtitle,
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon),
          kind: 'custom' as const,
        };
      })
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  } catch {
    return [];
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Nearby Buses + Where to Walk to Board:
 * Given a rider's current location (GPS or map-picked point), find the closest
 * stop on each route, calculate realistic walk distance & minutes, live bus distance,
 * and build a step-by-step Walk -> Board Bus -> Campus journey.
 */
export function findNearbyBuses(
  origin: { lat: number; lng: number; label?: string },
  routes: RouteWithTelemetry[],
  limit = 15
): PlannedTrip[] {
  const plans: PlannedTrip[] = [];
  const originLabel = origin.label || 'Your Location';

  for (const route of routes) {
    const validStops = route.stops.filter((s) => !isCampusStop(s));

    let bestStopIdx = -1;
    let bestStopChordKm = Infinity;

    for (let idx = 0; idx < validStops.length; idx++) {
      const s = validStops[idx];
      const d = haversineKm(origin.lat, origin.lng, s.lat, s.lng);
      if (d < bestStopChordKm) {
        bestStopChordKm = d;
        bestStopIdx = idx;
      }
    }

    const bestStop: BusStop | null = bestStopIdx >= 0 ? validStops[bestStopIdx] : null;
    const busLat = route.telemetry?.lat ?? bestStop?.lat ?? null;
    const busLng = route.telemetry?.lng ?? bestStop?.lng ?? null;
    const busChordKm =
      busLat && busLng ? haversineKm(origin.lat, origin.lng, busLat, busLng) : null;

    if (!bestStop && busChordKm === null) continue;

    const walkRoadKm =
      bestStop !== null
        ? bestStopChordKm * ROAD_DETOUR_FACTOR
        : (busChordKm ?? 0) * ROAD_DETOUR_FACTOR;

    const boardLat = bestStop ? bestStop.lat : busLat!;
    const boardLng = bestStop ? bestStop.lng : busLng!;
    const boardLabel = bestStop
      ? bestStop.name
      : route.telemetry?.location || `${route.area} Corridor`;

    // Estimate ride leg from board stop to SISTec GN Campus
    const remainingStops = bestStopIdx >= 0 ? validStops.slice(bestStopIdx) : validStops;
    let rideDistKm = 0;
    if (remainingStops.length > 0) {
      for (let i = 1; i < remainingStops.length; i++) {
        rideDistKm += haversineKm(
          remainingStops[i - 1].lat,
          remainingStops[i - 1].lng,
          remainingStops[i].lat,
          remainingStops[i].lng
        );
      }
      const last = remainingStops[remainingStops.length - 1];
      rideDistKm += haversineKm(last.lat, last.lng, CAMPUS.lat, CAMPUS.lng);
      rideDistKm *= ROAD_DETOUR_FACTOR;
    } else {
      rideDistKm = haversineKm(boardLat, boardLng, CAMPUS.lat, CAMPUS.lng) * ROAD_DETOUR_FACTOR;
    }

    const walkMin = estimateWalkMinutes(walkRoadKm);
    const rideMin = Math.max(8, Math.round((rideDistKm / BUS_KM_PER_HOUR) * 60 + remainingStops.length * 0.6));

    plans.push({
      id: `nearby-${route.id}`,
      mode: 'TO_CAMPUS',
      route,
      originLabel,
      originLat: origin.lat,
      originLng: origin.lng,
      boardLabel,
      boardLat,
      boardLng,
      boardStop: bestStop,
      dropLabel: CAMPUS.shortName,
      dropLat: CAMPUS.lat,
      dropLng: CAMPUS.lng,
      dropStop: null,
      destinationLabel: CAMPUS.name,
      destinationLat: CAMPUS.lat,
      destinationLng: CAMPUS.lng,
      walkToBoardKm: walkRoadKm,
      walkToBoardMin: walkMin,
      walkFromDropKm: 0,
      walkFromDropMin: 0,
      busLiveDistKm: busChordKm !== null ? busChordKm * ROAD_DETOUR_FACTOR : null,
      rideMin,
      totalMin: walkMin + rideMin,
      intermediateStops: remainingStops,
      scheduledTime: bestStop?.time || '07:45 AM',
      useAutoAfterDrop: false,
      autoFromDropMin: 0,
    });
  }

  plans.sort((a, b) => {
    // Primary: closest walk distance to stop (or live bus)
    if (Math.abs(a.walkToBoardKm - b.walkToBoardKm) > 0.15) {
      return a.walkToBoardKm - b.walkToBoardKm;
    }
    // Secondary: live / moving buses slightly preferred if basically equidistant
    const liveDiff = (b.route.isLive ? 1 : 0) - (a.route.isLive ? 1 : 0);
    if (liveDiff !== 0) return liveDiff;
    return a.totalMin - b.totalMin;
  });

  return plans.slice(0, limit);
}

/**
 * College Dispersal Planner (From SISTec GN -> Any Bhopal Destination):
 * Given a destination (e.g. "New Market"), finds every route whose dispersal
 * corridor passes near that destination, picks the exact drop-off stop closest
 * to the destination, and calculates ride duration + final walk/auto leg.
 */
export function planDispersalTrips(
  destination: PlaceCandidate,
  routes: RouteWithTelemetry[],
  limit = 12
): PlannedTrip[] {
  const plans: PlannedTrip[] = [];

  for (const route of routes) {
    // Dispersal direction goes outward from SISTec GN back along route stops
    const dispersalStops = [...route.stops]
      .reverse()
      .filter((s) => !isCampusStop(s));

    if (dispersalStops.length === 0) continue;

    let bestDrop: BusStop | null = null;
    let bestDropIdx = -1;
    let bestDropChordKm = Infinity;

    dispersalStops.forEach((stop, idx) => {
      const d = haversineKm(destination.lat, destination.lng, stop.lat, stop.lng);
      if (d < bestDropChordKm) {
        bestDropChordKm = d;
        bestDrop = stop;
        bestDropIdx = idx;
      }
    });

    if (!bestDrop || bestDropIdx < 0) continue;

    const dropStop: BusStop = bestDrop;
    const walkFromDropKm = bestDropChordKm * ROAD_DETOUR_FACTOR;

    // Estimate ride leg from SISTec GN to dropStop along dispersal order
    const corridorSlice = dispersalStops.slice(0, bestDropIdx + 1);
    let rideDistKm = haversineKm(
      CAMPUS.lat,
      CAMPUS.lng,
      corridorSlice[0].lat,
      corridorSlice[0].lng
    );
    for (let i = 1; i < corridorSlice.length; i++) {
      rideDistKm += haversineKm(
        corridorSlice[i - 1].lat,
        corridorSlice[i - 1].lng,
        corridorSlice[i].lat,
        corridorSlice[i].lng
      );
    }
    rideDistKm *= ROAD_DETOUR_FACTOR;

    const rideMin = Math.max(
      8,
      Math.round((rideDistKm / BUS_KM_PER_HOUR) * 60 + corridorSlice.length * 0.55)
    );
    const walkFromDropMin = estimateWalkMinutes(walkFromDropKm);
    const autoFromDropMin = estimateAutoMinutes(walkFromDropKm);
    const useAutoAfterDrop = walkFromDropKm > 1.8;
    const lastLegMin = useAutoAfterDrop ? autoFromDropMin : walkFromDropMin;

    plans.push({
      id: `dispersal-${route.id}-${dropStop.s_no}`,
      mode: 'DISPERSAL',
      route,
      originLabel: CAMPUS.shortName,
      originLat: CAMPUS.lat,
      originLng: CAMPUS.lng,
      boardLabel: CAMPUS.shortName,
      boardLat: CAMPUS.lat,
      boardLng: CAMPUS.lng,
      boardStop: null,
      dropLabel: dropStop.name,
      dropLat: dropStop.lat,
      dropLng: dropStop.lng,
      dropStop,
      destinationLabel: destination.name,
      destinationLat: destination.lat,
      destinationLng: destination.lng,
      walkToBoardKm: 0,
      walkToBoardMin: 0,
      walkFromDropKm,
      walkFromDropMin,
      busLiveDistKm: route.telemetry?.lat
        ? haversineKm(CAMPUS.lat, CAMPUS.lng, route.telemetry.lat, route.telemetry.lng) *
          ROAD_DETOUR_FACTOR
        : null,
      rideMin,
      totalMin: rideMin + lastLegMin,
      intermediateStops: corridorSlice,
      scheduledTime: '01:45 PM / 05:15 PM',
      useAutoAfterDrop,
      autoFromDropMin,
    });
  }

  plans.sort((a, b) => {
    // Primary: closest drop-off stop to the searched destination
    if (Math.abs(a.walkFromDropKm - b.walkFromDropKm) > 0.2) {
      return a.walkFromDropKm - b.walkFromDropKm;
    }
    return a.totalMin - b.totalMin;
  });

  return plans.slice(0, limit);
}
