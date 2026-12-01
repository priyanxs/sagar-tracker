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
  return ![
    'no',
    'false',
    '0',
    'off',
    'off duty',
    'not running',
    'not on duty',
    'disabled',
    'n',
  ].includes(v);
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
  const rawGrid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  });
  const headerRow = rawGrid.findIndex((row) =>
    row.some((cell) =>
      [
        'route_id',
        'route_no',
        'routeno',
        'route_number',
        'route',
        'bus_no',
        'bus_number',
        'bus',
      ].includes(normKey(String(cell)))
    )
  );
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    range: headerRow >= 0 ? headerRow : 0,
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
    const rowNum = idx + (headerRow >= 0 ? headerRow + 2 : 2);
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
    const dutyInput = getField(row, ['on_duty', 'duty_status', 'running', 'bus_status']);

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
          on_duty: dutyInput ? parseBooleanCell(dutyInput) : existing?.on_duty ?? true,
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

const BRAND = {
  navy: '0F172A',
  slate: '334155',
  blue: '1E40AF',
  paleBlue: 'EFF6FF',
  line: 'CBD5E1',
  muted: '64748B',
  green: '15803D',
  paleGreen: 'F0FDF4',
  amber: 'B45309',
  paleAmber: 'FFFBEB',
  white: 'FFFFFF',
  rowAlt: 'F8FAFC',
};

const TABLE_HEADERS = [
  'Route No',
  'Area',
  'Display Name',
  'Vehicle No',
  'Driver Name',
  'Driver Phone',
  'Live GPS',
  'Duty Status',
  'Stop Order',
  'Stop Name',
  'Stop Time',
  'Latitude',
  'Longitude',
];

type ExportRow = (string | number)[];

function routeRows(routes: BusRoute[]): ExportRow[] {
  return routes.flatMap((route) => {
    const shared = [
      route.route_no,
      route.area,
      route.display_name,
      route.vehicle_no,
      route.driver.name,
      route.driver.phone,
      route.has_live_gps ? 'Yes' : 'No',
      route.on_duty === false ? 'Off Duty' : 'Running',
    ];
    if (route.stops.length === 0) return [[...shared, '', '', '', '', '']];
    return route.stops.map((stop) => [
      ...shared,
      stop.s_no,
      stop.name,
      stop.time,
      stop.lat,
      stop.lng,
    ]);
  });
}

async function loadLogoDataUrl(): Promise<string> {
  const response = await fetch('/sistec-logo.png');
  if (!response.ok) throw new Error('Could not load the SISTec logo for the Excel workbook.');
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the SISTec logo.'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the SISTec logo.'));
    reader.readAsDataURL(blob);
  });
}

