import { resolveLocationCoordinates } from './bangladeshLocations';
import {
  CropReference,
  FavourableFieldAssessment,
  UpcomingDiseaseThreat,
  WeatherForecastHour,
  WeatherMatchComparison,
  WeatherObservationRecord,
  WeatherStationRef,
} from './types';

export interface BangladeshStationSeed {
  stationId: string;
  stationName: string;
  district: string;
  lat: number;
  lon: number;
  elevationM: number;
}

export const BANGLADESH_WEATHER_STATIONS: BangladeshStationSeed[] = [
  { stationId: '41923', stationName: 'Dhaka (Agargaon BMD HQ)', district: 'Dhaka', lat: 23.7798, lon: 90.3792, elevationM: 9 },
  { stationId: '41883', stationName: 'Bogura BMD Observatory', district: 'Bogura', lat: 24.8481, lon: 89.373, elevationM: 20 },
  { stationId: '41933', stationName: 'Cumilla BMD Observatory', district: 'Cumilla', lat: 23.433, lon: 91.183, elevationM: 10 },
  { stationId: '41895', stationName: 'Rajshahi BMD Observatory', district: 'Rajshahi', lat: 24.367, lon: 88.7, elevationM: 20 },
  { stationId: '41891', stationName: 'Sylhet BMD Observatory', district: 'Sylhet', lat: 24.9, lon: 91.883, elevationM: 35 },
  { stationId: '41859', stationName: 'Rangpur BMD Observatory', district: 'Rangpur', lat: 25.733, lon: 89.233, elevationM: 34 },
  { stationId: '41863', stationName: 'Dinajpur BMD Observatory', district: 'Dinajpur', lat: 25.65, lon: 88.683, elevationM: 37 },
  { stationId: '41886', stationName: 'Mymensingh BMD Observatory', district: 'Mymensingh', lat: 24.717, lon: 90.433, elevationM: 19 },
  { stationId: '41947', stationName: 'Khulna BMD Observatory', district: 'Khulna', lat: 22.783, lon: 89.533, elevationM: 4 },
  { stationId: '41936', stationName: 'Jessore BMD Observatory', district: 'Jashore', lat: 23.183, lon: 89.167, elevationM: 7 },
  { stationId: '41950', stationName: 'Barishal BMD Observatory', district: 'Barishal', lat: 22.75, lon: 90.367, elevationM: 4 },
  { stationId: '41978', stationName: 'Chattogram (Patenga BMD)', district: 'Chattogram', lat: 22.267, lon: 91.817, elevationM: 6 },
  { stationId: '41992', stationName: "Cox's Bazar BMD Observatory", district: "Cox's Bazar", lat: 21.433, lon: 91.933, elevationM: 4 },
  { stationId: '41960', stationName: 'Patuakhali BMD Observatory', district: 'Patuakhali', lat: 22.333, lon: 90.333, elevationM: 3 },
  { stationId: '41946', stationName: 'Satkhira BMD Observatory', district: 'Satkhira', lat: 22.717, lon: 89.083, elevationM: 6 },
  { stationId: '41907', stationName: 'Ishwardi BMD Observatory', district: 'Pabna', lat: 24.133, lon: 89.05, elevationM: 14 },
  { stationId: '41929', stationName: 'Faridpur BMD Observatory', district: 'Faridpur', lat: 23.6, lon: 89.85, elevationM: 9 },
  { stationId: '41909', stationName: 'Tangail BMD Observatory', district: 'Tangail', lat: 24.25, lon: 89.933, elevationM: 12 },
  { stationId: '41858', stationName: 'Sayedpur BMD Observatory', district: 'Nilphamari', lat: 25.75, lon: 88.917, elevationM: 38 },
  { stationId: '41915', stationName: 'Srimangal BMD Observatory', district: 'Moulvibazar', lat: 24.3, lon: 91.733, elevationM: 23 },
  { stationId: '41941', stationName: 'Chandpur BMD Observatory', district: 'Chandpur', lat: 23.267, lon: 90.7, elevationM: 7 },
  { stationId: '41943', stationName: 'Feni BMD Observatory', district: 'Feni', lat: 23.033, lon: 91.417, elevationM: 8 },
  { stationId: '41951', stationName: 'Bhola BMD Observatory', district: 'Bhola', lat: 22.683, lon: 90.65, elevationM: 5 },
  { stationId: '41984', stationName: 'Khepupara BMD Observatory', district: 'Patuakhali', lat: 21.983, lon: 90.233, elevationM: 3 },
  { stationId: '41958', stationName: 'Mongla BMD Observatory', district: 'Bagerhat', lat: 22.467, lon: 89.6, elevationM: 4 },
  { stationId: '41926', stationName: 'Chuadanga BMD Observatory', district: 'Chuadanga', lat: 23.65, lon: 88.817, elevationM: 12 },
  { stationId: '41939', stationName: 'Madaripur BMD Observatory', district: 'Madaripur', lat: 23.167, lon: 90.183, elevationM: 7 },
  { stationId: '41953', stationName: 'Maijdee Court BMD Observatory', district: 'Noakhali', lat: 22.867, lon: 91.1, elevationM: 6 },
  { stationId: '41966', stationName: 'Rangamati BMD Observatory', district: 'Rangamati', lat: 22.533, lon: 92.2, elevationM: 63 },
  { stationId: '41998', stationName: 'Teknaf BMD Observatory', district: "Cox's Bazar", lat: 20.867, lon: 92.3, elevationM: 5 },
  { stationId: '41974', stationName: 'Sitakunda BMD Observatory', district: 'Chattogram', lat: 22.617, lon: 91.7, elevationM: 7 },
  { stationId: '41964', stationName: 'Sandwip BMD Observatory', district: 'Chattogram', lat: 22.483, lon: 91.433, elevationM: 4 },
  { stationId: '41963', stationName: 'Hatiya BMD Observatory', district: 'Noakhali', lat: 22.433, lon: 91.1, elevationM: 4 },
  { stationId: '41989', stationName: 'Kutubdia BMD Observatory', district: "Cox's Bazar", lat: 21.817, lon: 91.85, elevationM: 4 },
  { stationId: '41861', stationName: 'Rajarhat BMD Observatory', district: 'Kurigram', lat: 25.8, lon: 89.55, elevationM: 32 },
  { stationId: '41856', stationName: 'Dimla BMD Observatory', district: 'Nilphamari', lat: 26.133, lon: 88.933, elevationM: 38 },
  { stationId: '41931', stationName: 'Gopalganj BMD Observatory', district: 'Gopalganj', lat: 23.005, lon: 89.827, elevationM: 6 },
];

