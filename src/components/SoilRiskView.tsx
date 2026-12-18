import React from 'react';
import { AlertTriangle, CheckCircle2, Droplets, ShieldAlert } from 'lucide-react';
import { api, SampleBundle } from '../api/client';
import { getRiskBandColor } from '../core/riskEngine';
import { CropReference, Sample } from '../core/types';
import { CircularGauge } from './Charts';
import { AbnormalityMatrix } from './AbnormalityMatrix';
import { WeatherMatchCard } from './WeatherMatchCard';

interface SoilRiskViewProps {
  activeSample: Sample | null;
  bundle: SampleBundle | null;
  crops: CropReference[];
  onRefreshBundle: () => Promise<void>;
  onNavigate: (tab: string) => void;
}

export const SoilRiskView: React.FC<SoilRiskViewProps> = ({
  activeSample,
  bundle,
  crops,
  onRefreshBundle,
  onNavigate,
}) => {
  const [isWeatherSyncing, setIsWeatherSyncing] = React.useState(false);
  const analysis = bundle?.analysis ?? null;
  const crop = crops.find((c) => c.id === activeSample?.cropId) || crops[0];

  const handleWeatherSync = async (
    locationOverride?: { division?: string; district?: string; upazila?: string; gpsCoordinates?: string }
  ) => {
    if (!activeSample) return;
    setIsWeatherSyncing(true);
    try {
      await api.syncSampleWeather(activeSample.id, locationOverride);
      await onRefreshBundle();
    } finally {
      setIsWeatherSyncing(false);
    }
  };

  if (!analysis) {
    return (
      <div className="ppsx-panel rounded-lg p-8 text-center space-y-3">
        <div className="text-base font-semibold text-slate-100">
          No Soil & Risk Analysis Computed for {activeSample?.id || 'Selected Sample'}
        </div>
        <p className="text-xs text-slate-400">
          Save sensor readings first and run the AI Diagnostic Engine to generate separated soil, environmental, and provisional risk indicators.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('diagnosis')}
          className="px-4 py-2 text-xs font-semibold rounded bg-[#00FF88] text-[#060911]"
        >
          Go to AI Analysis Engine
        </button>
      </div>
    );
  }

  const { soilAssessment, riskAssessment } = analysis;
  const riskColor = getRiskBandColor(riskAssessment.diseaseRiskBand);

  const soilCards = [
    { title: 'Moisture Stress', data: soilAssessment.moistureStress },
    { title: 'Salinity Stress (Bulk EC)', data: soilAssessment.salinityStress },
    { title: 'Temperature Stress', data: soilAssessment.temperatureStress },
    { title: 'Soil pH Limitation', data: soilAssessment.phLimitation },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-50 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-400" />
            Soil, Environmental & Decision-Support Risk Engine
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Evaluated against Bangladesh reference thresholds for <span className="text-cyan-300">{crop?.name}</span>. Separate indicators are never combined into one misleading figure.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('verification')}
          className="px-4 py-2 text-xs font-semibold rounded bg-cyan-500/20 text-cyan-200 border border-cyan-500/40 hover:bg-cyan-500/30"
        >
          Step 10: Expert Verification →
        </button>
      </div>

      {/* Separated Risk & Health Indicator Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
        <CircularGauge
          label="Disease Risk Score"
          value={riskAssessment.diseaseRiskScore}
          sublabel={`Band: ${riskAssessment.diseaseRiskBand} (Provisional)`}
          color={riskColor}
          size={104}
        />
        <CircularGauge
          label="Plant Health Score"
          value={riskAssessment.plantHealthScore}
          sublabel="Vigor & thermal proxy"
          invertRiskColor
          size={104}
        />
        <CircularGauge
          label="Soil Stress Score"
          value={riskAssessment.soilStressScore}
          sublabel={soilAssessment.overallCondition}
          size={104}
        />
        <div className="ppsx-panel rounded-lg p-4 flex flex-col justify-center">
          <div className="text-xs text-slate-400">Disease Probability</div>
          <div className="font-mono text-lg font-bold text-amber-300 mt-1">
            {riskAssessment.diseaseProbabilityPct !== null
              ? `${riskAssessment.diseaseProbabilityPct}%`
              : 'MODEL NOT TRAINED'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Classifier confidence</div>
        </div>
        <div className="ppsx-panel rounded-lg p-4 flex flex-col justify-center">
          <div className="text-xs text-slate-400">Pest Confidence</div>
          <div className="font-mono text-lg font-bold text-purple-300 mt-1">
            {riskAssessment.pestDetectionConfidencePct !== null
              ? `${riskAssessment.pestDetectionConfidencePct}%`
              : 'MODEL NOT TRAINED'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">YOLO pest detector</div>
        </div>
        <div className="ppsx-panel rounded-lg p-4 flex flex-col justify-center">
          <div className="text-xs text-slate-400">Abnormal Tissue Area</div>
          <div className="font-mono text-lg font-bold text-[#FF3B5C] mt-1">
            {riskAssessment.abnormalTissuePct !== null ? `${riskAssessment.abnormalTissuePct}%` : 'NOT SEGMENTED'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Colorimetric pixel %</div>
        </div>
      </div>

      {/* Provisional Notice */}
      <div className="px-4 py-2.5 rounded border border-amber-500/35 bg-amber-500/5 text-xs text-amber-200 flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
        <span>{riskAssessment.provisionalBandNotice}</span>
      </div>

      {/* Soil & Microclimate Assessment Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 ppsx-panel rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Droplets className="w-4 h-4 text-cyan-400" />
              Soil & Environmental Diagnostics
            </h3>
            <span className="font-mono text-xs text-cyan-300">{soilAssessment.overallCondition}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {soilCards.map((c) => (
              <div key={c.title} className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">{c.title}</span>
                  <span
                    className={`font-mono font-semibold ${
                      c.data.severity >= 60 ? 'text-[#FF3B5C]' : c.data.severity >= 30 ? 'text-amber-300' : 'text-[#00FF88]'
                    }`}
                  >
                    {c.data.status}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">{c.data.detail}</p>
              </div>
            ))}
          </div>

          <div className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">Environmental Disease-Conducive Microclimate</span>
              <span className={`font-mono font-semibold ${soilAssessment.diseaseConduciveEnv.conducive ? 'text-amber-300' : 'text-[#00FF88]'}`}>
                {soilAssessment.diseaseConduciveEnv.status}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">{soilAssessment.diseaseConduciveEnv.detail}</p>
          </div>

          <div className="text-[11px] text-slate-400 space-y-1 border-t border-slate-800 pt-2.5">
            {soilAssessment.scientificDisclaimers.map((d, i) => (
              <div key={i}>• {d}</div>
            ))}
          </div>
        </div>

        {/* Evidence, Missing Info & Next Diagnostic Steps */}
        <div className="lg:col-span-5 ppsx-panel rounded-lg p-5 space-y-4">
          <h3 className="text-base font-semibold text-slate-100">Decision-Support Breakdown</h3>

          <div>
            <div className="text-xs font-semibold text-[#00FF88] mb-1.5">Evidence Supporting Assessment</div>
            <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
              {riskAssessment.evidence.map((ev, i) => (
                <li key={i}>{ev}</li>
              ))}
            </ul>
          </div>

          <div>
            <div className="text-xs font-semibold text-amber-300 mb-1.5">Missing Information & Telemetry Gaps</div>
            {riskAssessment.missingInformation.length > 0 ? (
              <ul className="space-y-1 text-xs text-amber-200/90 list-disc pl-4">
                {riskAssessment.missingInformation.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            ) : (
              <div className="text-xs text-[#00FF88] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> Complete multi-modal telemetry available.
              </div>
            )}
          </div>

          <div className="border-t border-slate-800 pt-3">
            <div className="text-xs font-semibold text-cyan-300 mb-1.5">Suggested Next Diagnostic Steps</div>
            <ul className="space-y-1 text-xs text-slate-300 list-disc pl-4">
              {riskAssessment.suggestedNextSteps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Field-Level vs Sample-Level Condition Assessment */}
      {analysis.fieldCondition && (
        <div className="ppsx-panel rounded-lg p-5 space-y-4 border-cyan-500/30">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                Field-Level vs Sample-Level Health & Environmental Assessment ({analysis.fieldCondition.fieldId})
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">{analysis.fieldCondition.fieldConditionSummary}</p>
            </div>
            <span className="text-xs font-mono text-cyan-300">
              Plot Samples Evaluated: {analysis.fieldCondition.sampleCountInField}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div className="bg-[#070B14] border border-slate-800 rounded p-3">
              <div className="text-slate-400">Plot Mean Health Score</div>
              <div className="font-mono text-lg font-bold text-[#00FF88] mt-1">
                {analysis.fieldCondition.fieldHealthScore !== null ? `${analysis.fieldCondition.fieldHealthScore}/100` : 'N/A'}
              </div>
            </div>
            <div className="bg-[#070B14] border border-slate-800 rounded p-3">
              <div className="text-slate-400">Plot Mean Disease Risk</div>
              <div className="font-mono text-lg font-bold text-amber-300 mt-1">
                {analysis.fieldCondition.fieldDiseaseRiskScore !== null ? `${analysis.fieldCondition.fieldDiseaseRiskScore}/100` : 'N/A'}
              </div>
            </div>
            <div className="bg-[#070B14] border border-slate-800 rounded p-3">
              <div className="text-slate-400">Weather Suitability</div>
              <div className="font-mono text-sm font-semibold text-cyan-300 mt-1">
                {analysis.fieldCondition.weatherSuitabilityStatus}
              </div>
            </div>
            <div className="bg-[#070B14] border border-slate-800 rounded p-3">
              <div className="text-slate-400">Leaf Wetness Duration</div>
              <div className="font-mono text-sm font-semibold text-slate-100 mt-1">
                {analysis.fusionResult?.leafWetnessDuration.status === 'MEASURED_DURATION'
                  ? `${analysis.fusionResult.leafWetnessDuration.continuousWetnessHours} hrs`
                  : analysis.fusionResult?.leafWetnessDuration.status || 'NOT_MEASURED'}
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-300 bg-[#070B14] border border-slate-800 rounded p-3 space-y-1">
            <div>
              <strong className="text-cyan-300">Plot Soil Trend:</strong> {analysis.fieldCondition.soilTrendSummary}
            </div>
            <div className="text-slate-400">{analysis.fieldCondition.sampleVsFieldNote}</div>
            {analysis.fusionResult && (
              <div className="text-amber-200/90 pt-1">
                <strong>Time-Series Leaf Wetness Note:</strong> {analysis.fusionResult.leafWetnessDuration.note}
              </div>
            )}
          </div>
        </div>
      )}

      <WeatherMatchCard
        sampleId={activeSample?.id ?? null}
        weather={bundle?.weatherObservation ?? analysis.weatherObservation ?? null}
        nearestStation={bundle?.nearestStation ?? null}
        farmLocation={bundle?.farm ? { division: bundle.farm.division, district: bundle.farm.district, upazila: bundle.farm.upazila } : null}
        isSyncing={isWeatherSyncing}
        onSync={handleWeatherSync}
        title="Integrated Meteorological Context & Station Calibration Check"
      />

      <AbnormalityMatrix
        abnormalities={analysis.abnormalities}
        weather={bundle?.weatherObservation ?? analysis.weatherObservation ?? null}
        cropName={crop?.name}
        analysisTimestamp={analysis.analyzedAt}
        onRunAnalysis={() => onNavigate('diagnosis')}
      />
    </div>
  );
};
