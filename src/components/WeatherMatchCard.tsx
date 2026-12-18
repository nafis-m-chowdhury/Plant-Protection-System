import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  Compass,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Thermometer,
  Wind,
} from 'lucide-react';
import { api, CustomUpazilaRecord } from '../api/client';
import {
  BANGLADESH_DIVISIONS,
  BangladeshDivision,
  findDistrictEntry,
  getDistrictsByDivision,
  getUpazilasByDistrict,
} from '../core/bangladeshLocations';
import { FavourableFieldAssessment, WeatherObservationRecord, WeatherStationRef } from '../core/types';
import { findNearestWeatherStation } from '../core/weatherStation';

interface WeatherMatchCardProps {
  sampleId: string | null;
  weather: WeatherObservationRecord | null;
  nearestStation: WeatherStationRef | null;
  farmLocation?: { division?: string; district: string; upazila: string } | null;
  isSyncing: boolean;
  autoCollectedOnOpen?: boolean;
  onSync: (locationOverride?: { division?: string; district?: string; upazila?: string; gpsCoordinates?: string }) => void;
  title?: string;
}

const FORECAST_STATUS_STYLE: Record<FavourableFieldAssessment['overallConditionStatus'], string> = {
  FAVOURABLE_LOW_THREAT: 'border-[#00FF88]/40 bg-[#00FF88]/10 text-[#00FF88]',
  CONDUCIVE_WATCH: 'border-amber-400/50 bg-amber-400/15 text-amber-300',
  HIGH_THREAT_IMMINENT: 'border-[#FF3B5C]/50 bg-[#FF3B5C]/15 text-[#FF3B5C]',
  STRESS_ALERT: 'border-orange-500/50 bg-orange-500/15 text-orange-300',
  STATION_OFFLINE: 'border-slate-600 bg-slate-800/60 text-slate-300',
};

const THREAT_SEVERITY_BADGE: Record<string, string> = {
  'Very High': 'border-[#FF3B5C]/50 bg-[#FF3B5C]/15 text-[#FF3B5C]',
  High: 'border-orange-500/50 bg-orange-500/15 text-orange-300',
  Moderate: 'border-amber-400/50 bg-amber-400/15 text-amber-300',
  Low: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300',
};

