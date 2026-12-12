import React, { useEffect, useRef } from 'react';

export type DisasterType = 'flood' | 'landslide' | 'earthquake' | 'combined';
export type SeverityLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'SEVERE';
export type PlaybackStatus = 'IDLE' | 'RUNNING' | 'PAUSED' | 'FINISHED';

export interface SimMetricsSnapshot {
  progressPct: number;
  timeLabel: string;
  rain1hMm: number;
  rain24hMm: number;
  dischargeM3s: number;
  waterLevelM: number;
  antecedentRainMm: number;
  soilSaturationPct: number;
  slopeStabilityIndex: number;
  slopeSlipMm: number;
  eqOccurred: boolean;
  peakPgaG: number;
  feltRadiusKm: number;
}

export interface SimulationStageCanvasProps {
  disaster: DisasterType;
  playback: PlaybackStatus;
  metrics: SimMetricsSnapshot;
  severity: SeverityLevel;
  eqTargetMag: number;
  eqDepthKm: number;
  zoneLabel: string;
  zoneDistrict: string;
}

const SEV_COLOR: Record<SeverityLevel, string> = {
  LOW: '#5eead4',
  MODERATE: '#e5c468',
  HIGH: '#f59e0b',
  SEVERE: '#ef4444',
};

export const SimulationStageCanvas: React.FC<SimulationStageCanvasProps> = ({
  disaster,
  playback,
  metrics,
  severity,
  eqTargetMag,
  eqDepthKm,
  zoneLabel,
  zoneDistrict,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    disaster,
    playback,
    metrics,
    severity,
    eqTargetMag,
    eqDepthKm,
  });

  stateRef.current = {
    disaster,
    playback,
    metrics,
    severity,
    eqTargetMag,
    eqDepthKm,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let phase = 0;

    // Pre-seed deterministic rain droplets & particles
    const droplets = Array.from({ length: 90 }, (_, idx) => ({
      x: ((idx * 97) % 1000) / 1000,
      y: ((idx * 53) % 1000) / 1000,
      speed: 0.75 + (idx % 5) * 0.18,
      len: 10 + (idx % 4) * 5,
    }));

    const renderFrame = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(320, Math.round(rect.width));
      const height = Math.max(240, Math.round(rect.height));

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const {
        disaster: dType,
        playback: pStatus,
        metrics: m,
        severity: sev,
        eqTargetMag: mag,
      } = stateRef.current;

      const animSpeed = pStatus === 'RUNNING' ? 0.045 : pStatus === 'PAUSED' ? 0 : 0.015;
      phase += animSpeed;

      // Background dark forest canvas gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, '#04110b');
      bgGrad.addColorStop(1, '#071b13');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle tactical grid
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.07)';
      ctx.lineWidth = 1;
      const gridStep = 40;
      for (let gx = gridStep; gx < width; gx += gridStep) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = gridStep; gy < height; gy += gridStep) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }

      const normProgress = Math.max(0, Math.min(1, m.progressPct / 100));

      if (dType === 'flood' || dType === 'combined') {
        const isCombined = dType === 'combined';
        const rainIntensity = Math.min(1, m.rain1hMm / 70);

        // Sky & rain band
        const dropletCount = Math.round(18 + rainIntensity * 72);
        ctx.strokeStyle =
          rainIntensity > 0.55 ? 'rgba(94, 234, 212, 0.45)' : 'rgba(94, 234, 212, 0.25)';
        ctx.lineWidth = rainIntensity > 0.65 ? 1.6 : 1.1;

        for (let i = 0; i < dropletCount; i++) {
          const drop = droplets[i % droplets.length];
          const dx = ((drop.x * width + phase * 22 * drop.speed) % (width + 40)) - 20;
          const dy = ((drop.y * height + phase * 190 * drop.speed * (0.6 + rainIntensity)) % height);
          ctx.beginPath();
          ctx.moveTo(dx, dy);
          ctx.lineTo(dx - 5, dy + drop.len * (0.7 + rainIntensity * 0.7));
          ctx.stroke();
        }

        // Cross-section river banks (left higher ghats bank + right floodplain terrace)
        const waterRatio = Math.min(0.82, Math.max(0.18, (m.waterLevelM - 3.5) / 8.5));
        const waterY = height - height * (0.16 + waterRatio * 0.46);

        // Left upstream dam / ghat slope & right terraced floodplain
        ctx.fillStyle = '#0c271c';
        ctx.beginPath();
        ctx.moveTo(0, height);
        ctx.lineTo(0, height * 0.36);
        ctx.lineTo(width * 0.22, height * 0.42);
        ctx.lineTo(width * 0.34, height * 0.86);
        ctx.lineTo(width * 0.66, height * 0.86);
        ctx.lineTo(width * 0.77, height * 0.62);
        ctx.lineTo(width, height * 0.58);
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(201, 166, 75, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Settlement markers on floodplain terrace
        const bankHouses = [width * 0.79, width * 0.86, width * 0.92];
        const terraceY = height * 0.6;
        bankHouses.forEach((hx, idx) => {
          const submerged = waterY < terraceY - 4;
          ctx.fillStyle = submerged ? '#f59e0b' : '#5eead4';
          ctx.fillRect(hx - 8, terraceY - 14 - idx * 2, 16, 12);
          ctx.beginPath();
          ctx.moveTo(hx - 11, terraceY - 14 - idx * 2);
          ctx.lineTo(hx, terraceY - 23 - idx * 2);
          ctx.lineTo(hx + 11, terraceY - 14 - idx * 2);
          ctx.closePath();
          ctx.fill();
        });

        // Rising animated floodwater polygon
        const waterGrad = ctx.createLinearGradient(0, waterY, 0, height);
        waterGrad.addColorStop(0, 'rgba(45, 212, 191, 0.52)');
        waterGrad.addColorStop(1, 'rgba(13, 62, 50, 0.88)');
        ctx.fillStyle = waterGrad;
        ctx.beginPath();
        ctx.moveTo(0, height);
        ctx.lineTo(0, waterY);
        for (let wx = 0; wx <= width; wx += 14) {
          const wave =
            Math.sin(wx * 0.025 + phase * 3.2) * (3 + rainIntensity * 4) +
            Math.cos(wx * 0.06 - phase * 2.1) * 2;
          ctx.lineTo(wx, waterY + wave);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fill();

        // Floodwater surface crest line
        ctx.strokeStyle = '#5eead4';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let wx = 0; wx <= width; wx += 14) {
          const wave =
            Math.sin(wx * 0.025 + phase * 3.2) * (3 + rainIntensity * 4) +
            Math.cos(wx * 0.06 - phase * 2.1) * 2;
          if (wx === 0) ctx.moveTo(wx, waterY + wave);
          else ctx.lineTo(wx, waterY + wave);
        }
        ctx.stroke();

        // Warning & Danger Stage Reference Lines
        const warnY = height * 0.63;
        const dangerY = height * 0.52;
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = 'rgba(201, 166, 75, 0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(width * 0.25, warnY);
        ctx.lineTo(width * 0.96, warnY);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.7)';
        ctx.beginPath();
        ctx.moveTo(width * 0.25, dangerY);
        ctx.lineTo(width * 0.96, dangerY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.font = '600 10px monospace';
        ctx.fillStyle = '#e5c468';
        ctx.fillText('WARNING STAGE', width * 0.26, warnY - 5);
        ctx.fillStyle = '#fca5a5';
        ctx.fillText('DANGER STAGE', width * 0.26, dangerY - 5);

        // If Combined Disaster: also overlay subtle seismic wave rings on left slope
        if (isCombined && m.eqOccurred) {
          const epiX = width * 0.22;
          const epiY = height * 0.44;
          for (let rIdx = 0; rIdx < 3; rIdx++) {
            const radius = ((phase * 38 + rIdx * 32) % 100) + 12;
            const alpha = Math.max(0, 1 - radius / 115);
            ctx.strokeStyle = `rgba(245, 158, 11, ${alpha * 0.8})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(epiX, epiY, radius, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.arc(epiX, epiY, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (dType === 'landslide') {
        // Steep Western Ghats terrain slope & pore-water saturation visualization
        const satFactor = Math.max(0, Math.min(1, (m.soilSaturationPct - 50) / 50));
        const slipOffset = Math.min(44, m.slopeSlipMm * 0.65);

        // Gentle rainfall droplets proportional to antecedent rain
        const rainDrops = Math.round(14 + satFactor * 55);
        ctx.strokeStyle = 'rgba(94, 234, 212, 0.32)';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < rainDrops; i++) {
          const drop = droplets[i % droplets.length];
          const dx = ((drop.x * width + phase * 18 * drop.speed) % (width + 20)) - 10;
          const dy = ((drop.y * height + phase * 165 * drop.speed) % height);
          ctx.beginPath();
          ctx.moveTo(dx, dy);
          ctx.lineTo(dx - 4, dy + 12);
          ctx.stroke();
        }

        // Bedrock base polygon
        ctx.fillStyle = '#091f16';
        ctx.beginPath();
        ctx.moveTo(0, height);
        ctx.lineTo(0, height * 0.22);
        ctx.lineTo(width * 0.28, height * 0.34);
        ctx.lineTo(width * 0.68, height * 0.78);
        ctx.lineTo(width, height * 0.82);
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fill();

        // Saturated unstable upper soil wedge (shifts downslope proportionally to slipOffset)
        const wedgeGrad = ctx.createLinearGradient(0, height * 0.2, width * 0.65, height * 0.8);
        wedgeGrad.addColorStop(0, satFactor > 0.65 ? 'rgba(245, 158, 11, 0.55)' : 'rgba(201, 166, 75, 0.4)');
        wedgeGrad.addColorStop(1, satFactor > 0.65 ? 'rgba(180, 83, 9, 0.75)' : 'rgba(18, 70, 50, 0.7)');

        ctx.save();
        ctx.translate(slipOffset * 1.15, slipOffset * 0.88);
        ctx.fillStyle = wedgeGrad;
        ctx.beginPath();
        ctx.moveTo(width * 0.08, height * 0.26);
        ctx.lineTo(width * 0.32, height * 0.34);
        ctx.lineTo(width * 0.58, height * 0.63);
        ctx.lineTo(width * 0.5, height * 0.66);
        ctx.quadraticCurveTo(width * 0.28, height * 0.45, width * 0.08, height * 0.26);
        ctx.fill();

        // Surface pine/forest silhouettes riding the slope wedge
        [0.18, 0.3, 0.42].forEach((tx, idx) => {
          const sx = width * tx;
          const sy = height * (0.29 + idx * 0.1);
          ctx.fillStyle = satFactor > 0.72 ? '#e5c468' : '#2dd4bf';
          ctx.beginPath();
          ctx.moveTo(sx, sy - 20);
          ctx.lineTo(sx - 8, sy);
          ctx.lineTo(sx + 8, sy);
          ctx.closePath();
          ctx.fill();
        });
        ctx.restore();

        // Ghat Highway cut at toe of slope
        const roadX = width * 0.68;
        const roadY = height * 0.78;
        ctx.fillStyle = '#1e2924';
        ctx.fillRect(roadX, roadY - 6, width * 0.24, 12);
        ctx.strokeStyle = '#c9a64b';
        ctx.lineWidth = 1;
        ctx.strokeRect(roadX, roadY - 6, width * 0.24, 12);
        ctx.fillStyle = '#d1d9d4';
        ctx.font = '600 10px monospace';
        ctx.fillText('GHAT HIGHWAY CORRIDOR', roadX + 8, roadY - 12);

        // Shear slip-plane dashed arc
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = SEV_COLOR[sev];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(width * 0.08, height * 0.26);
        ctx.quadraticCurveTo(width * 0.3, height * 0.52, width * 0.58, height * 0.68);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // EARTHQUAKE: Epicentre concentric P-wave & S-wave propagation + scrolling seismogram bar
        const cx = width * 0.48;
        const cy = height * 0.46;
        const maxR = Math.min(width, height) * 0.42;

        // Distance reference circles
        [0.33, 0.66, 1.0].forEach((ratio, idx) => {
          ctx.strokeStyle = 'rgba(94, 234, 212, 0.16)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(cx, cy, maxR * ratio, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(158, 176, 167, 0.75)';
          ctx.font = '500 10px monospace';
          ctx.fillText(`${(idx + 1) * 25} km`, cx + maxR * ratio + 4, cy + 3);
        });

        // Animated seismic waves when earthquake occurred
        if (m.eqOccurred) {
          const waveCount = 5;
          for (let w = 0; w < waveCount; w++) {
            const waveProg = ((phase * 0.42 + w / waveCount) % 1);
            const r = waveProg * maxR;
            const alpha = (1 - waveProg) * Math.min(1, 0.45 + (mag - 2.5) * 0.16);
            ctx.strokeStyle =
              w % 2 === 0
                ? `rgba(245, 158, 11, ${alpha})`
                : `rgba(94, 234, 212, ${alpha * 0.8})`;
            ctx.lineWidth = w % 2 === 0 ? 2.4 : 1.5;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        // Epicentre marker
        ctx.fillStyle = m.eqOccurred ? '#f59e0b' : '#5eead4';
        ctx.beginPath();
        ctx.arc(cx, cy, m.eqOccurred ? 7 : 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '700 11px monospace';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(
          m.eqOccurred ? `SIMULATED EPICENTRE · M ${mag.toFixed(1)}` : 'SIMULATED BASELINE QUIET',
          cx - 105,
          cy - 14
        );

        // Live bottom seismogram waveform trace
        const waveY = height - 34;
        ctx.strokeStyle = m.eqOccurred ? '#f59e0b' : '#2dd4bf';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        const amp = m.eqOccurred ? Math.min(22, 4 + (mag - 2.5) * 5.2 * (0.4 + 0.6 * normProgress)) : 2;
        for (let sx = 16; sx < width - 16; sx += 3) {
          const envelope = Math.exp(-Math.pow((sx - width * 0.5) / (width * 0.34), 2));
          const val =
            Math.sin(sx * 0.19 - phase * 9) * amp * (0.35 + 0.65 * envelope) +
            Math.cos(sx * 0.41 + phase * 14) * (amp * 0.3);
          if (sx === 16) ctx.moveTo(sx, waveY + val);
          else ctx.lineTo(sx, waveY + val);
        }
        ctx.stroke();
      }

      // Top-left live HUD readout overlay (SIMULATED)
      ctx.fillStyle = 'rgba(4, 16, 11, 0.82)';
      ctx.fillRect(14, 14, Math.min(310, width - 28), 48);
      ctx.strokeStyle = 'rgba(201, 166, 75, 0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(14, 14, Math.min(310, width - 28), 48);

      ctx.fillStyle = '#e5c468';
      ctx.font = '700 10px monospace';
      ctx.fillText(`SIMULATED STAGE · ${m.timeLabel} (${Math.round(m.progressPct)}%)`, 24, 32);
      ctx.fillStyle = '#d1d9d4';
      ctx.font = '600 11px sans-serif';
      ctx.fillText(`${zoneLabel} (${zoneDistrict})`, 24, 50);

      // Top-right severity readout badge inside canvas
      const sevColor = SEV_COLOR[sev];
      ctx.fillStyle = 'rgba(4, 16, 11, 0.85)';
      ctx.fillRect(width - 146, 14, 132, 34);
      ctx.strokeStyle = sevColor;
      ctx.strokeRect(width - 146, 14, 132, 34);
      ctx.fillStyle = sevColor;
      ctx.font = '700 11px monospace';
      ctx.fillText(`SEVERITY: ${sev}`, width - 135, 35);

      ctx.restore();
      animId = window.requestAnimationFrame(renderFrame);
    };

    animId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(animId);
  }, []);

  return (
    <div className="relative w-full h-[300px] sm:h-[360px] rounded-xl overflow-hidden border border-emerald-900/70 bg-[#04100b]">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};

interface FocusedAffectedAreaMapProps {
  disaster: DisasterType;
  zoneLabel: string;
  district: string;
  corridor: string;
  coords: string;
  affectedRadiusKm: number;
  severity: SeverityLevel;
}

export const FocusedAffectedAreaMap: React.FC<FocusedAffectedAreaMapProps> = ({
  disaster,
  zoneLabel,
  district,
  corridor,
  coords,
  affectedRadiusKm,
  severity,
}) => {
  const color = SEV_COLOR[severity];
  const outerR = Math.min(92, Math.max(24, affectedRadiusKm * 2.2));
  const innerR = outerR * 0.55;

  return (
    <div className="relative w-full h-[270px] rounded-xl overflow-hidden border border-emerald-900/70 bg-[#04100b]">
      <svg viewBox="0 0 520 260" className="w-full h-full" role="img" aria-label={`Simulated impact zone for ${zoneLabel}`}>
        <defs>
          <radialGradient id="impactZoneGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={color} stopOpacity="0.42" />
            <stop offset="60%" stopColor={color} stopOpacity="0.16" />
            <stop offset="100%" stopColor={color} stopOpacity="0.02" />
          </radialGradient>
        </defs>

        {/* Coordinate grid lines */}
        {[65, 130, 195].map((y) => (
          <line key={y} x1="0" y1={y} x2="520" y2={y} stroke="rgba(45, 212, 191, 0.08)" strokeWidth="1" />
        ))}
        {[130, 260, 390].map((x) => (
          <line key={x} x1={x} y1="0" x2={x} y2="260" stroke="rgba(45, 212, 191, 0.08)" strokeWidth="1" />
        ))}

        {/* Focused geographic river / fault / ridge corridor path */}
        {disaster === 'flood' || disaster === 'combined' ? (
          <path
            d="M 45 215 Q 160 155, 260 130 T 475 52"
            fill="none"
            stroke="#2dd4bf"
            strokeWidth={severity === 'SEVERE' ? 8 : severity === 'HIGH' ? 6 : 4}
            strokeOpacity="0.5"
            strokeLinecap="round"
          />
        ) : null}
        {disaster === 'landslide' ? (
          <path
            d="M 90 48 L 235 122 L 420 212"
            fill="none"
            stroke="#c9a64b"
            strokeWidth="5"
            strokeDasharray="8 6"
            strokeOpacity="0.6"
          />
        ) : null}
        {disaster === 'earthquake' ? (
          <line
            x1="120"
            y1="200"
            x2="400"
            y2="60"
            stroke="#f59e0b"
            strokeWidth="2"
            strokeDasharray="6 6"
            strokeOpacity="0.5"
          />
        ) : null}

        {/* Outer Simulated Impact Radius */}
        <circle cx="260" cy="130" r={outerR} fill="url(#impactZoneGlow)" stroke={color} strokeWidth="1.75" strokeDasharray="6 4" />
        <circle cx="260" cy="130" r={innerR} fill="none" stroke={color} strokeWidth="1.2" strokeOpacity="0.65" />

        {/* Central Focused Target Pin */}
        <circle cx="260" cy="130" r="6" fill={color} />
        <circle cx="260" cy="130" r="11" fill="none" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1.2" />

        {/* Focused Labels */}
        <text x="260" y="130" dy="-16" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="700">
          {zoneLabel} (SIMULATED)
        </text>
        <text x="260" y="130" dy="26" textAnchor="middle" fill={color} fontSize="11" fontFamily="monospace" fontWeight="700">
          IMPACT RADIUS ~ {affectedRadiusKm} KM · {district.toUpperCase()}
        </text>
        <text x="20" y="24" fill="#9eb0a7" fontSize="10" fontFamily="monospace">
          CORRIDOR: {corridor.toUpperCase()}
        </text>
        <text x="500" y="24" textAnchor="end" fill="#e5c468" fontSize="10" fontFamily="monospace">
          {coords} · SIMULATED
        </text>
      </svg>
    </div>
  );
};
