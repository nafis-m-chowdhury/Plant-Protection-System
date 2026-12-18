import { CalibrationRecord, SpectralChannels, ThermalMatrixStats } from './types';

export interface SpectralAnalysisSummary {
  hasData: boolean;
  spadCalibrated: boolean;
  estimatedSpad: number | null;
  greenRedRatio: number | null; // 555nm / 680nm optical ratio
  nirRedEdgeRatio: number | null; // NIR / 680nm optical ratio
  blueGreenRatio: number | null; // 445nm / 555nm
  note: string;
}

/**
 * Analyzes AS7341 10-channel optical spectral measurements.
 * Strictly prohibits claiming direct chlorophyll content without an active SPAD calibration record.
 */
export function analyzeSpectralChannels(
  channels: SpectralChannels | null,
  spadCalibration: CalibrationRecord | null
): SpectralAnalysisSummary {
  if (!channels) {
    return {
      hasData: false,
      spadCalibrated: false,
      estimatedSpad: null,
      greenRedRatio: null,
      nirRedEdgeRatio: null,
      blueGreenRatio: null,
      note: 'AS7341 multispectral sensor disconnected or no channels recorded.',
    };
  }

  const greenRedRatio = channels.f8_680nm > 0 ? Number((channels.f5_555nm / channels.f8_680nm).toFixed(3)) : null;
  const nirRedEdgeRatio = channels.f8_680nm > 0 ? Number((channels.nir / channels.f8_680nm).toFixed(3)) : null;
  const blueGreenRatio = channels.f5_555nm > 0 ? Number((channels.f2_445nm / channels.f5_555nm).toFixed(3)) : null;

  const hasValidSpadCal =
    spadCalibration !== null &&
    spadCalibration.status === 'CALIBRATED' &&
    spadCalibration.parameter === 'spad_chlorophyll_proxy' &&
    Number.isFinite(spadCalibration.slope) &&
    Number.isFinite(spadCalibration.intercept);

  let estimatedSpad: number | null = null;
  let note =
    'AS7341 data reported strictly as optical spectral counts and band ratios. Chlorophyll estimation is DISABLED until calibrated against a reference SPAD meter.';

  if (hasValidSpadCal && nirRedEdgeRatio !== null) {
    const rawEst = spadCalibration!.slope * nirRedEdgeRatio + spadCalibration!.intercept;
    estimatedSpad = Number(Math.max(0, Math.min(80, rawEst)).toFixed(1));
    note = `Estimated SPAD-equivalent index (${estimatedSpad}) derived via calibration record ${spadCalibration!.id} (${spadCalibration!.referenceInstrument}, R²=${spadCalibration!.rSquared ?? 'N/A'}).`;
  }

  return {
    hasData: true,
    spadCalibrated: hasValidSpadCal,
    estimatedSpad,
    greenRedRatio,
    nirRedEdgeRatio,
    blueGreenRatio,
    note,
  };
}

/**
 * Computes MLX90640 32x24 thermal statistics, histogram, and anomaly count.
 */
export function computeThermalStats(
  matrix: number[],
  rows = 24,
  cols = 32,
  ambientTempC: number | null = null
): ThermalMatrixStats {
  if (!matrix || matrix.length === 0) {
    throw new Error('Thermal matrix is empty');
  }
  const finite = matrix.filter((v) => Number.isFinite(v));
  if (finite.length === 0) {
    throw new Error('Thermal matrix contains no finite temperature values');
  }

  let minTempC = finite[0];
  let maxTempC = finite[0];
  let sum = 0;
  for (const t of finite) {
    if (t < minTempC) minTempC = t;
    if (t > maxTempC) maxTempC = t;
    sum += t;
  }
  const meanTempC = sum / finite.length;

  let sqDiff = 0;
  for (const t of finite) {
    const d = t - meanTempC;
    sqDiff += d * d;
  }
  const stdTempC = Math.sqrt(sqDiff / finite.length);
  const anomalyThresholdC = Number((meanTempC + Math.max(1.2, 2 * stdTempC)).toFixed(2));
  const anomalyPixelCount = finite.filter((t) => t >= anomalyThresholdC).length;

  // Build 6-bin histogram between min and max
  const binCount = 6;
  const span = Math.max(0.5, maxTempC - minTempC);
  const step = span / binCount;
  const bins = Array.from({ length: binCount }, (_, i) => ({
    min: minTempC + i * step,
    max: minTempC + (i + 1) * step,
    count: 0,
  }));

  for (const t of finite) {
    let idx = Math.floor((t - minTempC) / step);
    if (idx >= binCount) idx = binCount - 1;
    if (idx < 0) idx = 0;
    bins[idx].count += 1;
  }

  return {
    rows,
    cols,
    minTempC: Number(minTempC.toFixed(2)),
    maxTempC: Number(maxTempC.toFixed(2)),
    meanTempC: Number(meanTempC.toFixed(2)),
    stdTempC: Number(stdTempC.toFixed(2)),
    ambientTempC,
    deltaLeafAmbientC: ambientTempC !== null ? Number((meanTempC - ambientTempC).toFixed(2)) : null,
    anomalyPixelCount,
    anomalyThresholdC,
    histogram: bins.map((b) => ({
      binLabel: `${b.min.toFixed(1)}–${b.max.toFixed(1)}°C`,
      count: b.count,
    })),
    matrix: finite.map((v) => Number(v.toFixed(2))),
  };
}

/**
 * Generates a deterministic demonstration 32x24 MLX90640 thermal array with a realistic
 * localized leaf transpiration cooling zone and warm necrotic stress hotspot.
 * Used ONLY when user explicitly loads Demonstration Data.
 */
export function generateDemoThermalMatrix(baseTempC = 26.8, hotspotTempC = 31.4): number[] {
  const rows = 24;
  const cols = 32;
  const matrix: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Leaf silhouette centered around (16, 12)
      const dx = (c - 16) / 11;
      const dy = (r - 12) / 7;
      const leafDist = dx * dx + dy * dy;
      let temp = baseTempC + 1.4; // dark background plate warmer than healthy leaf
      if (leafDist < 1.0) {
        // Healthy leaf transpiration cooling
        temp = baseTempC - 1.2 + Math.sin(c * 0.4 + r * 0.3) * 0.25;
        // Localized lesion / reduced transpiration hotspot near (19, 10)
        const hx = c - 19;
        const hy = r - 10;
        const hotspotDist = Math.sqrt(hx * hx + hy * hy);
        if (hotspotDist < 4.5) {
          temp += (hotspotTempC - (baseTempC - 1.2)) * Math.exp(-(hotspotDist * hotspotDist) / 6.0);
        }
      }
      matrix.push(Number(temp.toFixed(2)));
    }
  }
  return matrix;
}
