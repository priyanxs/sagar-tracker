import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import {
  downloadSampleRoutesExcel,
  parseRoutesFromWorkbook,
  type ExcelParseResult,
} from '../utils/excelRoutes';
import type { BusRoute } from '../types/transit';

interface AdminExcelImportModalProps {
  existingRoutes: BusRoute[];
  onClose: () => void;
  onImport: (routes: BusRoute[], mode: 'MERGE' | 'REPLACE') => void;
}

export const AdminExcelImportModal: React.FC<AdminExcelImportModalProps> = ({
  existingRoutes,
  onClose,
  onImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [buffer, setBuffer] = useState<ArrayBuffer | null>(null);
  const [parsed, setParsed] = useState<ExcelParseResult | null>(null);
  const [mode, setMode] = useState<'MERGE' | 'REPLACE'>('MERGE');
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const loadFile = async (file: File) => {
    setError(null);
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      setError('Please select a valid Excel (.xlsx, .xls) or CSV (.csv) spreadsheet.');
      return;
    }

    try {
      const arrayBuf = await file.arrayBuffer();
      const result = parseRoutesFromWorkbook(arrayBuf, existingRoutes);
      setFileName(file.name);
      setBuffer(arrayBuf);
      setParsed(result);
      if (result.routes.length === 0) {
        setError(
          result.warnings[0] ||
            'No bus routes detected. Download the sample Excel sheet to check the expected columns.'
        );
      }
    } catch {
      setError('Could not read that spreadsheet. Verify the file is not corrupted or password-locked.');
    }
  };

  const handleSheetChange = (sheetName: string) => {
    if (!buffer) return;
    setError(null);
    const result = parseRoutesFromWorkbook(buffer, existingRoutes, sheetName);
    setParsed(result);
    if (result.routes.length === 0) {
      setError(result.warnings[0] || `No bus routes found in sheet "${sheetName}".`);
    }
  };

  const existingIds = useMemo(
    () => new Set(existingRoutes.map((r) => r.id.toLowerCase())),
    [existingRoutes]
  );

  const importStats = useMemo(() => {
    if (!parsed) return { updates: 0, creates: 0 };
    let updates = 0;
    let creates = 0;
    for (const r of parsed.routes) {
      if (existingIds.has(r.id.toLowerCase())) {
        updates += 1;
      } else {
        creates += 1;
      }
    }
    return { updates, creates };
  }, [parsed, existingIds]);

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
        aria-label="Import routes from Excel"
        className="liquid-glass liquid-glass-elevated st-pop-in flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[26px] sm:rounded-[28px]"
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-3 border-b px-5 py-4"
          style={{ borderColor: 'var(--hairline)' }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                background: 'var(--accent-live-soft)',
                color: 'var(--accent-live)',
                border: '1px solid var(--accent-live-border)',
              }}
            >
              <FileSpreadsheet size={18} />
            </span>
            <div className="min-w-0">
              <h2 className="font-display truncate text-base font-bold tracking-tight">
                Import Routes from Excel
              </h2>
              <p className="truncate text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                Upload .xlsx, .xls, or .csv with routes, drivers, vehicles &amp; stops
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Excel importer"
            className="st-press flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-[var(--glass-bg-hover)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="glass-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void loadFile(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className="glass-subcard flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-dashed p-4 text-center transition-all duration-200 sm:p-6"
            style={{
              borderStyle: 'dashed',
              borderWidth: '1.5px',
              borderColor: isDragging ? 'var(--accent-live)' : 'var(--glass-border-strong)',
              background: isDragging ? 'var(--accent-live-soft)' : undefined,
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void loadFile(file);
                e.target.value = '';
              }}
            />

            <div
              className="flex h-11 w-11 items-center justify-center rounded-2xl"
              style={{
                background: 'var(--accent-live-soft)',
                color: 'var(--accent-live)',
                border: '1px solid var(--accent-live-border)',
              }}
            >
              <Upload size={19} />
            </div>

            <div className="text-sm font-semibold">
              {fileName ? fileName : 'Drop your Excel sheet here, or click to browse'}
            </div>
            <div className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              Supports columns: Route No, Area, Vehicle No, Driver Name, Driver Phone, Stop Name, Stop Time, Lat, Lng
            </div>
          </div>

          {/* Sample Template Row */}
          <div className="glass-subcard flex flex-wrap items-center justify-between gap-2.5 rounded-2xl px-3.5 py-3 sm:px-4">
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Need the exact spreadsheet format? Download a pre-formatted template.
            </div>
            <button
              type="button"
              onClick={downloadSampleRoutesExcel}
              className="liquid-pill st-press flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold"
            >
              <Download size={13} style={{ color: 'var(--accent-live)' }} />
              <span>Download Sample .xlsx</span>
            </button>
          </div>

          {error && (
            <div
              className="flex items-start gap-2 rounded-2xl px-3.5 py-3 text-xs font-medium"
              style={{
                background: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: 'var(--accent-danger)',
              }}
            >
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {parsed && parsed.sheetNames.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                Worksheet:
              </span>
              {parsed.sheetNames.map((name) => {
                const active = parsed.activeSheet === name;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => handleSheetChange(name)}
                    className="st-press rounded-full px-3 py-1 text-[11px] font-semibold transition-colors"
                    style={{
                      background: active ? 'var(--cta-bg)' : 'var(--input-bg)',
                      color: active ? 'var(--cta-fg)' : 'var(--text-secondary)',
                      border: `1px solid ${active ? 'transparent' : 'var(--glass-border)'}`,
                    }}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          )}

          {/* Parsed Preview */}
          {parsed && parsed.routes.length > 0 && (
            <div className="space-y-3">
              {/* Summary Strip */}
              <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-3 sm:gap-2.5">
                <div className="glass-subcard rounded-2xl p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Routes Found
                  </div>
                  <div className="font-mono-num mt-1 text-lg font-bold">
                    {parsed.routes.length}
                  </div>
                </div>
                <div className="glass-subcard rounded-2xl p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Total Stops
                  </div>
                  <div className="font-mono-num mt-1 text-lg font-bold" style={{ color: 'var(--accent-live)' }}>
                    {parsed.totalStops}
                  </div>
                </div>
                <div className="glass-subcard rounded-2xl p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    New / Update
                  </div>
                  <div className="font-mono-num mt-1 text-lg font-bold" style={{ color: 'var(--accent-campus)' }}>
                    +{importStats.creates} / {importStats.updates}
                  </div>
                </div>
              </div>

              {/* Mode Selector */}
              <div className="glass-subcard flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
                <span className="text-xs font-semibold">Import Behavior</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMode('MERGE')}
                    className="st-press flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-all"
                    style={{
                      background: mode === 'MERGE' ? 'var(--cta-bg)' : 'var(--input-bg)',
                      color: mode === 'MERGE' ? 'var(--cta-fg)' : 'var(--text-secondary)',
                      border: `1px solid ${mode === 'MERGE' ? 'transparent' : 'var(--glass-border)'}`,
                    }}
                  >
                    {mode === 'MERGE' && <Check size={12} />}
                    <span>Merge &amp; Update</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('REPLACE')}
                    className="st-press flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-all"
                    style={{
                      background: mode === 'REPLACE' ? 'var(--accent-danger)' : 'var(--input-bg)',
                      color: mode === 'REPLACE' ? '#ffffff' : 'var(--text-secondary)',
                      border: `1px solid ${mode === 'REPLACE' ? 'transparent' : 'var(--glass-border)'}`,
                    }}
                  >
                    {mode === 'REPLACE' && <Check size={12} />}
                    <span>Replace All Routes</span>
                  </button>
                </div>
              </div>

              {/* Route Preview List */}
              <div className="glass-subcard divide-y overflow-hidden rounded-2xl" style={{ borderColor: 'var(--hairline)' }}>
                {parsed.routes.slice(0, 12).map((r) => {
                  const isUpdate = existingIds.has(r.id.toLowerCase());
                  return (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                      style={{ borderColor: 'var(--hairline)' }}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span
                            className="font-mono-num rounded-md px-1.5 py-0.5 text-[10.5px] font-bold"
                            style={{ background: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
                          >
                            {r.route_no}
                          </span>
                          <span className="truncate font-semibold">{r.area}</span>
                          <span
                            className="rounded-full px-2 py-0.5 text-[9.5px] font-semibold"
                            style={{
                              background: isUpdate
                                ? 'rgba(59, 130, 246, 0.16)'
                                : 'var(--accent-live-soft)',
                              color: isUpdate
                                ? 'var(--accent-campus)'
                                : 'var(--accent-live)',
                            }}
                          >
                            {isUpdate ? 'Update' : 'New'}
                          </span>
                        </div>
                        <div className="font-mono-num mt-0.5 truncate text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                          {r.vehicle_no} · {r.driver.name} ({r.driver.phone})
                        </div>
                      </div>
                      <span className="font-mono-num shrink-0 text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        {r.stops.length} stops
                      </span>
                    </div>
                  );
                })}
                {parsed.routes.length > 12 && (
                  <div className="px-3.5 py-2 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    + {parsed.routes.length - 12} more routes in spreadsheet
                  </div>
                )}
              </div>

              {parsed.warnings.length > 0 && (
                <div
                  className="rounded-2xl p-3 text-[11px] leading-relaxed"
                  style={{
                    background: 'rgba(245, 158, 11, 0.12)',
                    border: '1px solid rgba(245, 158, 11, 0.3)',
                    color: 'var(--accent-warn)',
                  }}
                >
                  {parsed.warnings.slice(0, 4).map((w, i) => (
                    <div key={i}>{w}</div>
                  ))}
                </div>
              )}
            </div>
          )}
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
            type="button"
            disabled={!parsed || parsed.routes.length === 0}
            onClick={() => {
              if (!parsed || parsed.routes.length === 0) return;
              onImport(parsed.routes, mode);
            }}
            className="uber-cta st-press flex items-center gap-1.5 rounded-full px-5 py-2 text-xs disabled:cursor-not-allowed"
          >
            <Upload size={13} />
            <span>
              {parsed && parsed.routes.length > 0
                ? `Import ${parsed.routes.length} Route${parsed.routes.length === 1 ? '' : 's'}`
                : 'Select Excel File'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
