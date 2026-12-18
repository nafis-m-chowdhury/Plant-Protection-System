import {
  DataConflictRecord,
  ImageAsset,
  IntelligentDataFusionResult,
  LeafWetnessTimeSeriesSummary,
  MultiSourceValidationSummary,
  SensorReading,
  ThermalMatrixStats,
  WeatherObservationRecord,
} from './types';

export interface DataFusionInput {
  readings: SensorReading[];
  leafWetnessSeries?: SensorReading[];
  rainfallEventMm: number | null;
  images: ImageAsset[];
  thermalStats: ThermalMatrixStats | null;
  weatherObservation: WeatherObservationRecord | null;
  validationSummary: MultiSourceValidationSummary;
}

/**
 * Computes Leaf Wetness Duration ONLY when genuine time-series observations exist
 * spanning >= 15 minutes. Strictly refuses to calculate duration from a single point.
 */
export function computeLeafWetnessDuration(series: SensorReading[]): LeafWetnessTimeSeriesSummary {
  const valid = series
    .filter((r) => r.parameter === 'leafWetnessPct' && r.value !== null && Number.isFinite(Date.parse(r.recordedAt)))
    .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));

  if (valid.length === 0) {
    return {
      sampleCount: 0,
      observationSpanHours: null,
      continuousWetnessHours: null,
      status: 'NOT_MEASURED',
      note: 'Capacitive leaf wetness sensor not connected / no readings stored.',
    };
  }

  if (valid.length < 2) {
    return {
      sampleCount: 1,
      observationSpanHours: null,
      continuousWetnessHours: null,
      status: 'INSUFFICIENT_TIME_SERIES_FOR_DURATION',
      note: `Single instantaneous reading (${valid[0].value}%) captured. Duration CANNOT be calculated from 1 point; collect >=2 readings >=15 min apart.`,
    };
  }

  const firstMs = Date.parse(valid[0].recordedAt);
  const lastMs = Date.parse(valid[valid.length - 1].recordedAt);
  const spanHours = Math.round(((lastMs - firstMs) / 3_600_000) * 100) / 100;

  if (spanHours < 0.25) {
    return {
      sampleCount: valid.length,
      observationSpanHours: spanHours,
      continuousWetnessHours: null,
      status: 'INSUFFICIENT_TIME_SERIES_FOR_DURATION',
      note: `${valid.length} readings span only ${Math.round(spanHours * 60)} min (<15 min minimum window). Leaf wetness duration withheld.`,
    };
  }

  let wetHours = 0;
  for (let i = 1; i < valid.length; i++) {
    const dtHours = Math.max(0, (Date.parse(valid[i].recordedAt) - Date.parse(valid[i - 1].recordedAt)) / 3_600_000);
    const prevWet = (valid[i - 1].value ?? 0) >= 35;
    const curWet = (valid[i].value ?? 0) >= 35;
    if (prevWet && curWet) wetHours += dtHours;
    else if (prevWet || curWet) wetHours += dtHours * 0.5;
  }

  return {
    sampleCount: valid.length,
    observationSpanHours: spanHours,
    continuousWetnessHours: Math.round(wetHours * 10) / 10,
    status: 'MEASURED_DURATION',
    note: `Calculated over ${valid.length} time-series readings spanning ${spanHours}h: ${Math.round(wetHours * 10) / 10}h surface wetness (>=35% threshold).`,
  };
}

/**
 * Intelligent Source-Aware Data Fusion Engine.
 * NEVER averages away physically distinct contexts (Weather Station Ambient vs Field Canopy vs Soil).
 */
