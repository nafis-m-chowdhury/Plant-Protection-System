import React, { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Microscope, SlidersHorizontal, Thermometer, Upload, VideoOff } from 'lucide-react';
import { api, SampleBundle } from '../api/client';
import { analyzeRgbaQuality, segmentAbnormalTissueRgba } from '../core/imageAnalysis';
import { analyzeSpectralChannels, computeThermalStats, generateDemoThermalMatrix } from '../core/spectralThermal';
import {
  CalibrationRecord,
  ImageAnnotation,
  ImageQualityMetrics,
  Sample,
  SegmentationMetrics,
  SpectralChannels,
  ThermalMatrixStats,
} from '../core/types';
import { SpectralBarChart, ThermalHeatmapCanvas } from './Charts';
import { HardwareState } from './DashboardView';

interface MicroscopyImagingViewProps {
  activeSample: Sample | null;
  bundle: SampleBundle | null;
  calibrations: CalibrationRecord[];
  hardware: HardwareState;
  setHardware: React.Dispatch<React.SetStateAction<HardwareState>>;
  onRefreshBundle: () => Promise<void>;
}

const ANNOTATION_LABELS: ImageAnnotation['label'][] = [
  'Fungal hyphae-like structure',
  'Spore-like structure',
  'Insect eggs',
  'Larvae',
  'Visible pest structure',
  'Tissue abnormality',
  'Necrotic lesion',
];

