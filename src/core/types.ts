export type SampleType = 'leaf' | 'stem' | 'root' | 'fruit' | 'soil' | 'whole_plant';

export type CalibrationStatus = 'CALIBRATED' | 'UNCALIBRATED' | 'CALIBRATION_DUE' | 'MANUAL_UNVERIFIED';

export type DataQualityFlag = 'VALID' | 'OUT_OF_RANGE' | 'SUSPECT_DRIFT' | 'MISSING_SENSOR' | 'DEMO_DATA';

export type MeasurementMethod =
  | 'ESP32_USB_SERIAL'
  | 'WIFI_HTTP_GATEWAY'
  | 'MQTT_GATEWAY'
  | 'RS485_MODBUS'
  | 'USB_MICROSCOPE_UVC'
  | 'MLX90640_THERMAL'
  | 'MANUAL_INSTRUMENT'
  | 'DEMO_REPLAY';

export type WeatherStationProtocol =
  | 'OPEN_METEO_BMD'
  | 'REST_HTTP'
  | 'MQTT'
  | 'USB_SERIAL'
  | 'MODBUS'
  | 'CSV_IMPORT';

export type RiskBand = 'Very Low' | 'Low' | 'Moderate' | 'High' | 'Very High';

export type VerificationStatus = 'PENDING_VERIFICATION' | 'CONFIRMED' | 'REJECTED' | 'ALTERNATIVE_DIAGNOSIS';

export type DiagnosticClassificationLabel =
  | 'AI-predicted'
  | 'Suspected (Multi-Source Evidence Triage)'
  | 'Expert-verified'
  | 'Laboratory-confirmed'
  | 'INCONCLUSIVE';

export interface Farm {
  id: string; // FRM-0001
  name: string;
  division?: string;
  district: string;
  upazila: string;
  ownerName: string;
  areaHectares: number;
  notes: string;
  createdAt: string;
  isDemo?: number;
}

export interface Field {
  id: string; // FLD-0001 — physical field retains ID across crop changes
  farmId: string;
  name: string;
  soilTexture: string;
  areaDecimals: number;
  gpsCoordinates: string;
  createdAt: string;
  isDemo?: number;
}

export interface CropReference {
  id: string;
  name: string;
  scientificName: string;
  localNameBn: string;
  season: 'Boro' | 'Aman' | 'Aus' | 'Rabi' | 'Kharif-1' | 'Kharif-2' | 'Year-Round';
  growthStages: string[];
  phMin: number;
  phMax: number;
  ecOptimalMaxDsM: number; // dS/m (= mS/cm)
  ecHighSalinityDsM: number;
  moistureMinPct: number;
  moistureMaxPct: number;
  soilTempMinC: number;
  soilTempMaxC: number;
  airTempMinC: number;
  airTempMaxC: number;
  rhConduciveDiseasePct: number;
  majorDiseases: string[];
  majorPests: string[];
  notes: string;
}

export interface CropCycle {
  id: string; // CYC-0001
  fieldId: string;
  cropId: string;
  cropName: string;
  variety: string;
  plantingDate: string;
  season: string;
  status: 'ACTIVE' | 'HARVESTED' | 'FALLOW';
  createdAt: string;
  isDemo?: number;
}

export interface SamplingEvent {
  id: string; // EVT-0001
  cropCycleId: string;
  eventDate: string;
  growthStage: string;
  collectorName: string;
  weatherNote: string;
  rainfallMm: number | null; // null = MISSING_RAINFALL_DATA, NEVER treat null as 0
  createdAt: string;
  isDemo?: number;
}

export interface SamplingPoint {
  id: string; // PNT-001
  eventId: string;
  label: string;
  zoneNote: string;
  createdAt: string;
  isDemo?: number;
}

