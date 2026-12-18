import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  GitCompare,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ThermometerSun,
} from 'lucide-react';
import { api, SampleBundle } from '../api/client';
import { analyzeRgbaQuality, segmentAbnormalTissueRgba } from '../core/imageAnalysis';
import {
  DiseaseKnowledgeEntry,
  PathogenOrDisorderCategory,
  Sample,
  SegmentationMetrics,
  WeatherObservationRecord,
} from '../core/types';
import { SpectralBarChart, ThermalHeatmapCanvas } from './Charts';
import { AbnormalityMatrix } from './AbnormalityMatrix';
import { WeatherMatchCard } from './WeatherMatchCard';

interface DiagnosisHealthViewProps {
  activeSample: Sample | null;
  bundle: SampleBundle | null;
  onRefreshBundle: () => Promise<void>;
  onNavigate: (tab: string) => void;
}

export const DiagnosisHealthView: React.FC<DiagnosisHealthViewProps> = ({
  activeSample,
  bundle,
  onRefreshBundle,
  onNavigate,
}) => {
  const segCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const autoSyncedSampleRef = useRef<string | null>(null);
  const [liveSeg, setLiveSeg] = useState<SegmentationMetrics | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isWeatherSyncing, setIsWeatherSyncing] = useState(false);
  const [autoWeatherOnOpen, setAutoWeatherOnOpen] = useState(true);
  const [liveWeather, setLiveWeather] = useState<WeatherObservationRecord | null>(null);
  const [isVisionLoading, setIsVisionLoading] = useState(false);
  const [visionAssistNote, setVisionAssistNote] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Knowledge base viewer & custom entry addition
  const [kbOpen, setKbOpen] = useState(false);
  const [kbEntries, setKbEntries] = useState<DiseaseKnowledgeEntry[]>([]);
  const [kbFormOpen, setKbFormOpen] = useState(false);
  const [newKbName, setNewKbName] = useState('');
  const [newKbCausal, setNewKbCausal] = useState('');
  const [newKbCat, setNewKbCat] = useState<PathogenOrDisorderCategory>('FUNGAL');
  const [newKbSymptoms, setNewKbSymptoms] = useState('');
  const [newKbMicro, setNewKbMicro] = useState('');
  const [newKbCond, setNewKbCond] = useState('Temp 22-30°C, RH >=85%, prolonged leaf wetness');

  const primaryImg = bundle?.images?.[0] ?? null;
  const analysis = bundle?.analysis ?? null;

  useEffect(() => {
    setVisionAssistNote(analysis?.geminiAssistNote ?? null);
    setLiveSeg(analysis?.segmentation ?? primaryImg?.segmentationJson ?? null);
    setLiveWeather(bundle?.weatherObservation ?? analysis?.weatherObservation ?? null);
  }, [bundle?.sample.id, analysis?.id, primaryImg?.id, bundle?.weatherObservation?.id]);

  useEffect(() => {
    if (kbOpen && kbEntries.length === 0) {
      api.getKnowledgeBase().then(setKbEntries).catch(() => {});
    }
  }, [kbOpen, kbEntries.length]);

  const handleWeatherSync = useCallback(
    async (
      isAutoOpen = false,
      locationOverride?: { division?: string; district?: string; upazila?: string; gpsCoordinates?: string }
    ) => {
      if (!activeSample) return;
      setIsWeatherSyncing(true);
      try {
        const res = await api.syncSampleWeather(activeSample.id, locationOverride);
        setLiveWeather(res.weatherObservation);
        await onRefreshBundle();
        if (isAutoOpen) {
          setStatusMsg(
            `AI Engine auto-collected nearest weather station (${res.weatherObservation.stationId} ${res.weatherObservation.stationName}, ${res.weatherObservation.distanceKm} km) and matched to laptop sensors.`
          );
        } else {
          const locLabel = locationOverride?.upazila
            ? `${locationOverride.upazila}, ${locationOverride.district}`
            : activeSample.id;
          setStatusMsg(
            `Collected meteorological data from ${res.weatherObservation.stationId} ${res.weatherObservation.stationName} (${res.weatherObservation.distanceKm} km) for ${locLabel}.`
          );
        }
      } catch (e: any) {
        if (!isAutoOpen) {
          setErrMsg(e.message || 'Failed to sync nearest weather station');
        }
      } finally {
        setIsWeatherSyncing(false);
      }
    },
    [activeSample?.id, onRefreshBundle]
  );

  useEffect(() => {
    if (!activeSample || !autoWeatherOnOpen) return;
    if (autoSyncedSampleRef.current === activeSample.id) return;
    autoSyncedSampleRef.current = activeSample.id;
    handleWeatherSync(true);
  }, [activeSample?.id, autoWeatherOnOpen, handleWeatherSync]);

  useEffect(() => {
    const canvas = segCanvasRef.current;
    if (!canvas || !primaryImg) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const seg = liveSeg || primaryImg.segmentationJson;
      if (seg && seg.detectedRegions.length > 0) {
        for (const r of seg.detectedRegions) {
          const x = (r.xPct / 100) * canvas.width;
          const y = (r.yPct / 100) * canvas.height;
          const w = (r.wPct / 100) * canvas.width;
          const h = (r.hPct / 100) * canvas.height;
          ctx.strokeStyle = r.severity.includes('High') ? '#FF3B5C' : '#FACC15';
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, w, h);
          ctx.fillStyle = r.severity.includes('High') ? 'rgba(255,59,92,0.16)' : 'rgba(250,204,21,0.12)';
          ctx.fillRect(x, y, w, h);
        }
      }
    };
    img.src = primaryImg.filePath;
  }, [primaryImg?.filePath, liveSeg]);

  const handleRunFullAnalysis = async () => {
    if (!activeSample) return;
    setIsAnalyzing(true);
    setErrMsg(null);
    setStatusMsg(null);

    try {
      if (primaryImg && segCanvasRef.current) {
        const ctx = segCanvasRef.current.getContext('2d');
        if (ctx) {
          const imgData = ctx.getImageData(0, 0, segCanvasRef.current.width, segCanvasRef.current.height);
          const q = analyzeRgbaQuality(imgData.data, segCanvasRef.current.width, segCanvasRef.current.height);
          const seg = segmentAbnormalTissueRgba(imgData.data, segCanvasRef.current.width, segCanvasRef.current.height);
          setLiveSeg(seg);
          await api.updateImageMetadata(primaryImg.id, { qualityJson: q, segmentationJson: seg });
        }
      }

      await api.analyzeSample(activeSample.id, 'MANUAL', visionAssistNote);
      await onRefreshBundle();
      setStatusMsg(`Completed 6-stage validation, intelligent fusion, differential diagnosis & IPM plan for ${activeSample.id}.`);
    } catch (e: any) {
      setErrMsg(e.message || 'Analysis failed');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleVisionAssist = async () => {
    if (!activeSample || !primaryImg) return;
    setIsVisionLoading(true);
    setErrMsg(null);
    try {
      const res = await api.runVisionAssist(activeSample.id, primaryImg.filePath, activeSample.cropName);
      setVisionAssistNote(res.note);
      await api.analyzeSample(activeSample.id, 'MANUAL', res.note);
      await onRefreshBundle();
      setStatusMsg('Experimental Gemini Vision morphology note attached to sample analysis.');
    } catch (e: any) {
      setErrMsg(e.message || 'Vision assist unavailable offline');
    } finally {
      setIsVisionLoading(false);
    }
  };

  const handleAddKnowledgeEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKbName.trim() || !activeSample) return;
    const isAbiotic = newKbCat.startsWith('ABIOTIC_');
    const entry: DiseaseKnowledgeEntry = {
      id: `KB-CUSTOM-${Date.now().toString(36).toUpperCase()}`,
      name: newKbName.trim(),
      causalOrganism: newKbCausal.trim() || 'Field Recorded Disorder',
      category: newKbCat,
      bioticOrAbiotic: isAbiotic ? 'ABIOTIC' : 'BIOTIC',
      hostCropIds: [activeSample.cropId],
      symptoms: newKbSymptoms.split(',').map((s) => s.trim()).filter(Boolean),
      microscopicCharacteristics: newKbMicro.split(',').map((s) => s.trim()).filter(Boolean),
      favorableConditions: {
        tempMinC: 20,
        tempMaxC: 32,
        rhMinPct: 80,
        summary: newKbCond.trim(),
      },
      differentialGroup: `${activeSample.cropName} Custom Field Knowledge`,
      confirmatoryMethods: ['Field pathology inspection', 'USB Microscopy confirmation'],
      managementRecommendations: {
        immediateInspection: ['Scout 15–20 plants across plot rows.'],
        cultural: ['Remove severely affected debris and improve airflow.'],
        mechanical: ['Manual rogueing of early symptomatic tissues.'],
        biological: ['Apply DAE-approved biocontrol where appropriate.'],
        soilAndNutrient: ['Avoid excessive nitrogen; test soil via SRDI.'],
        irrigation: ['Manage irrigation scheduling to minimize leaf wetness duration.'],
        ipmMeasures: ['Integrated cultural, mechanical, and biological crop monitoring.'],
        safeChemicalGuidance: 'Only apply DAE-registered formulation after confirmed pathology diagnosis and observe full PHI.',
      },
      isCustom: true,
    };
    try {
      await api.saveKnowledgeEntry(entry);
      const list = await api.getKnowledgeBase();
      setKbEntries(list);
      setKbFormOpen(false);
      setNewKbName('');
      setNewKbCausal('');
      setNewKbSymptoms('');
      setNewKbMicro('');
      setStatusMsg(`Added "${entry.name}" to expandable Bangladesh Disease & Disorder Knowledge Base.`);
    } catch (err: any) {
      setErrMsg(err.message || 'Failed to add knowledge base entry');
    }
  };

  const spectralRow = bundle?.readings.find((r) => r.parameter === 'spectral_10ch' && r.rawPayload);
  const spectralChannels = spectralRow?.rawPayload ? JSON.parse(spectralRow.rawPayload) : null;

  const valSum = analysis?.validationSummary ?? bundle?.validationLog?.summary ?? null;
  const fusion = analysis?.fusionResult ?? null;
  const diff = analysis?.differentialDiagnosis ?? null;
  const plan = analysis?.decisionSupport ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-50 flex items-center gap-2">
            <BrainCircuit className="w-5 h-5 text-[#00FF88]" />
            Steps 5–9: Multi-Source Validation, Fusion & AI Differential Diagnosis
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Classification probability is strictly separated from segmented abnormal tissue % and environmental risk scores. Untrained models report <span className="font-mono text-amber-300">MODEL NOT TRAINED</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-1.5 text-xs text-slate-300 bg-[#070B14] border border-slate-800 px-2.5 py-1.5 rounded">
            <input
              type="checkbox"
              checked={autoWeatherOnOpen}
              onChange={(e) => setAutoWeatherOnOpen(e.target.checked)}
            />
            <span>Auto-Collect Weather on Open</span>
          </label>
          {primaryImg && (
            <button
              type="button"
              onClick={handleVisionAssist}
              disabled={isVisionLoading}
              className="px-3.5 py-2 text-xs font-medium rounded bg-purple-500/20 text-purple-200 border border-purple-500/40 hover:bg-purple-500/30 disabled:opacity-40 flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {isVisionLoading ? 'Running Vision Assist...' : 'Optional Gemini Morphology Assist'}
            </button>
          )}
          <button
            type="button"
            onClick={handleRunFullAnalysis}
            disabled={!activeSample || isAnalyzing}
            className="px-4 py-2 text-xs font-semibold rounded bg-[#00FF88] text-[#060911] hover:bg-[#00FF88]/90 disabled:opacity-40 flex items-center gap-1.5"
          >
            <Activity className="w-4 h-4" />
            {isAnalyzing ? 'Analyzing Sample...' : 'RUN AI ANALYSIS'}
          </button>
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

      {/* Automatic Weather Station Collection & Laptop Telemetry Match */}
      <WeatherMatchCard
        sampleId={activeSample?.id ?? null}
        weather={liveWeather}
        nearestStation={bundle?.nearestStation ?? null}
        farmLocation={bundle?.farm ? { division: bundle.farm.division, district: bundle.farm.district, upazila: bundle.farm.upazila } : null}
        isSyncing={isWeatherSyncing}
        autoCollectedOnOpen={autoWeatherOnOpen && Boolean(liveWeather)}
        onSync={(loc) => handleWeatherSync(false, loc)}
        title="AI Meteorological Collector — Nearest Station & Laptop Match"
      />

      {/* Multi-Source Data Validation & Intelligent Source-Aware Fusion Panel */}
      {(valSum || fusion) && (
        <div className="ppsx-panel rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-100 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
                Multi-Source Data Validation & Intelligent Fusion Engine
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {fusion?.fusionNarrative || '6-stage validation tracks timestamp, spatial coordinates, sensor bounds, calibration, cross-sensor physics, and temporal jumps.'}
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-mono">
              <div className="text-right">
                <div className="text-slate-400">Data Quality Score</div>
                <div className="text-lg font-bold text-[#00FF88]">{valSum?.dataQualityScore ?? fusion?.dataQualityScore ?? 'N/A'}/100</div>
              </div>
              {fusion && (
                <div className="text-right">
                  <div className="text-slate-400">Spatial Relevance</div>
                  <div className="text-lg font-bold text-cyan-300">{fusion.spatialRelevanceScore}/100</div>
                </div>
              )}
            </div>
          </div>

          {fusion && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div className="bg-[#070B14] border border-slate-800 rounded p-3">
                <div className="text-slate-400">Source Reliability Weights</div>
                <div className="font-mono text-slate-200 mt-1 space-y-0.5">
                  <div>WX Station: <span className="text-cyan-300">{fusion.sourceReliability.weatherStationWeight}</span></div>
                  <div>Field Device: <span className="text-[#00FF88]">{fusion.sourceReliability.fieldDeviceWeight}</span></div>
                  <div>Optical/Micro: <span className="text-purple-300">{fusion.sourceReliability.opticalImagingWeight}</span></div>
                </div>
              </div>
              <div className="bg-[#070B14] border border-slate-800 rounded p-3">
                <div className="text-slate-400">Preserved Air Temp (No Averaging)</div>
                <div className="font-mono text-slate-200 mt-1 space-y-0.5">
                  <div>Station Ambient: {fusion.preservedMeasurements.stationAmbientAirTempC ?? 'N/A'} °C</div>
                  <div>Canopy SHT41: {fusion.preservedMeasurements.canopyMicroclimateAirTempC ?? 'N/A'} °C</div>
                  <div>Thermal Mean: {fusion.preservedMeasurements.thermalCanopyMeanC ?? 'N/A'} °C</div>
                </div>
              </div>
              <div className="bg-[#070B14] border border-slate-800 rounded p-3">
                <div className="text-slate-400">Preserved Humidity & Wetness</div>
                <div className="font-mono text-slate-200 mt-1 space-y-0.5">
                  <div>Station RH: {fusion.preservedMeasurements.stationAmbientRhPct ?? 'N/A'}%</div>
                  <div>Canopy RH: {fusion.preservedMeasurements.canopyMicroclimateRhPct ?? 'N/A'}%</div>
                  <div>
                    Leaf Wetness:{' '}
                    {fusion.preservedMeasurements.leafWetnessPct !== null
                      ? `${fusion.preservedMeasurements.leafWetnessPct}%`
                      : 'DISCONNECTED'}
                  </div>
                </div>
              </div>
              <div className="bg-[#070B14] border border-slate-800 rounded p-3">
                <div className="text-slate-400">Leaf Wetness Duration (Time-Series)</div>
                <div className="font-mono text-xs font-semibold text-amber-300 mt-1">
                  {fusion.leafWetnessDuration.status}
                </div>
                <div className="text-[11px] text-slate-400 mt-1 leading-snug">
                  {fusion.leafWetnessDuration.note}
                </div>
              </div>
            </div>
          )}

          {/* Source Conflicts without destructive averaging */}
          {fusion && fusion.conflicts.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                <GitCompare className="w-3.5 h-3.5" />
                Source Discrepancy & Conflict Preservation ({fusion.conflicts.length})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {fusion.conflicts.map((c) => (
                  <div key={c.id} className="bg-amber-500/5 border border-amber-500/30 rounded p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between font-semibold text-amber-200">
                      <span>{c.parameter}</span>
                      <span className="font-mono text-amber-400">{c.deltaDescription}</span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-300">
                      {c.sourceALabel}: <span className="text-cyan-300">{c.sourceAValue}</span> vs {c.sourceBLabel}:{' '}
                      <span className="text-[#00FF88]">{c.sourceBValue}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">{c.analyticSelection}</div>
                    <div className="text-[11px] text-amber-200/80">{c.uncertaintyStatement}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Validation stage summary strip */}
          {valSum && (
            <div className="flex flex-wrap gap-2 text-[11px] font-mono">
              {(['TIMESTAMP', 'SPATIAL', 'SENSOR_RANGE', 'CALIBRATION', 'CROSS_SENSOR', 'TEMPORAL'] as const).map((stage) => {
                const items = valSum.checks.filter((c) => c.stage === stage);
                const hasFail = items.some((i) => i.status === 'FAIL');
                const hasWarn = items.some((i) => i.status === 'WARNING');
                return (
                  <span
                    key={stage}
                    className={`px-2 py-1 rounded border ${
                      hasFail
                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                        : hasWarn
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                        : 'border-[#00FF88]/30 bg-[#00FF88]/10 text-[#00FF88]'
                    }`}
                  >
                    {stage}: {hasFail ? 'FAIL' : hasWarn ? 'WARNING' : 'PASS'}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Primary Split: Specimen Segmentation + Diagnostic Output */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 ppsx-panel rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Lesion & Tissue Segmentation</h3>
            <span className="text-[11px] font-mono text-cyan-300">
              {primaryImg ? `${primaryImg.modality} · ${primaryImg.magnification}` : 'NO IMAGE'}
            </span>
          </div>
          <div className="relative rounded border border-slate-800 bg-[#050810] overflow-hidden">
            {primaryImg ? (
              <div className="relative">
                <canvas ref={segCanvasRef} width={520} height={390} className="w-full h-64 object-contain" />
                {isAnalyzing && (
                  <div className="absolute inset-x-0 h-1 bg-[#00FF88]/80 shadow-[0_0_12px_#00FF88] ppsx-scan-bar" />
                )}
              </div>
            ) : (
              <div className="h-64 flex flex-col items-center justify-center text-xs text-slate-400 font-mono gap-2">
                <span>No RGB or Microscopy image saved for {activeSample?.id}.</span>
                <button
                  type="button"
                  onClick={() => onNavigate('microscopy')}
                  className="px-3 py-1 rounded bg-slate-800 text-cyan-300"
                >
                  Capture or Upload Image
                </button>
              </div>
            )}
          </div>

          {liveSeg && (
            <div className="grid grid-cols-3 gap-2 text-center bg-[#070B14] border border-slate-800 rounded p-2.5">
              <div>
                <div className="text-[11px] text-slate-400">Healthy Green</div>
                <div className="font-mono text-base font-bold tabular-nums text-[#00FF88]">{liveSeg.healthyGreenPct}%</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Chlorotic</div>
                <div className="font-mono text-base font-bold tabular-nums text-yellow-300">{liveSeg.chlorosisYellowPct}%</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Necrotic / Lesion</div>
                <div className="font-mono text-base font-bold tabular-nums text-[#FF3B5C]">{liveSeg.necrosisDarkPct}%</div>
              </div>
            </div>
          )}
          <p className="text-[11px] text-slate-400">
            {liveSeg?.methodNote || 'HSV colorimetric segmentation measures discolored area % only — never disease probability.'}
          </p>
        </div>

        {/* AI Classification & Separated Indicators Panel */}
        <div className="lg:col-span-7 ppsx-panel-glow rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <div className="text-xs font-mono text-slate-400">
                CROP-SPECIFIC DIAGNOSTIC CLASSIFICATION · {diff?.diagnosticClassificationLabel || 'PENDING'}
              </div>
              <div className="text-xl font-bold font-display text-amber-300 mt-1">
                {diff ? diff.primaryHypothesis : analysis ? analysis.modelPrediction.predictedDisease : 'ANALYSIS NOT RUN YET'}
              </div>
            </div>
            <div className="text-right font-mono text-xs">
              <div className="text-slate-400">Classifier Weights</div>
              <div className="text-cyan-300">{analysis?.modelPrediction.predictedDisease ?? 'N/A'}</div>
            </div>
          </div>

          {diff?.inconclusive && diff.inconclusiveBanner && (
            <div className="p-3 rounded border border-rose-500/50 bg-rose-500/10 text-xs text-rose-200 flex items-center gap-2 font-mono font-semibold">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{diff.inconclusiveBanner}</span>
            </div>
          )}

          {analysis ? (
            <>
              {/* 6 Strictly Separated Output Indicators */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="bg-[#070B14] border border-slate-800 rounded p-3">
                  <div className="text-[11px] text-slate-400">1. Disease Probability</div>
                  <div className="font-mono text-base font-bold tabular-nums text-amber-300 mt-1">
                    {analysis.modelPrediction.diseaseProbabilityPct !== null
                      ? `${analysis.modelPrediction.diseaseProbabilityPct}%`
                      : 'MODEL NOT TRAINED'}
                  </div>
                </div>
                <div className="bg-[#070B14] border border-slate-800 rounded p-3">
                  <div className="text-[11px] text-slate-400">2. Model Confidence</div>
                  <div className="font-mono text-base font-bold text-purple-300 mt-1">
                    {diff?.separatedIndicators.modelConfidencePct !== null && diff?.separatedIndicators.modelConfidencePct !== undefined
                      ? `${diff.separatedIndicators.modelConfidencePct}%`
                      : 'MODEL NOT TRAINED'}
                  </div>
                </div>
                <div className="bg-[#070B14] border border-slate-800 rounded p-3">
                  <div className="text-[11px] text-slate-400">3. Disease Risk Score</div>
                  <div className="font-mono text-base font-bold tabular-nums text-cyan-300 mt-1">
                    {analysis.riskAssessment.diseaseRiskScore}/100 ({analysis.riskAssessment.diseaseRiskBand})
                  </div>
                </div>
                <div className="bg-[#070B14] border border-slate-800 rounded p-3">
                  <div className="text-[11px] text-slate-400">4. Plant Health Status</div>
                  <div className="font-mono text-sm font-bold text-[#00FF88] mt-1">
                    {diff?.separatedIndicators.plantHealthStatus || 'EVALUATED'}
                  </div>
                </div>
                <div className="bg-[#070B14] border border-slate-800 rounded p-3">
                  <div className="text-[11px] text-slate-400">5. Abnormality Area %</div>
                  <div className="font-mono text-base font-bold tabular-nums text-[#FF3B5C] mt-1">
                    {analysis.riskAssessment.abnormalTissuePct !== null
                      ? `${analysis.riskAssessment.abnormalTissuePct}%`
                      : 'NOT SEGMENTED'}
                  </div>
                </div>
                <div className="bg-[#070B14] border border-slate-800 rounded p-3">
                  <div className="text-[11px] text-slate-400">6. Data Quality Score</div>
                  <div className="font-mono text-base font-bold tabular-nums text-cyan-300 mt-1">
                    {valSum?.dataQualityScore ?? diff?.separatedIndicators.dataQualityScore ?? 'N/A'}/100
                  </div>
                </div>
              </div>

              <div className="p-3 rounded border border-amber-500/30 bg-amber-500/5 text-xs text-amber-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong>Uncertainty ({analysis.modelPrediction.uncertaintyStatus}):</strong> {diff?.uncertaintyNote || analysis.modelPrediction.disclaimer}
                </div>
              </div>

              {visionAssistNote && (
                <div className="p-3 rounded bg-purple-500/10 border border-purple-500/30 text-xs text-purple-100 whitespace-pre-wrap">
                  {visionAssistNote}
                </div>
              )}
            </>
          ) : (
            <div className="py-10 text-center text-xs text-slate-400">
              Click <strong>RUN AI ANALYSIS</strong> above to execute 6-stage validation, source-aware fusion, differential diagnosis, and IPM decision support.
            </div>
          )}
        </div>
      </div>

      {/* Ranked Biotic & Abiotic Differential Diagnosis Matrix */}
      {diff && diff.candidates.length > 0 && (
        <div className="ppsx-panel rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                Biotic & Abiotic Differential Diagnosis Ranking ({diff.candidates.length} candidates)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Scores represent structured multi-source triage alignment (environment + soil + optical/microscopy) — distinct from trained CNN accuracy.
              </p>
            </div>
            <span className="text-xs font-mono text-cyan-300">Label: {diff.diagnosticClassificationLabel}</span>
          </div>

          <div className="space-y-3">
            {diff.candidates.map((c) => (
              <div key={c.knowledgeId} className="bg-[#070B14] border border-slate-800 rounded-lg p-4 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-mono font-bold">
                      #{c.rank}
                    </span>
                    <span className="font-semibold text-sm text-slate-100">{c.possibleCondition}</span>
                    <span className="text-slate-400 italic">({c.causalAgent})</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono">
                    <span className={c.category === 'BIOTIC' ? 'text-amber-300' : 'text-purple-300'}>
                      {c.category} · {c.subCategory}
                    </span>
                    <span className="text-cyan-300">Env: {c.environmentalSuitability}</span>
                    <span className="font-bold text-[#00FF88]">Match: {c.confidenceScore}/100</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <div className="text-[#00FF88] font-medium mb-1">Supporting Evidence</div>
                    <ul className="list-disc pl-4 text-slate-300 space-y-0.5">
                      {c.supportingEvidence.map((ev, i) => (
                        <li key={i}>{ev}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="text-slate-400 font-medium mb-1">Contradicting / Missing Evidence</div>
                    {c.contradictingEvidence.length > 0 ? (
                      <ul className="list-disc pl-4 text-amber-200/80 space-y-0.5">
                        {c.contradictingEvidence.map((ce, i) => (
                          <li key={i}>{ce}</li>
                        ))}
                      </ul>
                    ) : (
                      <div className="text-slate-500">None logged against this hypothesis.</div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-[11px] text-slate-400">
                  <span>Microscopy: {c.microscopicEvidence}</span>
                  <span className="text-cyan-300 font-mono">Confirmatory Test: {c.recommendedConfirmatoryTest}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Plant Protection & IPM Decision Support System */}
      {plan && (
        <div className="ppsx-panel rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-100 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#00FF88]" />
                Plant Protection & IPM Decision Support ({plan.targetCondition})
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Trigger Status: <span className="font-mono text-cyan-300">{plan.triggerStatus}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('verification')}
              className="px-3 py-1.5 rounded text-xs font-medium bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/40 hover:bg-[#00FF88]/25"
            >
              Confirm in Step 10 Verify & Train →
            </button>
          </div>

          <div
            className={`p-3 rounded border text-xs flex items-start gap-2 ${
              plan.chemicalGuidance.allowedToRecommend
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200'
            }`}
          >
            {plan.chemicalGuidance.allowedToRecommend ? (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <div>
                <strong>Safe Chemical & Pesticide Gate:</strong> {plan.chemicalGuidance.guidanceText}
              </div>
              <div className="text-[11px] opacity-85">{plan.chemicalGuidance.phiAndSafetyWarning}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {[
              { title: '1. Immediate Inspection', items: plan.immediateInspectionActions },
              { title: '2. Cultural Practices', items: plan.culturalControls },
              { title: '3. Mechanical Controls', items: plan.mechanicalControls },
              { title: '4. Biological Controls', items: plan.biologicalControls },
              { title: '5. Soil & Nutrient Fixes', items: plan.soilNutrientCorrections },
              { title: '6. Irrigation Adjustments', items: plan.irrigationAdjustments },
              { title: '7. IPM Strategy', items: plan.ipmMeasures },
              { title: '8. Follow-Up Schedule', items: plan.followUpSchedule },
            ].map((grp) => (
              <div key={grp.title} className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-1.5">
                <div className="font-semibold text-cyan-300">{grp.title}</div>
                <ul className="list-disc pl-4 text-slate-300 space-y-1 text-[11px]">
                  {grp.items.map((it, idx) => (
                    <li key={idx}>{it}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unified Plant & Field Abnormalities (Device Model + Weather Station + 72h Trace) */}
      <AbnormalityMatrix
        abnormalities={analysis?.abnormalities}
        weather={liveWeather}
        cropName={activeSample?.cropName}
        analysisTimestamp={analysis?.analyzedAt ?? null}
        onRunAnalysis={handleRunFullAnalysis}
      />

      {/* Plant Health Synthesis (RGB + Spectral + Thermal) */}
      <div className="ppsx-panel rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-100 flex items-center gap-2">
            <ThermometerSun className="w-4 h-4 text-cyan-400" />
            Plant Health Assessment (Measured Spectral & Thermal Telemetry)
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('soil-risk')}
            className="text-xs text-[#00FF88] hover:underline font-medium"
          >
            Inspect Soil, Field-Level Condition & Risk Engine →
          </button>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div>
            <SpectralBarChart channels={spectralChannels} />
            {analysis && <p className="mt-2 text-xs text-slate-400">{analysis.spectralSummary.note}</p>}
          </div>
          <div>
            <ThermalHeatmapCanvas stats={analysis?.thermalStats ?? null} />
            {analysis?.thermalStats && (
              <div className="mt-2 text-xs font-mono text-slate-300">
                Measured Leaf ΔT vs Ambient:{' '}
                {analysis.thermalStats.deltaLeafAmbientC !== null ? `${analysis.thermalStats.deltaLeafAmbientC}°C` : 'Ambient N/A'} · Anomaly Threshold:{' '}
                {analysis.thermalStats.anomalyThresholdC}°C
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Expandable Bangladesh Disease & Disorder Knowledge Base */}
      <div className="ppsx-panel rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setKbOpen(!kbOpen)}
            className="text-sm font-semibold text-slate-100 flex items-center gap-2 hover:text-[#00FF88]"
          >
            <BookOpen className="w-4 h-4 text-cyan-400" />
            Expandable Bangladesh Crop Disease & Disorder Knowledge Base ({kbEntries.length > 0 ? kbEntries.length : 'Click to Expand'})
          </button>
          {kbOpen && (
            <button
              type="button"
              onClick={() => setKbFormOpen(!kbFormOpen)}
              className="px-3 py-1 rounded text-xs font-medium bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/40 flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Custom Disorder Entry
            </button>
          )}
        </div>

        {kbOpen && kbFormOpen && (
          <form onSubmit={handleAddKnowledgeEntry} className="bg-[#070B14] border border-slate-800 rounded p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <input
              required
              placeholder="Disease / Disorder Name (e.g. Purple Blotch)"
              value={newKbName}
              onChange={(e) => setNewKbName(e.target.value)}
              className="bg-[#0B111E] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
            />
            <input
              placeholder="Causal Organism / Factor"
              value={newKbCausal}
              onChange={(e) => setNewKbCausal(e.target.value)}
              className="bg-[#0B111E] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
            />
            <select
              value={newKbCat}
              onChange={(e) => setNewKbCat(e.target.value as PathogenOrDisorderCategory)}
              className="bg-[#0B111E] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100 font-mono"
            >
              <option value="FUNGAL">FUNGAL</option>
              <option value="OOMYCETE">OOMYCETE</option>
              <option value="BACTERIAL">BACTERIAL</option>
              <option value="VIRAL">VIRAL</option>
              <option value="INSECT_PEST">INSECT_PEST</option>
              <option value="ABIOTIC_SALINITY">ABIOTIC_SALINITY</option>
              <option value="ABIOTIC_NUTRIENT">ABIOTIC_NUTRIENT</option>
              <option value="ABIOTIC_WATER">ABIOTIC_WATER</option>
            </select>
            <input
              placeholder="Favorable Environmental Summary"
              value={newKbCond}
              onChange={(e) => setNewKbCond(e.target.value)}
              className="bg-[#0B111E] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
            />
            <input
              placeholder="Symptoms (comma separated)"
              value={newKbSymptoms}
              onChange={(e) => setNewKbSymptoms(e.target.value)}
              className="bg-[#0B111E] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
            />
            <input
              placeholder="Microscopic Markers (comma separated)"
              value={newKbMicro}
              onChange={(e) => setNewKbMicro(e.target.value)}
              className="bg-[#0B111E] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
            />
            <button type="submit" className="md:col-span-2 py-2 rounded font-semibold bg-[#00FF88] text-[#060911]">
              Save Entry to Local Knowledge Base
            </button>
          </form>
        )}

        {kbOpen && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs max-h-96 overflow-y-auto pr-1">
            {kbEntries.map((entry) => (
              <div key={entry.id} className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-100">{entry.name}</span>
                  <span className="text-[10px] font-mono text-cyan-300">{entry.category}</span>
                </div>
                <div className="text-[11px] italic text-slate-400">{entry.causalOrganism}</div>
                <div className="text-[11px] text-slate-300">{entry.favorableConditions.summary}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
