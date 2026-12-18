import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { PpsxDatabase } from '../../server/db';
import { DEFAULT_BANGLADESH_CROPS } from './bangladeshCrops';
import { evaluateQualityFlag, parseEsp32SerialLine, packetToSensorReadings } from './esp32Protocol';
import { nextStructuredId, isValidStructuredId } from './idGenerator';
import { analyzeRgbaQuality, segmentAbnormalTissueRgba } from './imageAnalysis';
import { getRiskBand, synthesizeRiskAssessment } from './riskEngine';
import { assessSoilAndEnvironment } from './soilEngine';
import { analyzeSpectralChannels, computeThermalStats, generateDemoThermalMatrix } from './spectralThermal';
import { detectCombinedAbnormalities } from './abnormalityEngine';
import { findNearestWeatherStation, matchFieldAndStationWeather, parseGpsCoordinates, analyzeFavourableAndUpcomingThreats } from './weatherStation';

test('structured ID generator enforces exact PPS-X format', () => {
  assert.equal(nextStructuredId('FRM', []), 'FRM-0001');
  assert.equal(nextStructuredId('FRM', ['FRM-0001', 'FRM-0003']), 'FRM-0004');
  assert.equal(nextStructuredId('PNT', ['PNT-009']), 'PNT-010');
  assert.equal(nextStructuredId('SMP', ['SMP-000001', 'SMP-000002']), 'SMP-000003');
  assert.equal(isValidStructuredId('SMP', 'SMP-000001'), true);
  assert.equal(isValidStructuredId('SMP', 'SMP-01'), false);
});

test('ESP32 serial parser extracts valid telemetry and flags out-of-range or missing sensors', () => {
  const validLine = JSON.stringify({
    ts: '2026-12-17T09:00:00Z',
    fw: 'ppsx-esp32-1.2.0',
    sht41: { t: 26.5, rh: 88.0 },
    ds18b20: { t: 23.4 },
    soil: { moist: 72.0, ph: 6.2, ec: 1.45 },
    as7341: { f1: 300, f2: 400, f3: 500, f4: 700, f5: 1200, f6: 800, f7: 650, f8: 550, clr: 3900, nir: 2400 },
    cal: { soilPh: 'CALIBRATED' },
  });
  const parsed = parseEsp32SerialLine(validLine);
  assert.equal(parsed.airTempC, 26.5);
  assert.equal(parsed.relativeHumidityPct, 88.0);
  assert.equal(parsed.soilEcDsM, 1.45);
  assert.equal(parsed.spectral?.nir, 2400);
  assert.equal(parsed.calibrationFlags.soilPh, 'CALIBRATED');
  assert.equal(parsed.qualityWarnings.length, 0);

  const missingLine = JSON.stringify({ sht41: { t: 28, rh: 120 } });
  const parsedBad = parseEsp32SerialLine(missingLine);
  assert.equal(evaluateQualityFlag('relativeHumidityPct', parsedBad.relativeHumidityPct), 'OUT_OF_RANGE');
  assert.equal(evaluateQualityFlag('soilPh', parsedBad.soilPh), 'MISSING_SENSOR');
  const readings = packetToSensorReadings('SMP-000099', parsedBad, 'ESP32_USB_SERIAL');
  const phReading = readings.find((r) => r.parameter === 'soilPh');
  assert.equal(phReading?.value, null);
  assert.equal(phReading?.qualityFlag, 'MISSING_SENSOR');
});

test('soil engine enforces missing rainfall warning and EC non-NPK disclaimer', () => {
  const rice = DEFAULT_BANGLADESH_CROPS[0];
  const res = assessSoilAndEnvironment(
    {
      airTempC: 25.0,
      relativeHumidityPct: 89.0,
      soilTempC: 23.0,
      soilMoisturePct: 76.0,
      soilPh: 6.0,
      soilEcDsM: 3.4,
      rainfallMm: null,
    },
    rice
  );
  assert.equal(res.salinityStress.status, 'HIGH_SALINITY_STRESS');
  assert.equal(res.diseaseConduciveEnv.conducive, true);
  assert.ok(res.missingDataWarnings.some((w) => w.includes('MISSING_RAINFALL_DATA')));
  assert.ok(res.scientificDisclaimers.some((d) => d.includes('NOT measure N, P, K')));
});

test('AS7341 spectral analysis blocks chlorophyll estimation unless SPAD calibrated', () => {
  const channels = {
    f1_415nm: 300,
    f2_445nm: 420,
    f3_480nm: 540,
    f4_515nm: 810,
    f5_555nm: 1350,
    f6_590nm: 900,
    f7_630nm: 750,
    f8_680nm: 675,
    clear: 4100,
    nir: 2700,
  };
  const uncalibrated = analyzeSpectralChannels(channels, null);
  assert.equal(uncalibrated.spadCalibrated, false);
  assert.equal(uncalibrated.estimatedSpad, null);
  assert.equal(uncalibrated.greenRedRatio, 2);

  const calibrated = analyzeSpectralChannels(channels, {
    id: 'CAL-SPAD-TEST',
    sensorId: 'AS7341-SPECTRAL',
    sensorName: 'AS7341',
    parameter: 'spad_chlorophyll_proxy',
    referenceInstrument: 'SPAD-502Plus',
    slope: 10,
    intercept: 4,
    rSquared: 0.94,
    calibratedAt: '2026-12-10T00:00:00Z',
    validUntil: '2027-03-10T00:00:00Z',
    status: 'CALIBRATED',
    notes: 'Test curve',
  });
  assert.equal(calibrated.spadCalibrated, true);
  assert.equal(calibrated.estimatedSpad, 44);
});

