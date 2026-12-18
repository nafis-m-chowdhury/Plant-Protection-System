import { CalibrationStatus, DataQualityFlag, MeasurementMethod, SensorReading, SpectralChannels } from './types';

export type FieldDeviceTransport = 'USB_SERIAL' | 'WIFI_HTTP' | 'MQTT_GATEWAY' | 'RS485_MODBUS';

export interface ParsedEsp32Packet {
  deviceId: string | null;
  deviceTimestamp: string | null;
  firmwareVersion: string | null;
  transport: FieldDeviceTransport;
  airTempC: number | null;
  relativeHumidityPct: number | null;
  soilTempC: number | null;
  soilMoisturePct: number | null;
  soilPh: number | null;
  soilEcDsM: number | null;
  leafWetnessPct: number | null; // Capacitive leaf wetness sensor (0-100%)
  spectral: SpectralChannels | null;
  thermalMeta: { minC: number | null; maxC: number | null; meanC: number | null } | null;
  calibrationFlags: Record<string, CalibrationStatus>;
  sensorSources: Record<string, string>; // allows separate non-ESP32 RS485/USB sensors
  qualityWarnings: string[];
  rawLine: string;
}

export interface SensorBounds {
  min: number;
  max: number;
  unit: string;
  sensorId: string;
  defaultTransport: string;
}

export const SENSOR_PHYSICAL_BOUNDS: Record<string, SensorBounds> = {
  airTempC: { min: -10, max: 65, unit: '°C', sensorId: 'SHT41-AIR-TEMP', defaultTransport: 'ESP32 I2C 0x44' },
  relativeHumidityPct: { min: 0, max: 100, unit: '%', sensorId: 'SHT41-AIR-RH', defaultTransport: 'ESP32 I2C 0x44' },
  soilTempC: { min: -5, max: 60, unit: '°C', sensorId: 'DS18B20-SOIL-TEMP', defaultTransport: 'ESP32 1-Wire' },
  soilMoisturePct: { min: 0, max: 100, unit: '%', sensorId: 'CAP-MOIST-V2', defaultTransport: 'ESP32 ADC' },
  soilPh: { min: 2.5, max: 10.5, unit: 'pH', sensorId: 'SOIL-PH-PROBE', defaultTransport: 'RS485/ADC' },
  soilEcDsM: { min: 0, max: 20, unit: 'dS/m', sensorId: 'RS485-SOIL-EC', defaultTransport: 'RS485/Modbus RTU' },
  leafWetnessPct: { min: 0, max: 100, unit: '%', sensorId: 'CAP-LEAF-WETNESS', defaultTransport: 'ESP32 ADC / Leaf Bridge' },
};