export function runIntelligentDataFusion(input: DataFusionInput): IntelligentDataFusionResult {
  const latestVal = (param: string): SensorReading | null =>
    input.readings.find((r) => r.parameter === param && r.value !== null && r.qualityFlag !== 'OUT_OF_RANGE') ?? null;

  const airT = latestVal('airTempC');
  const airRh = latestVal('relativeHumidityPct');
  const soilT = latestVal('soilTempC');
  const soilMoist = latestVal('soilMoisturePct');
  const soilPh = latestVal('soilPh');
  const soilEc = latestVal('soilEcDsM');
  const leafWet = latestVal('leafWetnessPct');

  const wx = input.weatherObservation;

  // Source reliability weights (0.0 - 1.0)
  let weatherStationWeight = wx && wx.source !== 'OFFLINE_UNAVAILABLE' ? 0.88 : 0;
  if (wx) {
    if (wx.distanceKm > 25) weatherStationWeight -= 0.25;
    else if (wx.distanceKm > 12) weatherStationWeight -= 0.1;
    if (input.validationSummary.staleFlags.includes('STALE_WEATHER_OBSERVATION')) weatherStationWeight -= 0.15;
    weatherStationWeight = Math.max(0.1, Math.min(1, Math.round(weatherStationWeight * 100) / 100));
  }

  const fieldReadingCount = [airT, airRh, soilT, soilMoist, soilPh, soilEc, leafWet].filter(Boolean).length;
  let fieldDeviceWeight = fieldReadingCount > 0 ? 0.6 + (fieldReadingCount / 7) * 0.38 : 0;
  if (input.validationSummary.calibrationWarnings.length > 0) fieldDeviceWeight -= 0.12;
  if (input.validationSummary.rangeViolations.some((v) => !v.includes('missing'))) fieldDeviceWeight -= 0.15;
  fieldDeviceWeight = fieldReadingCount > 0 ? Math.max(0.15, Math.min(1, Math.round(fieldDeviceWeight * 100) / 100)) : 0;

  let opticalImagingWeight = input.images.length > 0 ? 0.85 : 0;
  if (input.images.some((im) => im.qualityJson && im.qualityJson.status !== 'ACCEPTABLE')) {
    opticalImagingWeight = 0.6;
  }

  // Spatial Relevance Score (0-100)
  let spatialRelevanceScore = 50;
  if (wx) {
    if (wx.distanceKm <= 10) spatialRelevanceScore = 95;
    else if (wx.distanceKm <= 25) spatialRelevanceScore = 78;
    else if (wx.distanceKm <= 50) spatialRelevanceScore = 58;
    else spatialRelevanceScore = 38;
    if (input.validationSummary.spatialWarnings.some((w) => w.includes('Field GPS coordinates missing'))) {
      spatialRelevanceScore = Math.max(30, spatialRelevanceScore - 15);
    }
  } else {
    spatialRelevanceScore = fieldReadingCount > 0 ? 85 : 0; // local probe is physically on plot
  }

  // Conflict Resolution Without Blind Averaging
  const conflicts: DataConflictRecord[] = [];

  if (wx && wx.airTempC !== null && airT?.value !== null && airT?.value !== undefined) {
    const delta = Math.round((airT.value - wx.airTempC) * 10) / 10;
    if (Math.abs(delta) >= 2.0) {
      const biasRisk = Math.abs(delta) >= 4.0;
      conflicts.push({
        id: 'CONF-AIR-TEMP',
        parameter: 'Air Temperature (Canopy vs Station 2m)',
        sourceALabel: `Station ${wx.stationId} Ambient`,
        sourceAValue: `${wx.airTempC} °C`,
        sourceBLabel: `Field SHT41 (${airT.calibrationStatus})`,
        sourceBValue: `${airT.value} °C`,
        deltaDescription: `ΔT = ${delta >= 0 ? '+' : ''}${delta} °C`,
        plausibleReasons: [
          delta > 0
            ? 'Direct solar heating on unshielded SHT41 enclosure or warm stagnant crop canopy'
            : 'Evaporative cooling in flooded/irrigated crop canopy vs exposed station screen',
          `Weather station is ${wx.distanceKm} km away (${wx.matchBasis})`,
        ],
        analyticSelection: biasRisk
          ? 'Keep both readings separated; favor Weather Station ambient baseline for macro stress while auditing SHT41 radiation shield.'
          : 'Preserve both: use Field SHT41 for canopy microclimate dew/sporulation risk and Station for regional trend.',
        uncertaintyStatement: biasRisk
          ? 'HIGH temperature source discrepancy (>=4°C); increases uncertainty on thermal delta & VPD stress thresholds.'
          : 'Moderate microclimate divergence (2–4°C); normal plot-level thermal gradient preserved.',
      });
    }
  }

  if (wx && wx.relativeHumidityPct !== null && airRh?.value !== null && airRh?.value !== undefined) {
    const deltaRh = Math.round((airRh.value - wx.relativeHumidityPct) * 10) / 10;
    if (Math.abs(deltaRh) >= 8.0) {
      conflicts.push({
        id: 'CONF-AIR-RH',
        parameter: 'Relative Humidity (Canopy vs Station)',
        sourceALabel: `Station ${wx.stationId} Ambient`,
        sourceAValue: `${wx.relativeHumidityPct}%`,
        sourceBLabel: `Field SHT41 (${airRh.calibrationStatus})`,
        sourceBValue: `${airRh.value}%`,
        deltaDescription: `ΔRH = ${deltaRh >= 0 ? '+' : ''}${deltaRh}%`,
        plausibleReasons: [
          deltaRh > 0
            ? 'Dense leaf canopy transpiration / standing paddy water raising plot RH above open station'
            : 'Dry upwind plot boundary or SHT41 PTFE filter contamination',
          `Spatial separation ${wx.distanceKm} km`,
        ],
        analyticSelection:
          'Do NOT average; retain Canopy SHT41 RH for localized leaf infection assessment alongside regional station RH.',
        uncertaintyStatement: 'Localized humidity divergence tracked explicitly; foliar pathogen watch uses canopy RH when calibrated.',
      });
    }
  }

  if (leafWet?.value !== null && leafWet?.value !== undefined && wx && wx.dewPointC !== null && airT?.value !== null && airT?.value !== undefined) {
    const dewSpread = Math.round((airT.value - wx.dewPointC) * 10) / 10;
    if ((leafWet.value >= 60 && dewSpread > 5) || (leafWet.value < 20 && dewSpread <= 1.2 && (airRh?.value ?? 0) >= 88)) {
      conflicts.push({
        id: 'CONF-LEAF-WETNESS',
        parameter: 'Leaf Surface Wetness vs Dew-Point Margin',
        sourceALabel: 'Derived Dew-Point Margin',
        sourceAValue: `${dewSpread}°C margin (RH ${airRh?.value ?? wx.relativeHumidityPct}%)`,
        sourceBLabel: 'Capacitive Leaf Wetness Sensor',
        sourceBValue: `${leafWet.value}%`,
        deltaDescription: leafWet.value >= 60 ? 'Wet sensor despite dry air margin' : 'Dry sensor despite near-dew saturation',
        plausibleReasons: [
          'Recent irrigation splash / foliar spray or salt crust residue on capacitive grid',
          'Leaf wetness grid orientation differing from upper sunlit canopy blades',
        ],
        analyticSelection: 'Retain both measurements separately; verify physical leaf surface wetness manually during scouting.',
        uncertaintyStatement: 'Surface moisture disagreement increases moderate uncertainty on short-term sporulation timing.',
      });
    }
  }

  // Missing-data items (Explicit — never extrapolate rainfall or wind!)
  const missingDataItems: string[] = [];
  if (input.rainfallEventMm === null && (!wx || wx.rainfall24hMm === null)) {
    missingDataItems.push('RAINFALL_NOT_RECORDED (neither field gauge nor station rainfall available — never assumed 0 mm)');
  }
  if (!wx || wx.windSpeedKmh === null) {
    missingDataItems.push('WIND_SPEED_MISSING (field device has no anemometer and station wind unavailable — never inferred)');
  }
  if (!wx || wx.solarRadiationWm2 === null) {
    missingDataItems.push('SOLAR_RADIATION_MISSING');
  }
  if (!leafWet || leafWet.value === null) {
    missingDataItems.push('CAPACITIVE_LEAF_WETNESS_DISCONNECTED');
  }
  if (!soilEc || soilEc.value === null) {
    missingDataItems.push('RS485_SOIL_EC_NOT_MEASURED');
  }

  const leafWetnessSeriesInput =
    input.leafWetnessSeries && input.leafWetnessSeries.length > 0
      ? input.leafWetnessSeries
      : leafWet
      ? [leafWet]
      : [];
  const leafWetnessDuration = computeLeafWetnessDuration(leafWetnessSeriesInput);

  const fusionNarrative =
    conflicts.length > 0
      ? `Fused Source A (Station ${wx?.stationId ?? 'N/A'}) and Source B (Field Device) across ${fieldReadingCount} physical channels with ${conflicts.length} conflict(s) explicitly preserved without destructive averaging. Overall Data Quality: ${input.validationSummary.dataQualityScore}/100.`
      : `Source A (Weather Station) and Source B (Field Device) measurements agree within microclimate tolerances across ${fieldReadingCount} measured parameters. Data Quality: ${input.validationSummary.dataQualityScore}/100.`;

  return {
    fusedAt: new Date().toISOString(),
    dataQualityScore: input.validationSummary.dataQualityScore,
    spatialRelevanceScore,
    sourceReliability: {
      weatherStationWeight,
      fieldDeviceWeight,
      opticalImagingWeight,
    },
    preservedMeasurements: {
      stationAmbientAirTempC: wx?.airTempC ?? null,
      canopyMicroclimateAirTempC: airT?.value ?? null,
      stationAmbientRhPct: wx?.relativeHumidityPct ?? null,
      canopyMicroclimateRhPct: airRh?.value ?? null,
      soilTempC: soilT?.value ?? null,
      soilMoisturePct: soilMoist?.value ?? null,
      soilPh: soilPh?.value ?? null,
      soilEcDsM: soilEc?.value ?? null,
      leafWetnessPct: leafWet?.value ?? null,
      thermalCanopyMeanC: input.thermalStats?.meanTempC ?? null,
    },
    leafWetnessDuration,
    conflicts,
    missingDataItems,
    fusionNarrative,
  };
}
