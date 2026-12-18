import { SpectralAnalysisSummary } from './spectralThermal';
import {
  CropReference,
  ModelPredictionResult,
  RiskAssessmentResult,
  RiskBand,
  SegmentationMetrics,
  SoilAssessmentResult,
  ThermalMatrixStats,
  WeatherObservationRecord,
} from './types';

export function getRiskBand(score: number): RiskBand {
  if (score <= 19) return 'Very Low';
  if (score <= 39) return 'Low';
  if (score <= 59) return 'Moderate';
  if (score <= 79) return 'High';
  return 'Very High';
}

export function getRiskBandColor(band: RiskBand): string {
  switch (band) {
    case 'Very Low':
      return '#00FF88';
    case 'Low':
      return '#84CC16';
    case 'Moderate':
      return '#FACC15';
    case 'High':
      return '#FB923C';
    case 'Very High':
      return '#FF3B5C';
  }
}

export interface RiskSynthesisInput {
  crop: CropReference;
  modelPrediction: ModelPredictionResult;
  segmentation: SegmentationMetrics | null;
  soilAssessment: SoilAssessmentResult;
  thermalStats: ThermalMatrixStats | null;
  spectralSummary: SpectralAnalysisSummary;
  microscopyAnnotationsCount: number;
  hasRgbImage: boolean;
  hasMicroscopyImage: boolean;
  rainfallMm: number | null;
  weatherObservation?: WeatherObservationRecord | null;
}

/**
 * Modular Risk & Decision Support Engine.
 * Strictly separates Disease Probability, Pest Confidence, Abnormal Tissue %,
 * Disease Risk Score, Plant Health Score, and Soil Stress Score.
 */
