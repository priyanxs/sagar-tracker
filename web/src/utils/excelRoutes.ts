import * as XLSX from 'xlsx';
import { CAMPUS } from '../data/sagarService';
import type { BusRoute, BusStop } from '../types/transit';

export interface ExcelParseResult {
  sheetNames: string[];
  activeSheet: string;
  routes: BusRoute[];
  totalStops: number;
  warnings: string[];
}

function normKey(key: string): string {
  return key
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function getField(row: Record<string, unknown>, aliases: string[]): string {
  const map = new Map<string, string>();
  for (const [rawKey, rawVal] of Object.entries(row)) {
    const k = normKey(rawKey);
    const val = rawVal === null || rawVal === undefined ? '' : String(rawVal).trim();
    if (k && val) {
      map.set(k, val);
    }
  }
  for (const alias of aliases) {
    const hit = map.get(alias);
    if (hit !== undefined && hit !== '') return hit;
  }
  return '';
}

function parseRouteIdentity(rawRouteNo: string, fallbackIndex: number): {
  id: string;
  routeNo: string;
  numLabel: string;
} {
  const clean = rawRouteNo.trim();
  const numMatch = clean.match(/(\d+)/);
  if (numMatch) {
    const num = parseInt(numMatch[1], 10);
    const padded = String(num).padStart(2, '0');
    return {
      id: `route_${padded}`,
      routeNo: `ROUTE NO ${padded}`,
      numLabel: padded,
    };
  }
  const slug = clean
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const id = slug ? `route_${slug}` : `route_${String(fallbackIndex).padStart(2, '0')}`;
  return {
    id,
    routeNo: clean ? clean.toUpperCase() : `ROUTE NO ${String(fallbackIndex).padStart(2, '0')}`,
    numLabel: clean || String(fallbackIndex).padStart(2, '0'),
  };
}

function parseBooleanCell(raw: string): boolean {
  if (!raw) return true;
  const v = raw.toLowerCase().trim();
  return !['no', 'false', '0', 'off', 'disabled', 'n'].includes(v);
}

function parseInlineStops(rawStops: string): { name: string; time: string }[] {
  return rawStops
    .split(/[|;\n,]+/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const m = chunk.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
      if (m) {
        return { name: m[1].trim(), time: m[2].trim() || '8:30' };
      }
      return { name: chunk, time: '8:30' };
    })
    .filter((s) => s.name.length > 0);
}

function parseCoord(raw: string): number | null {
  if (!raw) return null;
  const n = parseFloat(raw);
  return Number.isFinite(n) && Math.abs(n) > 0.01 ? n : null;
}