test('MLX90640 thermal stats detect hotspots accurately', () => {
  const matrix = generateDemoThermalMatrix(26.0, 31.5);
  assert.equal(matrix.length, 24 * 32);
  const stats = computeThermalStats(matrix, 24, 32, 27.0);
  assert.ok(stats.maxTempC > 30.0);
  assert.ok(stats.minTempC < 26.0);
  assert.ok(stats.anomalyPixelCount > 0);
});

test('RGBA pixel quality & HSV segmentation separate healthy green from necrotic tissue', () => {
  const w = 40;
  const h = 40;
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (x < 30) {
        // Healthy green leaf pixel
        buf[i] = 40;
        buf[i + 1] = 155;
        buf[i + 2] = 45;
      } else {
        // Necrotic brown lesion pixel
        buf[i] = 115;
        buf[i + 1] = 68;
        buf[i + 2] = 42;
      }
      buf[i + 3] = 255;
    }
  }
  const qual = analyzeRgbaQuality(buf, w, h);
  assert.equal(qual.status, 'LOW_RESOLUTION');
  const seg = segmentAbnormalTissueRgba(buf, w, h);
  assert.equal(seg.healthyGreenPct, 75);
  assert.equal(seg.abnormalTissuePct, 25);
});

test('Risk engine keeps MODEL NOT TRAINED probability null and separate from abnormal tissue %', () => {
  const rice = DEFAULT_BANGLADESH_CROPS[0];
  const soil = assessSoilAndEnvironment(
    { airTempC: 25, relativeHumidityPct: 89, soilTempC: 22, soilMoisturePct: 78, soilPh: 6.1, soilEcDsM: 1.4, rainfallMm: 0 },
    rice
  );
  const risk = synthesizeRiskAssessment({
    crop: rice,
    modelPrediction: {
      modelStatus: 'MODEL_NOT_TRAINED',
      modelId: 'NONE',
      modelVersion: 'N/A',
      predictedDisease: 'MODEL NOT TRAINED',
      diseaseProbabilityPct: null,
      pestDetected: 'MODEL NOT TRAINED',
      pestConfidencePct: null,
      alternativePossibilities: [],
      visibleSymptoms: [],
      uncertaintyStatus: 'HIGH_UNCERTAINTY',
      disclaimer: 'Not trained',
    },
    segmentation: {
      leafCoveragePct: 60,
      healthyGreenPct: 80,
      chlorosisYellowPct: 5,
      necrosisDarkPct: 15,
      abnormalTissuePct: 20,
      detectedRegions: [],
      methodNote: 'HSV',
    },
    soilAssessment: soil,
    thermalStats: null,
    spectralSummary: analyzeSpectralChannels(null, null),
    microscopyAnnotationsCount: 1,
    hasRgbImage: true,
    hasMicroscopyImage: false,
    rainfallMm: 0,
  });
  assert.equal(risk.diseaseProbabilityPct, null);
  assert.equal(risk.abnormalTissuePct, 20);
  assert.equal(getRiskBand(risk.diseaseRiskScore), risk.diseaseRiskBand);
  assert.ok(risk.missingInformation.some((m) => m.includes('MODEL NOT TRAINED')));
});

