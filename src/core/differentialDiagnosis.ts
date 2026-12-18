import { DEFAULT_DISEASE_KNOWLEDGE_BASE } from './diseaseKnowledgeBase';
import {
  CropReference,
  DiagnosticClassificationLabel,
  DifferentialCandidate,
  DifferentialDiagnosisResult,
  DiseaseKnowledgeEntry,
  ExpertVerification,
  Field,
  FieldConditionAssessment,
  ImageAsset,
  IntelligentDataFusionResult,
  ModelPredictionResult,
  ProtectionDecisionPlan,
  RiskAssessmentResult,
  Sample,
  SegmentationMetrics,
  SoilAssessmentResult,
  ThermalMatrixStats,
  WeatherObservationRecord,
} from './types';

export interface DifferentialDiagnosisInput {
  sample: Sample;
  crop: CropReference;
  modelPrediction: ModelPredictionResult;
  segmentation: SegmentationMetrics | null;
  soilAssessment: SoilAssessmentResult;
  thermalStats: ThermalMatrixStats | null;
  images: ImageAsset[];
  fusionResult: IntelligentDataFusionResult;
  riskAssessment: RiskAssessmentResult;
  weatherObservation: WeatherObservationRecord | null;
  verification: ExpertVerification | null;
  knowledgeBase?: DiseaseKnowledgeEntry[];
}

