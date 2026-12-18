import { SpectralAnalysisSummary } from './spectralThermal';
import {
  AbnormalityItem,
  CropReference,
  ImageAsset,
  ModelPredictionResult,
  SegmentationMetrics,
  SoilAssessmentResult,
  ThermalMatrixStats,
  WeatherObservationRecord,
} from './types';

export interface AbnormalitySynthesisInput {
  crop: CropReference;
  modelPrediction: ModelPredictionResult;
  segmentation: SegmentationMetrics | null;
  soilAssessment: SoilAssessmentResult;
  thermalStats: ThermalMatrixStats | null;
  spectralSummary: SpectralAnalysisSummary;
  weatherObservation: WeatherObservationRecord | null;
  images: ImageAsset[];
  sensorValues: {
    airTempC: number | null;
    relativeHumidityPct: number | null;
    soilTempC: number | null;
    soilMoisturePct: number | null;
    soilPh: number | null;
    soilEcDsM: number | null;
  };
}

/**
 * Unified Plant & Environment Abnormality Matrix.
 * Aggregates every detected plant/soil/microclimate abnormality separately by origin:
 * (1) Device ML Model & Hardware Sensors (ESP32, AS7341, MLX90640, USB Microscope)
 * (2) Nearest Weather Station & 72h Upcoming Disease/Stress Forecast Trace.
 */