test('SQLite database persists farms, retains Field ID across crop changes, runs analysis, verifies, and backs up', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppsx-test-'));
  const db = new PpsxDatabase(process.cwd(), path.join(tmpDir, 'test.db'));
  db.paths.backupsDir = path.join(tmpDir, 'backups');
  fs.mkdirSync(db.paths.backupsDir, { recursive: true });

  try {
    const farm = db.createFarm({ name: 'Test Farm', district: 'Rajshahi', upazila: 'Paba', ownerName: 'Tester', areaHectares: 1.5, notes: '' });
    assert.ok(farm.id.startsWith('FRM-'));
    const field = db.createField({ farmId: farm.id, name: 'Plot 1', soilTexture: 'Loam', areaDecimals: 50, gpsCoordinates: '' });
    assert.ok(field.id.startsWith('FLD-'));

    // Same physical Field ID across two different crop cycles
    const cyc1 = db.createCropCycle({
      fieldId: field.id,
      cropId: 'CROP-POTATO',
      cropName: 'Potato',
      variety: 'Diamant',
      plantingDate: '2026-11-01',
      season: 'Rabi',
      status: 'HARVESTED',
    });
    const cyc2 = db.createCropCycle({
      fieldId: field.id,
      cropId: 'CROP-MAIZE',
      cropName: 'Maize',
      variety: 'BARI-9',
      plantingDate: '2027-02-01',
      season: 'Kharif-1',
      status: 'ACTIVE',
    });
    assert.equal(cyc1.fieldId, cyc2.fieldId);
    assert.notEqual(cyc1.id, cyc2.id);

    const evt = db.createSamplingEvent({
      cropCycleId: cyc2.id,
      eventDate: '2027-02-20',
      growthStage: 'Vegetative V4–V8',
      collectorName: 'QA Engineer',
      weatherNote: 'Clear',
      rainfallMm: null,
    });
    const pnt = db.createSamplingPoint({ eventId: evt.id, label: 'Center', zoneNote: '' });
    const smp = db.createSample({
      farmId: farm.id,
      fieldId: field.id,
      cropId: 'CROP-MAIZE',
      cropName: 'Maize',
      cropCycleId: cyc2.id,
      eventId: evt.id,
      pointId: pnt.id,
      growthStage: 'Vegetative V4–V8',
      sampleType: 'leaf',
      notes: 'Unit test sample',
      isDemo: 0,
    });

    const parsed = parseEsp32SerialLine(JSON.stringify({ sht41: { t: 25, rh: 85 }, soil: { moist: 60, ph: 6.4, ec: 1.2 } }));
    db.saveSensorReadings(packetToSensorReadings(smp.id, parsed, 'ESP32_USB_SERIAL', false));
    const analysis = db.runSampleDiagnosticAnalysis(smp.id, 'AUTOMATIC');
    assert.equal(analysis.modelPrediction.predictedDisease, 'MODEL NOT TRAINED');

    const ver = db.saveExpertVerification({
      sampleId: smp.id,
      analysisId: analysis.id,
      status: 'CONFIRMED',
      expertName: 'Dr. Test',
      confirmedDiagnosis: 'Healthy Tissue',
      severityLevel: 'None',
      referenceMethod: 'Visual + Microscopy',
      notes: 'Verified',
    });
    assert.equal(ver.eligibleForTraining, true);

    const csv = db.exportSamplesCsv();
    assert.ok(csv.includes(smp.id));

    const bkp = await db.createBackup();
    assert.ok(fs.existsSync(bkp.fullPath));
    assert.ok(bkp.sizeBytes > 0);

    // Save weather observation for sample and verify AI diagnostic pipeline integrates matched weather
    const st = findNearestWeatherStation('24.37, 88.70', 'Rajshahi');
    assert.equal(st.stationId, '41895');
    const wxComp = matchFieldAndStationWeather(
      { fieldAirTempC: 25, fieldRelativeHumidityPct: 85, fieldRainfallMm: null },
      {
        source: 'OPEN_METEO_NEAREST_STATION',
        airTempC: 22.8,
        relativeHumidityPct: 75.0,
        dewPointC: 23.5,
        rainfallCurrentMm: 0.4,
        rainfall24hMm: 8.2,
        windSpeedKmh: 9.5,
        surfacePressureHpa: 1012,
        cloudCoverPct: 60,
        solarRadiationWm2: 310,
        vpdKpa: 0.45,
      }
    );
    db.saveWeatherObservation({
      id: 'WX-TEST-1',
      sampleId: smp.id,
      farmId: farm.id,
      fieldId: field.id,
      stationId: st.stationId,
      stationName: st.stationName,
      stationDistrict: st.district,
      stationLat: st.lat,
      stationLon: st.lon,
      distanceKm: st.distanceKm,
      matchBasis: st.matchBasis,
      observedAt: '2027-02-20T06:00',
      fetchedAt: '2027-02-20T06:05:00Z',
      source: 'OPEN_METEO_NEAREST_STATION',
      airTempC: 22.8,
      relativeHumidityPct: 75.0,
      dewPointC: 23.5,
      rainfallCurrentMm: 0.4,
      rainfall24hMm: 8.2,
      windSpeedKmh: 9.5,
      surfacePressureHpa: 1012,
      cloudCoverPct: 60,
      solarRadiationWm2: 310,
      vpdKpa: 0.45,
      matchComparison: wxComp,
      rawPayload: null,
    });
    const analysisWithWx = db.runSampleDiagnosticAnalysis(smp.id, 'AUTOMATIC');
    assert.equal(analysisWithWx.weatherObservation?.stationId, '41895');
    assert.equal(analysisWithWx.weatherObservation?.matchComparison.rainfallSource, 'NEAREST_WEATHER_STATION');
    assert.ok(analysisWithWx.riskAssessment.evidence.some((e) => e.includes('Nearest BMD Weather Station')));
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Weather station lookup and laptop-to-station microclimate matching detect dew risk and divergence', () => {
  const coords = parseGpsCoordinates('24.6712° N, 89.4188° E');
  assert.ok(coords);
  assert.equal(Math.round(coords.lat), 25);

  const bogura = findNearestWeatherStation('24.6712° N, 89.4188° E', 'Bogura');
  assert.equal(bogura.stationId, '41883');
  assert.equal(bogura.matchBasis, 'FIELD_GPS');

  const cumilla = findNearestWeatherStation('', 'Cumilla');
  assert.equal(cumilla.stationId, '41933');
  assert.equal(cumilla.matchBasis, 'DISTRICT_CENTROID');

  const match = matchFieldAndStationWeather(
    { fieldAirTempC: 24.8, fieldRelativeHumidityPct: 91.0, fieldRainfallMm: null },
    {
      source: 'OPEN_METEO_NEAREST_STATION',
      airTempC: 22.0,
      relativeHumidityPct: 79.0,
      dewPointC: 23.2,
      rainfallCurrentMm: 0.0,
      rainfall24hMm: 12.4,
      windSpeedKmh: 16.2,
      surfacePressureHpa: 1011,
      cloudCoverPct: 80,
      solarRadiationWm2: 200,
      vpdKpa: 0.3,
    }
  );
  assert.equal(match.matchStatus, 'MICROCLIMATE_DIVERGENCE');
  assert.equal(match.airTempDeltaC, 2.8);
  assert.equal(match.humidityDeltaPct, 12);
  assert.equal(match.dewPointMarginC, 1.6);
  assert.equal(match.effectiveRainfall24hMm, 12.4);
  assert.equal(match.rainfallSource, 'NEAREST_WEATHER_STATION');
  assert.ok(match.flags.includes('ACTIVE_DEW_CONDENSATION_RISK'));
  assert.ok(match.flags.includes('ELEVATED_CANOPY_HUMIDITY_MICROCLIMATE'));
  assert.ok(match.flags.includes('STATION_RAINFALL_SUPPLEMENTED'));
  assert.ok(match.flags.includes('HIGH_SPORE_DISPERSAL_WIND'));
});

