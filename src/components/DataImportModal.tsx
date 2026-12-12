import React, { useState } from 'react';
import { Upload, X, FileSpreadsheet, CheckCircle2, AlertCircle, Download } from 'lucide-react';
import { RainfallStation, RiverStation } from '../types';

interface DataImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportRainfall: (stations: RainfallStation[]) => void;
  onImportRiver: (stations: RiverStation[]) => void;
}

export const DataImportModal: React.FC<DataImportModalProps> = ({
  isOpen,
  onClose,
  onImportRainfall,
  onImportRiver,
}) => {
  const [fileType, setFileType] = useState<'rainfall' | 'river'>('rainfall');
  const [importStatus, setImportStatus] = useState<{
    type: 'success' | 'error';
    message: string;
    details?: string[];
  } | null>(null);

  if (!isOpen) return null;

  // Header detection logic mirroring Python `find_column` and `identify_columns`
  const normalizeHeader = (header: string) => header.toLowerCase().replace(/[^a-z0-9]/g, '');

  const findColumn = (headers: string[], keywords: string[]) => {
    const normalized = headers.map(normalizeHeader);
    for (const kw of keywords) {
      const target = normalizeHeader(kw);
      const exactIdx = normalized.indexOf(target);
      if (exactIdx !== -1) return headers[exactIdx];
    }
    for (const kw of keywords) {
      const target = normalizeHeader(kw);
      const partialIdx = normalized.findIndex((h) => h.includes(target));
      if (partialIdx !== -1) return headers[partialIdx];
    }
    return null;
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length < 2) {
          setImportStatus({
            type: 'error',
            message: 'CSV file is empty or missing data rows.',
          });
          return;
        }

        const headers = lines[0].split(',').map((h) => h.trim());

        if (fileType === 'rainfall') {
          const rainCol = findColumn(headers, ['rainfall', 'precipitation', 'precip', 'rain', 'rainfallmm']);
          const distCol = findColumn(headers, ['district', 'location']);
          const stnCol = findColumn(headers, ['station', 'site', 'name']);
          const latCol = findColumn(headers, ['latitude', 'lat']);
          const lonCol = findColumn(headers, ['longitude', 'lon', 'lng', 'long']);
          const dtCol = findColumn(headers, ['datetime', 'timestamp', 'date', 'observationdatetime']);

          if (!stnCol || !distCol || !rainCol) {
            setImportStatus({
              type: 'error',
              message: `Could not identify required rainfall headers. Found: [${headers.join(', ')}]. Required: station, district, rainfall.`,
            });
            return;
          }

          const parsedStations: RainfallStation[] = [];
          for (let i = 1; i < lines.length; i++) {
            const values = lines[i].split(',').map((v) => v.trim());
            if (values.length < headers.length) continue;

            const stnVal = values[headers.indexOf(stnCol)];
            const distVal = values[headers.indexOf(distCol)];
            const rainVal = parseFloat(values[headers.indexOf(rainCol)]) || 0;
            const latVal = latCol ? parseFloat(values[headers.indexOf(latCol)]) || 15.0 : 15.0;
            const lonVal = lonCol ? parseFloat(values[headers.indexOf(lonCol)]) || 75.0 : 75.0;
            const dtVal = dtCol ? values[headers.indexOf(dtCol)] : new Date().toISOString().replace('T', ' ').slice(0, 19);

            if (stnVal && distVal) {
              parsedStations.push({
                station: stnVal,
                district: distVal,
                latitude: latVal,
                longitude: lonVal,
                rainfall_1h_mm: rainVal,
                rainfall_6h_mm: Math.round(rainVal * 2.2 * 10) / 10,
                rainfall_24h_mm: Math.round(rainVal * 4.5 * 10) / 10,
                datetime: dtVal,
                status: 'ACTIVE',
              });
            }
          }

          if (parsedStations.length === 0) {
            setImportStatus({
              type: 'error',
              message: 'No valid data rows found in the CSV file.',
            });
            return;
          }

          onImportRainfall(parsedStations);
          setImportStatus({
            type: 'success',
            message: `Successfully loaded ${parsedStations.length} rainfall telemetry stations!`,
            details: [
              `Detected Rainfall Column: "${rainCol}"`,
              `Detected Station Column: "${stnCol}"`,
              `Detected District Column: "${distCol}"`,
              `Timestamp Column: "${dtCol || 'Generated'}"`,
            ],
          });
        } else {
          // River Data Import
          const stnCol = findColumn(headers, ['station', 'site', 'gauge']);
          const distCol = findColumn(headers, ['district', 'location']);
          const rivCol = findColumn(headers, ['river', 'stream']);
          const disCol = findColumn(headers, ['discharge', 'flow', 'cusecs', 'cumecs', 'm3s']);
          const latCol = findColumn(headers, ['latitude', 'lat']);
          const lonCol = findColumn(headers, ['longitude', 'lon', 'lng', 'long']);
          const dtCol = findColumn(headers, ['datetime', 'timestamp', 'date']);

          if (!stnCol || !disCol) {
            setImportStatus({
              type: 'error',
              message: `Could not identify river discharge headers. Found: [${headers.join(', ')}]. Required: station, discharge.`,
            });
            return;
          }

          const parsedRivers: RiverStation[] = [];
          for (let i = 1; i < lines.length; i++) {
            const values = lines[i].split(',').map((v) => v.trim());
            if (values.length < headers.length) continue;

            const stnVal = values[headers.indexOf(stnCol)];
            const distVal = distCol ? values[headers.indexOf(distCol)] : 'Karnataka';
            const rivVal = rivCol ? values[headers.indexOf(rivCol)] : 'River Stream';
            const disVal = parseFloat(values[headers.indexOf(disCol)]) || 0;
            const latVal = latCol ? parseFloat(values[headers.indexOf(latCol)]) || 15.0 : 15.0;
            const lonVal = lonCol ? parseFloat(values[headers.indexOf(lonCol)]) || 75.0 : 75.0;
            const dtVal = dtCol ? values[headers.indexOf(dtCol)] : new Date().toISOString().replace('T', ' ').slice(0, 19);

            if (stnVal) {
              parsedRivers.push({
                station: stnVal,
                district: distVal,
                river: rivVal,
                basin: 'Karnataka Basin',
                latitude: latVal,
                longitude: lonVal,
                discharge_m3s: disVal,
                previous_discharge_m3s: Math.round(disVal * 0.9 * 10) / 10,
                warning_level_m3s: 800.0,
                danger_level_m3s: 1800.0,
                datetime: dtVal,
                trend: 'STEADY',
              });
            }
          }

          onImportRiver(parsedRivers);
          setImportStatus({
            type: 'success',
            message: `Successfully loaded ${parsedRivers.length} river gauging stations!`,
            details: [
              `Detected Discharge Column: "${disCol}"`,
              `Detected Station Column: "${stnCol}"`,
              `Detected River Column: "${rivCol || 'Default'}"`,
            ],
          });
        }
      } catch (err: any) {
        setImportStatus({
          type: 'error',
          message: `Failed to parse CSV file: ${err.message}`,
        });
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-[#09172a] border border-[#213958] w-full max-w-lg rounded-xl shadow-2xl p-6 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#182f4c]">
          <div className="flex items-center gap-2">
            <Upload className="w-5 h-5 text-blue-400" />
            <h3 className="text-base font-bold text-white">Upload Telemetry CSV Dataset</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Dataset Type Selector */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-300">Select Dataset Type:</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                setFileType('rainfall');
                setImportStatus(null);
              }}
              className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-all ${
                fileType === 'rainfall'
                  ? 'bg-blue-600/30 border-blue-500 text-blue-200'
                  : 'bg-[#06111f] border-[#182f4c] text-slate-400 hover:text-white'
              }`}
            >
              Rainfall Telemetry CSV
            </button>
            <button
              onClick={() => {
                setFileType('river');
                setImportStatus(null);
              }}
              className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-all ${
                fileType === 'river'
                  ? 'bg-sky-600/30 border-sky-500 text-sky-200'
                  : 'bg-[#06111f] border-[#182f4c] text-slate-400 hover:text-white'
              }`}
            >
              River Discharge CSV
            </button>
          </div>
        </div>

        {/* File Dropzone */}
        <div className="border-2 border-dashed border-[#203a5c] hover:border-blue-500 rounded-xl p-6 text-center bg-[#06111f] transition-colors relative">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileUpload}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
          <div className="flex flex-col items-center gap-2 pointer-events-none">
            <FileSpreadsheet className="w-8 h-8 text-blue-400" />
            <div className="text-sm font-semibold text-white">Click or drag a CSV file here</div>
            <div className="text-xs text-slate-400">
              Auto-detects columns: station, district, rainfall, discharge, lat, lon, datetime
            </div>
          </div>
        </div>

        {/* Status Feedback */}
        {importStatus && (
          <div className={`p-3 rounded-lg border text-xs ${
            importStatus.type === 'success'
              ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
              : 'bg-red-950/50 border-red-500/40 text-red-200'
          }`}>
            <div className="flex items-center gap-1.5 font-bold">
              {importStatus.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-400" />
              )}
              <span>{importStatus.message}</span>
            </div>
            {importStatus.details && (
              <ul className="mt-2 space-y-0.5 pl-5 list-disc text-[11px] opacity-90">
                {importStatus.details.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Modal Actions */}
        <div className="flex justify-end gap-2 pt-2 border-t border-[#182f4c]">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white bg-[#0e223b] hover:bg-[#142d4a] rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
