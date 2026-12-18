import React, { useMemo, useState } from 'react';
import { AlertOctagon, CloudLightning, Cpu, ShieldCheck } from 'lucide-react';
import { AbnormalityItem, WeatherObservationRecord } from '../core/types';

interface AbnormalityMatrixProps {
  abnormalities?: AbnormalityItem[];
  weather?: WeatherObservationRecord | null;
  cropName?: string;
  analysisTimestamp?: string | null;
  onRunAnalysis?: () => void;
}

function buildLiveWeatherAbnormalities(
  weather: WeatherObservationRecord | null | undefined,
  cropName: string
): AbnormalityItem[] {
  if (!weather || weather.source === 'OFFLINE_UNAVAILABLE') return [];
  const items: AbnormalityItem[] = [];
  const mc = weather.matchComparison;

  if (mc.matchStatus === 'MICROCLIMATE_DIVERGENCE' || mc.matchStatus === 'POSSIBLE_SENSOR_BIAS') {
    items.push({
      id: 'ABN-WX-MATCH-LIVE',
      source: 'WEATHER_STATION',
      sourceLabel: `BMD Station ${weather.stationId}`,
      title:
        mc.matchStatus === 'POSSIBLE_SENSOR_BIAS'
          ? 'Field vs Weather Station Sensor Discrepancy'
          : 'Field Microclimate Divergence vs Nearest Weather Station',
      severity: mc.matchStatus === 'POSSIBLE_SENSOR_BIAS' ? 'High' : 'Moderate',
      measuredValue: `ΔT ${mc.airTempDeltaC ?? 'N/A'}°C · ΔRH ${mc.humidityDeltaPct ?? 'N/A'}%`,
      expectedThreshold: '|ΔT| < 2.0°C · |ΔRH| < 8.0%',
      detail: mc.summary,
    });
  }

  if (mc.flags.includes('ACTIVE_DEW_CONDENSATION_RISK')) {
    items.push({
      id: 'ABN-WX-DEW-LIVE',
      source: 'WEATHER_STATION',
      sourceLabel: `BMD Station ${weather.stationId}`,
      title: 'Active Dew Condensation / Leaf-Wetness Risk',
      severity: 'High',
      measuredValue: `Dew margin ${mc.dewPointMarginC}°C (Dew Pt ${weather.dewPointC}°C)`,
      expectedThreshold: '> 2.0°C above dew point',
      detail:
        'Air temperature is within 2°C of weather-station dew point, sustaining surface moisture for fungal germination.',
    });
  }

  if (mc.flags.includes('HIGH_SPORE_DISPERSAL_WIND')) {
    items.push({
      id: 'ABN-WX-WIND-LIVE',
      source: 'WEATHER_STATION',
      sourceLabel: `BMD Station ${weather.stationId}`,
      title: 'Elevated Wind Speed Favoring Spore / Bacterial Dispersal',
      severity: 'Moderate',
      measuredValue: `${weather.windSpeedKmh} km/h`,
      expectedThreshold: '< 15 km/h',
      detail: 'Sustained station winds accelerate airborne conidial drift and rain-splash leaf abrasion.',
    });
  }

  const fs = weather.forecastSummary;
  if (fs && fs.upcomingThreats.length > 0) {
    for (const threat of fs.upcomingThreats) {
      items.push({
        id: `ABN-FORECAST-LIVE-${threat.id}`,
        source: 'UPCOMING_FORECAST',
        sourceLabel: `72h Forecast (${weather.stationName})`,
        title: `${threat.title} [${threat.onsetWindow}]`,
        severity:
          threat.severity === 'Very High'
            ? 'Critical'
            : threat.severity === 'High'
            ? 'High'
            : threat.severity === 'Moderate'
            ? 'Moderate'
            : 'Info',
        measuredValue: `${threat.conduciveHours}h conducive window`,
        expectedThreshold: `Crop: ${cropName}`,
        detail: `${threat.triggerSummary} Pathogens/stressors at risk: ${threat.candidatePathogens.join(', ')}. ${threat.recommendedAction}`,
      });
    }
  }

  return items;
}