export interface Sample {
  id: string; // SMP-000001
  farmId: string;
  fieldId: string;
  cropId: string;
  cropName: string;
  cropCycleId: string;
  eventId: string;
  pointId: string;
  growthStage: string;
  sampleType: SampleType;
  collectedAt: string;
  status: 'COLLECTED' | 'VALIDATED' | 'ANALYZED' | 'VERIFIED';
  notes: string;
  isDemo: number;
}

export interface SpectralChannels {
  f1_415nm: number;
  f2_445nm: number;
  f3_480nm: number;
  f4_515nm: number;
  f5_555nm: number;
  f6_590nm: number;
  f7_630nm: number;
  f8_680nm: number;
  clear: number;
  nir: number;
}

export interface SensorReading {
  id?: number;
  sampleId: string;
  recordedAt: string;
  sensorId: string;
  parameter: string;
  value: number | null;
  unit: string;
  method: MeasurementMethod;
  calibrationStatus: CalibrationStatus;
  qualityFlag: DataQualityFlag;
  rawPayload?: string;
}

export interface ImageAnnotation {
  id: string;
  xPct: number;
  yPct: number;
  label:
    | 'Fungal hyphae-like structure'
    | 'Spore-like structure'
    | 'Insect eggs'
    | 'Larvae'
    | 'Visible pest structure'
    | 'Tissue abnormality'
    | 'Necrotic lesion';
  note: string;
}

export interface ImageQualityMetrics {
  width: number;
  height: number;
  brightnessMean: number; // 0-255
  contrastStd: number;
  sharpnessScore: number;
  status: 'ACCEPTABLE' | 'BLURRY' | 'UNDEREXPOSED' | 'OVEREXPOSED' | 'LOW_RESOLUTION';
  warnings: string[];
}

export interface SegmentationMetrics {
  leafCoveragePct: number;
  healthyGreenPct: number;
  chlorosisYellowPct: number;
  necrosisDarkPct: number;
  abnormalTissuePct: number;
  detectedRegions: Array<{ xPct: number; yPct: number; wPct: number; hPct: number; severity: string }>;
  methodNote: string;
}

export interface ImageAsset {
  id: string;
  sampleId: string;
  modality: 'RGB_MACRO' | 'MICROSCOPY' | 'THERMAL';
  filePath: string;
  magnification: string;
  illumination: string;
  capturedAt: string;
  qualityJson: ImageQualityMetrics | null;
  annotationsJson: ImageAnnotation[];
  segmentationJson: SegmentationMetrics | null;
  isDemo: number;
}

export interface ThermalMatrixStats {
  rows: number;
  cols: number;
  minTempC: number;
  maxTempC: number;
  meanTempC: number;
  stdTempC: number;
  ambientTempC: number | null;
  deltaLeafAmbientC: number | null;
  anomalyPixelCount: number;
  anomalyThresholdC: number;
  histogram: Array<{ binLabel: string; count: number }>;
  matrix: number[];
}

export interface SoilAssessmentResult {
  overallCondition: 'OPTIMAL' | 'MILD_STRESS' | 'MODERATE_STRESS' | 'SEVERE_STRESS' | 'INSUFFICIENT_DATA';
  soilStressScore: number;
  moistureStress: { status: string; detail: string; severity: number };
  salinityStress: { status: string; detail: string; severity: number };
  temperatureStress: { status: string; detail: string; severity: number };
  phLimitation: { status: string; detail: string; severity: number };
  diseaseConduciveEnv: { status: string; detail: string; conducive: boolean };
  missingDataWarnings: string[];
  scientificDisclaimers: string[];
}

export interface ModelPredictionResult {
  modelStatus: 'MODEL_NOT_TRAINED' | 'TRAINED_VALIDATED' | 'EXPERIMENTAL_ASSIST';
  modelId: string;
  modelVersion: string;
  predictedDisease: string;
  diseaseProbabilityPct: number | null;
  pestDetected: string;
  pestConfidencePct: number | null;
  alternativePossibilities: Array<{ label: string; note: string }>;
  visibleSymptoms: string[];
  uncertaintyStatus: 'HIGH_UNCERTAINTY' | 'MODERATE_UNCERTAINTY' | 'LOW_UNCERTAINTY' | 'NOT_APPLICABLE';
  disclaimer: string;
}