export function synthesizeRiskAssessment(input: RiskSynthesisInput): RiskAssessmentResult {
  const evidence: string[] = [];
  const missingInformation: string[] = [];
  const suggestedNextSteps: string[] = [];

  // 1. Model prediction check (never fabricate!)
  const diseaseProb = input.modelPrediction.diseaseProbabilityPct;
  const pestConf = input.modelPrediction.pestConfidencePct;

  if (input.modelPrediction.modelStatus === 'MODEL_NOT_TRAINED') {
    missingInformation.push(`Trained crop-specific disease/pest ML weights not loaded for ${input.crop.name} (MODEL NOT TRAINED).`);
    suggestedNextSteps.push('Submit sample for Expert Plant Pathology Verification or train/deploy validated crop-specific PyTorch/YOLO model weights.');
  } else if (diseaseProb !== null) {
    evidence.push(`Trained model predicted ${input.modelPrediction.predictedDisease} (${diseaseProb.toFixed(1)}% classification probability — distinct from tissue area).`);
  }

  // 2. Abnormal tissue segmentation (measured area %, never conflated with model confidence)
  const abnormalTissuePct = input.segmentation ? input.segmentation.abnormalTissuePct : null;
  if (input.segmentation) {
    evidence.push(
      `HSV colorimetric segmentation measured ${input.segmentation.abnormalTissuePct}% abnormal leaf area (${input.segmentation.necrosisDarkPct}% necrotic, ${input.segmentation.chlorosisYellowPct}% chlorotic).`
    );
    if (input.segmentation.abnormalTissuePct >= 15) {
      suggestedNextSteps.push('Inspect necrotic lesion margins under 40x–200x USB microscopy for spore-like or hyphae-like structures.');
    }
  } else if (!input.hasRgbImage) {
    missingInformation.push('Macro RGB leaf/plant image missing.');
  }

  // 3. Microscopy morphological annotations
  if (input.microscopyAnnotationsCount > 0) {
    evidence.push(`${input.microscopyAnnotationsCount} morphological marker(s) annotated on microscopy specimen (morphology supports triage, not definitive species ID).`);
  } else if (!input.hasMicroscopyImage) {
    missingInformation.push('USB digital microscopy image not captured.');
  }

  // 4. Soil & Environmental assessment
  if (input.soilAssessment.overallCondition !== 'INSUFFICIENT_DATA') {
    evidence.push(`Soil & root-zone stress score: ${input.soilAssessment.soilStressScore}/100 (${input.soilAssessment.overallCondition}).`);
    if (input.soilAssessment.diseaseConduciveEnv.conducive) {
      evidence.push(`Microclimate conducive to foliar disease: ${input.soilAssessment.diseaseConduciveEnv.detail}`);
    }
  }
  const hasStationRainSupplement =
    input.weatherObservation?.matchComparison.rainfallSource === 'NEAREST_WEATHER_STATION' &&
    input.weatherObservation?.matchComparison.effectiveRainfall24hMm !== null;

  for (const w of input.soilAssessment.missingDataWarnings) {
    if (hasStationRainSupplement && w.includes('MISSING_RAINFALL_DATA')) {
      continue;
    }
    missingInformation.push(w);
  }

  // 5. Nearest Weather Station & Laptop Microclimate Match
  let weatherRiskBonus = 0;
  const wx = input.weatherObservation ?? null;
  if (wx && wx.source !== 'OFFLINE_UNAVAILABLE' && wx.airTempC !== null) {
    const mc = wx.matchComparison;
    evidence.push(
      `Nearest BMD Weather Station (${wx.stationId} ${wx.stationName}, ${wx.distanceKm} km): ${wx.airTempC}°C, ${wx.relativeHumidityPct ?? 'N/A'}% RH, Dew Point ${wx.dewPointC ?? 'N/A'}°C, 24h Rain ${wx.rainfall24hMm ?? 'N/A'} mm, Wind ${wx.windSpeedKmh ?? 'N/A'} km/h.`
    );
    evidence.push(`Laptop-to-Station Match (${mc.matchStatus}): ${mc.summary}`);

    if (mc.flags.includes('ACTIVE_DEW_CONDENSATION_RISK')) {
      weatherRiskBonus += 8;
      suggestedNextSteps.push('Dew-point margin ≤ 2.0°C indicates active overnight/morning leaf wetness; inspect for blast/blight sporulation.');
    }
    if (mc.flags.includes('ELEVATED_CANOPY_HUMIDITY_MICROCLIMATE')) {
      weatherRiskBonus += 6;
    }
    if ((mc.effectiveRainfall24hMm ?? 0) >= 5.0) {
      weatherRiskBonus += 6;
      evidence.push(`24h rainfall (${mc.effectiveRainfall24hMm} mm via ${mc.rainfallSource}) elevates splash-dispersed pathogen risk.`);
    }
    if (mc.matchStatus === 'POSSIBLE_SENSOR_BIAS') {
      suggestedNextSteps.push('Local air temperature diverges ≥4°C from nearest weather station; verify SHT41 radiation shield and airflow.');
    }
    if (wx.forecastSummary?.upcomingThreats && wx.forecastSummary.upcomingThreats.length > 0) {
      for (const t of wx.forecastSummary.upcomingThreats) {
        evidence.push(`Upcoming 72h Weather Threat [${t.onsetWindow} · ${t.severity}]: ${t.title} — ${t.triggerSummary}`);
        if (t.severity === 'Very High' || t.severity === 'High') {
          weatherRiskBonus += 8;
        } else if (t.severity === 'Moderate') {
          weatherRiskBonus += 4;
        }
        suggestedNextSteps.push(`${t.onsetWindow}: ${t.recommendedAction}`);
      }
      weatherRiskBonus = Math.min(22, weatherRiskBonus);
    } else if (wx.forecastSummary) {
      evidence.push(`72h Weather Forecast Trace: ${wx.forecastSummary.summary}`);
    }
  } else {
    missingInformation.push('Nearest weather station meteorological match not yet synced.');
  }

  // 6. Thermal anomalies
  let thermalPenalty = 0;
  if (input.thermalStats) {
    evidence.push(
      `MLX90640 thermal scan: min ${input.thermalStats.minTempC}°C, mean ${input.thermalStats.meanTempC}°C, max ${input.thermalStats.maxTempC}°C (${input.thermalStats.anomalyPixelCount} thermal anomaly pixels).`
    );
    if (input.thermalStats.anomalyPixelCount > 12 || (input.thermalStats.deltaLeafAmbientC ?? 0) > 1.8) {
      thermalPenalty = 20;
    }
  } else {
    missingInformation.push('MLX90640 thermal matrix data missing.');
  }

  // 7. Spectral summary
  if (input.spectralSummary.hasData) {
    evidence.push(
      `AS7341 optical ratios recorded (555/680nm=${input.spectralSummary.greenRedRatio ?? 'N/A'}, NIR/680nm=${input.spectralSummary.nirRedEdgeRatio ?? 'N/A'}).`
    );
    if (!input.spectralSummary.spadCalibrated) {
      missingInformation.push('SPAD chlorophyll meter calibration curve missing (raw AS7341 counts only).');
    }
  } else {
    missingInformation.push('AS7341 multispectral sensor data missing.');
  }

  // Compute provisional Disease Risk Score (0-100) from available empirical signals
  const riskComponents: number[] = [];
  if (diseaseProb !== null) {
    riskComponents.push(diseaseProb * 0.45);
  }
  if (abnormalTissuePct !== null) {
    // Scale 0-50% abnormal area onto 0-40 risk points
    riskComponents.push(Math.min(45, abnormalTissuePct * 1.4));
  }
  if (input.soilAssessment.diseaseConduciveEnv.conducive) {
    riskComponents.push(25);
  }
  if (input.soilAssessment.overallCondition !== 'INSUFFICIENT_DATA') {
    riskComponents.push(input.soilAssessment.soilStressScore * 0.25);
  }
  if (weatherRiskBonus > 0) {
    riskComponents.push(weatherRiskBonus);
  }
  if (thermalPenalty > 0) {
    riskComponents.push(thermalPenalty);
  }
  if (input.microscopyAnnotationsCount > 0) {
    riskComponents.push(Math.min(25, input.microscopyAnnotationsCount * 10));
  }

  const rawRiskScore =
    riskComponents.length > 0
      ? Math.min(100, Math.round(riskComponents.reduce((a, b) => a + b, 0)))
      : 0;
  const diseaseRiskBand = getRiskBand(rawRiskScore);

  // Compute Plant Health Score (0-100, higher is healthier) only if botanical measurements exist
  let plantHealthScore: number | null = null;
  if (abnormalTissuePct !== null || input.thermalStats !== null || input.spectralSummary.hasData) {
    let health = 100;
    if (abnormalTissuePct !== null) health -= Math.min(60, abnormalTissuePct * 1.5);
    if (input.soilAssessment.overallCondition !== 'INSUFFICIENT_DATA') {
      health -= input.soilAssessment.soilStressScore * 0.25;
    }
    if (thermalPenalty > 0) health -= 12;
    plantHealthScore = Math.max(0, Math.min(100, Math.round(health)));
  }

  // Uncertainty determination
  let uncertaintyStatus = 'LOW_UNCERTAINTY';
  if (input.modelPrediction.modelStatus === 'MODEL_NOT_TRAINED' || missingInformation.length >= 3) {
    uncertaintyStatus = 'HIGH_UNCERTAINTY — Incomplete sensor/model coverage; requires expert verification.';
  } else if (missingInformation.length >= 1) {
    uncertaintyStatus = 'MODERATE_UNCERTAINTY — Partial telemetry gaps detected.';
  }

  suggestedNextSteps.push('Never apply chemical pesticides solely on unverified automated scores; confirm diagnosis with an agricultural officer or reference lab.');
  if (input.rainfallMm === null && !hasStationRainSupplement) {
    suggestedNextSteps.push('Record local 24h rainfall (mm) or sync nearest weather station telemetry.');
  }

  return {
    diseaseProbabilityPct: diseaseProb,
    pestDetectionConfidencePct: pestConf,
    abnormalTissuePct,
    diseaseRiskScore: rawRiskScore,
    diseaseRiskBand,
    plantHealthScore,
    soilStressScore:
      input.soilAssessment.overallCondition === 'INSUFFICIENT_DATA'
        ? null
        : input.soilAssessment.soilStressScore,
    evidence,
    missingInformation,
    uncertaintyStatus,
    suggestedNextSteps,
    provisionalBandNotice:
      'PROVISIONAL INTERFACE BANDS: 0–19 Very Low, 20–39 Low, 40–59 Moderate, 60–79 High, 80–100 Very High. Crop- and disease-specific thresholds require experimental field validation before scientific claims.',
  };
}