export function parseGpsCoordinates(raw?: string | null): { lat: number; lon: number } | null {
  if (!raw || !raw.trim()) return null;
  const cleaned = raw.trim();

  const parts = cleaned.split(/[,\s;]+/).filter(Boolean);
  const nums: number[] = [];
  const dirs: string[] = [];

  for (const p of parts) {
    const numMatch = p.match(/-?\d+(\.\d+)?/);
    if (numMatch) nums.push(Number(numMatch[0]));
    const dirMatch = p.match(/[NSEW]/i);
    if (dirMatch) dirs.push(dirMatch[0].toUpperCase());
  }

  if (nums.length >= 2 && Number.isFinite(nums[0]) && Number.isFinite(nums[1])) {
    let lat = nums[0];
    let lon = nums[1];
    if (dirs.includes('S') && lat > 0) lat = -lat;
    if (dirs.includes('W') && lon > 0) lon = -lon;
    if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
      return { lat, lon };
    }
  }
  return null;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function nearestStationToLatLon(
  lat: number,
  lon: number,
  matchBasis: WeatherStationRef['matchBasis']
): WeatherStationRef {
  let best = BANGLADESH_WEATHER_STATIONS[0];
  let bestDist = Infinity;
  for (const st of BANGLADESH_WEATHER_STATIONS) {
    const d = haversineKm(lat, lon, st.lat, st.lon);
    if (d < bestDist) {
      bestDist = d;
      best = st;
    }
  }
  return {
    stationId: best.stationId,
    stationName: best.stationName,
    district: best.district,
    lat: best.lat,
    lon: best.lon,
    elevationM: best.elevationM,
    distanceKm: bestDist,
    matchBasis,
  };
}