export function generateDifferentialDiagnosis(input: DifferentialDiagnosisInput): DifferentialDiagnosisResult {
  const kb = input.knowledgeBase && input.knowledgeBase.length > 0 ? input.knowledgeBase : DEFAULT_DISEASE_KNOWLEDGE_BASE;
  const relevantEntries = kb.filter(
    (entry) => entry.hostCropIds.includes(input.sample.cropId) || entry.hostCropIds.includes('ALL')
  );

  const annotations = input.images.flatMap((im) => im.annotationsJson || []);
  const hasFungalMarker = annotations.some(
    (a) => a.label === 'Fungal hyphae-like structure' || a.label === 'Spore-like structure'
  );
  const hasPestMarker = annotations.some(
    (a) => a.label === 'Insect eggs' || a.label === 'Larvae' || a.label === 'Visible pest structure'
  );
  const hasNecrosis =
    annotations.some((a) => a.label === 'Necrotic lesion') || (input.segmentation?.necrosisDarkPct ?? 0) >= 8;
  const hasChlorosis = (input.segmentation?.chlorosisYellowPct ?? 0) >= 8;
  const hasAbnormalTissue = (input.segmentation?.abnormalTissuePct ?? 0) >= 10;

  const tempC =
    input.fusionResult.preservedMeasurements.canopyMicroclimateAirTempC ??
    input.fusionResult.preservedMeasurements.stationAmbientAirTempC;
  const rhPct =
    input.fusionResult.preservedMeasurements.canopyMicroclimateRhPct ??
    input.fusionResult.preservedMeasurements.stationAmbientRhPct;
  const soilEc = input.fusionResult.preservedMeasurements.soilEcDsM;
  const soilMoist = input.fusionResult.preservedMeasurements.soilMoisturePct;
  const soilPh = input.fusionResult.preservedMeasurements.soilPh;
  const leafWet = input.fusionResult.preservedMeasurements.leafWetnessPct;

  const candidates: DifferentialCandidate[] = [];

  for (const entry of relevantEntries) {
    const supportingEvidence: string[] = [];
    const contradictingEvidence: string[] = [];
    let score = 15; // base regional host relevance

    // 1. Environmental suitability check
    let envMatches = 0;
    let envMismatches = 0;
    const cond = entry.favorableConditions;

    if (entry.bioticOrAbiotic === 'BIOTIC') {
      if (cond.tempMinC !== undefined && cond.tempMaxC !== undefined && tempC !== null) {
        if (tempC >= cond.tempMinC && tempC <= cond.tempMaxC) {
          envMatches++;
          supportingEvidence.push(`Air/canopy temp (${tempC}°C) fits ${entry.name} envelope (${cond.tempMinC}–${cond.tempMaxC}°C).`);
        } else {
          envMismatches++;
          contradictingEvidence.push(`Current temp (${tempC}°C) is outside favorable ${cond.tempMinC}–${cond.tempMaxC}°C range.`);
        }
      }
      if (cond.rhMinPct !== undefined && rhPct !== null) {
        if (rhPct >= cond.rhMinPct) {
          envMatches++;
          supportingEvidence.push(`Relative humidity (${rhPct}%) reaches conducive threshold (≥${cond.rhMinPct}%).`);
        } else {
          envMismatches++;
          contradictingEvidence.push(`Relative humidity (${rhPct}%) is below threshold (${cond.rhMinPct}%).`);
        }
      }
      if (cond.requiresLeafWetness && leafWet !== null) {
        if (leafWet >= 35) {
          envMatches++;
          supportingEvidence.push(`Capacitive leaf wetness sensor detects surface moisture (${leafWet}%).`);
        } else {
          contradictingEvidence.push(`Leaf wetness sensor is currently dry (${leafWet}%).`);
        }
      }
      if (cond.moistureMinPct !== undefined && soilMoist !== null && soilMoist >= cond.moistureMinPct) {
        envMatches++;
        supportingEvidence.push(`High soil moisture (${soilMoist}%) favors root/collar infection.`);
      }
    } else {
      // Abiotic checks
      if (cond.ecMinDsM !== undefined && soilEc !== null) {
        if (soilEc >= cond.ecMinDsM) {
          score += 36;
          envMatches += 2;
          supportingEvidence.push(`RS485 Soil Bulk EC (${soilEc} dS/m) exceeds salinity threshold (${cond.ecMinDsM} dS/m).`);
        } else {
          contradictingEvidence.push(`Measured Soil EC (${soilEc} dS/m) is within normal salinity limits.`);
        }
      }
      if (cond.moistureMaxPct !== undefined && soilMoist !== null) {
        if (soilMoist <= cond.moistureMaxPct) {
          score += 30;
          envMatches += 2;
          supportingEvidence.push(`Low capacitive soil moisture (${soilMoist}%) indicates root-zone water deficit.`);
        } else {
          contradictingEvidence.push(`Soil moisture (${soilMoist}%) is adequate; drought unlikely.`);
        }
      }
      if (cond.moistureMinPct !== undefined && soilMoist !== null && soilMoist >= cond.moistureMinPct) {
        score += 26;
        envMatches += 1;
        supportingEvidence.push(`Soil moisture (${soilMoist}%) approaches waterlogging/hypoxia threshold.`);
      }
      if ((cond.phMin !== undefined && soilPh !== null && soilPh < cond.phMin) || (cond.phMax !== undefined && soilPh !== null && soilPh > cond.phMax)) {
        score += 24;
        envMatches += 1;
        supportingEvidence.push(`Soil pH (${soilPh}) falls outside optimal nutrient uptake range.`);
      }
      if (input.thermalStats && input.thermalStats.deltaLeafAmbientC !== null && input.thermalStats.deltaLeafAmbientC >= 2.0) {
        score += 14;
        supportingEvidence.push(`Elevated thermal canopy ΔT (+${input.thermalStats.deltaLeafAmbientC}°C) indicates stomatal closure / osmotic stress.`);
      }
    }

    const environmentalSuitability: DifferentialCandidate['environmentalSuitability'] =
      envMatches >= 2 ? 'HIGH' : envMatches === 1 ? 'MODERATE' : envMismatches >= 1 ? 'LOW' : 'UNKNOWN';

    score += envMatches * 14 - envMismatches * 8;

    // 2. Optical & Microscopy Evidence
    if (entry.category === 'FUNGAL' || entry.category === 'OOMYCETE') {
      if (hasFungalMarker) {
        score += 24;
        supportingEvidence.push('USB microscope annotations logged fungal hyphae/spore-like structures.');
      } else if (input.images.some((i) => i.modality === 'MICROSCOPY')) {
        contradictingEvidence.push('Microscopy image inspected without fungal hyphae/spore annotation.');
      }
      if (hasNecrosis) {
        score += 12;
        supportingEvidence.push(`HSV segmentation shows ${input.segmentation?.necrosisDarkPct ?? 0}% necrotic lesion area.`);
      }
    } else if (entry.category === 'BACTERIAL') {
      if (hasNecrosis && !hasFungalMarker) {
        score += 12;
        supportingEvidence.push('Necrotic tissue detected without visible fungal hyphae/spores.');
      }
      if (input.weatherObservation?.windSpeedKmh && input.weatherObservation.windSpeedKmh >= 15) {
        score += 10;
        supportingEvidence.push(`Station wind (${input.weatherObservation.windSpeedKmh} km/h) supports wind-driven bacterial splash.`);
      }
      if (hasFungalMarker) {
        score -= 10;
        contradictingEvidence.push('Fungal structures observed on microscopy point away from pure bacterial etiology.');
      }
    } else if (entry.category === 'INSECT_PEST') {
      if (hasPestMarker) {
        score += 38;
        supportingEvidence.push('Insect eggs, larvae, or pest morphology directly annotated in specimen imagery.');
      } else {
        contradictingEvidence.push('No direct insect eggs/larvae annotated in optical/microscopy capture.');
      }
    } else if (entry.category === 'VIRAL') {
      if (hasChlorosis && !hasFungalMarker && !hasNecrosis) {
        score += 14;
        supportingEvidence.push(`Chlorotic yellowing (${input.segmentation?.chlorosisYellowPct ?? 0}%) without fungal necrosis.`);
      }
      if (hasFungalMarker) {
        contradictingEvidence.push('Fungal hyphae/spores observed — secondary or primary fungal etiology likely.');
      }
    } else if (entry.bioticOrAbiotic === 'ABIOTIC') {
      if (hasAbnormalTissue && !hasFungalMarker && !hasPestMarker) {
        score += 12;
        supportingEvidence.push('Tissue chlorosis/tip-burn visible with zero microscopic pathogen/pest structures.');
      }
      if (hasFungalMarker || hasPestMarker) {
        contradictingEvidence.push('Biotic pathogen/pest markers detected alongside abiotic stress.');
      }
    }

    const boundedScore = Math.max(5, Math.min(92, Math.round(score)));
    const imageEvidence = input.segmentation
      ? `Abnormal tissue ${input.segmentation.abnormalTissuePct}% (Chlorosis ${input.segmentation.chlorosisYellowPct}%, Necrosis ${input.segmentation.necrosisDarkPct}%).`
      : 'No RGB/macro HSV segmentation recorded yet.';
    const microscopicEvidence =
      annotations.length > 0
        ? annotations.map((a) => a.label).join(', ')
        : 'No 40x–200x microscopy annotations logged yet.';

    candidates.push({
      rank: 0,
      knowledgeId: entry.id,
      possibleCondition: entry.name,
      causalAgent: entry.causalOrganism,
      category: entry.bioticOrAbiotic,
      subCategory: entry.category,
      differentialGroup: entry.differentialGroup,
      supportingEvidence: supportingEvidence.length > 0 ? supportingEvidence : [`Host crop match (${input.crop.name}).`],
      contradictingEvidence,
      environmentalSuitability,
      imageEvidence,
      microscopicEvidence,
      confidenceScore: boundedScore,
      recommendedConfirmatoryTest: entry.confirmatoryMethods[0] || 'Expert pathology examination',
    });
  }

  candidates.sort((a, b) => b.confidenceScore - a.confidenceScore);
  const topCandidates = candidates.slice(0, 5).map((c, idx) => ({ ...c, rank: idx + 1 }));
  const top = topCandidates[0] ?? null;

  // Determine Inconclusive Gate
  const lacksImagesAndMicroscopy = input.images.length === 0 && annotations.length === 0;
  const noStrongSignal =
    !top ||
    top.confidenceScore < 38 ||
    (lacksImagesAndMicroscopy && !hasAbnormalTissue && input.riskAssessment.diseaseRiskScore < 55);

  const inconclusive = noStrongSignal && !input.verification?.eligibleForTraining;
  const inconclusiveBanner = inconclusive ? 'INCONCLUSIVE – ADDITIONAL DATA OR CONFIRMATION REQUIRED.' : null;

  let diagnosticClassificationLabel: DiagnosticClassificationLabel = 'Suspected (Multi-Source Evidence Triage)';
  if (input.verification?.eligibleForTraining) {
    const rm = input.verification.referenceMethod.toLowerCase();
    diagnosticClassificationLabel =
      rm.includes('pcr') || rm.includes('lab') || rm.includes('elisa') || rm.includes('culture')
        ? 'Laboratory-confirmed'
        : 'Expert-verified';
  } else if (inconclusive) {
    diagnosticClassificationLabel = 'INCONCLUSIVE';
  } else if (input.modelPrediction.modelStatus === 'TRAINED_VALIDATED') {
    diagnosticClassificationLabel = 'AI-predicted';
  }

  const plantHealthStatus =
    input.riskAssessment.plantHealthScore === null
      ? 'INSUFFICIENT_BOTANICAL_DATA'
      : input.riskAssessment.plantHealthScore >= 75
      ? 'HEALTHY / OPTIMAL'
      : input.riskAssessment.plantHealthScore >= 55
      ? 'MILD STRESS'
      : input.riskAssessment.plantHealthScore >= 35
      ? 'MODERATE STRESS'
      : 'SEVERE STRESS / COMPROMISED';

  return {
    evaluatedAt: new Date().toISOString(),
    inconclusive,
    inconclusiveBanner,
    diagnosticClassificationLabel,
    primaryHypothesis: inconclusive
      ? 'INCONCLUSIVE – ADDITIONAL DATA OR CONFIRMATION REQUIRED.'
      : top?.possibleCondition || 'UNKNOWN / INCONCLUSIVE',
    candidates: topCandidates,
    separatedIndicators: {
      diseaseProbabilityPct: input.modelPrediction.diseaseProbabilityPct,
      modelConfidencePct:
        input.modelPrediction.modelStatus === 'TRAINED_VALIDATED' ? input.modelPrediction.diseaseProbabilityPct : null,
      diseaseRiskScore: input.riskAssessment.diseaseRiskScore,
      diseaseRiskBand: input.riskAssessment.diseaseRiskBand,
      plantHealthStatus,
      abnormalityPercentage: input.riskAssessment.abnormalTissuePct,
      dataQualityScore: input.fusionResult.dataQualityScore,
    },
    uncertaintyNote:
      input.modelPrediction.modelStatus === 'MODEL_NOT_TRAINED'
        ? 'Candidate rankings combine crop pathology knowledge, environmental suitability, soil thresholds, and optical/microscopy markers. Deep classifier probability remains MODEL NOT TRAINED.'
        : 'Trained model weights combined with multi-source environmental & microscopic checks.',
  };
}

