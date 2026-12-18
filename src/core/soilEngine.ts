import { CropReference, SoilAssessmentResult } from './types';

export interface EnvironmentalInput {
  airTempC: number | null;
  relativeHumidityPct: number | null;
  soilTempC: number | null;
  soilMoisturePct: number | null;
  soilPh: number | null;
  soilEcDsM: number | null;
  rainfallMm: number | null; // null = MISSING_RAINFALL_DATA (never treated as 0)
}

export function assessSoilAndEnvironment(
  input: EnvironmentalInput,
  crop: CropReference
): SoilAssessmentResult {
  const missingDataWarnings: string[] = [];
  const scientificDisclaimers: string[] = [
    'Bulk Soil EC (dS/m) reflects total soluble ion salinity and moisture conductivity; it does NOT measure N, P, K, or individual nutrient concentrations.',
  ];

  if (input.rainfallMm === null || input.rainfallMm === undefined) {
    missingDataWarnings.push('MISSING_RAINFALL_DATA: Recent rainfall telemetry not recorded (not assumed to be 0 mm).');
  }

  // 1. Moisture stress
  let moistureStress = { status: 'NOT_MEASURED', detail: 'Soil moisture reading unavailable.', severity: 0 };
  if (input.soilMoisturePct === null) {
    missingDataWarnings.push('Soil moisture reading missing.');
  } else if (input.soilMoisturePct < crop.moistureMinPct) {
    const deficit = crop.moistureMinPct - input.soilMoisturePct;
    const sev = Math.min(100, Math.round(25 + deficit * 2.5));
    moistureStress = {
      status: deficit > 15 ? 'SEVERE_DEFICIT' : 'MOISTURE_DEFICIT',
      detail: `${input.soilMoisturePct.toFixed(1)}% is below ${crop.name} reference range (${crop.moistureMinPct}–${crop.moistureMaxPct}%).`,
      severity: sev,
    };
  } else if (input.soilMoisturePct > crop.moistureMaxPct) {
    const excess = input.soilMoisturePct - crop.moistureMaxPct;
    const sev = Math.min(100, Math.round(25 + excess * 3));
    moistureStress = {
      status: excess > 10 ? 'WATERLOGGING_RISK' : 'EXCESS_MOISTURE',
      detail: `${input.soilMoisturePct.toFixed(1)}% exceeds upper threshold (${crop.moistureMaxPct}%), elevating root hypoxia / wilt risk.`,
      severity: sev,
    };
  } else {
    moistureStress = {
      status: 'OPTIMAL',
      detail: `${input.soilMoisturePct.toFixed(1)}% within ${crop.moistureMinPct}–${crop.moistureMaxPct}% target range.`,
      severity: 5,
    };
  }

  // 2. Salinity stress (Bulk EC — NOT NPK)
  let salinityStress = { status: 'NOT_MEASURED', detail: 'Soil EC reading unavailable.', severity: 0 };
  if (input.soilEcDsM === null) {
    missingDataWarnings.push('Soil EC (dS/m) reading missing.');
  } else if (input.soilEcDsM >= crop.ecHighSalinityDsM) {
    const excess = input.soilEcDsM - crop.ecHighSalinityDsM;
    salinityStress = {
      status: 'HIGH_SALINITY_STRESS',
      detail: `Bulk EC ${input.soilEcDsM.toFixed(2)} dS/m exceeds high-salinity threshold (${crop.ecHighSalinityDsM.toFixed(1)} dS/m); osmotic root stress likely.`,
      severity: Math.min(100, Math.round(65 + excess * 18)),
    };
  } else if (input.soilEcDsM > crop.ecOptimalMaxDsM) {
    salinityStress = {
      status: 'MODERATE_SALINITY',
      detail: `Bulk EC ${input.soilEcDsM.toFixed(2)} dS/m is above optimal limit (${crop.ecOptimalMaxDsM.toFixed(1)} dS/m).`,
      severity: 42,
    };
  } else {
    salinityStress = {
      status: 'LOW_SALINITY_NORMAL',
      detail: `Bulk EC ${input.soilEcDsM.toFixed(2)} dS/m within non-saline range (≤ ${crop.ecOptimalMaxDsM.toFixed(1)} dS/m).`,
      severity: 5,
    };
  }

  // 3. Temperature stress (soil + air)
  let temperatureStress = { status: 'NOT_MEASURED', detail: 'Temperature sensors unavailable.', severity: 0 };
  if (input.soilTempC === null && input.airTempC === null) {
    missingDataWarnings.push('Air and soil temperature readings missing.');
  } else {
    const issues: string[] = [];
    let sev = 5;
    if (input.soilTempC !== null) {
      if (input.soilTempC < crop.soilTempMinC || input.soilTempC > crop.soilTempMaxC) {
        sev = Math.max(sev, 55);
        issues.push(`Soil temp ${input.soilTempC.toFixed(1)}°C outside ${crop.soilTempMinC}–${crop.soilTempMaxC}°C`);
      }
    } else {
      missingDataWarnings.push('DS18B20 soil temperature missing.');
    }
    if (input.airTempC !== null) {
      if (input.airTempC < crop.airTempMinC || input.airTempC > crop.airTempMaxC) {
        sev = Math.max(sev, 50);
        issues.push(`Air temp ${input.airTempC.toFixed(1)}°C outside ${crop.airTempMinC}–${crop.airTempMaxC}°C`);
      }
    } else {
      missingDataWarnings.push('SHT41 air temperature missing.');
    }
    temperatureStress =
      issues.length > 0
        ? { status: 'THERMAL_STRESS', detail: issues.join('; '), severity: sev }
        : {
            status: 'OPTIMAL',
            detail: `Soil (${input.soilTempC?.toFixed(1) ?? 'N/A'}°C) and air (${input.airTempC?.toFixed(1) ?? 'N/A'}°C) within reference limits.`,
            severity: 5,
          };
  }

  // 4. pH limitation
  let phLimitation = { status: 'NOT_MEASURED', detail: 'Soil pH reading unavailable.', severity: 0 };
  if (input.soilPh === null) {
    missingDataWarnings.push('Soil pH reading missing.');
  } else if (input.soilPh < crop.phMin) {
    const diff = crop.phMin - input.soilPh;
    phLimitation = {
      status: diff > 0.8 ? 'STRONGLY_ACIDIC' : 'MILDLY_ACIDIC',
      detail: `Soil pH ${input.soilPh.toFixed(2)} is below ${crop.phMin.toFixed(1)} (may reduce P/Mo availability and increase Al/Fe solubility).`,
      severity: Math.min(100, Math.round(30 + diff * 35)),
    };
  } else if (input.soilPh > crop.phMax) {
    const diff = input.soilPh - crop.phMax;
    phLimitation = {
      status: diff > 0.8 ? 'ALKALINE_LIMITATION' : 'MILDLY_ALKALINE',
      detail: `Soil pH ${input.soilPh.toFixed(2)} exceeds ${crop.phMax.toFixed(1)} (may limit Fe/Zn/Mn micronutrient availability).`,
      severity: Math.min(100, Math.round(30 + diff * 35)),
    };
  } else {
    phLimitation = {
      status: 'OPTIMAL',
      detail: `Soil pH ${input.soilPh.toFixed(2)} within ${crop.phMin.toFixed(1)}–${crop.phMax.toFixed(1)} optimal availability window.`,
      severity: 5,
    };
  }

  // 5. Disease-conducive environment (SHT41 RH + Air Temp)
  let diseaseConduciveEnv = {
    status: 'INSUFFICIENT_DATA',
    detail: 'Relative humidity or air temperature missing to evaluate foliar infection microclimate.',
    conducive: false,
  };
  if (input.relativeHumidityPct === null) {
    missingDataWarnings.push('SHT41 relative humidity missing.');
  } else if (input.relativeHumidityPct >= crop.rhConduciveDiseasePct) {
    diseaseConduciveEnv = {
      status: 'HIGHLY_CONDUCIVE',
      detail: `Relative humidity ${input.relativeHumidityPct.toFixed(1)}% (≥ ${crop.rhConduciveDiseasePct}% threshold)${
        input.airTempC !== null ? ` at ${input.airTempC.toFixed(1)}°C` : ''
      } favors foliar fungal/oomycete sporulation and leaf wetness persistence.`,
      conducive: true,
    };
  } else {
    diseaseConduciveEnv = {
      status: 'LOW_CONDUCIVENESS',
      detail: `Relative humidity ${input.relativeHumidityPct.toFixed(1)}% is below high-risk sporulation threshold (${crop.rhConduciveDiseasePct}%).`,
      conducive: false,
    };
  }

  const availableScores = [
    input.soilMoisturePct !== null ? moistureStress.severity : null,
    input.soilEcDsM !== null ? salinityStress.severity : null,
    input.soilTempC !== null || input.airTempC !== null ? temperatureStress.severity : null,
    input.soilPh !== null ? phLimitation.severity : null,
  ].filter((v): v is number => v !== null);

  if (availableScores.length === 0) {
    return {
      overallCondition: 'INSUFFICIENT_DATA',
      soilStressScore: 0,
      moistureStress,
      salinityStress,
      temperatureStress,
      phLimitation,
      diseaseConduciveEnv,
      missingDataWarnings,
      scientificDisclaimers,
    };
  }

  const maxSev = Math.max(...availableScores);
  const avgSev = availableScores.reduce((a, b) => a + b, 0) / availableScores.length;
  const soilStressScore = Math.min(100, Math.round(maxSev * 0.6 + avgSev * 0.4));

  let overallCondition: SoilAssessmentResult['overallCondition'] = 'OPTIMAL';
  if (soilStressScore >= 65) overallCondition = 'SEVERE_STRESS';
  else if (soilStressScore >= 40) overallCondition = 'MODERATE_STRESS';
  else if (soilStressScore >= 20) overallCondition = 'MILD_STRESS';

  return {
    overallCondition,
    soilStressScore,
    moistureStress,
    salinityStress,
    temperatureStress,
    phLimitation,
    diseaseConduciveEnv,
    missingDataWarnings,
    scientificDisclaimers,
  };
}