export function findNearestWeatherStation(
  gpsCoordinates?: string | null,
  district?: string | null,
  upazila?: string | null,
  division?: string | null
): WeatherStationRef {
  const parsed = parseGpsCoordinates(gpsCoordinates);
  if (parsed) {
    return nearestStationToLatLon(parsed.lat, parsed.lon, 'FIELD_GPS');
  }

  const resolved = resolveLocationCoordinates(upazila, district, division);
  if (resolved.lat !== null && resolved.lon !== null) {
    return nearestStationToLatLon(
      resolved.lat,
      resolved.lon,
      resolved.basis === 'UPAZILA_COORDS' ? 'UPAZILA_COORDS' : 'DISTRICT_CENTROID'
    );
  }

  if (district && district.trim()) {
    const q = district.trim().toLowerCase();
    const byDistrict = BANGLADESH_WEATHER_STATIONS.find(
      (st) => st.district.toLowerCase() === q || st.stationName.toLowerCase().includes(q)
    );
    if (byDistrict) {
      return {
        ...byDistrict,
        distanceKm: 0,
        matchBasis: 'FARM_DISTRICT',
      };
    }
  }

  const fallback = BANGLADESH_WEATHER_STATIONS[0];
  return {
    ...fallback,
    distanceKm: 0,
    matchBasis: 'DEFAULT_BANGLADESH_CENTER',
  };
}

export interface FieldWeatherMatchInput {
  fieldAirTempC: number | null;
  fieldRelativeHumidityPct: number | null;
  fieldRainfallMm: number | null;
}

export interface StationTelemetrySlice {
  source: WeatherObservationRecord['source'];
  airTempC: number | null;
  relativeHumidityPct: number | null;
  dewPointC: number | null;
  rainfallCurrentMm: number | null;
  rainfall24hMm: number | null;
  windSpeedKmh: number | null;
  surfacePressureHpa: number | null;
  cloudCoverPct: number | null;
  solarRadiationWm2: number | null;
  vpdKpa: number | null;
}

