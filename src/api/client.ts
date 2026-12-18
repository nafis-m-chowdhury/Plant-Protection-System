import {
  CalibrationRecord,
  CropCycle,
  CropReference,
  DiagnosticAnalysisRecord,
  DiseaseKnowledgeEntry,
  ExpertVerification,
  Farm,
  Field,
  ImageAsset,
  ModelRegistryEntry,
  MultiSourceValidationSummary,
  Sample,
  SamplingEvent,
  SamplingPoint,
  SensorReading,
  WeatherObservationRecord,
  WeatherStationConfig,
  WeatherStationProtocol,
  WeatherStationRef,
} from '../core/types';

export interface SampleBundle {
  sample: Sample;
  farm?: Farm | null;
  field?: Field | null;
  event: SamplingEvent | null;
  readings: SensorReading[];
  images: ImageAsset[];
  analysis: DiagnosticAnalysisRecord | null;
  verification: ExpertVerification | null;
  weatherObservation: WeatherObservationRecord | null;
  nearestStation: WeatherStationRef | null;
  validationLog?: {
    id: string;
    validatedAt: string;
    dataQualityScore: number;
    autoGatePassed: boolean;
    gateBlockReason: string | null;
    summary: MultiSourceValidationSummary;
  } | null;
}

export interface CustomUpazilaRecord {
  name: string;
  district: string;
  division: string;
  lat: number | null;
  lon: number | null;
}

export interface DashboardSummary {
  totalFarms: number;
  totalFields: number;
  totalSamples: number;
  totalAnalyzed: number;
  totalVerifiedDetections: number;
  highRiskSamples: number;
  hasTrainedModels: boolean;
  isDemonstrationDatasetOnly: boolean;
  weatherStationConfigured: boolean;
  weatherObservationsStored: number;
  indices: {
    diseaseRiskIndex: number | null;
    plantHealthIndex: number | null;
    soilConditionIndex: number | null;
    pestDetectionIndex: number | null;
    pestIndexNote: string;
    environmentalStressIndex: number | null;
    dataQualityIndex: number | null;
  };
  recentActivity: Array<{
    sampleId: string;
    farmId: string;
    fieldId: string;
    cropName: string;
    collectedAt: string;
    status: string;
    isDemo: boolean;
    riskScore: number | null;
    riskBand: string | null;
    dataQualityScore: number | null;
    differentialTop: string | null;
    predictedDisease: string;
    verifiedDiagnosis: string | null;
  }>;
  calibrationSummary: { calibrated: number; total: number };
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  getHealth: () => req<{ status: string; offlineReady: boolean; geminiConfigured: boolean; timestamp: string }>('/api/health'),
  getEsp32Protocol: () => req<{ spec: string }>('/api/protocol/esp32'),
  getDashboard: () => req<DashboardSummary>('/api/dashboard'),

  getCrops: () => req<CropReference[]>('/api/crops'),
  saveCrop: (crop: CropReference) => req<CropReference>('/api/crops', { method: 'POST', body: JSON.stringify(crop) }),

  getKnowledgeBase: () => req<DiseaseKnowledgeEntry[]>('/api/knowledge-base'),
  saveKnowledgeEntry: (entry: DiseaseKnowledgeEntry) =>
    req<DiseaseKnowledgeEntry>('/api/knowledge-base', { method: 'POST', body: JSON.stringify(entry) }),

  getWeatherConfigs: () => req<WeatherStationConfig[]>('/api/weather/configs'),
  saveWeatherConfig: (cfg: WeatherStationConfig) =>
    req<WeatherStationConfig>('/api/weather/configs', { method: 'POST', body: JSON.stringify(cfg) }),

