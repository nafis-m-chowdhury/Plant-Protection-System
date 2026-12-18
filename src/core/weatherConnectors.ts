import { StationTelemetrySlice } from './weatherStation';
import { WeatherObservationRecord } from './types';

export interface NormalizedStationPayload {
  stationId?: string;
  stationName?: string;
  observedAt: string;
  observationType: 'MEASURED_OBSERVATION' | 'FORECAST' | 'HISTORICAL_TREND';
  telemetry: StationTelemetrySlice;
  windDirectionDeg: number | null;
  rawPayload: string;
}

/**
 * Validates configurable external Weather Station REST API URLs to prevent SSRF against localhost/private IPs.
 */
export function validateSafeExternalWeatherUrl(rawUrl: string): { valid: boolean; reason?: string; parsedUrl?: URL } {
  let u: URL;
  try {
    u = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'Invalid URL syntax for weather station REST endpoint.' };
  }

  if (u.protocol !== 'https:' && u.protocol !== 'http:') {
    return { valid: false, reason: `Unsupported protocol "${u.protocol}". Only http/https are permitted.` };
  }

  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.startsWith('169.254.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return {
      valid: false,
      reason: `Blocked private/loopback host "${host}" for SSRF protection. Use MQTT/Serial/CSV bridge for local LAN hardware or public HTTPS endpoints.`,
    };
  }

  return { valid: true, parsedUrl: u };
}

function toFinite(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v * 100) / 100;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
  }
  return null;
}

function computeDewPoint(tempC: number | null, rhPct: number | null): number | null {
  if (tempC === null || rhPct === null || rhPct <= 0) return null;
  const a = 17.27;
  const b = 237.7;
  const alpha = (a * tempC) / (b + tempC) + Math.log(Math.min(100, Math.max(1, rhPct)) / 100);
  return Math.round(((b * alpha) / (a - alpha)) * 10) / 10;
}

function computeVpd(tempC: number | null, rhPct: number | null): number | null {
  if (tempC === null || rhPct === null) return null;
  const es = 0.6108 * Math.exp((17.27 * tempC) / (tempC + 237.3));
  const ea = es * (Math.min(100, Math.max(0, rhPct)) / 100);
  return Math.round(Math.max(0, es - ea) * 100) / 100;
}

/**
 * Normalizes arbitrary vendor-agnostic weather JSON frames (REST API, MQTT JSON, Serial JSON, Modbus JSON).
 */
export function parseWeatherStationJsonPayload(
  payload: Record<string, any>,
  source: WeatherObservationRecord['source']
): NormalizedStationPayload {
  const airTempC = toFinite(payload.airTempC ?? payload.tempC ?? payload.temperature ?? payload.ambient_temp);
  const relativeHumidityPct = toFinite(payload.relativeHumidityPct ?? payload.rh ?? payload.humidity);
  const dewPointC = toFinite(payload.dewPointC ?? payload.dew_point) ?? computeDewPoint(airTempC, relativeHumidityPct);
  const vpdKpa = toFinite(payload.vpdKpa ?? payload.vpd) ?? computeVpd(airTempC, relativeHumidityPct);

  const rawObsType = String(payload.observationType || payload.type || 'MEASURED_OBSERVATION').toUpperCase();
  const observationType: NormalizedStationPayload['observationType'] =
    rawObsType === 'FORECAST'
      ? 'FORECAST'
      : rawObsType === 'HISTORICAL_TREND'
      ? 'HISTORICAL_TREND'
      : 'MEASURED_OBSERVATION';

  return {
    stationId: typeof payload.stationId === 'string' ? payload.stationId : undefined,
    stationName: typeof payload.stationName === 'string' ? payload.stationName : undefined,
    observedAt: typeof payload.observedAt === 'string' ? payload.observedAt : typeof payload.timestamp === 'string' ? payload.timestamp : new Date().toISOString(),
    observationType,
    windDirectionDeg: toFinite(payload.windDirectionDeg ?? payload.windDir ?? payload.wind_dir),
    telemetry: {
      source,
      airTempC,
      relativeHumidityPct,
      dewPointC,
      rainfallCurrentMm: toFinite(payload.rainfallCurrentMm ?? payload.rainMm ?? payload.rainfall),
      rainfall24hMm: toFinite(payload.rainfall24hMm ?? payload.rain24h),
      windSpeedKmh: toFinite(payload.windSpeedKmh ?? payload.windSpeed ?? payload.wind_kmh),
      surfacePressureHpa: toFinite(payload.surfacePressureHpa ?? payload.pressureHpa ?? payload.pressure),
      cloudCoverPct: toFinite(payload.cloudCoverPct ?? payload.cloudCover),
      solarRadiationWm2: toFinite(payload.solarRadiationWm2 ?? payload.solarRadiation ?? payload.solar_wm2),
      vpdKpa,
    },
    rawPayload: JSON.stringify(payload),
  };
}