export function detectCombinedAbnormalities(input: AbnormalitySynthesisInput): AbnormalityItem[] {
  const items: AbnormalityItem[] = [];
  const { crop, modelPrediction, segmentation, soilAssessment, thermalStats, spectralSummary, weatherObservation, images, sensorValues } = input;

  // 1. Device ML Model Status / Prediction
  if (modelPrediction.modelStatus === 'MODEL_NOT_TRAINED') {
    items.push({
      id: 'ABN-MODEL-UNTRAINED',
      source: 'DEVICE_MODEL',
      sourceLabel: 'Device AI Model',
      title: `Crop Classifier Weights Not Loaded (${crop.name})`,
      severity: 'Info',
      measuredValue: 'MODEL NOT TRAINED',
      expectedThreshold: 'Validated PyTorch/YOLO Weights',
      detail: 'Disease probability is withheld until an expert-verified crop model is trained. Visual & sensor abnormalities below remain empirically measured.',
    });
  } else if (modelPrediction.diseaseProbabilityPct !== null && modelPrediction.diseaseProbabilityPct >= 30) {
    items.push({
      id: 'ABN-MODEL-DISEASE',
      source: 'DEVICE_MODEL',
      sourceLabel: 'Device AI Model',
      title: `AI Classifier Signal: ${modelPrediction.predictedDisease}`,
      severity: modelPrediction.diseaseProbabilityPct >= 75 ? 'Critical' : 'High',
      measuredValue: `${modelPrediction.diseaseProbabilityPct.toFixed(1)}% confidence`,
      expectedThreshold: '< 30% healthy baseline',
      detail: modelPrediction.disclaimer,
    });
  }

  // 2. Optical HSV Tissue Segmentation
  if (segmentation && segmentation.abnormalTissuePct >= 3) {
    items.push({
      id: 'ABN-OPTICAL-SEG',
      source: 'OPTICAL_THERMAL',
      sourceLabel: 'Device Camera / HSV Segmentation',
      title: 'Abnormal Leaf Tissue (Chlorosis + Necrosis)',
      severity:
        segmentation.abnormalTissuePct >= 25
          ? 'Critical'
          : segmentation.abnormalTissuePct >= 12
          ? 'High'
          : 'Moderate',
      measuredValue: `${segmentation.abnormalTissuePct}% abnormal (${segmentation.necrosisDarkPct}% necrotic, ${segmentation.chlorosisYellowPct}% chlorotic)`,
      expectedThreshold: '< 3.0% normal leaf area',
      detail: `${segmentation.detectedRegions.length} lesion zone(s) localized via colorimetric segmentation.`,
    });
  }

  // 3. USB Microscopy Morphological Annotations
  const allAnnotations = images.flatMap((im) => im.annotationsJson || []);
  if (allAnnotations.length > 0) {
    const labels = Array.from(new Set(allAnnotations.map((a) => a.label))).join(', ');
    items.push({
      id: 'ABN-MIC-ANNOTATIONS',
      source: 'OPTICAL_THERMAL',
      sourceLabel: 'USB Digital Microscope',
      title: `Microscopic / Morphological Structures Logged (${allAnnotations.length})`,
      severity: allAnnotations.some((a) => a.label.includes('eggs') || a.label.includes('Larvae') || a.label.includes('hyphae'))
        ? 'High'
        : 'Moderate',
      measuredValue: labels,
      expectedThreshold: '0 pathogenic/pest structures',
      detail: allAnnotations.map((a) => `${a.label}${a.note ? ` (${a.note})` : ''}`).join(' · '),
    });
  }

  // 4. MLX90640 Thermal Camera Anomalies
  if (thermalStats && (thermalStats.anomalyPixelCount > 0 || (thermalStats.deltaLeafAmbientC ?? 0) > 1.5)) {
    items.push({
      id: 'ABN-THERMAL-MLX',
      source: 'OPTICAL_THERMAL',
      sourceLabel: 'MLX90640 Thermal Array',
      title: 'Leaf Surface Thermal Hotspot / Transpiration Anomaly',
      severity: thermalStats.anomalyPixelCount >= 12 || (thermalStats.deltaLeafAmbientC ?? 0) >= 2.5 ? 'High' : 'Moderate',
      measuredValue: `${thermalStats.anomalyPixelCount} anomaly px · Max ${thermalStats.maxTempC}°C (ΔT ${thermalStats.deltaLeafAmbientC ?? 'N/A'}°C)`,
      expectedThreshold: `≤ ${thermalStats.anomalyThresholdC}°C threshold`,
      detail: 'Localized leaf heating often accompanies stomatal closure, vascular blockage, or early focal necrosis.',
    });
  }

  // 5. AS7341 Multispectral Optical Ratio Check
  if (spectralSummary.hasData && spectralSummary.greenRedRatio !== null && spectralSummary.greenRedRatio < 1.25) {
    items.push({
      id: 'ABN-SPECTRAL-AS7341',
      source: 'DEVICE_SENSOR',
      sourceLabel: 'AS7341 Multispectral Sensor',
      title: 'Reduced Green-to-Red Reflectance Ratio (555nm / 680nm)',
      severity: spectralSummary.greenRedRatio < 1.0 ? 'High' : 'Moderate',
      measuredValue: `555/680nm = ${spectralSummary.greenRedRatio} · NIR/680nm = ${spectralSummary.nirRedEdgeRatio ?? 'N/A'}`,
      expectedThreshold: '555/680nm ≥ 1.25 healthy canopy',
      detail: 'Lower green-to-red ratio reflects reduced chlorophyll reflectance or expanding yellowing/lesions.',
    });
  }

  // 6. ESP32 Soil & Root-Zone Hardware Sensor Abnormalities
  if (soilAssessment.moistureStress.severity >= 20) {
    items.push({
      id: 'ABN-SOIL-MOIST',
      source: 'DEVICE_SENSOR',
      sourceLabel: 'ESP32 Soil Moisture Sensor',
      title: `Soil Moisture Abnormality (${soilAssessment.moistureStress.status})`,
      severity: soilAssessment.moistureStress.severity >= 60 ? 'High' : 'Moderate',
      measuredValue: `${sensorValues.soilMoisturePct ?? 'N/A'}%`,
      expectedThreshold: `${crop.moistureMinPct}–${crop.moistureMaxPct}%`,
      detail: soilAssessment.moistureStress.detail,
    });
  }
  if (soilAssessment.salinityStress.severity >= 20) {
    items.push({
      id: 'ABN-SOIL-EC',
      source: 'DEVICE_SENSOR',
      sourceLabel: 'ESP32 Soil EC Probe',
      title: `Soil Salinity Stress (${soilAssessment.salinityStress.status})`,
      severity: soilAssessment.salinityStress.severity >= 60 ? 'Critical' : 'Moderate',
      measuredValue: `${sensorValues.soilEcDsM ?? 'N/A'} dS/m`,
      expectedThreshold: `≤ ${crop.ecOptimalMaxDsM} dS/m`,
      detail: soilAssessment.salinityStress.detail,
    });
  }
  if (soilAssessment.phLimitation.severity >= 20) {
    items.push({
      id: 'ABN-SOIL-PH',
      source: 'DEVICE_SENSOR',
      sourceLabel: 'ESP32 Soil pH Probe',
      title: `Soil pH Limitation (${soilAssessment.phLimitation.status})`,
      severity: soilAssessment.phLimitation.severity >= 60 ? 'High' : 'Moderate',
      measuredValue: `${sensorValues.soilPh ?? 'N/A'} pH`,
      expectedThreshold: `${crop.phMin}–${crop.phMax} pH`,
      detail: soilAssessment.phLimitation.detail,
    });
  }
  if (soilAssessment.temperatureStress.severity >= 20) {
    items.push({
      id: 'ABN-SOIL-AIR-TEMP',
      source: 'DEVICE_SENSOR',
      sourceLabel: 'ESP32 SHT41 / DS18B20',
      title: 'Thermal Stress Measured at Plot',
      severity: soilAssessment.temperatureStress.severity >= 55 ? 'High' : 'Moderate',
      measuredValue: `Air ${sensorValues.airTempC ?? 'N/A'}°C · Soil ${sensorValues.soilTempC ?? 'N/A'}°C`,
      expectedThreshold: `Air ${crop.airTempMinC}–${crop.airTempMaxC}°C · Soil ${crop.soilTempMinC}–${crop.soilTempMaxC}°C`,
      detail: soilAssessment.temperatureStress.detail,
    });
  }
  if (soilAssessment.diseaseConduciveEnv.conducive) {
    items.push({
      id: 'ABN-DEVICE-CONDUCIVE-RH',
      source: 'DEVICE_SENSOR',
      sourceLabel: 'ESP32 SHT41 Microclimate',
      title: 'Disease-Conducive Canopy Humidity Detected on Device',
      severity: 'High',
      measuredValue: `${sensorValues.relativeHumidityPct ?? 'N/A'}% RH`,
      expectedThreshold: `< ${crop.rhConduciveDiseasePct}% RH threshold`,
      detail: soilAssessment.diseaseConduciveEnv.detail,
    });
  }

  // 7. Nearest Weather Station & Microclimate Divergence Abnormalities
  if (weatherObservation && weatherObservation.source !== 'OFFLINE_UNAVAILABLE') {
    const mc = weatherObservation.matchComparison;
    if (mc.matchStatus === 'MICROCLIMATE_DIVERGENCE' || mc.matchStatus === 'POSSIBLE_SENSOR_BIAS') {
      items.push({
        id: 'ABN-WX-MATCH',
        source: 'WEATHER_STATION',
        sourceLabel: `BMD Station ${weatherObservation.stationId}`,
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
        id: 'ABN-WX-DEW',
        source: 'WEATHER_STATION',
        sourceLabel: `BMD Station ${weatherObservation.stationId}`,
        title: 'Active Dew Condensation / Leaf-Wetness Risk',
        severity: 'High',
        measuredValue: `Dew margin ${mc.dewPointMarginC}°C (Dew Pt ${weatherObservation.dewPointC}°C)`,
        expectedThreshold: '> 2.0°C above dew point',
        detail: 'Air temperature is within 2°C of weather-station dew point, sustaining surface moisture for fungal germination.',
      });
    }

    if (mc.flags.includes('HIGH_SPORE_DISPERSAL_WIND')) {
      items.push({
        id: 'ABN-WX-WIND',
        source: 'WEATHER_STATION',
        sourceLabel: `BMD Station ${weatherObservation.stationId}`,
        title: 'Elevated Wind Speed Favoring Spore / Bacterial Dispersal',
        severity: 'Moderate',
        measuredValue: `${weatherObservation.windSpeedKmh} km/h`,
        expectedThreshold: '< 15 km/h',
        detail: 'Sustained station winds accelerate airborne conidial drift and rain-splash leaf abrasion.',
      });
    }

    // 8. Upcoming 72-Hour Weather Station Disease & Stress Threats
    const fs = weatherObservation.forecastSummary;
    if (fs && fs.upcomingThreats.length > 0) {
      for (const threat of fs.upcomingThreats) {
        items.push({
          id: `ABN-FORECAST-${threat.id}`,
          source: 'UPCOMING_FORECAST',
          sourceLabel: `72h Forecast (${weatherObservation.stationName})`,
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
          expectedThreshold: `Crop: ${crop.name}`,
          detail: `${threat.triggerSummary} Pathogens/stressors at risk: ${threat.candidatePathogens.join(', ')}. ${threat.recommendedAction}`,
        });
      }
    }
  }

  return items;
}