function toFiniteOrNull(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Parses a single frame emitted by PPS-X V1.0 hardware (ESP32-WROOM-32 DevKit V1 or RS485/Wi-Fi/MQTT bridge).
 * Supports capacitive leaf wetness sensor and separate RS485/Modbus Soil EC provenance.
 */
export function parseEsp32SerialLine(line: string): ParsedEsp32Packet {
  const trimmed = line.trim();
  const warnings: string[] = [];
  if (!trimmed) {
    throw new Error('Empty telemetry packet received');
  }

  let data: Record<string, any>;
  try {
    data = JSON.parse(trimmed);
  } catch {
    throw new Error(`Malformed field-device JSON packet: ${trimmed.slice(0, 80)}`);
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Field-device packet must be a JSON object');
  }

  const airTempC = toFiniteOrNull(data.sht41?.t ?? data.airTempC);
  const relativeHumidityPct = toFiniteOrNull(data.sht41?.rh ?? data.relativeHumidityPct);
  const soilTempC = toFiniteOrNull(data.ds18b20?.t ?? data.soilTempC);
  const soilMoisturePct = toFiniteOrNull(data.soil?.moist ?? data.soilMoisturePct);
  const soilPh = toFiniteOrNull(data.soil?.ph ?? data.soilPh);
  const soilEcDsM = toFiniteOrNull(data.soil?.ec ?? data.rs485Ec?.ec ?? data.soilEcDsM);
  const leafWetnessPct = toFiniteOrNull(data.leafWetness?.pct ?? data.leafWet?.pct ?? data.leafWetnessPct);

  const checkBound = (key: keyof typeof SENSOR_PHYSICAL_BOUNDS, val: number | null, optional = false) => {
    if (val === null) {
      if (!optional) warnings.push(`${key}: sensor value missing or disconnected`);
      return;
    }
    const b = SENSOR_PHYSICAL_BOUNDS[key];
    if (val < b.min || val > b.max) {
      warnings.push(`${key} (${val} ${b.unit}) out of physical sensor bounds [${b.min}, ${b.max}]`);
    }
  };

  checkBound('airTempC', airTempC);
  checkBound('relativeHumidityPct', relativeHumidityPct);
  checkBound('soilTempC', soilTempC);
  checkBound('soilMoisturePct', soilMoisturePct);
  checkBound('soilPh', soilPh);
  checkBound('soilEcDsM', soilEcDsM);
  checkBound('leafWetnessPct', leafWetnessPct, true);

  let spectral: SpectralChannels | null = null;
  const rawSpec = data.as7341 ?? data.spectral;
  if (rawSpec && typeof rawSpec === 'object') {
    const f1 = toFiniteOrNull(rawSpec.f1 ?? rawSpec.f1_415nm);
    const f2 = toFiniteOrNull(rawSpec.f2 ?? rawSpec.f2_445nm);
    const f3 = toFiniteOrNull(rawSpec.f3 ?? rawSpec.f3_480nm);
    const f4 = toFiniteOrNull(rawSpec.f4 ?? rawSpec.f4_515nm);
    const f5 = toFiniteOrNull(rawSpec.f5 ?? rawSpec.f5_555nm);
    const f6 = toFiniteOrNull(rawSpec.f6 ?? rawSpec.f6_590nm);
    const f7 = toFiniteOrNull(rawSpec.f7 ?? rawSpec.f7_630nm);
    const f8 = toFiniteOrNull(rawSpec.f8 ?? rawSpec.f8_680nm);
    const clr = toFiniteOrNull(rawSpec.clr ?? rawSpec.clear);
    const nir = toFiniteOrNull(rawSpec.nir);
    if (f1 !== null && f2 !== null && f3 !== null && f4 !== null && f5 !== null && f6 !== null && f7 !== null && f8 !== null && clr !== null && nir !== null) {
      spectral = {
        f1_415nm: f1,
        f2_445nm: f2,
        f3_480nm: f3,
        f4_515nm: f4,
        f5_555nm: f5,
        f6_590nm: f6,
        f7_630nm: f7,
        f8_680nm: f8,
        clear: clr,
        nir,
      };
    } else {
      warnings.push('AS7341 spectral channels incomplete');
    }
  }

  const rawCal = data.cal && typeof data.cal === 'object' ? data.cal : {};
  const calibrationFlags: Record<string, CalibrationStatus> = {};
  for (const key of Object.keys(SENSOR_PHYSICAL_BOUNDS)) {
    const status = rawCal[key];
    calibrationFlags[key] =
      status === 'CALIBRATED' || status === 'UNCALIBRATED' || status === 'CALIBRATION_DUE' || status === 'MANUAL_UNVERIFIED'
        ? status
        : 'UNCALIBRATED';
  }

  const rawTransport = String(data.transport || 'USB_SERIAL').toUpperCase();
  const transport: FieldDeviceTransport =
    rawTransport === 'WIFI_HTTP' || rawTransport === 'MQTT_GATEWAY' || rawTransport === 'RS485_MODBUS'
      ? (rawTransport as FieldDeviceTransport)
      : 'USB_SERIAL';

  const sensorSources: Record<string, string> = {};
  if (data.sources && typeof data.sources === 'object') {
    for (const [k, v] of Object.entries(data.sources)) {
      if (typeof v === 'string') sensorSources[k] = v;
    }
  }

  return {
    deviceId: typeof data.deviceId === 'string' ? data.deviceId : 'PPSX-ESP32-V1',
    deviceTimestamp: typeof data.ts === 'string' ? data.ts : null,
    firmwareVersion: typeof data.fw === 'string' ? data.fw : null,
    transport,
    airTempC,
    relativeHumidityPct,
    soilTempC,
    soilMoisturePct,
    soilPh,
    soilEcDsM,
    leafWetnessPct,
    spectral,
    thermalMeta: data.mlx90640
      ? {
          minC: toFiniteOrNull(data.mlx90640.min),
          maxC: toFiniteOrNull(data.mlx90640.max),
          meanC: toFiniteOrNull(data.mlx90640.mean),
        }
      : null,
    calibrationFlags,
    sensorSources,
    qualityWarnings: warnings,
    rawLine: trimmed,
  };
}

export function evaluateQualityFlag(
  parameter: keyof typeof SENSOR_PHYSICAL_BOUNDS,
  value: number | null,
  isDemo = false
): DataQualityFlag {
  if (isDemo) return 'DEMO_DATA';
  if (value === null || !Number.isFinite(value)) return 'MISSING_SENSOR';
  const bounds = SENSOR_PHYSICAL_BOUNDS[parameter];
  if (value < bounds.min || value > bounds.max) return 'OUT_OF_RANGE';
  return 'VALID';
}

export function packetToSensorReadings(
  sampleId: string,
  packet: ParsedEsp32Packet,
  method: MeasurementMethod,
  isDemo = false
): SensorReading[] {
  const now = packet.deviceTimestamp || new Date().toISOString();
  const keys: Array<
    'airTempC' | 'relativeHumidityPct' | 'soilTempC' | 'soilMoisturePct' | 'soilPh' | 'soilEcDsM' | 'leafWetnessPct'
  > = ['airTempC', 'relativeHumidityPct', 'soilTempC', 'soilMoisturePct', 'soilPh', 'soilEcDsM', 'leafWetnessPct'];
  const readings: SensorReading[] = [];

  for (const key of keys) {
    const val = packet[key];
    const bounds = SENSOR_PHYSICAL_BOUNDS[key];
    // Preserve independent RS485 Soil EC method when configured separately or tagged
    const resolvedMethod: MeasurementMethod =
      !isDemo && key === 'soilEcDsM' && packet.sensorSources[key] === 'RS485_MODBUS' ? 'RS485_MODBUS' : method;
    readings.push({
      sampleId,
      recordedAt: now,
      sensorId: bounds.sensorId,
      parameter: key,
      value: val,
      unit: bounds.unit,
      method: resolvedMethod,
      calibrationStatus: packet.calibrationFlags[key] ?? (method === 'MANUAL_INSTRUMENT' ? 'MANUAL_UNVERIFIED' : 'UNCALIBRATED'),
      qualityFlag: evaluateQualityFlag(key, val, isDemo),
    });
  }

  if (packet.spectral) {
    readings.push({
      sampleId,
      recordedAt: now,
      sensorId: 'AS7341-SPECTRAL',
      parameter: 'spectral_10ch',
      value: packet.spectral.nir,
      unit: 'raw_counts',
      method,
      calibrationStatus: 'UNCALIBRATED',
      qualityFlag: isDemo ? 'DEMO_DATA' : 'VALID',
      rawPayload: JSON.stringify(packet.spectral),
    });
  }

  return readings;
}

export const ESP32_PROTOCOL_SPEC = `{
  "protocol": "PPSX-SERIAL-V1.1",
  "transports": ["USB-CDC Serial @ 115200 baud", "Extensible Wi-Fi HTTP", "MQTT Gateway", "Direct RS485/Modbus Soil EC"],
  "mcu": "ESP32-WROOM-32 DevKit V1 (acquisition only, zero ML inference)",
  "sensors": {
    "sht41": "I2C 0x44 -> air temperature (C) & relative humidity (%)",
    "ds3231": "I2C 0x68 -> ISO-8601 UTC timestamp",
    "ds18b20": "1-Wire GPIO4 -> soil temperature (C)",
    "soil_moisture": "ADC1_CH6 -> capacitive volumetric moisture (%)",
    "soil_ph": "RS485/ADC -> soil pH (pH units)",
    "soil_ec": "RS485/Modbus RTU -> bulk soil electrical conductivity (dS/m = mS/cm)",
    "leaf_wetness": "Capacitive Leaf Wetness Sensor -> surface wetness (%)",
    "as7341": "I2C 0x39 -> 415..680nm + Clear + NIR raw counts",
    "mlx90640": "Direct/Bridge IR Array -> 32x24 thermal frame",
    "usb_microscope": "Direct Laptop UVC Video -> optical capture"
  },
  "sampleFrame": {
    "deviceId": "PPSX-ESP32-V1",
    "transport": "USB_SERIAL",
    "ts": "2026-12-17T09:30:00Z",
    "fw": "ppsx-esp32-1.3.0",
    "sht41": { "t": 27.6, "rh": 86.4 },
    "ds18b20": { "t": 24.3 },
    "soil": { "moist": 71.2, "ph": 5.9, "ec": 1.35 },
    "leafWetness": { "pct": 64.0 },
    "as7341": { "f1": 380, "f2": 490, "f3": 640, "f4": 860, "f5": 1390, "f6": 930, "f7": 780, "f8": 690, "clr": 4120, "nir": 2740 },
    "cal": { "soilPh": "CALIBRATED", "soilEcDsM": "CALIBRATED", "soilMoisturePct": "CALIBRATED", "leafWetnessPct": "CALIBRATED" }
  }
}`;