export function matchFieldAndStationWeather(
  fieldInput: FieldWeatherMatchInput,
  station: StationTelemetrySlice
): WeatherMatchComparison {
  const flags: string[] = [];

  if (station.source === 'OFFLINE_UNAVAILABLE' || station.airTempC === null || station.relativeHumidityPct === null) {
    return {
      matchStatus: 'STATION_OFFLINE',
      fieldAirTempC: fieldInput.fieldAirTempC,
      fieldRelativeHumidityPct: fieldInput.fieldRelativeHumidityPct,
      fieldRainfallMm: fieldInput.fieldRainfallMm,
      airTempDeltaC: null,
      humidityDeltaPct: null,
      dewPointMarginC: null,
      effectiveRainfall24hMm: fieldInput.fieldRainfallMm,
      rainfallSource: fieldInput.fieldRainfallMm !== null ? 'FIELD_GAUGE' : 'MISSING',
      flags: ['STATION_FEED_UNAVAILABLE'],
      summary: 'Nearest weather station feed could not be reached (offline or timed out); only local laptop telemetry is active.',
    };
  }

  const round1 = (v: number) => Math.round(v * 10) / 10;

  const airTempDeltaC =
    fieldInput.fieldAirTempC !== null ? round1(fieldInput.fieldAirTempC - station.airTempC) : null;
  const humidityDeltaPct =
    fieldInput.fieldRelativeHumidityPct !== null ? round1(fieldInput.fieldRelativeHumidityPct - station.relativeHumidityPct) : null;

  const refAirTemp = fieldInput.fieldAirTempC ?? station.airTempC;
  const dewPointMarginC =
    station.dewPointC !== null && refAirTemp !== null ? round1(refAirTemp - station.dewPointC) : null;

  const effectiveRainfall24hMm =
    fieldInput.fieldRainfallMm !== null ? fieldInput.fieldRainfallMm : station.rainfall24hMm;
  const rainfallSource: WeatherMatchComparison['rainfallSource'] =
    fieldInput.fieldRainfallMm !== null
      ? 'FIELD_GAUGE'
      : station.rainfall24hMm !== null
      ? 'NEAREST_WEATHER_STATION'
      : 'MISSING';

  if (fieldInput.fieldRainfallMm === null && station.rainfall24hMm !== null) {
    flags.push('STATION_RAINFALL_SUPPLEMENTED');
  }
  if (dewPointMarginC !== null && dewPointMarginC <= 2.0) {
    flags.push('ACTIVE_DEW_CONDENSATION_RISK');
  }
  if (station.windSpeedKmh !== null && station.windSpeedKmh >= 15) {
    flags.push('HIGH_SPORE_DISPERSAL_WIND');
  }

  let matchStatus: WeatherMatchComparison['matchStatus'] = 'MATCHED_NOMINAL';

  if (airTempDeltaC === null && humidityDeltaPct === null) {
    matchStatus = 'STATION_ONLY_NO_LOCAL_SHT41';
    flags.push('LOCAL_SHT41_NOT_COLLECTED');
    return {
      matchStatus,
      fieldAirTempC: null,
      fieldRelativeHumidityPct: null,
      fieldRainfallMm: fieldInput.fieldRainfallMm,
      airTempDeltaC: null,
      humidityDeltaPct: null,
      dewPointMarginC,
      effectiveRainfall24hMm,
      rainfallSource,
      flags,
      summary: `Nearest station telemetry collected (${station.airTempC}°C, ${station.relativeHumidityPct}% RH), awaiting local ESP32 SHT41 sample readings for microclimate comparison.`,
    };
  }

  if (airTempDeltaC !== null && Math.abs(airTempDeltaC) >= 4.0) {
    matchStatus = 'POSSIBLE_SENSOR_BIAS';
    flags.push('SENSOR_TEMP_DISCREPANCY_CHECK_SHADING');
  } else if (airTempDeltaC !== null && Math.abs(airTempDeltaC) >= 2.0) {
    matchStatus = 'MICROCLIMATE_DIVERGENCE';
    flags.push(airTempDeltaC > 0 ? 'CANOPY_THERMAL_ELEVATION' : 'CANOPY_EVAPORATIVE_COOLING');
  }

  if (humidityDeltaPct !== null && Math.abs(humidityDeltaPct) >= 8.0) {
    if (matchStatus === 'MATCHED_NOMINAL') matchStatus = 'MICROCLIMATE_DIVERGENCE';
    flags.push(humidityDeltaPct > 0 ? 'ELEVATED_CANOPY_HUMIDITY_MICROCLIMATE' : 'DRIER_CANOPY_THAN_STATION');
  }

  const parts: string[] = [];
  if (airTempDeltaC !== null) {
    parts.push(`ΔT=${airTempDeltaC >= 0 ? '+' : ''}${airTempDeltaC}°C vs station`);
  }
  if (humidityDeltaPct !== null) {
    parts.push(`ΔRH=${humidityDeltaPct >= 0 ? '+' : ''}${humidityDeltaPct}% vs station`);
  }
  if (dewPointMarginC !== null) {
    parts.push(`Dew margin ${dewPointMarginC}°C`);
  }
  if (rainfallSource === 'NEAREST_WEATHER_STATION' && effectiveRainfall24hMm !== null) {
    parts.push(`24h station rainfall ${effectiveRainfall24hMm} mm matched`);
  }

  return {
    matchStatus,
    fieldAirTempC: fieldInput.fieldAirTempC,
    fieldRelativeHumidityPct: fieldInput.fieldRelativeHumidityPct,
    fieldRainfallMm: fieldInput.fieldRainfallMm,
    airTempDeltaC,
    humidityDeltaPct,
    dewPointMarginC,
    effectiveRainfall24hMm,
    rainfallSource,
    flags,
    summary: `Laptop SHT41 matched against nearest BMD station (${parts.join('; ')}).`,
  };
}