export function parseRoutesFromWorkbook(
  buffer: ArrayBuffer,
  existingRoutes: BusRoute[],
  requestedSheet?: string
): ExcelParseResult {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetNames = workbook.SheetNames;
  if (sheetNames.length === 0) {
    return {
      sheetNames: [],
      activeSheet: '',
      routes: [],
      totalStops: 0,
      warnings: ['No worksheets found in this file.'],
    };
  }

  const activeSheet =
    requestedSheet && sheetNames.includes(requestedSheet) ? requestedSheet : sheetNames[0];
  const sheet = workbook.Sheets[activeSheet];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });

  if (rawRows.length === 0) {
    return {
      sheetNames,
      activeSheet,
      routes: [],
      totalStops: 0,
      warnings: [`Worksheet "${activeSheet}" is empty.`],
    };
  }

  const existingById = new Map<string, BusRoute>();
  for (const r of existingRoutes) {
    existingById.set(r.id.toLowerCase(), r);
    existingById.set(r.route_no.toLowerCase(), r);
  }

  const grouped = new Map<
    string,
    {
      route: BusRoute;
      stops: { order: number; stop: BusStop }[];
    }
  >();
  const warnings: string[] = [];

  let lastRouteKey = '';
  let autoIndex = 1;

  rawRows.forEach((row, idx) => {
    const rowNum = idx + 2;
    const rawRouteId = getField(row, [
      'route_id',
      'id',
      'route_no',
      'routeno',
      'route_number',
      'route',
      'bus_no',
      'bus_number',
      'bus',
    ]);
    const stopName = getField(row, [
      'stop_name',
      'stopname',
      'stop',
      'pickup',
      'pickup_point',
      'bus_stop',
      'location',
    ]);
    const inlineStopsRaw = getField(row, ['stops', 'stop_list', 'route_stops']);

    // Carry forward route ID when college spreadsheets leave Route No blank on subsequent stop rows
    let effectiveRouteKey = rawRouteId;
    if (!effectiveRouteKey && stopName && lastRouteKey) {
      effectiveRouteKey = lastRouteKey;
    }

    if (!effectiveRouteKey) {
      if (stopName || getField(row, ['area', 'corridor', 'vehicle_no', 'driver_name'])) {
        warnings.push(`Row ${rowNum}: skipped because Route No / Bus No is missing.`);
      }
      return;
    }

    const identity = parseRouteIdentity(effectiveRouteKey, autoIndex++);
    lastRouteKey = effectiveRouteKey;

    const existing =
      existingById.get(identity.id.toLowerCase()) ??
      existingById.get(identity.routeNo.toLowerCase());

    const areaInput = getField(row, [
      'area',
      'corridor',
      'route_name',
      'routename',
      'sector',
      'zone',
    ]);
    const displayNameInput = getField(row, ['display_name', 'displayname', 'title']);
    const vehicleInput = getField(row, [
      'vehicle_no',
      'vehicleno',
      'vehicle',
      'vehicle_number',
      'reg_no',
      'registration',
      'bus_reg',
    ]);
    const driverNameInput = getField(row, ['driver_name', 'drivername', 'driver']);
    const driverPhoneInput = getField(row, [
      'driver_phone',
      'driverphone',
      'driver_mobile',
      'phone',
      'mobile',
      'contact',
    ]);
    const gpsInput = getField(row, ['has_live_gps', 'live_gps', 'gps']);

    let bucket = grouped.get(identity.id);
    if (!bucket) {
      const resolvedArea = (areaInput || existing?.area || 'BHOPAL TRANSIT').toUpperCase();
      const resolvedDisplay =
        displayNameInput ||
        existing?.display_name ||
        `Route ${identity.numLabel} - ${resolvedArea
          .toLowerCase()
          .replace(/\b\w/g, (c) => c.toUpperCase())}`;

      bucket = {
        route: {
          id: existing?.id ?? identity.id,
          route_no: identity.routeNo,
          display_name: resolvedDisplay,
          area: resolvedArea,
          vehicle_no: (vehicleInput || existing?.vehicle_no || 'MP04 PA 0000').toUpperCase(),
          has_live_gps: gpsInput ? parseBooleanCell(gpsInput) : existing?.has_live_gps ?? true,
          on_duty: existing?.on_duty ?? true,
          driver: {
            name: driverNameInput || existing?.driver.name || 'SISTec Transport Driver',
            phone: driverPhoneInput || existing?.driver.phone || '9893837199',
          },
          stops: [],
        },
        stops: [],
      };
      grouped.set(identity.id, bucket);
    } else {
      if (areaInput && bucket.route.area === 'BHOPAL TRANSIT') {
        bucket.route.area = areaInput.toUpperCase();
      }
      if (vehicleInput && bucket.route.vehicle_no === 'MP04 PA 0000') {
        bucket.route.vehicle_no = vehicleInput.toUpperCase();
      }
      if (driverNameInput && bucket.route.driver.name === 'SISTec Transport Driver') {
        bucket.route.driver.name = driverNameInput;
      }
      if (driverPhoneInput && bucket.route.driver.phone === '9893837199') {
        bucket.route.driver.phone = driverPhoneInput;
      }
    }

    const latCell = parseCoord(getField(row, ['lat', 'latitude']));
    const lngCell = parseCoord(getField(row, ['lng', 'lon', 'long', 'longitude']));
    const timeCell = getField(row, ['time', 'stop_time', 'timing', 'arrival', 'pickup_time']);
    const orderRaw = getField(row, ['s_no', 'sno', 'stop_order', 'order', 'seq', 'sequence']);
    const parsedOrder = parseInt(orderRaw, 10);

    if (stopName) {
      const existingStopMatch = existing?.stops.find(
        (s) => s.name.toLowerCase() === stopName.toLowerCase()
      );
      const fallbackOffset = (bucket.stops.length + 1) * 0.0022;
      bucket.stops.push({
        order: Number.isFinite(parsedOrder) ? parsedOrder : bucket.stops.length + 1,
        stop: {
          s_no: bucket.stops.length + 1,
          name: stopName.toUpperCase(),
          time: timeCell || existingStopMatch?.time || '8:30',
          lat: latCell ?? existingStopMatch?.lat ?? Number((CAMPUS.lat - fallbackOffset).toFixed(5)),
          lng: lngCell ?? existingStopMatch?.lng ?? Number((CAMPUS.lng + fallbackOffset).toFixed(5)),
        },
      });
    } else if (inlineStopsRaw) {
      const parsedInline = parseInlineStops(inlineStopsRaw);
      parsedInline.forEach((item, sIdx) => {
        const existingStopMatch = existing?.stops.find(
          (s) => s.name.toLowerCase() === item.name.toLowerCase()
        );
        const fallbackOffset = (bucket!.stops.length + 1) * 0.0022;
        bucket!.stops.push({
          order: sIdx + 1,
          stop: {
            s_no: bucket!.stops.length + 1,
            name: item.name.toUpperCase(),
            time: item.time || existingStopMatch?.time || '8:30',
            lat: existingStopMatch?.lat ?? Number((CAMPUS.lat - fallbackOffset).toFixed(5)),
            lng: existingStopMatch?.lng ?? Number((CAMPUS.lng + fallbackOffset).toFixed(5)),
          },
        });
      });
    }
  });

  const routes: BusRoute[] = [];
  let totalStops = 0;

  for (const { route, stops } of grouped.values()) {
    const orderedStops = [...stops]
      .sort((a, b) => a.order - b.order)
      .map((entry, idx) => ({
        ...entry.stop,
        s_no: idx + 1,
      }));
    totalStops += orderedStops.length;
    routes.push({
      ...route,
      stops: orderedStops,
    });
  }

  return {
    sheetNames,
    activeSheet,
    routes,
    totalStops,
    warnings,
  };
}