  ingestWeatherProtocol: (
    sampleId: string,
    payload: {
      protocol: WeatherStationProtocol;
      endpointUrl?: string;
      csvText?: string;
      rawFrame?: string;
      jsonPayload?: Record<string, any>;
    }
  ) =>
    req<{ weatherObservation: WeatherObservationRecord }>(`/api/samples/${encodeURIComponent(sampleId)}/weather-ingest`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getFarms: () => req<Farm[]>('/api/farms'),
  createFarm: (data: Omit<Farm, 'id' | 'createdAt'>) => req<Farm>('/api/farms', { method: 'POST', body: JSON.stringify(data) }),

  getFields: (farmId?: string) => req<Field[]>(farmId ? `/api/fields?farmId=${encodeURIComponent(farmId)}` : '/api/fields'),
  createField: (data: Omit<Field, 'id' | 'createdAt'>) => req<Field>('/api/fields', { method: 'POST', body: JSON.stringify(data) }),

  getCycles: (fieldId?: string) => req<CropCycle[]>(fieldId ? `/api/cycles?fieldId=${encodeURIComponent(fieldId)}` : '/api/cycles'),
  createCycle: (data: Omit<CropCycle, 'id' | 'createdAt'>) => req<CropCycle>('/api/cycles', { method: 'POST', body: JSON.stringify(data) }),

  getEvents: (cropCycleId?: string) => req<SamplingEvent[]>(cropCycleId ? `/api/events?cropCycleId=${encodeURIComponent(cropCycleId)}` : '/api/events'),
  createEvent: (data: Omit<SamplingEvent, 'id' | 'createdAt'>) => req<SamplingEvent>('/api/events', { method: 'POST', body: JSON.stringify(data) }),

  getPoints: (eventId?: string) => req<SamplingPoint[]>(eventId ? `/api/points?eventId=${encodeURIComponent(eventId)}` : '/api/points'),
  createPoint: (data: Omit<SamplingPoint, 'id' | 'createdAt'>) => req<SamplingPoint>('/api/points', { method: 'POST', body: JSON.stringify(data) }),

  getSamples: (filters?: Record<string, string>) => {
    const qs = filters ? new URLSearchParams(Object.entries(filters).filter(([, v]) => v !== '')).toString() : '';
    return req<Sample[]>(qs ? `/api/samples?${qs}` : '/api/samples');
  },
  createSample: (data: Omit<Sample, 'id' | 'collectedAt' | 'status'>) => req<Sample>('/api/samples', { method: 'POST', body: JSON.stringify(data) }),
  getSampleBundle: (sampleId: string) => req<SampleBundle>(`/api/samples/${encodeURIComponent(sampleId)}/bundle`),

  saveSampleReadings: (sampleId: string, payload: Record<string, unknown>) =>
    req<{ ok: boolean; readings: SensorReading[]; analysis: DiagnosticAnalysisRecord | null; autoAnalysisBlockedReason?: string | null }>(
      `/api/samples/${encodeURIComponent(sampleId)}/readings`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  getBangladeshLocations: () =>
    req<{
      divisions: string[];
      districts: Array<{ name: string; division: string; lat: number; lon: number; upazilas: Array<{ name: string; lat: number; lon: number }> }>;
      customUpazilas: CustomUpazilaRecord[];
    }>('/api/locations/bangladesh'),

  saveCustomUpazila: (payload: { name: string; district: string; division?: string; lat?: number | null; lon?: number | null }) =>
    req<{ upazila: CustomUpazilaRecord; nearestStation: WeatherStationRef }>('/api/locations/upazilas', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  syncSampleWeather: (
    sampleId: string,
    locationOverride?: { division?: string; district?: string; upazila?: string; gpsCoordinates?: string }
  ) =>
    req<{ weatherObservation: WeatherObservationRecord }>(`/api/samples/${encodeURIComponent(sampleId)}/weather-sync`, {
      method: 'POST',
      body: locationOverride ? JSON.stringify(locationOverride) : undefined,
    }),

  saveSampleImage: (sampleId: string, payload: Record<string, unknown>) =>
    req<ImageAsset>(`/api/samples/${encodeURIComponent(sampleId)}/images`, { method: 'POST', body: JSON.stringify(payload) }),

  updateImageMetadata: (imageId: string, payload: Record<string, unknown>) =>
    req<{ ok: boolean }>(`/api/images/${encodeURIComponent(imageId)}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  analyzeSample: (sampleId: string, mode: 'MANUAL' | 'AUTOMATIC', geminiAssistNote?: string | null, collectWeather = true) =>
    req<DiagnosticAnalysisRecord>(`/api/samples/${encodeURIComponent(sampleId)}/analyze`, {
      method: 'POST',
      body: JSON.stringify({ mode, geminiAssistNote: geminiAssistNote ?? null, collectWeather }),
    }),

  runVisionAssist: (sampleId: string, imagePath: string, cropName: string) =>
    req<{ note: string }>('/api/ai/vision-assist', {
      method: 'POST',
      body: JSON.stringify({ sampleId, imagePath, cropName }),
    }),

  verifySample: (sampleId: string, payload: Record<string, unknown>) =>
    req<ExpertVerification>(`/api/samples/${encodeURIComponent(sampleId)}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getModels: () => req<ModelRegistryEntry[]>('/api/models'),
  updateModel: (id: string, updates: Partial<ModelRegistryEntry>) =>
    req<{ ok: boolean }>(`/api/models/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(updates) }),

  getCalibrations: () => req<CalibrationRecord[]>('/api/calibrations'),
  saveCalibration: (rec: CalibrationRecord) => req<CalibrationRecord>('/api/calibrations', { method: 'POST', body: JSON.stringify(rec) }),

  getBackups: () => req<Array<{ fileName: string; sizeBytes: number; createdAt: string }>>('/api/backups'),
  createBackup: () => req<{ fileName: string; sizeBytes: number }>('/api/backups', { method: 'POST' }),
};