function onsetWindowFromHourIndex(idx: number): UpcomingDiseaseThreat['onsetWindow'] {
  if (idx <= 6) return 'IMMEDIATE';
  if (idx <= 24) return 'WITHIN_12_24H';
  if (idx <= 48) return 'WITHIN_24_48H';
  return 'WITHIN_48_72H';
}

export function analyzeFavourableAndUpcomingThreats(
  crop: CropReference,
  forecast72hHours: WeatherForecastHour[],
  currentStation: StationTelemetrySlice,
  localField?: {
    airTempC: number | null;
    relativeHumidityPct: number | null;
    soilMoisturePct: number | null;
    soilEcDsM: number | null;
    soilPh: number | null;
  }
): FavourableFieldAssessment {
  if (currentStation.source === 'OFFLINE_UNAVAILABLE' && forecast72hHours.length === 0) {
    return {
      overallConditionStatus: 'STATION_OFFLINE',
      favourableIndicators: [],
      unfavourableStressors: ['Nearest weather station feed offline; upcoming 72h threat trace unavailable.'],
      forecast72hHours: [],
      upcomingThreats: [],
      summary: 'Weather station offline; connect laptop to sync upcoming 72h disease & field-condition forecast.',
    };
  }

  const favourableIndicators: string[] = [];
  const unfavourableStressors: string[] = [];

  const effTemp = localField?.airTempC ?? currentStation.airTempC;
  const effRh = localField?.relativeHumidityPct ?? currentStation.relativeHumidityPct;

  if (effTemp !== null) {
    if (effTemp >= crop.airTempMinC && effTemp <= crop.airTempMaxC) {
      favourableIndicators.push(`Air temperature (${effTemp}°C) is within ${crop.name} optimal envelope (${crop.airTempMinC}–${crop.airTempMaxC}°C).`);
    } else {
      unfavourableStressors.push(`Air temperature (${effTemp}°C) is outside ${crop.name} optimal range (${crop.airTempMinC}–${crop.airTempMaxC}°C).`);
    }
  }

  if (effRh !== null) {
    if (effRh < crop.rhConduciveDiseasePct) {
      favourableIndicators.push(`Relative humidity (${effRh}%) is below high-risk foliar sporulation threshold (< ${crop.rhConduciveDiseasePct}%).`);
    } else {
      unfavourableStressors.push(`Relative humidity (${effRh}%) reaches/exceeds disease-conducive threshold (≥ ${crop.rhConduciveDiseasePct}%).`);
    }
  }

  if (currentStation.dewPointC !== null && effTemp !== null) {
    const spread = Math.round((effTemp - currentStation.dewPointC) * 10) / 10;
    if (spread > 3.0) {
      favourableIndicators.push(`Dry canopy dew-point margin (${spread}°C above dew point) limits prolonged leaf wetness.`);
    } else {
      unfavourableStressors.push(`Narrow dew-point margin (${spread}°C) promotes leaf surface condensation and spore germination.`);
    }
  }

  if (localField?.soilMoisturePct !== null && localField?.soilMoisturePct !== undefined) {
    if (localField.soilMoisturePct >= crop.moistureMinPct && localField.soilMoisturePct <= crop.moistureMaxPct) {
      favourableIndicators.push(`Root-zone moisture (${localField.soilMoisturePct}%) is favourable for ${crop.name}.`);
    } else {
      unfavourableStressors.push(`Root-zone moisture (${localField.soilMoisturePct}%) is outside ${crop.moistureMinPct}–${crop.moistureMaxPct}% target.`);
    }
  }

  // Scan upcoming 72-hour weather station trace for disease & stress threats
  const upcomingThreats: UpcomingDiseaseThreat[] = [];
  const leafWetnessHours: Array<{ idx: number; hour: WeatherForecastHour }> = [];
  const rainHours: Array<{ idx: number; hour: WeatherForecastHour }> = [];
  const heatHours: Array<{ idx: number; hour: WeatherForecastHour }> = [];
  const coldHours: Array<{ idx: number; hour: WeatherForecastHour }> = [];

  forecast72hHours.forEach((h, idx) => {
    const temp = h.tempC;
    const rh = h.rhPct;
    const dp = h.dewPointC;
    const rain = h.rainMm ?? 0;
    const vpd = h.vpdKpa ?? 0;

    const dewMargin = temp !== null && dp !== null ? temp - dp : null;
    const diseaseTempWindow = temp !== null && temp >= 12 && temp <= 32;
    if (
      diseaseTempWindow &&
      ((rh !== null && rh >= crop.rhConduciveDiseasePct) || (dewMargin !== null && dewMargin <= 2.0))
    ) {
      leafWetnessHours.push({ idx, hour: h });
    }

    if (rain >= 0.5) {
      rainHours.push({ idx, hour: h });
    }

    if ((temp !== null && temp > crop.airTempMaxC + 1.5) || vpd >= 2.2) {
      heatHours.push({ idx, hour: h });
    }

    if (temp !== null && temp < crop.airTempMinC - 1.0) {
      coldHours.push({ idx, hour: h });
    }
  });

  if (leafWetnessHours.length >= 3) {
    const first = leafWetnessHours[0];
    const severity: UpcomingDiseaseThreat['severity'] =
      leafWetnessHours.length >= 18 ? 'Very High' : leafWetnessHours.length >= 10 ? 'High' : 'Moderate';
    upcomingThreats.push({
      id: 'THREAT-LEAF-WETNESS',
      title: 'Upcoming Fungal / Oomycete Sporulation & Leaf-Wetness Threat',
      category: 'LEAF_WETNESS',
      onsetWindow: onsetWindowFromHourIndex(first.idx),
      severity,
      conduciveHours: leafWetnessHours.length,
      peakHourIso: first.hour.time,
      candidatePathogens: crop.majorDiseases.slice(0, 3),
      triggerSummary: `Weather station forecasts ${leafWetnessHours.length} hour(s) over the next 72h with RH ≥ ${crop.rhConduciveDiseasePct}% or dew-point margin ≤ 2°C.`,
      recommendedAction: 'Scout lower canopy leaves early morning for lesions/sporulation and avoid late-evening overhead irrigation.',
    });
  }

  const totalRain72h = Math.round(
    forecast72hHours.reduce((s, h) => s + (h.rainMm ?? 0), 0) * 10
  ) / 10;
  const maxWindDuringRain = rainHours.reduce((m, x) => Math.max(m, x.hour.windSpeedKmh ?? 0), 0);

  if (totalRain72h >= 5.0 || rainHours.length >= 3) {
    const firstRain = rainHours[0];
    const severity: UpcomingDiseaseThreat['severity'] =
      totalRain72h >= 25 || (totalRain72h >= 12 && maxWindDuringRain >= 15)
        ? 'Very High'
        : totalRain72h >= 12
        ? 'High'
        : 'Moderate';
    upcomingThreats.push({
      id: 'THREAT-RAIN-SPLASH',
      title: 'Upcoming Rain-Splash Dispersal & Waterlogging Threat',
      category: 'RAIN_SPLASH',
      onsetWindow: firstRain ? onsetWindowFromHourIndex(firstRain.idx) : 'WITHIN_24_48H',
      severity,
      conduciveHours: rainHours.length,
      peakHourIso: firstRain?.hour.time ?? null,
      candidatePathogens: crop.majorDiseases.slice(0, 2),
      triggerSummary: `Weather station forecasts ${totalRain72h} mm total rainfall across ${rainHours.length} wet hour(s) (peak wind ${maxWindDuringRain.toFixed(1)} km/h).`,
      recommendedAction: 'Verify plot drainage channels, monitor soil moisture saturation, and inspect margins for bacterial blight/rot spread after rain.',
    });
  }

  if (heatHours.length >= 4) {
    const firstHeat = heatHours[0];
    upcomingThreats.push({
      id: 'THREAT-HEAT-VPD',
      title: 'Upcoming Heat & High Vapor-Pressure-Deficit (VPD) Stress',
      category: 'HEAT_VPD_STRESS',
      onsetWindow: onsetWindowFromHourIndex(firstHeat.idx),
      severity: heatHours.length >= 12 ? 'High' : 'Moderate',
      conduciveHours: heatHours.length,
      peakHourIso: firstHeat.hour.time,
      candidatePathogens: ['Transpiration Wilt / Blossom Drop', ...crop.majorPests.slice(0, 2)],
      triggerSummary: `${heatHours.length} upcoming hour(s) exceed ${crop.airTempMaxC}°C or VPD ≥ 2.2 kPa, increasing sucking-pest and wilting pressure.`,
      recommendedAction: 'Check midday thermal delta (MLX90640) and irrigate during cool morning hours if moisture drops.',
    });
  }

  if (coldHours.length >= 4) {
    const firstCold = coldHours[0];
    upcomingThreats.push({
      id: 'THREAT-COLD-CHILL',
      title: 'Upcoming Cold Night / Chilling Injury Window',
      category: 'COLD_STRESS',
      onsetWindow: onsetWindowFromHourIndex(firstCold.idx),
      severity: coldHours.length >= 14 ? 'High' : 'Moderate',
      conduciveHours: coldHours.length,
      peakHourIso: firstCold.hour.time,
      candidatePathogens: ['Cold-Induced Chlorosis / Seedling Damping-Off', ...crop.majorDiseases.slice(0, 1)],
      triggerSummary: `${coldHours.length} upcoming hour(s) drop below ${crop.airTempMinC}°C optimal minimum for ${crop.name}.`,
      recommendedAction: 'Protect tender seedlings and monitor morning dew accumulation for fungal blight.',
    });
  }

  const hasVeryHigh = upcomingThreats.some((t) => t.severity === 'Very High' || t.severity === 'High');
  const hasAnyThreat = upcomingThreats.length > 0;
  let overallConditionStatus: FavourableFieldAssessment['overallConditionStatus'] = 'FAVOURABLE_LOW_THREAT';
  if (hasVeryHigh) {
    overallConditionStatus = 'HIGH_THREAT_IMMINENT';
  } else if (hasAnyThreat) {
    overallConditionStatus = 'CONDUCIVE_WATCH';
  } else if (unfavourableStressors.length >= 2) {
    overallConditionStatus = 'STRESS_ALERT';
  }

  const summary =
    upcomingThreats.length > 0
      ? `Detected ${upcomingThreats.length} upcoming weather-driven threat(s) over the next 72h for ${crop.name}: ${upcomingThreats.map((t) => `${t.title} (${t.onsetWindow})`).join('; ')}.`
      : `Field and upcoming 72h weather station conditions appear broadly favourable for ${crop.name} with low forecast pathogen-conduciveness.`;

  return {
    overallConditionStatus,
    favourableIndicators,
    unfavourableStressors,
    forecast72hHours,
    upcomingThreats,
    summary,
  };
}