const SEVERITY_STYLES: Record<AbnormalityItem['severity'], { badge: string; border: string; dot: string }> = {
  Critical: {
    badge: 'border-[#FF3B5C]/50 bg-[#FF3B5C]/15 text-[#FF3B5C]',
    border: 'border-[#FF3B5C]/40',
    dot: 'bg-[#FF3B5C]',
  },
  High: {
    badge: 'border-orange-500/50 bg-orange-500/15 text-orange-300',
    border: 'border-orange-500/35',
    dot: 'bg-orange-400',
  },
  Moderate: {
    badge: 'border-amber-400/50 bg-amber-400/15 text-amber-300',
    border: 'border-amber-500/30',
    dot: 'bg-amber-400',
  },
  Info: {
    badge: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300',
    border: 'border-slate-700',
    dot: 'bg-cyan-400',
  },
};

const AbnormalityRow: React.FC<{ item: AbnormalityItem }> = ({ item }) => {
  const st = SEVERITY_STYLES[item.severity];
  return (
    <div className={`bg-[#070B14] border ${st.border} rounded p-3.5 space-y-2`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${st.dot}`} />
          <div>
            <div className="text-[11px] font-mono text-cyan-300">{item.sourceLabel}</div>
            <div className="text-xs sm:text-sm font-semibold text-slate-100">{item.title}</div>
          </div>
        </div>
        <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-semibold uppercase ${st.badge}`}>
          {item.severity}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-[#050810] border border-slate-800/80 rounded px-2.5 py-2 text-[11px] font-mono">
        <div>
          <span className="text-slate-500 block text-[10px] uppercase">Measured / Signal</span>
          <span className="text-slate-100 font-semibold tabular-nums">{item.measuredValue}</span>
        </div>
        <div>
          <span className="text-slate-500 block text-[10px] uppercase">Normal Baseline</span>
          <span className="text-slate-300 tabular-nums">{item.expectedThreshold}</span>
        </div>
      </div>

      <p className="text-xs text-slate-300 leading-relaxed">{item.detail}</p>
    </div>
  );
};

export const AbnormalityMatrix: React.FC<AbnormalityMatrixProps> = ({
  abnormalities,
  weather,
  cropName = 'Selected Crop',
  analysisTimestamp,
  onRunAnalysis,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'DEVICE' | 'WEATHER'>('ALL');

  const merged = useMemo(() => {
    const baseDevice = (abnormalities ?? []).filter(
      (a) => a.source === 'DEVICE_MODEL' || a.source === 'OPTICAL_THERMAL' || a.source === 'DEVICE_SENSOR'
    );
    const liveWx = buildLiveWeatherAbnormalities(weather, cropName);
    const savedWx = (abnormalities ?? []).filter(
      (a) => a.source === 'WEATHER_STATION' || a.source === 'UPCOMING_FORECAST'
    );
    const weatherItems = weather ? liveWx : savedWx;
    return {
      deviceItems: baseDevice,
      weatherItems,
      all: [...baseDevice, ...weatherItems],
    };
  }, [abnormalities, weather, cropName]);

  const criticalOrHighCount = merged.all.filter(
    (x) => x.severity === 'Critical' || x.severity === 'High'
  ).length;

  return (
    <div className="ppsx-panel-glow rounded-lg p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-100 flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-[#FF3B5C]" />
            Unified Plant &amp; Environment Abnormalities (Device Model + Weather Station)
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Consolidates all abnormal signatures from the laptop AI/sensor suite alongside meteorological station divergence and upcoming 72h threats.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded border border-slate-800 bg-[#070B14] p-0.5 text-[11px] font-mono">
            <button
              type="button"
              onClick={() => setFilter('ALL')}
              className={`px-2.5 py-1 rounded ${
                filter === 'ALL' ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All ({merged.all.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('DEVICE')}
              className={`px-2.5 py-1 rounded ${
                filter === 'DEVICE' ? 'bg-[#00FF88]/20 text-[#00FF88] border border-[#00FF88]/40' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Device Model &amp; Sensors ({merged.deviceItems.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('WEATHER')}
              className={`px-2.5 py-1 rounded ${
                filter === 'WEATHER' ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Weather &amp; 72h Threats ({merged.weatherItems.length})
            </button>
          </div>
        </div>
      </div>

      {/* Summary Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
        <div className="bg-[#070B14] border border-slate-800 rounded p-2.5">
          <span className="text-[11px] text-slate-400 block">Total Logged Signals</span>
          <span className="text-base font-bold tabular-nums text-slate-100">{merged.all.length}</span>
        </div>
        <div className="bg-[#070B14] border border-slate-800 rounded p-2.5">
          <span className="text-[11px] text-slate-400 block">Critical / High Alerts</span>
          <span
            className={`text-base font-bold tabular-nums ${
              criticalOrHighCount > 0 ? 'text-[#FF3B5C]' : 'text-[#00FF88]'
            }`}
          >
            {criticalOrHighCount}
          </span>
        </div>
        <div className="bg-[#070B14] border border-slate-800 rounded p-2.5">
          <span className="text-[11px] text-slate-400 block">Device Model &amp; Sensors</span>
          <span className="text-base font-bold tabular-nums text-cyan-300">{merged.deviceItems.length}</span>
        </div>
        <div className="bg-[#070B14] border border-slate-800 rounded p-2.5">
          <span className="text-[11px] text-slate-400 block">Weather Station &amp; Forecast</span>
          <span className="text-base font-bold tabular-nums text-amber-300">{merged.weatherItems.length}</span>
        </div>
      </div>

      <div className={`grid grid-cols-1 ${filter === 'ALL' ? 'lg:grid-cols-2' : ''} gap-5`}>
        {(filter === 'ALL' || filter === 'DEVICE') && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-[#00FF88]">
              <span className="flex items-center gap-1.5">
                <Cpu className="w-4 h-4" />
                From Device AI Model, Optics &amp; Hardware Sensors
              </span>
              {analysisTimestamp && (
                <span className="font-mono text-[10px] text-slate-400">
                  Evaluated {analysisTimestamp.slice(0, 16).replace('T', ' ')}
                </span>
              )}
            </div>

            {merged.deviceItems.length > 0 ? (
              <div className="space-y-2.5">
                {merged.deviceItems.map((item) => (
                  <AbnormalityRow key={item.id} item={item} />
                ))}
              </div>
            ) : (
              <div className="bg-[#070B14] border border-slate-800 rounded p-4 text-xs text-slate-300 space-y-2">
                {abnormalities !== undefined ? (
                  <div className="flex items-center gap-2 text-[#00FF88]">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>No sensor, thermal, spectral, or tissue abnormalities flagged by device telemetry.</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-400">
                      Click RUN AI ANALYSIS to evaluate device model, HSV segmentation, thermal, spectral, and soil sensor abnormalities.
                    </span>
                    {onRunAnalysis && (
                      <button
                        type="button"
                        onClick={onRunAnalysis}
                        className="px-3 py-1.5 rounded bg-[#00FF88] text-[#060911] font-semibold text-[11px]"
                      >
                        Run Device Analysis
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {(filter === 'ALL' || filter === 'WEATHER') && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
              <span className="flex items-center gap-1.5">
                <CloudLightning className="w-4 h-4" />
                From Nearest Weather Station &amp; 72h Threat Trace
              </span>
              {weather && (
                <span className="font-mono text-[10px] text-cyan-300">
                  WMO {weather.stationId} ({weather.distanceKm} km)
                </span>
              )}
            </div>

            {merged.weatherItems.length > 0 ? (
              <div className="space-y-2.5">
                {merged.weatherItems.map((item) => (
                  <AbnormalityRow key={item.id} item={item} />
                ))}
              </div>
            ) : (
              <div className="bg-[#070B14] border border-slate-800 rounded p-4 text-xs text-slate-300">
                <div className="flex items-center gap-2 text-[#00FF88]">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    {weather
                      ? 'No meteorological divergence or upcoming 72h disease/stress threat detected by the nearest weather station.'
                      : 'Awaiting nearest weather station telemetry sync.'}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