export interface RiskAssessmentResult {
  diseaseProbabilityPct: number | null;
  pestDetectionConfidencePct: number | null;
  abnormalTissuePct: number | null;
  diseaseRiskScore: number; // 0-100 provisional
  diseaseRiskBand: RiskBand;
  plantHealthScore: number | null; // 0-100
  soilStressScore: number | null; // 0-100
  evidence: string[];
  missingInformation: string[];
  uncertaintyStatus: string;
  suggestedNextSteps: string[];
  provisionalBandNotice: string;
}

export interface WeatherStationRef {
  stationId: string;
  stationName: string;
  district: string;
  lat: number;
  lon: number;
  elevationM: number;
  distanceKm: number;
  matchBasis:
    | 'FIELD_GPS'
    | 'UPAZILA_COORDS'
    | 'DISTRICT_CENTROID'
    | 'FARM_DISTRICT'
    | 'DEFAULT_BANGLADESH_CENTER';
}

export interface WeatherStationConfig {
  id: string;
  name: string;
  protocol: WeatherStationProtocol;
  endpointOrPort: string;
  topicOrRegister: string;
  pollIntervalSec: number;
  timezone: string;
  enabled: boolean;
  lastSyncedAt: string | null;
  lastStatus: 'CONNECTED' | 'DISCONNECTED' | 'ERROR';
  notes: string;
}

export interface WeatherMatchComparison {
  matchStatus:
    | 'MATCHED_NOMINAL'
    | 'MICROCLIMATE_DIVERGENCE'
    | 'POSSIBLE_SENSOR_BIAS'
    | 'STATION_ONLY_NO_LOCAL_SHT41'
    | 'STATION_OFFLINE';
  fieldAirTempC: number | null;
  fieldRelativeHumidityPct: number | null;
  fieldRainfallMm: number | null;
  airTempDeltaC: number | null;
  humidityDeltaPct: number | null;
  dewPointMarginC: number | null;
  effectiveRainfall24hMm: number | null;
  rainfallSource: 'FIELD_GAUGE' | 'NEAREST_WEATHER_STATION' | 'MISSING';
  flags: string[];
  summary: string;
}

export interface WeatherForecastHour {
  time: string;
  tempC: number | null;
  rhPct: number | null;
  dewPointC: number | null;
  rainMm: number | null;
  windSpeedKmh: number | null;
  vpdKpa: number | null;
}

export interface UpcomingDiseaseThreat {
  id: string;
  title: string;
  category: 'DISEASE_CONDUCIVE' | 'LEAF_WETNESS' | 'RAIN_SPLASH' | 'HEAT_VPD_STRESS' | 'COLD_STRESS';
  onsetWindow: 'IMMEDIATE' | 'WITHIN_12_24H' | 'WITHIN_24_48H' | 'WITHIN_48_72H';
  severity: 'Low' | 'Moderate' | 'High' | 'Very High';
  conduciveHours: number;
  peakHourIso: string | null;
  candidatePathogens: string[];
  triggerSummary: string;
  recommendedAction: string;
}

export interface FavourableFieldAssessment {
  overallConditionStatus:
    | 'FAVOURABLE_LOW_THREAT'
    | 'CONDUCIVE_WATCH'
    | 'HIGH_THREAT_IMMINENT'
    | 'STRESS_ALERT'
    | 'STATION_OFFLINE';
  favourableIndicators: string[];
  unfavourableStressors: string[];
  forecast72hHours: WeatherForecastHour[];
  upcomingThreats: UpcomingDiseaseThreat[];
  summary: string;
}