export function generateProtectionDecisionPlan(params: {
  crop: CropReference;
  differential: DifferentialDiagnosisResult;
  soilAssessment: SoilAssessmentResult;
  verification: ExpertVerification | null;
  knowledgeBase?: DiseaseKnowledgeEntry[];
}): ProtectionDecisionPlan {
  const kb = params.knowledgeBase && params.knowledgeBase.length > 0 ? params.knowledgeBase : DEFAULT_DISEASE_KNOWLEDGE_BASE;
  const top = params.differential.candidates[0] ?? null;
  const kbEntry = top ? kb.find((k) => k.id === top.knowledgeId) : null;

  const isExpertConfirmed = Boolean(params.verification?.eligibleForTraining);
  const hasOpticalBioticEvidence =
    Boolean(top && top.category === 'BIOTIC' && top.confidenceScore >= 55 && !params.differential.inconclusive);

  // Enforce strict rule: NEVER recommend pesticides solely from environmental risk thresholds
  const allowedChemical = Boolean(
    top &&
      top.category === 'BIOTIC' &&
      (isExpertConfirmed || hasOpticalBioticEvidence) &&
      kbEntry
  );

  const triggerStatus: ProtectionDecisionPlan['triggerStatus'] = params.differential.inconclusive
    ? 'INSUFFICIENT_EVIDENCE'
    : isExpertConfirmed || hasOpticalBioticEvidence
    ? 'DIAGNOSIS_SUPPORTED'
    : 'ENVIRONMENTAL_WATCH_ONLY';

  const mgmt = kbEntry?.managementRecommendations;

  return {
    generatedAt: new Date().toISOString(),
    triggerStatus,
    targetCondition: params.differential.inconclusive
      ? 'Unconfirmed / Inconclusive Plant Condition'
      : params.verification?.eligibleForTraining
      ? params.verification.confirmedDiagnosis
      : top?.possibleCondition || `${params.crop.name} Preventive Field Care`,
    immediateInspectionActions: mgmt?.immediateInspection ?? [
      'Inspect 10–20 representative plants across field borders and center quadrants.',
      'Capture 40x USB microscope images of lesion margins and leaf undersides.',
    ],
    culturalControls: mgmt?.cultural ?? [
      'Ensure optimal plant spacing and morning sun penetration across crop rows.',
      'Maintain field sanitation by clearing infected weeds and debris.',
    ],
    mechanicalControls: mgmt?.mechanical ?? [
      'Manually rogue isolated symptomatic shoots or egg masses before spread.',
    ],
    biologicalControls: mgmt?.biological ?? [
      'Conserve natural predators and evaluate Trichoderma / neem bio-inputs per local extension guidance.',
    ],
    soilNutrientCorrections: [
      ...(mgmt?.soilAndNutrient ?? []),
      params.soilAssessment.salinityStress.severity >= 50
        ? 'High Bulk EC detected: leach salts with low-EC water and apply organic mulch (do NOT infer NPK from Bulk EC).'
        : params.soilAssessment.phLimitation.severity >= 35
        ? `Adjust soil pH toward ${params.crop.phMin}–${params.crop.phMax} after laboratory soil buffer/NPK test.`
        : 'Confirm N-P-K and micronutrient status via SRDI laboratory assay before fertilizer changes.',
    ],
    irrigationAdjustments: mgmt?.irrigation ?? [
      'Avoid evening overhead irrigation when dew-point margin is ≤ 2°C.',
    ],
    ipmMeasures: mgmt?.ipmMeasures ?? [
      'Combine resistant varieties, balanced nutrition, pheromone/sticky traps, and moisture management.',
    ],
    chemicalGuidance: {
      allowedToRecommend: allowedChemical,
      guidanceText: allowedChemical && mgmt
        ? mgmt.safeChemicalGuidance
        : 'CHEMICAL APPLICATION NOT RECOMMENDED AT THIS STAGE. Environmental risk thresholds or unconfirmed visual symptoms alone do NOT justify pesticide spraying. Complete confirmatory scouting or expert verification first.',
      phiAndSafetyWarning:
        'Always verify BARI/DAE registered crop label, wear full PPE, protect pollinators/waterways, and strictly follow Pre-Harvest Interval (PHI) before any harvest.',
    },
    followUpSchedule: [
      'Re-sample the same Field ID (FLD-xxxx) within 24–48 hours if weather threat or lesions persist.',
      'Log expert pathology confirmation in Step 10 (Verify & Train) to build validated local dataset.',
    ],
  };
}

