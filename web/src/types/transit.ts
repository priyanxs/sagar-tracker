export interface DriverInfo {
  name: string;
  phone: string;
}

export interface BusStop {
  lat: number;
  lng: number;
  name: string;
  s_no: number;
  time: string;
}

export interface BusRoute {
  id: string;
  route_no: string;
  display_name: string;
  area: string;
  vehicle_no: string;
  has_live_gps: boolean;
  driver: DriverInfo;
  stops: BusStop[];
}

export interface BusTelemetry {
  route_id: string;
  route_no: string;
  driver_name: string;
  driver_mobile: string;
  vehicle_no: string;
  lat: number;
  lng: number;
  heading: number;
  speed: number;
  speed_kmh: number;
  status: string;
  freshness: string;
  location: string;
  data_inserted_time: string;
}

export interface RouteWithTelemetry extends BusRoute {
  telemetry: BusTelemetry | null;
  shortNo: string;
  isLive: boolean;
  isMoving: boolean;
}

export interface RouteGeometry {
  distance_km?: number;
  duration_min?: number;
  polyline: [number, number][];
}

export type MapLayerMode = 'LIGHT' | 'DARK' | 'SATELLITE';
export type MapRegionMode = 'MP' | 'BHOPAL' | 'CAMPUS';
export type ThemeMode = 'dark' | 'light';

export interface UserSession {
  identifier: string;
  displayName: string;
  isGuest: boolean;
  token: string;
  signedInAt: string;
}

export interface TransitAdvisory {
  id: string;
  title: string;
  timeAgo: string;
  detail: string;
  severity: 'info' | 'warning';
  routeHint?: string;
}

export interface HelpdeskContact {
  role: string;
  name: string;
  subtitle: string;
  phone: string;
}

export interface MpCityHub {
  name: string;
  lat: number;
  lng: number;
  tag: string;
}

export interface PlaceCandidate {
  id: string;
  name: string;
  subtitle: string;
  lat: number;
  lng: number;
  kind: 'landmark' | 'stop' | 'hub' | 'custom';
}

export interface PlannedTrip {
  id: string;
  mode: 'TO_CAMPUS' | 'DISPERSAL';
  route: RouteWithTelemetry;
  originLabel: string;
  originLat: number;
  originLng: number;
  boardLabel: string;
  boardLat: number;
  boardLng: number;
  boardStop: BusStop | null;
  dropLabel: string;
  dropLat: number;
  dropLng: number;
  dropStop: BusStop | null;
  destinationLabel: string;
  destinationLat: number;
  destinationLng: number;
  walkToBoardKm: number;
  walkToBoardMin: number;
  walkFromDropKm: number;
  walkFromDropMin: number;
  busLiveDistKm: number | null;
  rideMin: number;
  totalMin: number;
  intermediateStops: BusStop[];
  scheduledTime: string;
  useAutoAfterDrop: boolean;
  autoFromDropMin: number;
}
