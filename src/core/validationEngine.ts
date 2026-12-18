import { SENSOR_PHYSICAL_BOUNDS } from './esp32Protocol';
import {
  CalibrationRecord,
  DataProvenanceRecord,
  ImageAsset,
  MultiSourceValidationSummary,
  Sample,
  SensorReading,
  ThermalMatrixStats,
  ValidationCheckItem,
  WeatherObservationRecord,
} from './types';

export interface MultiSourceValidationInput {
  sample: Sample;
  fieldCoordinates: string;
  readings: SensorReading[];
  priorFieldReadings?: SensorReading[];
  images: ImageAsset[];
  calibrations: CalibrationRecord[];
  weatherObservation: WeatherObservationRecord | null;
  thermalStats: ThermalMatrixStats | null;
  referenceTimeIso?: string;
}

function isValidIsoTimestamp(ts: string | null | undefined): boolean {
  if (!ts || typeof ts !== 'string') return false;
  const ms = Date.parse(ts);
  return Number.isFinite(ms);
}

export function runMultiSourceValidation(input: MultiSourceValidationInput): MultiSourceValidationSummary {
  const refMs = input.referenceTimeIso ? Date.parse(input.referenceTimeIso) : Date.now();
  const validatedAt = new Date(Number.isFinite(refMs) ? refMs : Date.now()).toISOString();

  const checks: ValidationCheckItem[] = [];
  const provenanceRecords: DataProvenanceRecord[] = [];
  const staleFlags: string[] = [];
  const spatialWarnings: string[] = [];
  const rangeViolations: string[] = [];
  const calibrationWarnings: string[] = [];
  const crossSensorWarnings: string[] = [];
  const temporalAnomalies: string[] = [];

  let qualityPenalty = 0;

  // Build provenance & Stage C (Range) & Stage D (Calibration) & Stage A (Timestamp) for Field Device
  const latestByParam = new Map<string, SensorReading>();
  for (const r of input.readings) {
    if (!latestByParam.has(r.parameter)) {
      latestByParam.set(r.parameter, r);
    }
  }

  // Stage A: Timestamp Validation (Sample + Field Readings + Weather Observation)
  for (const [param, r] of latestByParam.entries()) {
    const validTs = isValidIsoTimestamp(r.recordedAt);
    let tsStatus: 'PASS' | 'WARNING' | 'FAIL' = 'PASS';
    let tsDetail = `Timestamp ${r.recordedAt} valid (UTC/Asia-Dhaka normalized).`;
    let penalty = 0;

    if (!validTs) {
      tsStatus = 'FAIL';
      tsDetail = `Malformed or missing timestamp on ${r.sensorId} (${param}).`;
      staleFlags.push(`INVALID_TS:${param}`);
      penalty = 8;
    } else {
      const readingMs = Date.parse(r.recordedAt);
      const ageHours = Math.abs(refMs - readingMs) / 3_600_000;
      if (input.sample.isDemo === 0 && ageHours > 72) {
        tsStatus = 'WARNING';
        tsDetail = `Field sensor reading (${param}) is ${Math.round(ageHours)}h away from analysis clock (delayed packet).`;
        staleFlags.push(`STALE_FIELD_READING:${param}`);
        penalty = 3;
      }
    }

    checks.push({
      id: `VAL-TS-${param}`,
      stage: 'TIMESTAMP',
      status: tsStatus,
      parameter: param,
      detail: tsDetail,
      reliabilityPenalty: penalty,
    });
    qualityPenalty += penalty;

    provenanceRecords.push({
      sourceId: 'SOURCE_B_FIELD_DEVICE',
      stationOrDeviceId: 'PPSX-ESP32-V1',
      sensorId: r.sensorId,
      sampleId: input.sample.id,
      timestamp: r.recordedAt,
      timezone: 'Asia/Dhaka (+06:00) / UTC',
      coordinates: input.fieldCoordinates || 'UNSPECIFIED_FIELD_GPS',
      measurementType: param,
      unit: r.unit,
      rawValue: r.value,
      calibrationStatus: r.calibrationStatus,
      dataQualityStatus: !validTs ? 'STALE_TIMESTAMP' : r.qualityFlag,
      communicationMethod: r.method,
    });
  }

  // Weather station provenance & Timestamp + Spatial check
  const wx = input.weatherObservation;
  if (wx) {
    provenanceRecords.push({
      sourceId: 'SOURCE_A_WEATHER_STATION',
      stationOrDeviceId: `WMO-${wx.stationId} (${wx.stationName})`,
      sensorId: 'MET-STATION-ARRAY',
      sampleId: input.sample.id,
      timestamp: wx.observedAt,
      timezone: 'Asia/Dhaka (+06:00)',
      coordinates: `${wx.stationLat}, ${wx.stationLon}`,
      measurementType: 'meteorological_observation',
      unit: '°C / % / mm / km/h',
      rawValue: wx.airTempC,
      calibrationStatus: 'EXTERNAL_STATION',
      dataQualityStatus: wx.source === 'OFFLINE_UNAVAILABLE' ? 'MISSING_SENSOR' : 'VALID',
      communicationMethod: wx.protocol || wx.source,
    });

    const wxTsValid = isValidIsoTimestamp(wx.observedAt);
    const wxAgeH = wxTsValid ? Math.abs(refMs - Date.parse(wx.observedAt)) / 3_600_000 : Infinity;
    if (!wxTsValid || wx.source === 'OFFLINE_UNAVAILABLE') {
      checks.push({
        id: 'VAL-TS-WEATHER',
        stage: 'TIMESTAMP',
        status: 'WARNING',
        parameter: 'weather_observedAt',
        detail: 'Weather station observation unavailable or invalid timestamp.',
        reliabilityPenalty: 8,
      });
      staleFlags.push('WEATHER_UNAVAILABLE');
      qualityPenalty += 8;
    } else if (input.sample.isDemo === 0 && wxAgeH > 6) {
      checks.push({
        id: 'VAL-TS-WEATHER',
        stage: 'TIMESTAMP',
        status: 'WARNING',
        parameter: 'weather_observedAt',
        detail: `Weather station observation is ${Math.round(wxAgeH * 10) / 10}h old relative to current analysis time.`,
        reliabilityPenalty: 4,
      });
      staleFlags.push('STALE_WEATHER_OBSERVATION');
      qualityPenalty += 4;
    } else {
      checks.push({
        id: 'VAL-TS-WEATHER',
        stage: 'TIMESTAMP',
        status: 'PASS',
        parameter: 'weather_observedAt',
        detail: `Station timestamp (${wx.observedAt}) aligned within current window.`,
        reliabilityPenalty: 0,
      });
    }

    // Stage B: Spatial Validation
    if (!input.fieldCoordinates || !input.fieldCoordinates.trim()) {
      const msg = `Field GPS coordinates missing; nearest station (${wx.stationName}, ${wx.distanceKm} km) resolved via ${wx.matchBasis}.`;
      spatialWarnings.push(msg);
      checks.push({
        id: 'VAL-SPATIAL-GPS',
        stage: 'SPATIAL',
        status: 'WARNING',
        parameter: 'fieldCoordinates',
        detail: msg,
        reliabilityPenalty: 5,
      });
      qualityPenalty += 5;
    } else if (wx.distanceKm > 25) {
      const msg = `Weather station ${wx.stationName} is ${wx.distanceKm} km from plot; distant macro-station may not represent localized plot canopy humidity or rainfall.`;
      spatialWarnings.push(msg);
      checks.push({
        id: 'VAL-SPATIAL-DIST',
        stage: 'SPATIAL',
        status: 'WARNING',
        parameter: 'stationDistanceKm',
        detail: msg,
        reliabilityPenalty: 6,
      });
      qualityPenalty += 6;
    } else {
      checks.push({
        id: 'VAL-SPATIAL-DIST',
        stage: 'SPATIAL',
        status: 'PASS',
        parameter: 'stationDistanceKm',
        detail: `Plot GPS matched to ${wx.stationName} at ${wx.distanceKm} km (${wx.matchBasis}).`,
        reliabilityPenalty: 0,
      });
    }
  } else {
    spatialWarnings.push('No external weather station observation linked to sample.');
    checks.push({
      id: 'VAL-SPATIAL-MISSING',
      stage: 'SPATIAL',
      status: 'WARNING',
      parameter: 'weatherStation',
      detail: 'No weather station data synced yet; relying solely on field-level telemetry.',
      reliabilityPenalty: 10,
    });
    qualityPenalty += 10;
  }

  // Stage C: Sensor Range Validation (Preserves raw value intact; only flags!)
  for (const [param, bounds] of Object.entries(SENSOR_PHYSICAL_BOUNDS)) {
    const r = latestByParam.get(param);
    if (!r || r.value === null) {
      if (param !== 'leafWetnessPct') {
        rangeViolations.push(`${param}: missing or disconnected`);
        checks.push({
          id: `VAL-RNG-${param}`,
          stage: 'SENSOR_RANGE',
          status: 'WARNING',
          parameter: param,
          detail: `${bounds.sensorId} disconnected or not measured (preserved as null).`,
          reliabilityPenalty: 5,
        });
        qualityPenalty += 5;
      }
      continue;
    }
    if (r.value < bounds.min || r.value > bounds.max || !Number.isFinite(r.value)) {
      const msg = `${param} raw value ${r.value} ${bounds.unit} violates physical bounds [${bounds.min}, ${bounds.max}]. Raw value preserved for audit.`;
      rangeViolations.push(msg);
      checks.push({
        id: `VAL-RNG-${param}`,
        stage: 'SENSOR_RANGE',
        status: 'FAIL',
        parameter: param,
        detail: msg,
        reliabilityPenalty: 12,
      });
      qualityPenalty += 12;
    } else {
      checks.push({
        id: `VAL-RNG-${param}`,
        stage: 'SENSOR_RANGE',
        status: 'PASS',
        parameter: param,
        detail: `${r.value} ${bounds.unit} within physical bounds [${bounds.min}, ${bounds.max}].`,
        reliabilityPenalty: 0,
      });
    }
  }

  // Stage D: Calibration Validation
  for (const cal of input.calibrations) {
    const validUntilMs = Date.parse(cal.validUntil);
    const expired = Number.isFinite(validUntilMs) && validUntilMs < refMs;
    if (cal.status !== 'CALIBRATED' || expired) {
      const reason = expired
        ? `${cal.sensorName} (${cal.parameter}) calibration expired on ${cal.validUntil.slice(0, 10)}.`
        : `${cal.sensorName} (${cal.parameter}) status is ${cal.status}; reliability weight reduced.`;
      calibrationWarnings.push(reason);
      checks.push({
        id: `VAL-CAL-${cal.id}`,
        stage: 'CALIBRATION',
        status: 'WARNING',
        parameter: cal.parameter,
        detail: reason,
        reliabilityPenalty: 4,
      });
      qualityPenalty += 4;
    } else {
      checks.push({
        id: `VAL-CAL-${cal.id}`,
        stage: 'CALIBRATION',
        status: 'PASS',
        parameter: cal.parameter,
        detail: `${cal.sensorName} calibrated (R²=${cal.rSquared ?? 'N/A'}) valid until ${cal.validUntil.slice(0, 10)}.`,
        reliabilityPenalty: 0,
      });
    }
  }

  // Also check reading-level uncalibrated flags
  for (const [param, r] of latestByParam.entries()) {
    if (r.value !== null && (r.calibrationStatus === 'UNCALIBRATED' || r.calibrationStatus === 'CALIBRATION_DUE')) {
      if (param !== 'spectral_10ch') {
        const msg = `Sensor ${r.sensorId} (${param}) tagged ${r.calibrationStatus}.`;
        calibrationWarnings.push(msg);
        qualityPenalty += 3;
      }
    }
  }

  // Stage E: Cross-Sensor Consistency Checks
  const airT = latestByParam.get('airTempC')?.value ?? null;
  const airRh = latestByParam.get('relativeHumidityPct')?.value ?? null;
  const soilT = latestByParam.get('soilTempC')?.value ?? null;
  const leafWet = latestByParam.get('leafWetnessPct')?.value ?? null;

  if (airT !== null && soilT !== null && Math.abs(soilT - airT) > 12) {
    const msg = `Large Air-to-Soil temperature gradient (Air ${airT}°C vs Soil ${soilT}°C, Δ=${Math.round(Math.abs(soilT - airT) * 10) / 10}°C). Verify probe burial depth and sensor shading.`;
    crossSensorWarnings.push(msg);
    checks.push({
      id: 'VAL-CROSS-AIR-SOIL',
      stage: 'CROSS_SENSOR',
      status: 'WARNING',
      parameter: 'soilTempC vs airTempC',
      detail: msg,
      reliabilityPenalty: 5,
    });
    qualityPenalty += 5;
  }

  if (wx && wx.airTempC !== null && airT !== null) {
    const dT = Math.round((airT - wx.airTempC) * 10) / 10;
    if (Math.abs(dT) >= 4.0) {
      const msg = `Cross-source temperature conflict: Field SHT41 (${airT}°C) vs Weather Station (${wx.airTempC}°C, Δ=${dT >= 0 ? '+' : ''}${dT}°C). Check SHT41 solar radiation shield.`;
      crossSensorWarnings.push(msg);
      checks.push({
        id: 'VAL-CROSS-TEMP',
        stage: 'CROSS_SENSOR',
        status: 'WARNING',
        parameter: 'airTempC',
        detail: msg,
        reliabilityPenalty: 7,
      });
      qualityPenalty += 7;
    }
  }

  if (wx && wx.relativeHumidityPct !== null && airRh !== null) {
    const dRh = Math.round((airRh - wx.relativeHumidityPct) * 10) / 10;
    if (Math.abs(dRh) >= 12.0) {
      const msg = `Cross-source RH divergence: Canopy SHT41 (${airRh}%) vs Weather Station (${wx.relativeHumidityPct}%, Δ=${dRh >= 0 ? '+' : ''}${dRh}%). Reflects localized irrigation/canopy transpiration or drift.`;
      crossSensorWarnings.push(msg);
      checks.push({
        id: 'VAL-CROSS-RH',
        stage: 'CROSS_SENSOR',
        status: 'WARNING',
        parameter: 'relativeHumidityPct',
        detail: msg,
        reliabilityPenalty: 4,
      });
      qualityPenalty += 4;
    }
  }

  if (leafWet !== null && airRh !== null) {
    if (leafWet >= 65 && airRh < 55) {
      const msg = `Cross-sensor inconsistency: Leaf Wetness (${leafWet}%) high while Canopy RH (${airRh}%) is low — check recent irrigation splash or capacitive sensor salt residue.`;
      crossSensorWarnings.push(msg);
      checks.push({
        id: 'VAL-CROSS-WET-RH',
        stage: 'CROSS_SENSOR',
        status: 'WARNING',
        parameter: 'leafWetnessPct vs relativeHumidityPct',
        detail: msg,
        reliabilityPenalty: 4,
      });
      qualityPenalty += 4;
    }
  }

  if (input.thermalStats && airT !== null && Math.abs(input.thermalStats.meanTempC - airT) > 8) {
    const msg = `Thermal array mean (${input.thermalStats.meanTempC}°C) differs sharply from air temp (${airT}°C); verify emissivity (0.95–0.98) and lens framing.`;
    crossSensorWarnings.push(msg);
    checks.push({
      id: 'VAL-CROSS-THERMAL',
      stage: 'CROSS_SENSOR',
      status: 'WARNING',
      parameter: 'thermal_matrix_32x24',
      detail: msg,
      reliabilityPenalty: 5,
    });
    qualityPenalty += 5;
  }

  // Stage F: Temporal Consistency Checks (compare against prior readings on same field/sample)
  if (input.priorFieldReadings && input.priorFieldReadings.length > 0) {
    const thresholds: Record<string, number> = {
      airTempC: 10,
      relativeHumidityPct: 35,
      soilTempC: 7,
      soilMoisturePct: 35,
      soilPh: 1.5,
      soilEcDsM: 2.0,
    };
    for (const [param, jumpLimit] of Object.entries(thresholds)) {
      const cur = latestByParam.get(param);
      const prev = input.priorFieldReadings.find((p) => p.parameter === param && p.value !== null && p.sampleId !== input.sample.id);
      if (cur && cur.value !== null && prev && prev.value !== null) {
        const diff = Math.abs(cur.value - prev.value);
        if (diff > jumpLimit) {
          const msg = `Sudden temporal step change on ${param}: ${prev.value} → ${cur.value} ${cur.unit} (Δ=${Math.round(diff * 100) / 100}) vs recent field record ${prev.sampleId}.`;
          temporalAnomalies.push(msg);
          checks.push({
            id: `VAL-TEMP-${param}`,
            stage: 'TEMPORAL',
            status: 'WARNING',
            parameter: param,
            detail: msg,
            reliabilityPenalty: 5,
          });
          qualityPenalty += 5;
        }
      }
    }
  }

  if (temporalAnomalies.length === 0) {
    checks.push({
      id: 'VAL-TEMP-BASELINE',
      stage: 'TEMPORAL',
      status: 'PASS',
      parameter: 'temporalSeries',
      detail: input.priorFieldReadings && input.priorFieldReadings.length > 0
        ? 'No sudden unphysical step spikes detected relative to prior field records.'
        : 'Initial reading series for this field; temporal baseline established.',
      reliabilityPenalty: 0,
    });
  }

  // Optical provenance
  for (const img of input.images) {
    provenanceRecords.push({
      sourceId: 'OPTICAL_IMAGING',
      stationOrDeviceId: img.modality === 'MICROSCOPY' ? 'USB-MICROSCOPE-UVC' : 'OPTICAL-CAMERA',
      sensorId: img.id,
      sampleId: input.sample.id,
      timestamp: img.capturedAt,
      timezone: 'Asia/Dhaka (+06:00)',
      coordinates: input.fieldCoordinates || 'SPECIMEN_STAGE',
      measurementType: img.modality,
      unit: 'pixels',
      rawValue: img.segmentationJson?.abnormalTissuePct ?? null,
      calibrationStatus: 'CALIBRATED',
      dataQualityStatus: img.isDemo ? 'DEMO_DATA' : 'VALID',
      communicationMethod: img.modality === 'MICROSCOPY' ? 'USB_MICROSCOPE_UVC' : 'OPTICAL_CAPTURE',
    });
  }

  const dataQualityScore = Math.max(0, Math.min(100, Math.round(100 - qualityPenalty)));

  // Completeness Gate for Automatic Mode: require at least 2 valid field parameters OR optical image, and zero range FAIL violations
  const validFieldCount = ['airTempC', 'relativeHumidityPct', 'soilTempC', 'soilMoisturePct', 'soilPh', 'soilEcDsM'].filter(
    (p) => {
      const r = latestByParam.get(p);
      return r && r.value !== null && r.qualityFlag !== 'OUT_OF_RANGE';
    }
  ).length;
  const hasRangeFailure = checks.some((c) => c.stage === 'SENSOR_RANGE' && c.status === 'FAIL');

  let autoDiagnosisGatePassed = true;
  let gateBlockReason: string | null = null;
  if (hasRangeFailure) {
    autoDiagnosisGatePassed = false;
    gateBlockReason = `Automatic analysis blocked: physical sensor range violation detected (${rangeViolations[0]}). Inspect hardware & re-collect.`;
  } else if (validFieldCount < 2 && input.images.length === 0) {
    autoDiagnosisGatePassed = false;
    gateBlockReason = 'Automatic analysis blocked: fewer than 2 valid sensor measurements and zero specimen images available.';
  } else if (dataQualityScore < 45) {
    autoDiagnosisGatePassed = false;
    gateBlockReason = `Automatic analysis blocked: overall Data Quality Score (${dataQualityScore}/100) is below minimum threshold (45).`;
  }

  return {
    validatedAt,
    dataQualityScore,
    autoDiagnosisGatePassed,
    gateBlockReason,
    checks,
    provenanceRecords,
    staleFlags,
    spatialWarnings,
    rangeViolations,
    calibrationWarnings,
    crossSensorWarnings,
    temporalAnomalies,
  };
}