export function buildFieldConditionAssessment(params: {
  field: Field;
  fieldSamples: Sample[];
  fieldRiskScores: number[];
  fieldHealthScores: number[];
  latestSoilDetail: string;
  weatherObservation: WeatherObservationRecord | null;
}): FieldConditionAssessment {
  const avg = (arr: number[]) =>
    arr.length > 0 ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null;

  const fieldRiskScore = avg(params.fieldRiskScores);
  const fieldHealthScore = avg(params.fieldHealthScores);
  const wxStatus = params.weatherObservation?.forecastSummary?.overallConditionStatus ?? 'NO_WEATHER_SYNC';
  const threats = params.weatherObservation?.forecastSummary?.upcomingThreats ?? [];

  let summary = `Plot ${params.field.name} (${params.field.id}) evaluated across ${params.fieldSamples.length} sample(s).`;
  if (fieldRiskScore !== null) {
    summary += ` Mean field provisional disease risk: ${fieldRiskScore}/100.`;
  }
  if (threats.length > 0) {
    summary += ` ${threats.length} upcoming 72h weather threat window(s) active.`;
  }

  return {
    fieldId: params.field.id,
    fieldName: params.field.name,
    assessedAt: new Date().toISOString(),
    sampleCountInField: params.fieldSamples.length,
    fieldHealthScore,
    fieldDiseaseRiskScore: fieldRiskScore,
    fieldConditionSummary: summary,
    weatherSuitabilityStatus: wxStatus,
    conduciveThreatWindows: threats,
    soilTrendSummary: params.latestSoilDetail,
    sampleVsFieldNote:
      'Sample-level pathology reflects the individual collected specimen, whereas Field-level condition aggregates plot soil stress, multi-sample history, and upcoming 72h weather risk. Never assume a single specimen proves uniform field-wide infection.',
  };
}