test('72h weather forecast trace detects favourable field conditions and upcoming disease/stress threats', () => {
  const rice = DEFAULT_BANGLADESH_CROPS[0];
  const hours72 = Array.from({ length: 72 }, (_, i) => ({
    time: `2026-12-18T${String(i % 24).padStart(2, '0')}:00`,
    tempC: i >= 12 && i < 28 ? 24.5 : 27.0,
    rhPct: i >= 12 && i < 28 ? 91.0 : 72.0,
    dewPointC: i >= 12 && i < 28 ? 23.8 : 20.0,
    rainMm: i >= 30 && i < 36 ? 2.5 : 0.0,
    windSpeedKmh: i >= 30 && i < 36 ? 16.5 : 7.0,
    vpdKpa: i >= 12 && i < 28 ? 0.28 : 0.95,
  }));

  const forecast = analyzeFavourableAndUpcomingThreats(
    rice,
    hours72,
    {
      source: 'OPEN_METEO_NEAREST_STATION',
      airTempC: 26.5,
      relativeHumidityPct: 74.0,
      dewPointC: 20.5,
      rainfallCurrentMm: 0,
      rainfall24hMm: 0,
      windSpeedKmh: 7.0,
      surfacePressureHpa: 1012,
      cloudCoverPct: 30,
      solarRadiationWm2: 500,
      vpdKpa: 0.9,
    },
    {
      airTempC: 26.5,
      relativeHumidityPct: 74.0,
      soilMoisturePct: 75.0,
      soilEcDsM: 1.2,
      soilPh: 6.1,
    }
  );

  assert.equal(forecast.overallConditionStatus, 'HIGH_THREAT_IMMINENT');
  assert.ok(forecast.favourableIndicators.some((f) => f.includes('optimal envelope')));
  assert.ok(forecast.upcomingThreats.some((t) => t.id === 'THREAT-LEAF-WETNESS' && t.onsetWindow === 'WITHIN_12_24H'));
  assert.ok(forecast.upcomingThreats.some((t) => t.id === 'THREAT-RAIN-SPLASH' && t.onsetWindow === 'WITHIN_24_48H'));

  const favourableClear = analyzeFavourableAndUpcomingThreats(
    rice,
    Array.from({ length: 24 }, (_, i) => ({
      time: `2026-12-18T${String(i).padStart(2, '0')}:00`,
      tempC: 26.0,
      rhPct: 68.0,
      dewPointC: 19.0,
      rainMm: 0.0,
      windSpeedKmh: 6.0,
      vpdKpa: 1.0,
    })),
    {
      source: 'OPEN_METEO_NEAREST_STATION',
      airTempC: 26.0,
      relativeHumidityPct: 68.0,
      dewPointC: 19.0,
      rainfallCurrentMm: 0,
      rainfall24hMm: 0,
      windSpeedKmh: 6.0,
      surfacePressureHpa: 1012,
      cloudCoverPct: 10,
      solarRadiationWm2: 600,
      vpdKpa: 1.0,
    },
    { airTempC: 26.0, relativeHumidityPct: 68.0, soilMoisturePct: 75.0, soilEcDsM: 1.2, soilPh: 6.1 }
  );
  assert.equal(favourableClear.overallConditionStatus, 'FAVOURABLE_LOW_THREAT');
  assert.equal(favourableClear.upcomingThreats.length, 0);
});