async function downloadBrandedWorkbook(
  rows: ExportRow[],
  routeCount: number,
  runningCount: number,
  offDutyCount: number,
  sheetName: string,
  filename: string
): Promise<void> {
  const excelJsModule = await import('exceljs');
  const ExcelJS = excelJsModule.default ?? excelJsModule;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'SISTec | Sagar Tracker';
  workbook.subject = 'College bus fleet and route register';
  workbook.title = 'SISTec Sagar Tracker - Fleet Routes';
  workbook.created = new Date();
  workbook.modified = new Date();

  const worksheet = workbook.addWorksheet(sheetName, {
    properties: { tabColor: { argb: BRAND.blue } },
  });
  worksheet.columns = [
    { width: 15 },
    { width: 22 },
    { width: 30 },
    { width: 18 },
    { width: 22 },
    { width: 16 },
    { width: 12 },
    { width: 15 },
    { width: 12 },
    { width: 27 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
  ];

  for (const rowNumber of [1, 2]) {
    worksheet.getRow(rowNumber).eachCell({ includeEmpty: true }, (cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND.navy } };
    });
  }
  worksheet.mergeCells('C1:M1');
  worksheet.mergeCells('C2:M2');
  worksheet.getRow(1).height = 38;
  worksheet.getRow(2).height = 24;
  worksheet.getCell('C1').value = 'SISTec | Sagar Tracker';
  worksheet.getCell('C1').font = {
    name: 'Aptos Display',
    size: 20,
    bold: true,
    color: { argb: BRAND.white },
  };
  worksheet.getCell('C1').alignment = { vertical: 'middle' };
  worksheet.getCell('C2').value = 'COLLEGE BUS OPERATIONS  |  FLEET & ROUTE REGISTER';
  worksheet.getCell('C2').font = {
    name: 'Aptos',
    size: 10,
    bold: true,
    color: { argb: 'CBD5E1' },
  };
  worksheet.getCell('C2').alignment = { vertical: 'middle' };
  worksheet.getRow(3).height = 5;
  worksheet.getRow(3).eachCell({ includeEmpty: true }, (cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND.blue } };
  });

  const metrics = [
    { range: 'A5:C5', valueRange: 'A6:C6', label: 'TOTAL ROUTES', value: routeCount },
    { range: 'D5:F5', valueRange: 'D6:F6', label: 'RUNNING', value: runningCount },
    { range: 'G5:I5', valueRange: 'G6:I6', label: 'OFF DUTY', value: offDutyCount },
    {
      range: 'J5:M5',
      valueRange: 'J6:M6',
      label: 'SCHEDULED STOPS',
      value: rows.filter((row) => row[8] !== '').length,
    },
  ];
  for (const metric of metrics) {
    worksheet.mergeCells(metric.range);
    worksheet.mergeCells(metric.valueRange);
    const labelCell = worksheet.getCell(metric.range.split(':')[0]);
    const valueCell = worksheet.getCell(metric.valueRange.split(':')[0]);
    labelCell.value = metric.label;
    labelCell.font = { name: 'Aptos', size: 9, bold: true, color: { argb: BRAND.muted } };
    labelCell.alignment = { horizontal: 'center', vertical: 'middle' };
    valueCell.value = metric.value;
    valueCell.font = { name: 'Aptos Display', size: 17, bold: true, color: { argb: BRAND.navy } };
    valueCell.alignment = { horizontal: 'center', vertical: 'middle' };
    for (const rowNumber of [5, 6]) {
      const start = metric.range.split(':')[0];
      const end = metric.range.split(':')[1];
      const startColumn = worksheet.getCell(start).col;
      const endColumn = worksheet.getCell(end).col;
      for (let column = startColumn; column <= endColumn; column += 1) {
        worksheet.getCell(rowNumber, column).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: BRAND.paleBlue },
        };
        worksheet.getCell(rowNumber, column).border = {
          bottom: { style: 'thin', color: { argb: BRAND.line } },
        };
      }
    }
  }
  worksheet.getRow(4).height = 8;
  worksheet.getRow(5).height = 20;
  worksheet.getRow(6).height = 32;
  worksheet.mergeCells('A7:M7');
  worksheet.getCell('A7').value =
    `Rider portal: sagartracker.vercel.app  |  Admin: sagartracker-admin.vercel.app  |  Exported: ${new Date().toLocaleString()}`;
  worksheet.getCell('A7').font = { name: 'Aptos', size: 9, color: { argb: BRAND.muted } };
  worksheet.getCell('A7').alignment = { vertical: 'middle' };
  worksheet.getRow(7).height = 22;
  worksheet.getRow(8).height = 8;

  const headerRow = 9;
  const header = worksheet.getRow(headerRow);
  header.values = TABLE_HEADERS;
  header.height = 27;
  header.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND.slate } };
    cell.font = { name: 'Aptos', size: 10, bold: true, color: { argb: BRAND.white } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = { bottom: { style: 'medium', color: { argb: BRAND.blue } } };
  });

  rows.forEach((values, index) => {
    const row = worksheet.addRow(values);
    row.height = 22;
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { name: 'Aptos', size: 10, color: { argb: BRAND.navy } };
      cell.alignment = { vertical: 'middle' };
      cell.border = { bottom: { style: 'hair', color: { argb: BRAND.line } } };
      if (index % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND.rowAlt } };
      }
    });
    row.getCell(12).numFmt = '0.00000';
    row.getCell(13).numFmt = '0.00000';
    const dutyStatus = row.getCell(8);
    dutyStatus.font = {
      name: 'Aptos',
      size: 10,
      bold: true,
      color: { argb: values[7] === 'Off Duty' ? BRAND.amber : BRAND.green },
    };
    dutyStatus.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: values[7] === 'Off Duty' ? BRAND.paleAmber : BRAND.paleGreen },
    };
  });

  worksheet.autoFilter = {
    from: { row: headerRow, column: 1 },
    to: { row: Math.max(headerRow, headerRow + rows.length), column: TABLE_HEADERS.length },
  };
  worksheet.views = [{ state: 'frozen', ySplit: headerRow, topLeftCell: `A${headerRow + 1}` }];
  worksheet.pageSetup = {
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: 9,
    margins: { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
  };

  const logoId = workbook.addImage({ base64: await loadLogoDataUrl(), extension: 'png' });
  worksheet.addImage(logoId, { tl: { col: 0.2, row: 0.08 }, ext: { width: 52, height: 58 } });

  const output = await workbook.xlsx.writeBuffer();
  const file = new Blob([output], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const objectUrl = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export async function exportRoutesToExcel(routes: BusRoute[], filename?: string): Promise<void> {
  const rows = routeRows(routes);
  await downloadBrandedWorkbook(
    rows,
    routes.length,
    routes.filter((route) => route.on_duty !== false).length,
    routes.filter((route) => route.on_duty === false).length,
    'Fleet Routes',
    filename || `sagartracker-routes-${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

export async function downloadSampleRoutesExcel(): Promise<void> {
  const sampleRoutes: BusRoute[] = [
    {
      id: 'route_52',
      route_no: 'ROUTE NO 52',
      area: 'KOLAR ROAD',
      display_name: 'Route 52 - Kolar Road',
      vehicle_no: 'MP04 PA 4401',
      has_live_gps: true,
      on_duty: true,
      driver: { name: 'Ramesh Verma', phone: '9893837101' },
      stops: [
        { s_no: 1, name: 'KOLAR TIRAHA', time: '8:10', lat: 23.212, lng: 77.4135 },
        { s_no: 2, name: 'NEW MARKET', time: '8:30', lat: 23.2355, lng: 77.4012 },
        { s_no: 3, name: 'SISTec GN', time: '9:15', lat: CAMPUS.lat, lng: CAMPUS.lng },
      ],
    },
    {
      id: 'route_53',
      route_no: 'ROUTE NO 53',
      area: 'BHANPUR',
      display_name: 'Route 53 - Bhanpur',
      vehicle_no: 'MP04 PA 4402',
      has_live_gps: true,
      on_duty: false,
      driver: { name: 'Imran Khan', phone: '9893837102' },
      stops: [
        { s_no: 1, name: 'BHANPUR CHOURAHA', time: '8:25', lat: 23.291, lng: 77.4105 },
        { s_no: 2, name: 'SISTec GN', time: '9:15', lat: CAMPUS.lat, lng: CAMPUS.lng },
      ],
    },
  ];
  await downloadBrandedWorkbook(
    routeRows(sampleRoutes),
    sampleRoutes.length,
    sampleRoutes.filter((route) => route.on_duty !== false).length,
    sampleRoutes.filter((route) => route.on_duty === false).length,
    'Routes Template',
    'sagartracker-routes-template.xlsx'
  );
}