export interface AbnormalityItem {
  id: string;
  source: 'DEVICE_MODEL' | 'DEVICE_SENSOR' | 'OPTICAL_THERMAL' | 'WEATHER_STATION' | 'UPCOMING_FORECAST';
  sourceLabel: string;
  title: string;
  severity: 'Info' | 'Moderate' | 'High' | 'Critical';
  measuredValue: string;
  expectedThreshold: string;
  detail: string;
}

export interface WeatherObservationRecord {
  id: string;
  sampleId: string;
  farmId: string;
  fieldId: string;
  stationId: string;
  stationName: string;
  stationDistrict: string;
  stationLat: number;
  stationLon: number;
  distanceKm: number;
  matchBasis: WeatherStationRef['matchBasis'];
  observedAt: string;
  fetchedAt: string;
  source:
    | 'OPEN_METEO_NEAREST_STATION'
    | 'CUSTOM_REST_HTTP'
    | 'MQTT_WEATHER_FEED'
    | 'USB_SERIAL_STATION'
    | 'MODBUS_STATION'
    | 'CSV_IMPORT'
    | 'OFFLINE_CACHED'
    | 'OFFLINE_UNAVAILABLE';
  observationType?: 'MEASURED_OBSERVATION' | 'FORECAST' | 'HISTORICAL_TREND';
  protocol?: WeatherStationProtocol;
  airTempC: number | null;
  relativeHumidityPct: number | null;
  dewPointC: number | null;
  rainfallCurrentMm: number | null;
  rainfall24hMm: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg?: number | null;
  surfacePressureHpa: number | null;
  cloudCoverPct: number | null;
  solarRadiationWm2: number | null;
  vpdKpa: number | null;
  matchComparison: WeatherMatchComparison;
  forecastSummary?: FavourableFieldAssessment | null;
  rawPayload?: string | null;
}

// ---- Multi-Source Data Validation & Intelligent Fusion Types ----
export interface DataProvenanceRecord {
  sourceId: 'SOURCE_A_WEATHER_STATION' | 'SOURCE_B_FIELD_DEVICE' | 'OPTICAL_IMAGING';
  stationOrDeviceId: string;
  sensorId: string;
  sampleId: string | null;
  timestamp: string;
  timezone: string;
  coordinates: string;
  measurementType: string;
  unit: string;
  rawValue: number | null;
  calibrationStatus: CalibrationStatus | 'EXTERNAL_STATION';
  dataQualityStatus: DataQualityFlag | 'STALE_TIMESTAMP' | 'TIME_SERIES_GAP';
  communicationMethod: string;
}

export interface ValidationCheckItem {
  id: string;
  stage: 'TIMESTAMP' | 'SPATIAL' | 'SENSOR_RANGE' | 'CALIBRATION' | 'CROSS_SENSOR' | 'TEMPORAL';
  status: 'PASS' | 'WARNING' | 'FAIL';
  parameter: string;
  detail: string;
  reliabilityPenalty: number;
}

export interface MultiSourceValidationSummary {
  validatedAt: string;
  dataQualityScore: number; // 0-100
  autoDiagnosisGatePassed: boolean;
  gateBlockReason: string | null;
  checks: ValidationCheckItem[];
  provenanceRecords: DataProvenanceRecord[];
  staleFlags: string[];
  spatialWarnings: string[];
  rangeViolations: string[];
  calibrationWarnings: string[];
  crossSensorWarnings: string[];
  temporalAnomalies: string[];
}

export interface DataConflictRecord {
  id: string;
  parameter: string;
  sourceALabel: string;
  sourceAValue: string;
  sourceBLabel: string;
  sourceBValue: string;
  deltaDescription: string;
  plausibleReasons: string[];
  analyticSelection: string;
  uncertaintyStatement: string;
}

export interface LeafWetnessTimeSeriesSummary {
  sampleCount: number;
  observationSpanHours: number | null;
  continuousWetnessHours: number | null;
  status: 'MEASURED_DURATION' | 'INSUFFICIENT_TIME_SERIES_FOR_DURATION' | 'NOT_MEASURED';
  note: string;
}