test('Combined abnormality engine merges Device Model/Sensors with Weather Station & 72h Forecast threats', () => {
  const rice = DEFAULT_BANGLADESH_CROPS[0];
  const soil = assessSoilAndEnvironment(
    { airTempC: 26, relativeHumidityPct: 90, soilTempC: 23, soilMoisturePct: 75, soilPh: 6.1, soilEcDsM: 3.4, rainfallMm: 0 },
    rice
  );
  const items = detectCombinedAbnormalities({
    crop: rice,
    modelPrediction: {
      modelStatus: 'MODEL_NOT_TRAINED',
      modelId: 'NONE',
      modelVersion: 'N/A',
      predictedDisease: 'MODEL NOT TRAINED',
      diseaseProbabilityPct: null,
      pestDetected: 'MODEL NOT TRAINED',
      pestConfidencePct: null,
      alternativePossibilities: [],
      visibleSymptoms: [],
      uncertaintyStatus: 'HIGH_UNCERTAINTY',
      disclaimer: 'Not trained',
    },
    segmentation: {
      leafCoveragePct: 70,
      healthyGreenPct: 78,
      chlorosisYellowPct: 10,
      necrosisDarkPct: 12,
      abnormalTissuePct: 22,
      detectedRegions: [{ xPct: 10, yPct: 10, wPct: 20, hPct: 20, severity: 'High' }],
      methodNote: 'HSV',
    },
    soilAssessment: soil,
    thermalStats: null,
    spectralSummary: analyzeSpectralChannels(null, null),
    weatherObservation: {
      id: 'WX-1',
      sampleId: 'SMP-1',
      farmId: 'FRM-1',
      fieldId: 'FLD-1',
      stationId: '41883',
      stationName: 'Bogura BMD Observatory',
      stationDistrict: 'Bogura',
      stationLat: 24.84,
      stationLon: 89.37,
      distanceKm: 5.0,
      matchBasis: 'FIELD_GPS',
      observedAt: '2026-12-18T06:00',
      fetchedAt: '2026-12-18T06:05:00Z',
      source: 'OPEN_METEO_NEAREST_STATION',
      airTempC: 23.0,
      relativeHumidityPct: 78.0,
      dewPointC: 24.5,
      rainfallCurrentMm: 0,
      rainfall24hMm: 5.0,
      windSpeedKmh: 16.0,
      surfacePressureHpa: 1012,
      cloudCoverPct: 50,
      solarRadiationWm2: 300,
      vpdKpa: 0.4,
      matchComparison: {
        matchStatus: 'MICROCLIMATE_DIVERGENCE',
        fieldAirTempC: 26,
        fieldRelativeHumidityPct: 90,
        fieldRainfallMm: 0,
        airTempDeltaC: 3.0,
        humidityDeltaPct: 12.0,
        dewPointMarginC: 1.5,
        effectiveRainfall24hMm: 0,
        rainfallSource: 'FIELD_GAUGE',
        flags: ['ACTIVE_DEW_CONDENSATION_RISK', 'HIGH_SPORE_DISPERSAL_WIND'],
        summary: 'Divergence detected.',
      },
      forecastSummary: {
        overallConditionStatus: 'HIGH_THREAT_IMMINENT',
        favourableIndicators: [],
        unfavourableStressors: ['High canopy RH'],
        forecast72hHours: [],
        upcomingThreats: [
          {
            id: 'THREAT-LEAF-WETNESS',
            title: 'Upcoming Fungal / Oomycete Sporulation & Leaf-Wetness Threat',
            category: 'LEAF_WETNESS',
            onsetWindow: 'IMMEDIATE',
            severity: 'High',
            conduciveHours: 14,
            peakHourIso: '2026-12-18T12:00',
            candidatePathogens: ['Rice Blast'],
            triggerSummary: '14h wet window.',
            recommendedAction: 'Scout leaves.',
          },
        ],
        summary: 'Threat imminent.',
      },
    },
    images: [],
    sensorValues: {
      airTempC: 26,
      relativeHumidityPct: 90,
      soilTempC: 23,
      soilMoisturePct: 75,
      soilPh: 6.1,
      soilEcDsM: 3.4,
    },
  });

  assert.ok(items.some((x) => x.source === 'DEVICE_MODEL'));
  assert.ok(items.some((x) => x.source === 'OPTICAL_THERMAL'));
  assert.ok(items.some((x) => x.source === 'DEVICE_SENSOR' && x.id === 'ABN-SOIL-EC'));
  assert.ok(items.some((x) => x.source === 'WEATHER_STATION' && x.id === 'ABN-WX-DEW'));
  assert.ok(items.some((x) => x.source === 'UPCOMING_FORECAST'));
});