export async function fetchOpenMeteoStationObservation(
  station: WeatherStationRef,
  timeoutMs = 7000
): Promise<{
  source: WeatherObservationRecord['source'];
  observedAt: string;
  telemetry: StationTelemetrySlice;
  forecast72hHours: WeatherForecastHour[];
  rawPayload: string | null;
}> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${station.lat}&longitude=${station.lon}` +
    `&current=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,rain,wind_speed_10m,surface_pressure,cloud_cover,shortwave_radiation,vapour_pressure_deficit` +
    `&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,wind_speed_10m,vapour_pressure_deficit&past_days=1&forecast_days=4&timezone=Asia%2FDhaka`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }
    const json: any = await res.json();
    const cur = json?.current || {};
    const hourly = json?.hourly || {};
    const hourlyTimes: string[] = Array.isArray(hourly.time) ? hourly.time : [];
    const hourlyPrecip: Array<number | null> = Array.isArray(hourly.precipitation) ? hourly.precipitation : [];
    const hourlyTemp: Array<number | null> = Array.isArray(hourly.temperature_2m) ? hourly.temperature_2m : [];
    const hourlyRh: Array<number | null> = Array.isArray(hourly.relative_humidity_2m) ? hourly.relative_humidity_2m : [];
    const hourlyDew: Array<number | null> = Array.isArray(hourly.dew_point_2m) ? hourly.dew_point_2m : [];
    const hourlyWind: Array<number | null> = Array.isArray(hourly.wind_speed_10m) ? hourly.wind_speed_10m : [];
    const hourlyVpd: Array<number | null> = Array.isArray(hourly.vapour_pressure_deficit) ? hourly.vapour_pressure_deficit : [];

    const curTimeStr = typeof cur.time === 'string' ? cur.time : '';
    let curIdx = hourlyTimes.findIndex((t) => t === curTimeStr);
    if (curIdx < 0) {
      // Find closest hourly slot >= current hour prefix or default index 24 (after 1 past_day)
      const hourPrefix = curTimeStr.slice(0, 13);
      curIdx = hourlyTimes.findIndex((t) => t.startsWith(hourPrefix));
      if (curIdx < 0) curIdx = Math.min(24, Math.max(0, hourlyTimes.length - 1));
    }

    // Past 24h accumulated precipitation up to curIdx
    let rainfall24hMm: number | null = null;
    if (hourlyPrecip.length > 0 && hourlyTimes.length === hourlyPrecip.length) {
      const startIdx = Math.max(0, curIdx - 23);
      const slice = hourlyPrecip.slice(startIdx, curIdx + 1).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      if (slice.length > 0) {
        rainfall24hMm = Math.round(slice.reduce((a, b) => a + b, 0) * 10) / 10;
      }
    }

    const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
    const num2 = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);

    // Next 72 upcoming hours starting from curIdx
    const forecast72hHours: WeatherForecastHour[] = [];
    for (let i = curIdx; i < Math.min(hourlyTimes.length, curIdx + 72); i++) {
      forecast72hHours.push({
        time: hourlyTimes[i],
        tempC: num(hourlyTemp[i]),
        rhPct: num(hourlyRh[i]),
        dewPointC: num(hourlyDew[i]),
        rainMm: num(hourlyPrecip[i]),
        windSpeedKmh: num(hourlyWind[i]),
        vpdKpa: num2(hourlyVpd[i]),
      });
    }

    return {
      source: 'OPEN_METEO_NEAREST_STATION',
      observedAt: typeof cur.time === 'string' ? cur.time : new Date().toISOString(),
      telemetry: {
        source: 'OPEN_METEO_NEAREST_STATION',
        airTempC: num(cur.temperature_2m),
        relativeHumidityPct: num(cur.relative_humidity_2m),
        dewPointC: num(cur.dew_point_2m),
        rainfallCurrentMm: num(cur.precipitation ?? cur.rain),
        rainfall24hMm,
        windSpeedKmh: num(cur.wind_speed_10m),
        surfacePressureHpa: num(cur.surface_pressure),
        cloudCoverPct: num(cur.cloud_cover),
        solarRadiationWm2: num(cur.shortwave_radiation),
        vpdKpa: num2(cur.vapour_pressure_deficit),
      },
      forecast72hHours,
      rawPayload: JSON.stringify(cur),
    };
  } catch {
    return {
      source: 'OFFLINE_UNAVAILABLE',
      observedAt: new Date().toISOString(),
      telemetry: {
        source: 'OFFLINE_UNAVAILABLE',
        airTempC: null,
        relativeHumidityPct: null,
        dewPointC: null,
        rainfallCurrentMm: null,
        rainfall24hMm: null,
        windSpeedKmh: null,
        surfacePressureHpa: null,
        cloudCoverPct: null,
        solarRadiationWm2: null,
        vpdKpa: null,
      },
      forecast72hHours: [],
      rawPayload: null,
    };
  } finally {
    clearTimeout(timer);
  }
}