export interface IntelligentDataFusionResult {
  fusedAt: string;
  dataQualityScore: number;
  spatialRelevanceScore: number; // 0-100
  sourceReliability: {
    weatherStationWeight: number;
    fieldDeviceWeight: number;
    opticalImagingWeight: number;
  };
  preservedMeasurements: {
    stationAmbientAirTempC: number | null;
    canopyMicroclimateAirTempC: number | null;
    stationAmbientRhPct: number | null;
    canopyMicroclimateRhPct: number | null;
    soilTempC: number | null;
    soilMoisturePct: number | null;
    soilPh: number | null;
    soilEcDsM: number | null;
    leafWetnessPct: number | null;
    thermalCanopyMeanC: number | null;
  };
  leafWetnessDuration: LeafWetnessTimeSeriesSummary;
  conflicts: DataConflictRecord[];
  missingDataItems: string[];
  fusionNarrative: string;
}

// ---- Knowledge Base, Differential Diagnosis & Plant Protection ----
export type PathogenOrDisorderCategory =
  | 'FUNGAL'
  | 'OOMYCETE'
  | 'BACTERIAL'
  | 'VIRAL'
  | 'INSECT_PEST'
  | 'NEMATODE'
  | 'ABIOTIC_NUTRIENT'
  | 'ABIOTIC_SALINITY'
  | 'ABIOTIC_PH'
  | 'ABIOTIC_WATER'
  | 'ABIOTIC_THERMAL';

export interface DiseaseKnowledgeEntry {
  id: string;
  name: string;
  causalOrganism: string;
  category: PathogenOrDisorderCategory;
  bioticOrAbiotic: 'BIOTIC' | 'ABIOTIC';
  hostCropIds: string[];
  symptoms: string[];
  microscopicCharacteristics: string[];
  favorableConditions: {
    tempMinC?: number;
    tempMaxC?: number;
    rhMinPct?: number;
    requiresLeafWetness?: boolean;
    ecMinDsM?: number;
    phMin?: number;
    phMax?: number;
    moistureMinPct?: number;
    moistureMaxPct?: number;
    summary: string;
  };
  differentialGroup: string;
  confirmatoryMethods: string[];
  managementRecommendations: {
    immediateInspection: string[];
    cultural: string[];
    mechanical: string[];
    biological: string[];
    soilAndNutrient: string[];
    irrigation: string[];
    ipmMeasures: string[];
    safeChemicalGuidance: string;
  };
  isCustom?: boolean;
}

export interface DifferentialCandidate {
  rank: number;
  knowledgeId: string;
  possibleCondition: string;
  causalAgent: string;
  category: 'BIOTIC' | 'ABIOTIC';
  subCategory: PathogenOrDisorderCategory;
  differentialGroup: string;
  supportingEvidence: string[];
  contradictingEvidence: string[];
  environmentalSuitability: 'HIGH' | 'MODERATE' | 'LOW' | 'UNKNOWN';
  imageEvidence: string;
  microscopicEvidence: string;
  confidenceScore: number; // 0-100 triage match score (explicitly NOT trained CNN accuracy)
  recommendedConfirmatoryTest: string;
}

export interface DifferentialDiagnosisResult {
  evaluatedAt: string;
  inconclusive: boolean;
  inconclusiveBanner: string | null;
  diagnosticClassificationLabel: DiagnosticClassificationLabel;
  primaryHypothesis: string;
  candidates: DifferentialCandidate[];
  separatedIndicators: {
    diseaseProbabilityPct: number | null;
    modelConfidencePct: number | null;
    diseaseRiskScore: number;
    diseaseRiskBand: RiskBand;
    plantHealthStatus: string;
    abnormalityPercentage: number | null;
    dataQualityScore: number;
  };
  uncertaintyNote: string;
}