test('Bangladesh catalog includes all 8 divisions, 64 districts, Upazila station lookup, and custom Upazila persistence', async () => {
  const {
    BANGLADESH_DIVISIONS,
    BANGLADESH_DISTRICTS,
    getDistrictsByDivision,
    getUpazilasByDistrict,
  } = await import('./bangladeshLocations');

  assert.equal(BANGLADESH_DIVISIONS.length, 8);
  assert.equal(BANGLADESH_DISTRICTS.length, 64);
  assert.equal(getDistrictsByDivision('Dhaka').length, 13);
  assert.equal(getDistrictsByDivision('Chattogram').length, 11);
  assert.ok(getUpazilasByDistrict('Bogura').some((u) => u.name === 'Sherpur'));
  assert.ok(getUpazilasByDistrict('Sylhet').some((u) => u.name === 'Sylhet Sadar'));

  const teknaf = findNearestWeatherStation(null, "Cox's Bazar", 'Teknaf', 'Chattogram');
  assert.equal(teknaf.stationId, '41998');
  assert.equal(teknaf.matchBasis, 'UPAZILA_COORDS');

  const sreemangal = findNearestWeatherStation(null, 'Moulvibazar', 'Sreemangal', 'Sylhet');
  assert.equal(sreemangal.stationId, '41915');

  const bogura = findNearestWeatherStation(null, 'Bogura', 'Sherpur', 'Rajshahi');
  assert.equal(bogura.stationId, '41883');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppsx-loc-'));
  const db = new PpsxDatabase(process.cwd(), path.join(tmpDir, 'test.db'));
  try {
    const saved = db.saveCustomUpazila({
      name: 'Char Fashion Agri Block',
      district: 'Bhola',
      division: 'Barishal',
      lat: 22.19,
      lon: 90.75,
    });
    assert.equal(saved.district, 'Bhola');
    const st = db.resolveNearestStationForLocation({
      division: 'Barishal',
      district: 'Bhola',
      upazila: 'Char Fashion Agri Block',
    });
    assert.equal(st.stationId, '41963');
    assert.equal(st.matchBasis, 'FIELD_GPS');
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Master Upgrade: 19 Bangladesh crops, knowledge base, Leaf Wetness & RS485 Soil EC protocol', async () => {
  const { DEFAULT_DISEASE_KNOWLEDGE_BASE } = await import('./diseaseKnowledgeBase');
  assert.ok(DEFAULT_BANGLADESH_CROPS.length >= 19);
  assert.ok(DEFAULT_BANGLADESH_CROPS.some((c) => c.id === 'CROP-ONION'));
  assert.ok(DEFAULT_BANGLADESH_CROPS.some((c) => c.id === 'CROP-BANANA'));
  assert.ok(DEFAULT_BANGLADESH_CROPS.some((c) => c.id === 'CROP-PULSES'));
  assert.ok(DEFAULT_DISEASE_KNOWLEDGE_BASE.some((k) => k.bioticOrAbiotic === 'BIOTIC'));
  assert.ok(DEFAULT_DISEASE_KNOWLEDGE_BASE.some((k) => k.bioticOrAbiotic === 'ABIOTIC'));

  const packet = parseEsp32SerialLine(
    JSON.stringify({
      deviceId: 'PPSX-ESP32-V1',
      transport: 'USB_SERIAL',
      ts: '2026-12-18T06:00:00Z',
      sht41: { t: 25.4, rh: 88.0 },
      ds18b20: { t: 23.0 },
      soil: { moist: 72.0, ph: 6.1 },
      rs485Ec: { ec: 1.65 },
      leafWetness: { pct: 68.5 },
      sources: { soilEcDsM: 'RS485_MODBUS' },
      cal: { soilEcDsM: 'CALIBRATED', leafWetnessPct: 'CALIBRATED' },
    })
  );
  assert.equal(packet.soilEcDsM, 1.65);
  assert.equal(packet.leafWetnessPct, 68.5);
  const readings = packetToSensorReadings('SMP-000001', packet, 'ESP32_USB_SERIAL');
  const ecRow = readings.find((r) => r.parameter === 'soilEcDsM');
  const wetRow = readings.find((r) => r.parameter === 'leafWetnessPct');
  assert.equal(ecRow?.method, 'RS485_MODBUS');
  assert.equal(wetRow?.value, 68.5);
});

test('Master Upgrade: Weather station connectors validate SSRF and normalize CSV/Serial/Modbus feeds', async () => {
  const {
    validateSafeExternalWeatherUrl,
    parseWeatherCsvText,
    parseSerialOrModbusStationFrame,
  } = await import('./weatherConnectors');

  assert.equal(validateSafeExternalWeatherUrl('http://127.0.0.1:8080/wx').valid, false);
  assert.equal(validateSafeExternalWeatherUrl('http://192.168.1.50/api').valid, false);
  assert.equal(validateSafeExternalWeatherUrl('http://localhost:3000').valid, false);
  assert.equal(validateSafeExternalWeatherUrl('https://api.open-meteo.com/v1/forecast').valid, true);

  const csvObs = parseWeatherCsvText(
    'timestamp,stationId,airTempC,relativeHumidityPct,rainfall24hMm,windSpeedKmh,windDirectionDeg,solarRadiationWm2,pressureHpa\n2026-12-18T06:00:00Z,CSV-01,25.6,82.5,4.2,9.8,145,420,1012'
  );
  assert.equal(csvObs.stationId, 'CSV-01');
  assert.equal(csvObs.telemetry.airTempC, 25.6);
  assert.equal(csvObs.windDirectionDeg, 145);

  const modbusObs = parseSerialOrModbusStationFrame('ID=MB-01;T=27.2;RH=78.5;WIND=11.0;WDIR=180', 'MODBUS');
  assert.equal(modbusObs.telemetry.source, 'MODBUS_STATION');
  assert.equal(modbusObs.telemetry.airTempC, 27.2);
});

test('Master Upgrade: 6-stage validation preserves raw values & gates faulty data; fusion avoids averaging and enforces time-series leaf wetness', async () => {
  const { runMultiSourceValidation } = await import('./validationEngine');
  const { runIntelligentDataFusion, computeLeafWetnessDuration } = await import('./fusionEngine');

  const sample = {
    id: 'SMP-000777',
    farmId: 'FRM-0001',
    fieldId: 'FLD-0001',
    cropId: 'CROP-RICE-BORO',
    cropName: 'Rice (Boro)',
    cropCycleId: 'CYC-0001',
    eventId: 'EVT-0001',
    pointId: 'PNT-001',
    growthStage: 'Tillering',
    sampleType: 'leaf' as const,
    collectedAt: '2026-12-18T06:00:00Z',
    status: 'COLLECTED' as const,
    notes: '',
    isDemo: 0,
  };

  // Range violation must preserve raw value (135%) and block automatic mode
  const badReadings = [
    {
      sampleId: sample.id,
      recordedAt: '2026-12-18T06:00:00Z',
      sensorId: 'SHT41-AIR-RH',
      parameter: 'relativeHumidityPct',
      value: 135,
      unit: '%',
      method: 'ESP32_USB_SERIAL' as const,
      calibrationStatus: 'CALIBRATED' as const,
      qualityFlag: 'OUT_OF_RANGE' as const,
    },
    {
      sampleId: sample.id,
      recordedAt: '2026-12-18T06:00:00Z',
      sensorId: 'SHT41-AIR-TEMP',
      parameter: 'airTempC',
      value: 26,
      unit: '°C',
      method: 'ESP32_USB_SERIAL' as const,
      calibrationStatus: 'CALIBRATED' as const,
      qualityFlag: 'VALID' as const,
    },
  ];

  const badVal = runMultiSourceValidation({
    sample,
    fieldCoordinates: '24.84, 89.37',
    readings: badReadings,
    images: [],
    calibrations: [],
    weatherObservation: null,
    thermalStats: null,
    referenceTimeIso: '2026-12-18T06:05:00Z',
  });
  assert.equal(badVal.autoDiagnosisGatePassed, false);
  assert.equal(badVal.provenanceRecords.find((p) => p.measurementType === 'relativeHumidityPct')?.rawValue, 135);

  // Leaf wetness duration: 1 reading blocked, >=2 readings >=15min computes duration
  const singleWet = computeLeafWetnessDuration([
    {
      sampleId: sample.id,
      recordedAt: '2026-12-18T06:00:00Z',
      sensorId: 'CAP-LEAF-WETNESS',
      parameter: 'leafWetnessPct',
      value: 75,
      unit: '%',
      method: 'ESP32_USB_SERIAL',
      calibrationStatus: 'CALIBRATED',
      qualityFlag: 'VALID',
    },
  ]);
  assert.equal(singleWet.status, 'INSUFFICIENT_TIME_SERIES_FOR_DURATION');
  assert.equal(singleWet.continuousWetnessHours, null);

  const multiWet = computeLeafWetnessDuration([
    {
      sampleId: sample.id,
      recordedAt: '2026-12-18T04:00:00Z',
      sensorId: 'CAP-LEAF-WETNESS',
      parameter: 'leafWetnessPct',
      value: 70,
      unit: '%',
      method: 'ESP32_USB_SERIAL',
      calibrationStatus: 'CALIBRATED',
      qualityFlag: 'VALID',
    },
    {
      sampleId: sample.id,
      recordedAt: '2026-12-18T06:00:00Z',
      sensorId: 'CAP-LEAF-WETNESS',
      parameter: 'leafWetnessPct',
      value: 80,
      unit: '%',
      method: 'ESP32_USB_SERIAL',
      calibrationStatus: 'CALIBRATED',
      qualityFlag: 'VALID',
    },
  ]);
  assert.equal(multiWet.status, 'MEASURED_DURATION');
  assert.equal(multiWet.continuousWetnessHours, 2.0);

  // Source-aware fusion preserves Station Ambient vs Field Canopy conflicts without averaging
  const goodReadings = [
    {
      sampleId: sample.id,
      recordedAt: '2026-12-18T06:00:00Z',
      sensorId: 'SHT41-AIR-TEMP',
      parameter: 'airTempC',
      value: 28.5,
      unit: '°C',
      method: 'ESP32_USB_SERIAL' as const,
      calibrationStatus: 'CALIBRATED' as const,
      qualityFlag: 'VALID' as const,
    },
    {
      sampleId: sample.id,
      recordedAt: '2026-12-18T06:00:00Z',
      sensorId: 'SHT41-AIR-RH',
      parameter: 'relativeHumidityPct',
      value: 91.0,
      unit: '%',
      method: 'ESP32_USB_SERIAL' as const,
      calibrationStatus: 'CALIBRATED' as const,
      qualityFlag: 'VALID' as const,
    },
  ];
  const goodVal = runMultiSourceValidation({
    sample,
    fieldCoordinates: '24.84, 89.37',
    readings: goodReadings,
    images: [],
    calibrations: [],
    weatherObservation: {
      id: 'WX-FUS',
      sampleId: sample.id,
      farmId: 'FRM-0001',
      fieldId: 'FLD-0001',
      stationId: '41883',
      stationName: 'Bogura',
      stationDistrict: 'Bogura',
      stationLat: 24.84,
      stationLon: 89.37,
      distanceKm: 4.5,
      matchBasis: 'FIELD_GPS',
      observedAt: '2026-12-18T06:00:00Z',
      fetchedAt: '2026-12-18T06:01:00Z',
      source: 'OPEN_METEO_NEAREST_STATION',
      airTempC: 24.0,
      relativeHumidityPct: 76.0,
      dewPointC: 20.0,
      rainfallCurrentMm: null,
      rainfall24hMm: null,
      windSpeedKmh: null,
      surfacePressureHpa: 1012,
      cloudCoverPct: 40,
      solarRadiationWm2: null,
      vpdKpa: 0.7,
      matchComparison: {
        matchStatus: 'MICROCLIMATE_DIVERGENCE',
        fieldAirTempC: 28.5,
        fieldRelativeHumidityPct: 91.0,
        fieldRainfallMm: null,
        airTempDeltaC: 4.5,
        humidityDeltaPct: 15.0,
        dewPointMarginC: 8.5,
        effectiveRainfall24hMm: null,
        rainfallSource: 'MISSING',
        flags: [],
        summary: 'Divergent',
      },
    },
    thermalStats: null,
    referenceTimeIso: '2026-12-18T06:05:00Z',
  });

  const fusion = runIntelligentDataFusion({
    readings: goodReadings,
    rainfallEventMm: null,
    images: [],
    thermalStats: null,
    weatherObservation: {
      id: 'WX-FUS',
      sampleId: sample.id,
      farmId: 'FRM-0001',
      fieldId: 'FLD-0001',
      stationId: '41883',
      stationName: 'Bogura',
      stationDistrict: 'Bogura',
      stationLat: 24.84,
      stationLon: 89.37,
      distanceKm: 4.5,
      matchBasis: 'FIELD_GPS',
      observedAt: '2026-12-18T06:00:00Z',
      fetchedAt: '2026-12-18T06:01:00Z',
      source: 'OPEN_METEO_NEAREST_STATION',
      airTempC: 24.0,
      relativeHumidityPct: 76.0,
      dewPointC: 20.0,
      rainfallCurrentMm: null,
      rainfall24hMm: null,
      windSpeedKmh: null,
      surfacePressureHpa: 1012,
      cloudCoverPct: 40,
      solarRadiationWm2: null,
      vpdKpa: 0.7,
      matchComparison: {
        matchStatus: 'MICROCLIMATE_DIVERGENCE',
        fieldAirTempC: 28.5,
        fieldRelativeHumidityPct: 91.0,
        fieldRainfallMm: null,
        airTempDeltaC: 4.5,
        humidityDeltaPct: 15.0,
        dewPointMarginC: 8.5,
        effectiveRainfall24hMm: null,
        rainfallSource: 'MISSING',
        flags: [],
        summary: 'Divergent',
      },
    },
    validationSummary: goodVal,
  });

  assert.equal(fusion.preservedMeasurements.stationAmbientAirTempC, 24.0);
  assert.equal(fusion.preservedMeasurements.canopyMicroclimateAirTempC, 28.5);
  assert.ok(fusion.conflicts.some((c) => c.id === 'CONF-AIR-TEMP'));
  assert.ok(fusion.missingDataItems.some((m) => m.includes('RAINFALL_NOT_RECORDED')));
  assert.ok(fusion.missingDataItems.some((m) => m.includes('WIND_SPEED_MISSING')));
});

test('Master Upgrade: Differential diagnosis inconclusive gate, chemical pesticide safety gate & 17-section PDF report', async () => {
  const { generateDifferentialDiagnosis, generateProtectionDecisionPlan } = await import('./differentialDiagnosis');
  const { buildSamplePdfBuffer } = await import('../../server/pdfReport');
  const rice = DEFAULT_BANGLADESH_CROPS[0];

  const soil = assessSoilAndEnvironment(
    { airTempC: 25.0, relativeHumidityPct: 89.0, soilTempC: 22.0, soilMoisturePct: 75.0, soilPh: 6.1, soilEcDsM: 1.2, rainfallMm: null },
    rice
  );
  const risk = synthesizeRiskAssessment({
    crop: rice,
    modelPrediction: {
      modelStatus: 'MODEL_NOT_TRAINED',
      modelId: 'NONE',
      modelVersion: 'N/A',
      predictedDisease: 'MODEL NOT TRAINED',
      diseaseProbabilityPct: null,
      pestDetected: 'MODEL NOT TRAINED',
      pestConfidencePct: null,
      alternativePossibilities: [],
      visibleSymptoms: [],
      uncertaintyStatus: 'HIGH_UNCERTAINTY',
      disclaimer: 'Not trained',
    },
    segmentation: null,
    soilAssessment: soil,
    thermalStats: null,
    spectralSummary: analyzeSpectralChannels(null, null),
    microscopyAnnotationsCount: 0,
    hasRgbImage: false,
    hasMicroscopyImage: false,
    rainfallMm: null,
  });

  const diff = generateDifferentialDiagnosis({
    sample: {
      id: 'SMP-000888',
      farmId: 'FRM-0001',
      fieldId: 'FLD-0001',
      cropId: rice.id,
      cropName: rice.name,
      cropCycleId: 'CYC-0001',
      eventId: 'EVT-0001',
      pointId: 'PNT-001',
      growthStage: 'Tillering',
      sampleType: 'leaf',
      collectedAt: '2026-12-18T06:00:00Z',
      status: 'COLLECTED',
      notes: '',
      isDemo: 0,
    },
    crop: rice,
    modelPrediction: {
      modelStatus: 'MODEL_NOT_TRAINED',
      modelId: 'NONE',
      modelVersion: 'N/A',
      predictedDisease: 'MODEL NOT TRAINED',
      diseaseProbabilityPct: null,
      pestDetected: 'MODEL NOT TRAINED',
      pestConfidencePct: null,
      alternativePossibilities: [],
      visibleSymptoms: [],
      uncertaintyStatus: 'HIGH_UNCERTAINTY',
      disclaimer: 'Not trained',
    },
    segmentation: null,
    soilAssessment: soil,
    thermalStats: null,
    images: [],
    fusionResult: {
      fusedAt: '2026-12-18T06:00:00Z',
      dataQualityScore: 80,
      spatialRelevanceScore: 85,
      sourceReliability: { weatherStationWeight: 0, fieldDeviceWeight: 0.9, opticalImagingWeight: 0 },
      preservedMeasurements: {
        stationAmbientAirTempC: null,
        canopyMicroclimateAirTempC: 25.0,
        stationAmbientRhPct: null,
        canopyMicroclimateRhPct: 89.0,
        soilTempC: 22.0,
        soilMoisturePct: 75.0,
        soilPh: 6.1,
        soilEcDsM: 1.2,
        leafWetnessPct: null,
        thermalCanopyMeanC: null,
      },
      leafWetnessDuration: {
        sampleCount: 0,
        observationSpanHours: null,
        continuousWetnessHours: null,
        status: 'NOT_MEASURED',
        note: 'Not measured',
      },
      conflicts: [],
      missingDataItems: [],
      fusionNarrative: 'Summary',
    },
    riskAssessment: risk,
    weatherObservation: null,
    verification: null,
  });

  // Without specimen images or microscopy annotations, diagnosis MUST trigger INCONCLUSIVE and withhold chemicals
  assert.equal(diff.inconclusive, true);
  assert.equal(diff.inconclusiveBanner, 'INCONCLUSIVE – ADDITIONAL DATA OR CONFIRMATION REQUIRED.');

  const plan = generateProtectionDecisionPlan({
    crop: rice,
    differential: diff,
    soilAssessment: soil,
    verification: null,
  });
  assert.equal(plan.chemicalGuidance.allowedToRecommend, false);
  assert.ok(plan.chemicalGuidance.guidanceText.includes('NOT RECOMMENDED'));

  // 17-Section PDF smoke test on seeded SQLite demo sample
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppsx-pdf-'));
  const db = new PpsxDatabase(process.cwd(), path.join(tmpDir, 'test.db'));
  try {
    const pdfBuf = await buildSamplePdfBuffer(db, 'SMP-000001', process.cwd());
    assert.ok(pdfBuf.subarray(0, 4).toString() === '%PDF');
    assert.ok(pdfBuf.length > 2000);
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