export const MicroscopyImagingView: React.FC<MicroscopyImagingViewProps> = ({
  activeSample,
  bundle,
  calibrations,
  hardware,
  setHardware,
  onRefreshBundle,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(null);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [compareImageUrl, setCompareImageUrl] = useState<string | null>(null);
  const [modality, setModality] = useState<'MICROSCOPY' | 'RGB_MACRO'>('MICROSCOPY');
  const [magnification, setMagnification] = useState('40x USB Microscope');
  const [illumination, setIllumination] = useState('Controlled LED Ring 5000K');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [cropZoom, setCropZoom] = useState(1);

  const [annotations, setAnnotations] = useState<ImageAnnotation[]>([]);
  const [activeAnnLabel, setActiveAnnLabel] = useState<ImageAnnotation['label']>('Fungal hyphae-like structure');
  const [annNote, setAnnNote] = useState('');
  const [quality, setQuality] = useState<ImageQualityMetrics | null>(null);
  const [segmentation, setSegmentation] = useState<SegmentationMetrics | null>(null);

  const [thermalCsv, setThermalCsv] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Sync active specimen image when bundle changes
  useEffect(() => {
    const firstImg = bundle?.images?.[0];
    if (firstImg) {
      setSelectedImageUrl(firstImg.filePath);
      setSelectedImageId(firstImg.id);
      setAnnotations(firstImg.annotationsJson || []);
      setQuality(firstImg.qualityJson);
      setSegmentation(firstImg.segmentationJson);
      setMagnification(firstImg.magnification);
    } else {
      setSelectedImageUrl(null);
      setSelectedImageId(null);
      setAnnotations([]);
      setQuality(null);
      setSegmentation(null);
    }
  }, [bundle?.sample.id, bundle?.images?.length]);

  // Draw image onto interactive canvas with enhancement/crop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedImageUrl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
      const sw = img.width / cropZoom;
      const sh = img.height / cropZoom;
      const sx = (img.width - sw) / 2;
      const sy = (img.height - sh) / 2;
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      ctx.restore();
    };
    img.src = selectedImageUrl;
  }, [selectedImageUrl, brightness, contrast, cropZoom]);

  const startUsbMicroscope = async () => {
    setErrMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 960 } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setHardware((h) => ({ ...h, microscopeConnected: true }));
      setStatusMsg('USB Microscope UVC camera live preview active.');
    } catch (e: any) {
      setErrMsg(`USB Microscope camera unavailable (${e.message}). You can upload specimen images directly below.`);
    }
  };

  const stopUsbMicroscope = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setHardware((h) => ({ ...h, microscopeConnected: false }));
  };

  const captureFromMicroscope = () => {
    const video = videoRef.current;
    if (!video || !streamRef.current) return;
    const temp = document.createElement('canvas');
    temp.width = video.videoWidth || 640;
    temp.height = video.videoHeight || 480;
    const ctx = temp.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, temp.width, temp.height);
    const dataUrl = temp.toDataURL('image/jpeg', 0.92);
    setSelectedImageUrl(dataUrl);
    setSelectedImageId(null);
    setStatusMsg('Frame captured from USB microscope. Run Quality Check & Save to Sample.');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSelectedImageUrl(reader.result);
        setSelectedImageId(null);
        setStatusMsg(`Loaded ${file.name}. Run Quality Check & Segmentation before saving.`);
      }
    };
    reader.readAsDataURL(file);
  };

  const runQualityAndSegmentation = () => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedImageUrl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const q = analyzeRgbaQuality(imgData.data, canvas.width, canvas.height);
    const seg = segmentAbnormalTissueRgba(imgData.data, canvas.width, canvas.height);
    setQuality(q);
    setSegmentation(seg);
    setStatusMsg(`Quality: ${q.status} (Sharpness ${q.sharpnessScore}) · Abnormal tissue area: ${seg.abnormalTissuePct}%`);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(1));
    const yPct = Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(1));
    const newAnn: ImageAnnotation = {
      id: `ANN-${Date.now()}`,
      xPct,
      yPct,
      label: activeAnnLabel,
      note: annNote.trim() || `${activeAnnLabel} observed under ${magnification}`,
    };
    setAnnotations((prev) => [...prev, newAnn]);
  };

  const saveImageToSample = async () => {
    if (!activeSample) {
      setErrMsg('Select a Sample ID first.');
      return;
    }
    const canvas = canvasRef.current;
    const payloadData = selectedImageId ? selectedImageUrl : canvas ? canvas.toDataURL('image/jpeg', 0.9) : selectedImageUrl;
    if (!payloadData) {
      setErrMsg('No image loaded to save.');
      return;
    }
    try {
      if (selectedImageId) {
        await api.updateImageMetadata(selectedImageId, {
          annotationsJson: annotations,
          segmentationJson: segmentation,
          qualityJson: quality,
          magnification,
        });
      } else {
        const saved = await api.saveSampleImage(activeSample.id, {
          modality,
          dataUrlOrPath: payloadData,
          magnification,
          illumination,
          qualityJson: quality,
          annotationsJson: annotations,
          segmentationJson: segmentation,
          isDemo: 0,
        });
        setSelectedImageId(saved.id);
      }
      await onRefreshBundle();
      setStatusMsg(`Saved specimen image, ${annotations.length} morphological annotations, and quality check to ${activeSample.id}.`);
    } catch (e: any) {
      setErrMsg(e.message || 'Failed to save image');
    }
  };

  const saveThermalData = async (isDemo: boolean) => {
    if (!activeSample) {
      setErrMsg('Select a Sample ID first.');
      return;
    }
    try {
      let matrix: number[];
      if (isDemo) {
        matrix = generateDemoThermalMatrix(26.5, 31.2);
      } else {
        matrix = thermalCsv
          .split(/[\s,;]+/)
          .map((x) => Number(x))
          .filter((x) => Number.isFinite(x));
        if (matrix.length < 16) throw new Error('Provide at least 16 numeric temperature values (or 768 for 32x24 MLX90640).');
      }
      await api.saveSampleReadings(activeSample.id, {
        thermalMatrix: matrix,
        ambientTempC: 27.0,
        method: isDemo ? 'DEMO_REPLAY' : 'MLX90640_THERMAL',
        isDemo,
      });
      await onRefreshBundle();
      setStatusMsg(isDemo ? 'Loaded demonstration MLX90640 32x24 thermal frame [DEMO DATA].' : 'Saved MLX90640 thermal matrix to SQLite.');
    } catch (e: any) {
      setErrMsg(e.message || 'Thermal capture failed');
    }
  };

  // Extract spectral & thermal from bundle
  const spectralRow = bundle?.readings.find((r) => r.parameter === 'spectral_10ch' && r.rawPayload);
  const spectralChannels: SpectralChannels | null = spectralRow?.rawPayload ? JSON.parse(spectralRow.rawPayload) : null;
  const spadCal = calibrations.find((c) => c.parameter === 'spad_chlorophyll_proxy') ?? null;
  const spectralSummary = analyzeSpectralChannels(spectralChannels, spadCal);

  const thermalRow = bundle?.readings.find((r) => r.parameter === 'thermal_matrix_32x24' && r.rawPayload);
  const thermalStats: ThermalMatrixStats | null = thermalRow?.rawPayload ? JSON.parse(thermalRow.rawPayload) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-50 flex items-center gap-2">
            <Microscope className="w-5 h-5 text-cyan-400" />
            Microscopy, Spectral & Thermal Imaging Lab
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Morphological annotations support diagnostic triage — definitive pathogen species identification is never claimed from morphology alone.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!hardware.microscopeConnected ? (
            <button
              type="button"
              onClick={startUsbMicroscope}
              className="px-3 py-1.5 text-xs font-semibold rounded bg-[#00FF88] text-[#060911] flex items-center gap-1.5"
            >
              <Camera className="w-3.5 h-3.5" />
              Connect USB Microscope
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={captureFromMicroscope}
                className="px-3 py-1.5 text-xs font-semibold rounded bg-cyan-500 text-[#060911] flex items-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" />
                Capture Frame
              </button>
              <button
                type="button"
                onClick={stopUsbMicroscope}
                className="px-3 py-1.5 text-xs font-semibold rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 flex items-center gap-1.5"
              >
                <VideoOff className="w-3.5 h-3.5" />
                Disconnect
              </button>
            </>
          )}
          <label className="px-3 py-1.5 text-xs font-medium rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" />
            Upload Image
            <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>
      </div>

      {statusMsg && (
        <div className="px-4 py-2 rounded border border-[#00FF88]/40 bg-[#00FF88]/10 text-xs font-mono text-[#00FF88]">
          {statusMsg}
        </div>
      )}
      {errMsg && (
        <div className="px-4 py-2 rounded border border-rose-500/40 bg-rose-500/10 text-xs font-mono text-rose-300">
          {errMsg}
        </div>
      )}

      {hardware.microscopeConnected && (
        <div className="ppsx-panel rounded-lg p-3">
          <div className="text-xs font-mono text-[#00FF88] mb-2">LIVE USB MICROSCOPE UVC STREAM</div>
          <video ref={videoRef} autoPlay playsInline muted className="w-full max-h-64 rounded bg-black object-contain" />
        </div>
      )}

      {/* Main Optical Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 ppsx-panel rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-100">
              Optical Specimen Viewport {selectedImageId ? `(${selectedImageId})` : ''}
            </span>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={runQualityAndSegmentation}
                disabled={!selectedImageUrl}
                className="px-2.5 py-1 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 disabled:opacity-40"
              >
                Check Quality & Segment
              </button>
              <button
                type="button"
                onClick={saveImageToSample}
                disabled={!selectedImageUrl || !activeSample}
                className="px-2.5 py-1 rounded bg-[#00FF88] text-[#060911] font-semibold disabled:opacity-40"
              >
                Save to {activeSample?.id || 'Sample'}
              </button>
            </div>
          </div>

          <div className="relative rounded-md overflow-hidden border border-slate-800 bg-[#050810]">
            {selectedImageUrl ? (
              <div className="relative">
                <canvas
                  ref={canvasRef}
                  width={640}
                  height={480}
                  onClick={handleCanvasClick}
                  className="w-full h-80 object-contain cursor-crosshair"
                />
                {annotations.map((ann) => (
                  <div
                    key={ann.id}
                    style={{ left: `${ann.xPct}%`, top: `${ann.yPct}%` }}
                    title={`${ann.label}: ${ann.note}`}
                    className="absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full border-2 border-[#00FF88] bg-[#00FF88]/20 pointer-events-none"
                  />
                ))}
              </div>
            ) : (
              <div className="h-80 flex items-center justify-center text-xs text-slate-400 font-mono">
                NO SPECIMEN IMAGE LOADED — Connect USB Microscope or Upload Specimen Photo
              </div>
            )}
          </div>

          {/* Image Enhancement & Crop Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
            <label className="text-slate-300">
              Brightness ({brightness}%)
              <input
                type="range"
                min={50}
                max={170}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-full accent-[#00FF88]"
              />
            </label>
            <label className="text-slate-300">
              Contrast ({contrast}%)
              <input
                type="range"
                min={60}
                max={180}
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </label>
            <label className="text-slate-300">
              Digital Crop Zoom ({cropZoom.toFixed(1)}x)
              <input
                type="range"
                min={1}
                max={2.5}
                step={0.1}
                value={cropZoom}
                onChange={(e) => setCropZoom(Number(e.target.value))}
                className="w-full accent-purple-400"
              />
            </label>
          </div>
        </div>

        {/* Metadata, Quality, Annotations & Comparison */}
        <div className="xl:col-span-5 space-y-4">
          <div className="ppsx-panel rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#00FF88]" />
              Metadata & Morphological Annotation
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="text-slate-400">
                Modality
                <select
                  value={modality}
                  onChange={(e) => setModality(e.target.value as 'MICROSCOPY' | 'RGB_MACRO')}
                  className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2 py-1.5 text-slate-100"
                >
                  <option value="MICROSCOPY">USB Microscopy</option>
                  <option value="RGB_MACRO">Macro Leaf/Plant RGB</option>
                </select>
              </label>
              <label className="text-slate-400">
                Magnification
                <input
                  type="text"
                  value={magnification}
                  onChange={(e) => setMagnification(e.target.value)}
                  className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2 py-1.5 text-slate-100"
                />
              </label>
            </div>

            <div className="border-t border-slate-800 pt-2.5 space-y-2 text-xs">
              <div className="text-cyan-300 font-medium">Click specimen canvas to pin morphological marker:</div>
              <select
                value={activeAnnLabel}
                onChange={(e) => setActiveAnnLabel(e.target.value as ImageAnnotation['label'])}
                className="w-full bg-[#070B14] border border-slate-700 rounded px-2 py-1.5 text-slate-100"
              >
                {ANNOTATION_LABELS.map((lbl) => (
                  <option key={lbl} value={lbl}>
                    {lbl}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Morphology observation note"
                value={annNote}
                onChange={(e) => setAnnNote(e.target.value)}
                className="w-full bg-[#070B14] border border-slate-700 rounded px-2 py-1.5 text-slate-100"
              />
              {annotations.length > 0 && (
                <div className="space-y-1 max-h-28 overflow-y-auto pt-1">
                  {annotations.map((a) => (
                    <div key={a.id} className="flex items-center justify-between text-[11px] bg-[#070B14] px-2 py-1 rounded border border-slate-800">
                      <span className="text-slate-200 truncate">
                        {a.label} ({a.xPct}%, {a.yPct}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => setAnnotations((prev) => prev.filter((x) => x.id !== a.id))}
                        className="text-rose-400 hover:text-rose-300 ml-2"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {quality && (
              <div className="border-t border-slate-800 pt-2.5 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Optical Quality Check</span>
                  <span className={`font-mono font-semibold ${quality.status === 'ACCEPTABLE' ? 'text-[#00FF88]' : 'text-amber-400'}`}>
                    {quality.status}
                  </span>
                </div>
                <div className="font-mono text-[11px] text-slate-400">
                  Brightness: {quality.brightnessMean}/255 · Contrast: {quality.contrastStd} · Sharpness: {quality.sharpnessScore}
                </div>
              </div>
            )}
          </div>

          {/* Sample Specimen Thumbnails & Side-by-Side Comparison */}
          <div className="ppsx-panel rounded-lg p-4 space-y-2.5">
            <div className="text-xs font-semibold text-slate-200">
              Stored Images ({bundle?.images.length ?? 0}) & Side-by-Side Comparison
            </div>
            <div className="flex flex-wrap gap-2">
              {bundle?.images.map((im) => (
                <div key={im.id} className="flex items-center gap-1 bg-[#070B14] border border-slate-700 rounded p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedImageUrl(im.filePath);
                      setSelectedImageId(im.id);
                      setAnnotations(im.annotationsJson || []);
                      setQuality(im.qualityJson);
                      setSegmentation(im.segmentationJson);
                    }}
                    className="px-2 py-1 text-[11px] font-mono text-cyan-300 hover:text-cyan-200"
                  >
                    Inspect {im.modality}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompareImageUrl(im.filePath)}
                    className="px-1.5 py-1 text-[10px] text-slate-400 hover:text-slate-200"
                  >
                    Compare
                  </button>
                </div>
              ))}
            </div>
            {compareImageUrl && (
              <div className="pt-2">
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                  <span>Reference Comparison Image</span>
                  <button type="button" onClick={() => setCompareImageUrl(null)} className="text-rose-400">
                    Clear
                  </button>
                </div>
                <img
                  src={compareImageUrl}
                  alt="Comparison botanical specimen"
                  referrerPolicy="no-referrer"
                  className="w-full h-28 object-cover rounded border border-slate-800"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* AS7341 Spectral & MLX90640 Thermal Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="ppsx-panel rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">AS7341 10-Channel Optical Spectral Analyzer</h3>
            <span className={`text-[11px] font-mono ${spectralSummary.spadCalibrated ? 'text-[#00FF88]' : 'text-amber-300'}`}>
              {spectralSummary.spadCalibrated ? 'SPAD CALIBRATED' : 'SPAD UNCALIBRATED'}
            </span>
          </div>
          <SpectralBarChart channels={spectralChannels} />
          <div className="text-xs text-slate-300 bg-[#070B14] border border-slate-800 rounded p-2.5 space-y-1">
            <div className="font-mono text-cyan-300">
              555/680nm Ratio: {spectralSummary.greenRedRatio ?? 'N/A'} · NIR/680nm Ratio: {spectralSummary.nirRedEdgeRatio ?? 'N/A'} · Est. SPAD: {spectralSummary.estimatedSpad ?? 'DISABLED'}
            </div>
            <p className="text-[11px] text-slate-400">{spectralSummary.note}</p>
          </div>
        </div>

        <div className="ppsx-panel rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
              <Thermometer className="w-4 h-4 text-amber-400" />
              MLX90640 Thermal Imaging (32×24)
            </h3>
            <button
              type="button"
              onClick={() => saveThermalData(true)}
              disabled={!activeSample}
              className="px-2.5 py-1 text-[11px] font-medium rounded bg-amber-500/15 text-amber-300 border border-amber-500/40 disabled:opacity-40"
            >
              Load Demo Thermal Frame [DEMO]
            </button>
          </div>
          <ThermalHeatmapCanvas stats={thermalStats} />
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Paste comma-separated MLX90640 °C values to import..."
              value={thermalCsv}
              onChange={(e) => setThermalCsv(e.target.value)}
              className="flex-1 bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-slate-100"
            />
            <button
              type="button"
              onClick={() => saveThermalData(false)}
              disabled={!activeSample || !thermalCsv.trim()}
              className="px-3 py-1.5 text-xs font-semibold rounded bg-cyan-500 text-[#060911] disabled:opacity-40 flex items-center gap-1"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Import
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