export const WeatherMatchCard: React.FC<WeatherMatchCardProps> = ({
  sampleId,
  weather,
  nearestStation,
  farmLocation,
  isSyncing,
  autoCollectedOnOpen = false,
  onSync,
  title = 'Nearest Meteorological Station & Laptop Telemetry Match',
}) => {
  const initialDist = farmLocation?.district || 'Bogura';
  const initialDiv = (farmLocation?.division || findDistrictEntry(initialDist)?.division || 'Rajshahi') as BangladeshDivision;
  const initialUpz = farmLocation?.upazila || 'Sherpur';

  const [selDivision, setSelDivision] = useState<BangladeshDivision>(initialDiv);
  const [selDistrict, setSelDistrict] = useState<string>(initialDist);
  const [selUpazila, setSelUpazila] = useState<string>(initialUpz);
  const [addingUpazila, setAddingUpazila] = useState(false);
  const [customUpazilaName, setCustomUpazilaName] = useState('');
  const [customUpazilaGps, setCustomUpazilaGps] = useState('');
  const [customUpazilas, setCustomUpazilas] = useState<CustomUpazilaRecord[]>([]);

  useEffect(() => {
    api
      .getBangladeshLocations()
      .then((res) => setCustomUpazilas(res.customUpazilas || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (farmLocation?.district) {
      const div = (farmLocation.division || findDistrictEntry(farmLocation.district)?.division || 'Dhaka') as BangladeshDivision;
      setSelDivision(div);
      setSelDistrict(farmLocation.district);
      setSelUpazila(farmLocation.upazila || getUpazilasByDistrict(farmLocation.district)[0]?.name || 'Sadar');
    }
  }, [farmLocation?.division, farmLocation?.district, farmLocation?.upazila]);

  const districtsInDiv = useMemo(() => getDistrictsByDivision(selDivision), [selDivision]);
  const upazilasInDist = useMemo(() => {
    const builtIn = getUpazilasByDistrict(selDistrict).map((u) => u.name);
    const saved = customUpazilas
      .filter((c) => c.district.toLowerCase() === selDistrict.toLowerCase())
      .map((c) => c.name);
    return Array.from(new Set([...builtIn, ...saved]));
  }, [selDistrict, customUpazilas]);

  const activeUpazila = addingUpazila ? customUpazilaName.trim() : selUpazila;
  const resolvedPreviewStation = useMemo(() => {
    if (addingUpazila && customUpazilaGps.trim()) {
      return findNearestWeatherStation(customUpazilaGps.trim(), selDistrict, activeUpazila, selDivision);
    }
    const saved = customUpazilas.find(
      (c) =>
        c.district.toLowerCase() === selDistrict.toLowerCase() &&
        c.name.toLowerCase() === activeUpazila.toLowerCase() &&
        c.lat !== null &&
        c.lon !== null
    );
    if (saved && saved.lat !== null && saved.lon !== null) {
      return findNearestWeatherStation(`${saved.lat}, ${saved.lon}`, selDistrict, activeUpazila, selDivision);
    }
    return findNearestWeatherStation(null, selDistrict, activeUpazila, selDivision);
  }, [selDivision, selDistrict, activeUpazila, addingUpazila, customUpazilaGps, customUpazilas]);

  const handleCollectForSelectedUpazila = async () => {
    const upzName = (addingUpazila ? customUpazilaName.trim() : selUpazila) || 'Sadar';
    let gpsOverride: string | undefined;
    if (addingUpazila && customUpazilaName.trim()) {
      const coordMatch = customUpazilaGps.match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/);
      const lat = coordMatch ? Number(coordMatch[1]) : null;
      const lon = coordMatch ? Number(coordMatch[2]) : null;
      if (lat !== null && lon !== null) {
        gpsOverride = `${lat}, ${lon}`;
      }
      try {
        const saved = await api.saveCustomUpazila({
          name: upzName,
          district: selDistrict,
          division: selDivision,
          lat,
          lon,
        });
        setCustomUpazilas((prev) => [
          ...prev.filter((x) => !(x.name === saved.upazila.name && x.district === saved.upazila.district)),
          saved.upazila,
        ]);
        setSelUpazila(saved.upazila.name);
        setAddingUpazila(false);
        setCustomUpazilaName('');
        setCustomUpazilaGps('');
      } catch {
        // Proceed with location override even if optional custom save fails
      }
    } else {
      const saved = customUpazilas.find(
        (c) =>
          c.district.toLowerCase() === selDistrict.toLowerCase() &&
          c.name.toLowerCase() === upzName.toLowerCase() &&
          c.lat !== null &&
          c.lon !== null
      );
      if (saved && saved.lat !== null && saved.lon !== null) {
        gpsOverride = `${saved.lat}, ${saved.lon}`;
      }
    }
    onSync({
      division: selDivision,
      district: selDistrict,
      upazila: upzName,
      gpsCoordinates: gpsOverride,
    });
  };

  const station = weather
    ? {
        stationId: weather.stationId,
        stationName: weather.stationName,
        district: weather.stationDistrict,
        distanceKm: weather.distanceKm,
        matchBasis: weather.matchBasis,
      }
    : nearestStation;

  const mc = weather?.matchComparison;
  const fs = weather?.forecastSummary ?? null;

  const statusBadgeColor =
    !mc || mc.matchStatus === 'STATION_OFFLINE'
      ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
      : mc.matchStatus === 'POSSIBLE_SENSOR_BIAS'
      ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
      : mc.matchStatus === 'MICROCLIMATE_DIVERGENCE'
      ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
      : mc.matchStatus === 'STATION_ONLY_NO_LOCAL_SHT41'
      ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
      : 'border-[#00FF88]/40 bg-[#00FF88]/10 text-[#00FF88]';

  // Sample 12 evenly spaced points every 6h across the 72h forecast window
  const traceBuckets = React.useMemo(() => {
    if (!fs?.forecast72hHours || fs.forecast72hHours.length === 0) return [];
    const buckets: Array<{ offsetLabel: string; hour: (typeof fs.forecast72hHours)[number] }> = [];
    for (let i = 0; i < fs.forecast72hHours.length && buckets.length < 12; i += 6) {
      buckets.push({
        offsetLabel: `+${i}h`,
        hour: fs.forecast72hHours[i],
      });
    }
    return buckets;
  }, [fs?.forecast72hHours]);

  return (
    <div className="ppsx-panel rounded-lg p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-semibold text-slate-100 flex items-center gap-2">
            <Compass className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>{title}</span>
          </h3>
          <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
            {station ? (
              <>
                <span className="font-mono text-cyan-300">
                  WMO {station.stationId} · {station.stationName}
                </span>
                <span>({station.distanceKm} km · {station.matchBasis})</span>
              </>
            ) : (
              <span>Select a sample or Bangladesh Upazila to resolve the nearest meteorological station.</span>
            )}
            {autoCollectedOnOpen && (
              <span className="font-mono text-[11px] text-[#00FF88]">
                · AUTO-COLLECTED ON AI OPEN
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSync()}
          disabled={!sampleId || isSyncing}
          className="px-3.5 py-2 text-xs font-semibold rounded bg-cyan-500/20 text-cyan-200 border border-cyan-500/40 hover:bg-cyan-500/30 disabled:opacity-40 flex items-center gap-1.5"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          {isSyncing ? 'Collecting & Matching...' : 'Sync Active Farm Station'}
        </button>
      </div>

      {/* Interactive Bangladesh Division -> District -> Upazila Weather Collector */}
      <div className="bg-[#070B14] border border-slate-800 rounded p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-200 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#00FF88]" />
            Bangladesh Division · District (64) · Upazila Weather Station Collector
          </span>
          <button
            type="button"
            onClick={() => setAddingUpazila((v) => !v)}
            className="text-[11px] font-mono text-cyan-300 hover:underline"
          >
            {addingUpazila ? 'Select Existing Upazila' : '+ Add New Upazila'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
          <label className="text-[11px] text-slate-400">
            Division (8)
            <select
              aria-label="Collector Division"
              value={selDivision}
              onChange={(e) => {
                const div = e.target.value as BangladeshDivision;
                setSelDivision(div);
                const dists = getDistrictsByDivision(div);
                const firstD = dists[0]?.name || 'Dhaka';
                setSelDistrict(firstD);
                setSelUpazila(getUpazilasByDistrict(firstD)[0]?.name || 'Sadar');
                setAddingUpazila(false);
              }}
              className="mt-1 w-full bg-[#050810] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
            >
              {BANGLADESH_DIVISIONS.map((d) => (
                <option key={d} value={d}>
                  {d} Division
                </option>
              ))}
            </select>
          </label>

          <label className="text-[11px] text-slate-400">
            District ({districtsInDiv.length} in div / 64 BD)
            <select
              aria-label="Collector District"
              value={selDistrict}
              onChange={(e) => {
                const dist = e.target.value;
                setSelDistrict(dist);
                setSelUpazila(getUpazilasByDistrict(dist)[0]?.name || 'Sadar');
                setAddingUpazila(false);
              }}
              className="mt-1 w-full bg-[#050810] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
            >
              {districtsInDiv.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>

          {!addingUpazila ? (
            <label className="text-[11px] text-slate-400">
              Upazila ({upazilasInDist.length})
              <select
                aria-label="Collector Upazila"
                value={selUpazila}
                onChange={(e) => setSelUpazila(e.target.value)}
                className="mt-1 w-full bg-[#050810] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
              >
                {upazilasInDist.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="text"
                aria-label="Add Upazila Name"
                placeholder="Upazila name"
                value={customUpazilaName}
                onChange={(e) => setCustomUpazilaName(e.target.value)}
                className="bg-[#050810] border border-cyan-500/40 rounded px-2 py-1.5 text-xs text-slate-100"
              />
              <input
                type="text"
                aria-label="Add Upazila Coordinates"
                placeholder="Lat, Lon (opt)"
                value={customUpazilaGps}
                onChange={(e) => setCustomUpazilaGps(e.target.value)}
                className="bg-[#050810] border border-slate-700 rounded px-2 py-1.5 text-xs font-mono text-slate-100"
              />
            </div>
          )}

          <button
            type="button"
            onClick={handleCollectForSelectedUpazila}
            disabled={!sampleId || isSyncing || (addingUpazila && !customUpazilaName.trim())}
            className="w-full py-1.5 px-3 text-xs font-semibold rounded bg-[#00FF88] text-[#060911] hover:bg-[#00FF88]/90 disabled:opacity-40"
          >
            Collect Nearest Station for Upazila
          </button>
        </div>

        <div className="text-[11px] font-mono text-cyan-300 flex flex-wrap items-center justify-between gap-2">
          <span>
            Target Upazila Station: WMO {resolvedPreviewStation.stationId} · {resolvedPreviewStation.stationName} ({resolvedPreviewStation.distanceKm} km · {resolvedPreviewStation.matchBasis})
          </span>
          <span className="text-slate-400">
            Selected: {activeUpazila || selUpazila}, {selDistrict}, {selDivision}
          </span>
        </div>
      </div>

      {weather ? (
        <>
          {/* Station Meteorological Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-[#070B14] border border-slate-800 rounded p-3">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Thermometer className="w-3 h-3 text-cyan-400" />
                Station Temp
              </div>
              <div className="font-mono text-base font-bold tabular-nums text-cyan-300 mt-1">
                {weather.airTempC !== null ? `${weather.airTempC}°C` : 'OFFLINE'}
              </div>
            </div>

            <div className="bg-[#070B14] border border-slate-800 rounded p-3">
              <div className="text-[11px] text-slate-400">Station RH</div>
              <div className="font-mono text-base font-bold tabular-nums text-cyan-300 mt-1">
                {weather.relativeHumidityPct !== null ? `${weather.relativeHumidityPct}%` : 'OFFLINE'}
              </div>
            </div>

            <div className="bg-[#070B14] border border-slate-800 rounded p-3">
              <div className="text-[11px] text-slate-400">Dew Point</div>
              <div className="font-mono text-base font-bold tabular-nums text-purple-300 mt-1">
                {weather.dewPointC !== null ? `${weather.dewPointC}°C` : 'N/A'}
              </div>
            </div>

            <div className="bg-[#070B14] border border-slate-800 rounded p-3">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <CloudRain className="w-3 h-3 text-cyan-400" />
                24h Rain
              </div>
              <div className="font-mono text-base font-bold tabular-nums text-[#00FF88] mt-1">
                {weather.rainfall24hMm !== null ? `${weather.rainfall24hMm} mm` : 'N/A'}
              </div>
            </div>

            <div className="bg-[#070B14] border border-slate-800 rounded p-3">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Wind className="w-3 h-3 text-cyan-400" />
                Wind / VPD
              </div>
              <div className="font-mono text-sm font-bold tabular-nums text-slate-200 mt-1">
                {weather.windSpeedKmh !== null ? `${weather.windSpeedKmh} km/h` : 'N/A'}
                <span className="block text-[11px] text-slate-400 font-normal">
                  VPD: {weather.vpdKpa !== null ? `${weather.vpdKpa} kPa` : 'N/A'}
                </span>
              </div>
            </div>

            <div className="bg-[#070B14] border border-slate-800 rounded p-3">
              <div className="text-[11px] text-slate-400">Solar / Cloud</div>
              <div className="font-mono text-sm font-bold tabular-nums text-slate-200 mt-1">
                {weather.solarRadiationWm2 !== null ? `${weather.solarRadiationWm2} W/m²` : 'N/A'}
                <span className="block text-[11px] text-slate-400 font-normal">
                  Cloud: {weather.cloudCoverPct !== null ? `${weather.cloudCoverPct}%` : 'N/A'}
                </span>
              </div>
            </div>
          </div>

          {/* Laptop vs Nearest Weather Station Match Analysis */}
          {mc && (
            <div className="bg-[#070B14] border border-slate-800 rounded p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-200">
                  Laptop Sensor vs Nearest Weather Station Match ({weather.source})
                </span>
                <span className={`px-2 py-0.5 rounded border text-[11px] font-mono font-semibold ${statusBadgeColor}`}>
                  {mc.matchStatus}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                <div>
                  <span className="text-slate-400 block text-[11px]">Laptop vs Station ΔT</span>
                  <span className="text-slate-100 font-semibold tabular-nums">
                    {mc.airTempDeltaC !== null
                      ? `${mc.airTempDeltaC >= 0 ? '+' : ''}${mc.airTempDeltaC}°C (Field ${mc.fieldAirTempC}°C)`
                      : 'Local SHT41 missing'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Laptop vs Station ΔRH</span>
                  <span className="text-slate-100 font-semibold tabular-nums">
                    {mc.humidityDeltaPct !== null
                      ? `${mc.humidityDeltaPct >= 0 ? '+' : ''}${mc.humidityDeltaPct}% (Field ${mc.fieldRelativeHumidityPct}%)`
                      : 'Local SHT41 missing'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Dew-Point Margin</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      mc.dewPointMarginC !== null && mc.dewPointMarginC <= 2.0 ? 'text-amber-300' : 'text-[#00FF88]'
                    }`}
                  >
                    {mc.dewPointMarginC !== null ? `${mc.dewPointMarginC}°C` : 'N/A'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[11px]">Rainfall Source</span>
                  <span className="text-cyan-300 font-semibold">
                    {mc.effectiveRainfall24hMm !== null ? `${mc.effectiveRainfall24hMm} mm (${mc.rainfallSource})` : 'MISSING'}
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-300">{mc.summary}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                <span>Flags: {mc.flags.length > 0 ? mc.flags.join(' · ') : 'NONE'}</span>
                <span>Observed: {weather.observedAt}</span>
              </div>
            </div>
          )}

          {/* Favourable Field Conditions & 72-Hour Upcoming Disease Threat Trace */}
          {fs && (
            <div className="bg-[#070B14] border border-slate-800 rounded p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div>
                  <div className="text-xs font-semibold text-slate-100 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-400" />
                    Favourable Field Conditions &amp; Upcoming 72-Hour Threat Trace
                  </div>
                  <p className="text-xs text-slate-300 mt-1">{fs.summary}</p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded border text-[11px] font-mono font-semibold ${FORECAST_STATUS_STYLE[fs.overallConditionStatus]}`}
                >
                  {fs.overallConditionStatus}
                </span>
              </div>

              {/* Favourable vs Stressful Split */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="bg-[#050810] border border-[#00FF88]/25 rounded p-3 space-y-1.5">
                  <div className="font-semibold text-[#00FF88] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Favourable Field Conditions ({fs.favourableIndicators.length})
                  </div>
                  {fs.favourableIndicators.length > 0 ? (
                    <ul className="space-y-1 text-slate-300 list-disc pl-4">
                      {fs.favourableIndicators.map((f, idx) => (
                        <li key={idx}>{f}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-slate-400">No favourable envelope parameters verified yet.</p>
                  )}
                </div>

                <div className="bg-[#050810] border border-amber-500/30 rounded p-3 space-y-1.5">
                  <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Unfavourable Environmental Stressors ({fs.unfavourableStressors.length})
                  </div>
                  {fs.unfavourableStressors.length > 0 ? (
                    <ul className="space-y-1 text-amber-100/90 list-disc pl-4">
                      {fs.unfavourableStressors.map((u, idx) => (
                        <li key={idx}>{u}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[#00FF88]">No immediate environmental stressors active.</p>
                  )}
                </div>
              </div>

              {/* 72-Hour Forecast Strip */}
              {traceBuckets.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                    <span>72-HOUR STATION FORECAST TRACE (6H INTERVALS)</span>
                    <span>RH bar &ge; 80% marks dew/sporulation risk</span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
                    {traceBuckets.map(({ offsetLabel, hour }) => {
                      const rh = hour.rhPct ?? 0;
                      const rain = hour.rainMm ?? 0;
                      const dewSpread =
                        hour.tempC !== null && hour.dewPointC !== null ? hour.tempC - hour.dewPointC : null;
                      const highRiskSlot = rh >= 82 || (dewSpread !== null && dewSpread <= 2.0) || rain >= 1.0;
                      return (
                        <div
                          key={hour.time}
                          className={`rounded border p-2 text-center font-mono text-[10px] ${
                            highRiskSlot
                              ? 'border-amber-500/45 bg-amber-500/10'
                              : 'border-slate-800 bg-[#050810]'
                          }`}
                        >
                          <div className="text-cyan-300 font-semibold">{offsetLabel}</div>
                          <div className="text-slate-400 text-[9px]">{hour.time.slice(11, 16)}</div>
                          <div className="mt-1 text-slate-100 font-bold tabular-nums">
                            {hour.tempC !== null ? `${hour.tempC}°` : '--'}
                          </div>
                          <div className={`tabular-nums ${rh >= 82 ? 'text-amber-300 font-bold' : 'text-slate-300'}`}>
                            {hour.rhPct !== null ? `${Math.round(hour.rhPct)}%` : '--'}
                          </div>
                          <div className="h-1.5 w-full bg-slate-800 rounded-sm overflow-hidden mt-1">
                            <div
                              className={`h-full ${rh >= 82 ? 'bg-amber-400' : 'bg-[#00FF88]'}`}
                              style={{ width: `${Math.min(100, Math.max(4, rh))}%` }}
                            />
                          </div>
                          <div className={`mt-1 tabular-nums text-[9px] ${rain > 0 ? 'text-cyan-300' : 'text-slate-500'}`}>
                            {rain > 0 ? `${rain}mm` : '0mm'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Upcoming Disease & Stress Threat Cards */}
              {fs.upcomingThreats.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-rose-300">
                    Upcoming Disease &amp; Field Threats Predicted Over Next 72 Hours ({fs.upcomingThreats.length})
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {fs.upcomingThreats.map((threat) => (
                      <div
                        key={threat.id}
                        className="bg-[#050810] border border-slate-800 rounded p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-mono text-cyan-300">
                              ONSET: {threat.onsetWindow} · {threat.conduciveHours}H WINDOW
                            </div>
                            <div className="text-xs sm:text-sm font-semibold text-slate-100 mt-0.5">
                              {threat.title}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-mono font-semibold ${
                              THREAT_SEVERITY_BADGE[threat.severity] || THREAT_SEVERITY_BADGE.Moderate
                            }`}
                          >
                            {threat.severity}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300">{threat.triggerSummary}</p>
                        <div className="text-[11px] font-mono text-purple-300">
                          At-Risk Pathogens / Stressors: {threat.candidatePathogens.join(' · ')}
                        </div>
                        <div className="text-[11px] text-[#00FF88] border-t border-slate-800/80 pt-1.5">
                          Action: {threat.recommendedAction}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="bg-[#050810] border border-[#00FF88]/30 rounded p-3 text-xs text-[#00FF88] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    No prolonged foliar wetness, rain-splash dispersal, or thermal stress threat predicted over the next 72 hours.
                  </span>
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="bg-[#070B14] border border-slate-800 rounded p-4 text-xs text-slate-400 font-mono">
          {isSyncing
            ? 'Contacting nearest Bangladesh meteorological station, analyzing 72h forecast trace, and matching with laptop readings...'
            : 'No weather station record cached for this sample yet. Click Sync & Match Station or open AI Diagnosis to auto-collect.'}
        </div>
      )}
    </div>
  );
};

