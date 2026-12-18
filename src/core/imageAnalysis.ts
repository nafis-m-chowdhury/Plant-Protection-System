import { ImageQualityMetrics, SegmentationMetrics } from './types';

/**
 * Pure pixel-level RGBA image quality check + HSV abnormal tissue segmentation.
 * Operates on standard RGBA Uint8ClampedArray (from HTMLCanvasElement ImageData or tests).
 * Strictly reports measured colorimetric pixel distribution — NOT pathogen species ID.
 */

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return [h, s, v];
}

export function analyzeRgbaQuality(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): ImageQualityMetrics {
  const pixelCount = width * height;
  if (pixelCount === 0 || rgba.length < pixelCount * 4) {
    return {
      width,
      height,
      brightnessMean: 0,
      contrastStd: 0,
      sharpnessScore: 0,
      status: 'LOW_RESOLUTION',
      warnings: ['Image buffer is empty or invalid.'],
    };
  }

  const luma = new Float32Array(pixelCount);
  let sum = 0;
  for (let i = 0; i < pixelCount; i++) {
    const idx = i * 4;
    const y = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
    luma[i] = y;
    sum += y;
  }
  const mean = sum / pixelCount;

  let sqDiff = 0;
  for (let i = 0; i < pixelCount; i++) {
    const d = luma[i] - mean;
    sqDiff += d * d;
  }
  const contrastStd = Math.sqrt(sqDiff / pixelCount);

  // Discrete Laplacian gradient variance proxy for focus sharpness
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  const stride = Math.max(1, Math.floor(Math.min(width, height) / 160));
  for (let y = stride; y < height - stride; y += stride) {
    for (let x = stride; x < width - stride; x += stride) {
      const c = luma[y * width + x];
      const lap =
        luma[(y - stride) * width + x] +
        luma[(y + stride) * width + x] +
        luma[y * width + (x - stride)] +
        luma[y * width + (x + stride)] -
        4 * c;
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount++;
    }
  }
  const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
  const sharpnessScore = lapCount > 0 ? Math.max(0, lapSqSum / lapCount - lapMean * lapMean) : 0;

  const warnings: string[] = [];
  let status: ImageQualityMetrics['status'] = 'ACCEPTABLE';

  if (width < 320 || height < 240) {
    status = 'LOW_RESOLUTION';
    warnings.push(`Resolution ${width}x${height} is below recommended 640x480 diagnostic floor.`);
  } else if (mean < 42) {
    status = 'UNDEREXPOSED';
    warnings.push(`Mean luminance ${mean.toFixed(1)}/255 indicates underexposure; increase controlled LED illumination.`);
  } else if (mean > 220) {
    status = 'OVEREXPOSED';
    warnings.push(`Mean luminance ${mean.toFixed(1)}/255 indicates specular glare/overexposure.`);
  } else if (sharpnessScore < 35) {
    status = 'BLURRY';
    warnings.push(`Low edge gradient variance (${sharpnessScore.toFixed(1)}); refocus optical lens before AI inference.`);
  }

  return {
    width,
    height,
    brightnessMean: Number(mean.toFixed(1)),
    contrastStd: Number(contrastStd.toFixed(1)),
    sharpnessScore: Number(sharpnessScore.toFixed(1)),
    status,
    warnings,
  };
}

/**
 * Segments botanical foreground tissue into healthy green, chlorotic yellow, and necrotic brown/gray
 * using HSV thresholding, and builds a coarse grid bounding box list of abnormal regions.
 */
export function segmentAbnormalTissueRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): SegmentationMetrics {
  const totalPixels = width * height;
  let leafPixels = 0;
  let healthyGreen = 0;
  let chlorosisYellow = 0;
  let necrosisDark = 0;

  // 8x6 spatial grid to detect clustered abnormal tissue regions
  const gridCols = 8;
  const gridRows = 6;
  const cellAbn = new Uint32Array(gridCols * gridRows);
  const cellLeaf = new Uint32Array(gridCols * gridRows);

  for (let y = 0; y < height; y++) {
    const gr = Math.min(gridRows - 1, Math.floor((y / height) * gridRows));
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const [h, s, v] = rgbToHsv(r, g, b);

      // Exclude dark matte slate background (low saturation & dark gray/slate) and pure specular white
      const isSlateBg = s < 0.14 && v < 0.42;
      const isBrightBg = s < 0.08 && v > 0.92;
      if (isSlateBg || isBrightBg) {
        continue;
      }

      leafPixels++;
      const gc = Math.min(gridCols - 1, Math.floor((x / width) * gridCols));
      const cellIdx = gr * gridCols + gc;
      cellLeaf[cellIdx]++;

      // Healthy chlorophyll green: Hue 68°–160°, adequate saturation & value
      if (h >= 68 && h <= 165 && s >= 0.18 && v >= 0.18) {
        healthyGreen++;
      } else if (h >= 36 && h < 68 && s >= 0.2 && v >= 0.25) {
        // Chlorosis / yellowing
        chlorosisYellow++;
        cellAbn[cellIdx]++;
      } else {
        // Necrotic brown, gray-white blast center, water-soaked dark lesion
        necrosisDark++;
        cellAbn[cellIdx]++;
      }
    }
  }

  const safeLeaf = Math.max(1, leafPixels);
  const healthyGreenPct = Number(((healthyGreen / safeLeaf) * 100).toFixed(1));
  const chlorosisYellowPct = Number(((chlorosisYellow / safeLeaf) * 100).toFixed(1));
  const necrosisDarkPct = Number(((necrosisDark / safeLeaf) * 100).toFixed(1));
  const abnormalTissuePct = Number(
    Math.min(100, ((chlorosisYellow + necrosisDark) / safeLeaf) * 100).toFixed(1)
  );

  const detectedRegions: SegmentationMetrics['detectedRegions'] = [];
  for (let gr = 0; gr < gridRows; gr++) {
    for (let gc = 0; gc < gridCols; gc++) {
      const idx = gr * gridCols + gc;
      const l = cellLeaf[idx];
      if (l > 20) {
        const ratio = cellAbn[idx] / l;
        if (ratio >= 0.18) {
          detectedRegions.push({
            xPct: Number(((gc / gridCols) * 100).toFixed(1)),
            yPct: Number(((gr / gridRows) * 100).toFixed(1)),
            wPct: Number((100 / gridCols).toFixed(1)),
            hPct: Number((100 / gridRows).toFixed(1)),
            severity: ratio >= 0.45 ? 'High Necrotic/Chlorotic Density' : 'Moderate Tissue Abnormality',
          });
        }
      }
    }
  }

  return {
    leafCoveragePct: Number(((leafPixels / Math.max(1, totalPixels)) * 100).toFixed(1)),
    healthyGreenPct,
    chlorosisYellowPct,
    necrosisDarkPct,
    abnormalTissuePct,
    detectedRegions,
    methodNote:
      'Colorimetric HSV tissue segmentation (measures discolored pixel area % only; NOT a disease classification confidence score).',
  };
}