export interface ProtectionDecisionPlan {
  generatedAt: string;
  triggerStatus: 'DIAGNOSIS_SUPPORTED' | 'ENVIRONMENTAL_WATCH_ONLY' | 'INSUFFICIENT_EVIDENCE';
  targetCondition: string;
  immediateInspectionActions: string[];
  culturalControls: string[];
  mechanicalControls: string[];
  biologicalControls: string[];
  soilNutrientCorrections: string[];
  irrigationAdjustments: string[];
  ipmMeasures: string[];
  chemicalGuidance: {
    allowedToRecommend: boolean;
    guidanceText: string;
    phiAndSafetyWarning: string;
  };
  followUpSchedule: string[];
}

export interface FieldConditionAssessment {
  fieldId: string;
  fieldName: string;
  assessedAt: string;
  sampleCountInField: number;
  fieldHealthScore: number | null;
  fieldDiseaseRiskScore: number | null;
  fieldConditionSummary: string;
  weatherSuitabilityStatus: string;
  conduciveThreatWindows: UpcomingDiseaseThreat[];
  soilTrendSummary: string;
  sampleVsFieldNote: string;
}

export interface DiagnosticAnalysisRecord {
  id: string;
  sampleId: string;
  analyzedAt: string;
  mode: 'MANUAL' | 'AUTOMATIC';
  modelPrediction: ModelPredictionResult;
  segmentation: SegmentationMetrics | null;
  soilAssessment: SoilAssessmentResult;
  thermalStats: ThermalMatrixStats | null;
  spectralSummary: {
    hasData: boolean;
    spadCalibrated: boolean;
    estimatedSpad: number | null;
    greenRedRatio: number | null;
    nirRedEdgeRatio: number | null;
    note: string;
  };
  weatherObservation: WeatherObservationRecord | null;
  abnormalities?: AbnormalityItem[];
  riskAssessment: RiskAssessmentResult;
  validationSummary?: MultiSourceValidationSummary | null;
  fusionResult?: IntelligentDataFusionResult | null;
  differentialDiagnosis?: DifferentialDiagnosisResult | null;
  decisionSupport?: ProtectionDecisionPlan | null;
  fieldCondition?: FieldConditionAssessment | null;
  geminiAssistNote: string | null;
}

export interface ExpertVerification {
  id: string;
  sampleId: string;
  analysisId: string;
  status: VerificationStatus;
  expertName: string;
  confirmedDiagnosis: string;
  severityLevel: 'None' | 'Mild' | 'Moderate' | 'Severe' | 'Critical';
  referenceMethod: string;
  notes: string;
  verifiedAt: string;
  eligibleForTraining: boolean;
}

export interface ModelRegistryEntry {
  id: string;
  name: string;
  cropId: string;
  task: 'CLASSIFICATION' | 'DETECTION' | 'SEGMENTATION';
  architecture: string;
  version: string;
  status: 'NOT_TRAINED' | 'TRAINING' | 'VALIDATION_REQUIRED' | 'DEPLOYED_VALIDATED';
  f1Score: number | null;
  mAP50: number | null;
  iouScore: number | null;
  datasetSplitStrategy: string;
  trainedAt: string | null;
  notes: string;
}

export interface CalibrationRecord {
  id: string;
  sensorId: string;
  sensorName: string;
  parameter: string;
  referenceInstrument: string;
  slope: number;
  intercept: number;
  rSquared: number | null;
  calibratedAt: string;
  validUntil: string;
  status: CalibrationStatus;
  notes: string;
}

export interface DeviceConfig {
  id: string;
  deviceName: string;
  interfaceType: 'USB_SERIAL' | 'WIFI_HTTP' | 'MQTT' | 'RS485_MODBUS' | 'USB_UVC' | 'THERMAL_BRIDGE' | 'I2C_GATEWAY' | 'MANUAL';
  portOrAddress: string;
  baudRate: number;
  pollingIntervalMs: number;
  enabled: boolean;
  notes: string;
}
