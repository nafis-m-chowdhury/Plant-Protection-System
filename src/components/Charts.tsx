import React, { useEffect, useRef } from 'react';
import { getRiskBand, getRiskBandColor } from '../core/riskEngine';
import { SpectralChannels, ThermalMatrixStats } from '../core/types';

export const CircularGauge: React.FC<{
  label: string;
  value: number | null;
  sublabel: string;
  color?: string;
  invertRiskColor?: boolean;
  size?: number;
}> = ({ label, value, sublabel, color, invertRiskColor = false, size = 112 }) => {
  const strokeWidth = 8;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = value !== null ? Math.max(0, Math.min(100, value)) : 0;
  const offset = circumference - (pct / 100) * circumference;

  let resolvedColor = color || '#06B6D4';
  if (!color && value !== null) {
    if (invertRiskColor) {
      // Higher is better (Plant Health, Soil Condition)
      resolvedColor = value >= 75 ? '#00FF88' : value >= 50 ? '#FACC15' : '#FF3B5C';
    } else {
      resolvedColor = getRiskBandColor(getRiskBand(value));
    }
  }

  return (
    <div className="ppsx-panel rounded-lg p-4 flex flex-col items-center text-center transition-colors hover:border-[#00FF88]/40">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(30, 48, 80, 0.8)"
            strokeWidth={strokeWidth}
          />
          {value !== null && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={resolvedColor}
              strokeWidth={strokeWidth}
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              strokeLinecap="round"
              style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-2xl font-bold tabular-nums text-slate-100">
            {value !== null ? `${value}%` : 'N/A'}
          </span>
        </div>
      </div>
      <div className="mt-2.5 text-sm font-semibold text-slate-100 leading-tight">{label}</div>
      <div className="mt-1 text-xs text-slate-400 leading-snug">{sublabel}</div>
    </div>
  );
};

export const RiskRadarChart: React.FC<{
  axes: Array<{ label: string; value: number }>;
}> = ({ axes }) => {
  const cx = 140;
  const cy = 125;
  const maxR = 86;
  const levels = [25, 50, 75, 100];

  const getPoint = (idx: number, val: number) => {
    const angle = (Math.PI * 2 * idx) / axes.length - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, val)) / 100) * maxR;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)] as const;
  };

  const dataPath = axes
    .map((a, i) => {
      const [x, y] = getPoint(i, a.value);
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ') + ' Z';

  return (
    <svg viewBox="0 0 280 250" className="w-full max-w-[290px] mx-auto" aria-label="Multi-index diagnostic radar">
      {levels.map((lvl) => {
        const pts = axes
          .map((_, i) => {
            const [x, y] = getPoint(i, lvl);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ');
        return (
          <polygon
            key={lvl}
            points={pts}
            fill="none"
            stroke="rgba(56, 189, 248, 0.16)"
            strokeWidth={1}
          />
        );
      })}
      {axes.map((a, i) => {
        const [x, y] = getPoint(i, 100);
        const [lx, ly] = getPoint(i, 120);
        return (
          <g key={a.label}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(56, 189, 248, 0.2)" strokeWidth={1} />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-slate-300 text-[9.5px] font-mono"
            >
              {a.label}
            </text>
          </g>
        );
      })}
      <path d={dataPath} fill="rgba(0, 255, 136, 0.16)" stroke="#00FF88" strokeWidth={2} />
      {axes.map((a, i) => {
        const [x, y] = getPoint(i, a.value);
        return <circle key={a.label} cx={x} cy={y} r={3.5} fill="#06B6D4" stroke="#060911" strokeWidth={1} />;
      })}
    </svg>
  );
};

export const SpectralBarChart: React.FC<{ channels: SpectralChannels | null }> = ({ channels }) => {
  if (!channels) {
    return (
      <div className="h-44 flex items-center justify-center border border-dashed border-slate-700 rounded-md text-xs text-slate-400 font-mono">
        AS7341 DISCONNECTED — NO SPECTRAL CHANNELS RECORDED
      </div>
    );
  }

  const bars: Array<{ key: string; label: string; nm: string; value: number; color: string }> = [
    { key: 'f1', label: 'F1', nm: '415nm', value: channels.f1_415nm, color: '#7C3AED' },
    { key: 'f2', label: 'F2', nm: '445nm', value: channels.f2_445nm, color: '#3B82F6' },
    { key: 'f3', label: 'F3', nm: '480nm', value: channels.f3_480nm, color: '#06B6D4' },
    { key: 'f4', label: 'F4', nm: '515nm', value: channels.f4_515nm, color: '#10B981' },
    { key: 'f5', label: 'F5', nm: '555nm', value: channels.f5_555nm, color: '#00FF88' },
    { key: 'f6', label: 'F6', nm: '590nm', value: channels.f6_590nm, color: '#FACC15' },
    { key: 'f7', label: 'F7', nm: '630nm', value: channels.f7_630nm, color: '#FB923C' },
    { key: 'f8', label: 'F8', nm: '680nm', value: channels.f8_680nm, color: '#EF4444' },
    { key: 'nir', label: 'NIR', nm: '850nm', value: channels.nir, color: '#EC4899' },
  ];

  const maxVal = Math.max(100, ...bars.map((b) => b.value));

  return (
    <div className="space-y-2">
      <div className="flex items-end gap-2 h-40 pt-4 px-2 bg-[#070B14] border border-slate-800 rounded-md">
        {bars.map((b) => {
          const pct = Math.max(4, Math.round((b.value / maxVal) * 100));
          return (
            <div key={b.key} className="flex-1 flex flex-col items-center h-full justify-end group">
              <span className="text-[10px] font-mono tabular-nums text-slate-400 mb-1">{b.value}</span>
              <div
                className="w-full max-w-[28px] rounded-t transition-all"
                style={{ height: `${pct}%`, backgroundColor: b.color }}
                title={`${b.label} (${b.nm}): ${b.value} raw counts`}
              />
              <span className="text-[10px] font-mono text-slate-300 mt-1.5">{b.label}</span>
              <span className="text-[9px] font-mono text-slate-500">{b.nm}</span>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between text-xs font-mono text-slate-400">
        <span>Clear Channel: {channels.clear} counts</span>
        <span>Optical raw sensor counts (not chlorophyll concentration)</span>
      </div>
    </div>
  );
};

function ironbowColor(norm: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, norm));
  if (t < 0.25) {
    const k = t / 0.25;
    return [Math.round(15 + k * 75), Math.round(12 + k * 15), Math.round(60 + k * 120)];
  }
  if (t < 0.55) {
    const k = (t - 0.25) / 0.3;
    return [Math.round(90 + k * 140), Math.round(27 + k * 45), Math.round(180 - k * 100)];
  }
  if (t < 0.8) {
    const k = (t - 0.55) / 0.25;
    return [Math.round(230 + k * 25), Math.round(72 + k * 140), Math.round(80 - k * 60)];
  }
  const k = (t - 0.8) / 0.2;
  return [255, Math.round(212 + k * 43), Math.round(20 + k * 210)];
}

export const ThermalHeatmapCanvas: React.FC<{ stats: ThermalMatrixStats | null }> = ({ stats }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !stats || stats.matrix.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { rows, cols, matrix, minTempC, maxTempC } = stats;
    const span = Math.max(0.5, maxTempC - minTempC);
    const cellW = canvas.width / cols;
    const cellH = canvas.height / rows;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const val = matrix[r * cols + c] ?? minTempC;
        const [R, G, B] = ironbowColor((val - minTempC) / span);
        ctx.fillStyle = `rgb(${R},${G},${B})`;
        ctx.fillRect(c * cellW, r * cellH, Math.ceil(cellW), Math.ceil(cellH));

        if (val >= stats.anomalyThresholdC) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
          ctx.lineWidth = 1;
          ctx.strokeRect(c * cellW + 0.5, r * cellH + 0.5, cellW - 1, cellH - 1);
        }
      }
    }
  }, [stats]);

  if (!stats) {
    return (
      <div className="h-44 flex items-center justify-center border border-dashed border-slate-700 rounded-md text-xs text-slate-400 font-mono">
        MLX90640 DISCONNECTED — NO THERMAL MATRIX
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative rounded-md overflow-hidden border border-slate-700 bg-[#070B14]">
        <canvas
          ref={canvasRef}
          width={384}
          height={288}
          data-testid="thermal-heatmap-canvas"
          className="w-full h-44 object-fill block"
        />
      </div>
      <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-300">
        <span>Min: {stats.minTempC.toFixed(1)}°C</span>
        <span>Mean: {stats.meanTempC.toFixed(1)}°C</span>
        <span className="text-amber-400">Max: {stats.maxTempC.toFixed(1)}°C</span>
        <span className="text-rose-400">Anomalies: {stats.anomalyPixelCount} px</span>
      </div>
    </div>
  );
};
