import React, { useEffect, useState } from 'react';
import { Mic, X } from 'lucide-react';
import { EarthquakeEvent, RainfallStation, RiverStation } from '../types';
import { KaveriAssistant } from './KaveriAssistant';

interface FloatingKaveriWidgetProps {
  rainfallStations: RainfallStation[];
  riverStations: RiverStation[];
  earthquakes: EarthquakeEvent[];
}

export const FloatingKaveriWidget: React.FC<FloatingKaveriWidgetProps> = ({
  rainfallStations,
  riverStations,
  earthquakes,
}) => {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  return (
    <>
      {/* Small Floating KAVERI AI Assistant Button */}
      <button
        onClick={() => setIsOpen((prev) => !prev)}
        className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#071520]/95 hover:bg-[#0c2334] border border-[#5eead4]/45 text-white shadow-[0_10px_30px_-8px_rgba(34,211,238,0.45)] transition-all duration-200 cursor-pointer"
        aria-label="Open KAVERI AI Assistant"
        aria-expanded={isOpen}
      >
        <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#6ee7b7] to-[#22d3ee] text-[#031214] flex items-center justify-center shrink-0">
          {isOpen ? <X className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
        </span>
        <span className="text-xs font-semibold tracking-wide text-[#a7f3d0]">
          KAVERI AI
        </span>
      </button>

      {/* Floating Modal Panel */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-6"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[88vh] overflow-y-auto bg-[#04090c] border border-cyan-500/30 rounded-t-2xl sm:rounded-2xl shadow-2xl p-4 sm:p-5 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-white/10">
              <div>
                <h2 className="text-sm font-bold text-white">
                  KAVERI AI — Voice &amp; Question Assistant (English / Kannada)
                </h2>
                <p className="text-[11px] text-slate-400">
                  Ask in plain language about weather, rainfall, rivers, earthquakes, or safety steps.
                </p>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 hover:text-white transition-colors cursor-pointer"
                aria-label="Close KAVERI AI"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <KaveriAssistant
              rainfallStations={rainfallStations}
              riverStations={riverStations}
              earthquakes={earthquakes}
            />
          </div>
        </div>
      )}
    </>
  );
};