/**
 * Parses CSV fallback weather data (single header row + one or more observation rows; returns latest valid row).
 */
export function parseWeatherCsvText(csvText: string): NormalizedStationPayload {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least one weather observation row.');
  }

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase().replace(/["']/g, ''));
  const latestCells = lines[lines.length - 1].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
  const rowObj: Record<string, string> = {};
  headers.forEach((h, idx) => {
    rowObj[h] = latestCells[idx] ?? '';
  });

  const findCol = (...aliases: string[]) => {
    for (const a of aliases) {
      const match = Object.keys(rowObj).find((k) => k === a || k.includes(a));
      if (match && rowObj[match] !== '') return rowObj[match];
    }
    return undefined;
  };

  return parseWeatherStationJsonPayload(
    {
      stationId: findCol('stationid', 'station_id'),
      stationName: findCol('stationname', 'station_name'),
      observedAt: findCol('observedat', 'timestamp', 'time', 'date') || new Date().toISOString(),
      observationType: findCol('observationtype', 'type') || 'MEASURED_OBSERVATION',
      airTempC: findCol('airtempc', 'temp_c', 'temperature', 'temp'),
      relativeHumidityPct: findCol('relativehumiditypct', 'rh', 'humidity'),
      dewPointC: findCol('dewpoint', 'dew_point'),
      rainfallCurrentMm: findCol('rainfallcurrent', 'rainfall_mm', 'rain'),
      rainfall24hMm: findCol('rainfall24h', 'rain_24h'),
      windSpeedKmh: findCol('windspeed', 'wind_kmh', 'wind'),
      windDirectionDeg: findCol('winddir', 'wind_direction'),
      solarRadiationWm2: findCol('solarradiation', 'solar'),
      surfacePressureHpa: findCol('pressure', 'hpa'),
    },
    'CSV_IMPORT'
  );
}

/**
 * Parses USB Serial / Modbus station key-value or register frame (JSON or `KEY=VAL;...` format).
 */
export function parseSerialOrModbusStationFrame(
  rawFrame: string,
  protocol: 'USB_SERIAL' | 'MODBUS'
): NormalizedStationPayload {
  const trimmed = rawFrame.trim();
  if (!trimmed) throw new Error('Empty station frame.');

  const source: WeatherObservationRecord['source'] = protocol === 'MODBUS' ? 'MODBUS_STATION' : 'USB_SERIAL_STATION';
  if (trimmed.startsWith('{')) {
    return parseWeatherStationJsonPayload(JSON.parse(trimmed), source);
  }

  // Parse delimiter-separated telemetry like: T=26.4;RH=84.2;RAIN24=4.5;WIND=9.2;WDIR=145;SOLAR=410;P=1011
  const kv: Record<string, string> = {};
  for (const part of trimmed.split(/[;,]+/)) {
    const [k, v] = part.split(/[:=]/).map((s) => s.trim());
    if (k && v !== undefined) kv[k.toUpperCase()] = v;
  }

  return parseWeatherStationJsonPayload(
    {
      stationId: kv.ID || kv.STN || 'LOCAL-WX-STATION',
      observedAt: kv.TS || new Date().toISOString(),
      observationType: 'MEASURED_OBSERVATION',
      airTempC: kv.T ?? kv.TEMP ?? kv.AT,
      relativeHumidityPct: kv.RH ?? kv.HUM,
      rainfallCurrentMm: kv.RAIN ?? kv.PRECIP,
      rainfall24hMm: kv.RAIN24,
      windSpeedKmh: kv.WIND ?? kv.WS,
      windDirectionDeg: kv.WDIR ?? kv.WD,
      solarRadiationWm2: kv.SOLAR ?? kv.RAD,
      surfacePressureHpa: kv.P ?? kv.PRESS,
    },
    source
  );
}