export function exportRoutesToExcel(routes: BusRoute[], filename?: string): void {
  const rows: Record<string, string | number>[] = [];

  for (const route of routes) {
    if (route.stops.length === 0) {
      rows.push({
        'Route No': route.route_no,
        Area: route.area,
        'Display Name': route.display_name,
        'Vehicle No': route.vehicle_no,
        'Driver Name': route.driver.name,
        'Driver Phone': route.driver.phone,
        'Live GPS': route.has_live_gps ? 'Yes' : 'No',
        'Stop Order': '',
        'Stop Name': '',
        'Stop Time': '',
        Latitude: '',
        Longitude: '',
      });
      continue;
    }

    for (const stop of route.stops) {
      rows.push({
        'Route No': route.route_no,
        Area: route.area,
        'Display Name': route.display_name,
        'Vehicle No': route.vehicle_no,
        'Driver Name': route.driver.name,
        'Driver Phone': route.driver.phone,
        'Live GPS': route.has_live_gps ? 'Yes' : 'No',
        'Stop Order': stop.s_no,
        'Stop Name': stop.name,
        'Stop Time': stop.time,
        Latitude: stop.lat,
        Longitude: stop.lng,
      });
    }
  }

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 24 },
    { wch: 28 },
    { wch: 16 },
    { wch: 22 },
    { wch: 14 },
    { wch: 10 },
    { wch: 11 },
    { wch: 28 },
    { wch: 11 },
    { wch: 12 },
    { wch: 12 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Fleet Routes');
  XLSX.writeFile(
    wb,
    filename || `sagartracker-routes-${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

export function downloadSampleRoutesExcel(): void {
  const sampleRows = [
    {
      'Route No': 'ROUTE NO 52',
      Area: 'KOLAR ROAD',
      'Display Name': 'Route 52 - Kolar Road',
      'Vehicle No': 'MP04 PA 4401',
      'Driver Name': 'Ramesh Verma',
      'Driver Phone': '9893837101',
      'Live GPS': 'Yes',
      'Stop Order': 1,
      'Stop Name': 'KOLAR TIRAHA',
      'Stop Time': '8:10',
      Latitude: 23.212,
      Longitude: 77.4135,
    },
    {
      'Route No': 'ROUTE NO 52',
      Area: 'KOLAR ROAD',
      'Display Name': 'Route 52 - Kolar Road',
      'Vehicle No': 'MP04 PA 4401',
      'Driver Name': 'Ramesh Verma',
      'Driver Phone': '9893837101',
      'Live GPS': 'Yes',
      'Stop Order': 2,
      'Stop Name': 'NEW MARKET',
      'Stop Time': '8:30',
      Latitude: 23.2355,
      Longitude: 77.4012,
    },
    {
      'Route No': 'ROUTE NO 52',
      Area: 'KOLAR ROAD',
      'Display Name': 'Route 52 - Kolar Road',
      'Vehicle No': 'MP04 PA 4401',
      'Driver Name': 'Ramesh Verma',
      'Driver Phone': '9893837101',
      'Live GPS': 'Yes',
      'Stop Order': 3,
      'Stop Name': 'SISTec GN',
      'Stop Time': '9:15',
      Latitude: CAMPUS.lat,
      Longitude: CAMPUS.lng,
    },
    {
      'Route No': 'ROUTE NO 53',
      Area: 'BHANPUR',
      'Display Name': 'Route 53 - Bhanpur',
      'Vehicle No': 'MP04 PA 4402',
      'Driver Name': 'Imran Khan',
      'Driver Phone': '9893837102',
      'Live GPS': 'Yes',
      'Stop Order': 1,
      'Stop Name': 'BHANPUR CHOURAHA',
      'Stop Time': '8:25',
      Latitude: 23.291,
      Longitude: 77.4105,
    },
    {
      'Route No': 'ROUTE NO 53',
      Area: 'BHANPUR',
      'Display Name': 'Route 53 - Bhanpur',
      'Vehicle No': 'MP04 PA 4402',
      'Driver Name': 'Imran Khan',
      'Driver Phone': '9893837102',
      'Live GPS': 'Yes',
      'Stop Order': 2,
      'Stop Name': 'SISTec GN',
      'Stop Time': '9:15',
      Latitude: CAMPUS.lat,
      Longitude: CAMPUS.lng,
    },
  ];

  const ws = XLSX.utils.json_to_sheet(sampleRows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 18 },
    { wch: 24 },
    { wch: 15 },
    { wch: 18 },
    { wch: 14 },
    { wch: 10 },
    { wch: 11 },
    { wch: 24 },
    { wch: 11 },
    { wch: 11 },
    { wch: 11 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Routes Template');
  XLSX.writeFile(wb, 'sagartracker-routes-template.xlsx');
}
