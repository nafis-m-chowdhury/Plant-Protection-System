import React, { useState } from 'react';
import { Award, Cpu, DatabaseZap, ShieldCheck } from 'lucide-react';
import { api, SampleBundle } from '../api/client';
import { CalibrationRecord, ModelRegistryEntry, Sample, VerificationStatus } from '../core/types';

interface VerificationTrainingViewProps {
  activeSample: Sample | null;
  bundle: SampleBundle | null;
  samples: Sample[];
  models: ModelRegistryEntry[];
  calibrations: CalibrationRecord[];
  onRefreshAll: () => Promise<void>;
}

export const VerificationTrainingView: React.FC<VerificationTrainingViewProps> = ({
  activeSample,
  bundle,
  samples,
  models,
  calibrations,
  onRefreshAll,
}) => {
  const existingVer = bundle?.verification ?? null;

  const [status, setStatus] = useState<VerificationStatus>(existingVer?.status || 'CONFIRMED');
  const [expertName, setExpertName] = useState(existingVer?.expertName || '');
  const [diagnosis, setDiagnosis] = useState(existingVer?.confirmedDiagnosis || '');
  const [severity, setSeverity] = useState<'None' | 'Mild' | 'Moderate' | 'Severe' | 'Critical'>(
    existingVer?.severityLevel || 'Moderate'
  );
  const [refMethod, setRefMethod] = useState(
    existingVer?.referenceMethod || 'Microscopic Spore / Hyphae Examination'
  );
  const [notes, setNotes] = useState(existingVer?.notes || '');

  // SPAD Calibration Modal State
  const [spadSlope, setSpadSlope] = useState('10.2');
  const [spadIntercept, setSpadIntercept] = useState('4.5');
  const [spadR2, setSpadR2] = useState('0.91');

  const [feedback, setFeedback] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const handleSaveVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSample) return;
    setFeedback(null);
    setErrMsg(null);
    try {
      await api.verifySample(activeSample.id, {
        analysisId: bundle?.analysis?.id || 'MANUAL',
        status,
        expertName,
        confirmedDiagnosis: diagnosis,
        severityLevel: severity,
        referenceMethod: refMethod,
        notes,
      });
      await onRefreshAll();
      setFeedback(`Saved expert verification for ${activeSample.id}.`);
    } catch (err: any) {
      setErrMsg(err.message || 'Verification failed');
    }
  };

  // Farm/Field-Aware Dataset Split Computation (Prevents spatial/field data leakage!)
  const verifiedCount = samples.filter((s) => s.status === 'VERIFIED').length;
  const uniqueFields = Array.from(new Set(samples.map((s) => s.fieldId)));
  const fieldSplits = uniqueFields.map((fid, idx) => ({
    fieldId: fid,
    sampleCount: samples.filter((s) => s.fieldId === fid).length,
    verifiedCount: samples.filter((s) => s.fieldId === fid && s.status === 'VERIFIED').length,
    splitBucket: idx % 5 === 0 ? 'TEST (20%)' : idx % 5 === 1 ? 'VALIDATION (20%)' : 'TRAIN (60%)',
  }));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-50 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#00FF88]" />
          Step 10: Expert Verification, Calibration & Model Training Lab
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          Unverified AI predictions are strictly excluded from training labels. Dataset splitting is grouped by Farm/Field ID to prevent data leakage.
        </p>
      </div>

      {feedback && (
        <div className="px-4 py-2 rounded border border-[#00FF88]/40 bg-[#00FF88]/10 text-xs font-mono text-[#00FF88]">
          {feedback}
        </div>
      )}
      {errMsg && (
        <div className="px-4 py-2 rounded border border-rose-500/40 bg-rose-500/10 text-xs font-mono text-rose-300">
          {errMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Expert Verification Form */}
        <form onSubmit={handleSaveVerification} className="lg:col-span-6 ppsx-panel-glow rounded-lg p-5 space-y-3.5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <h3 className="text-base font-semibold text-slate-100">
              Expert Pathology Verification — {activeSample?.id || 'Select Sample'}
            </h3>
            <span className="font-mono text-xs text-cyan-300">
              {existingVer ? existingVer.status : 'PENDING_VERIFICATION'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="text-slate-300">
              Verification Decision
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as VerificationStatus)}
                className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-2 text-slate-100"
              >
                <option value="CONFIRMED">Confirm Diagnosis</option>
                <option value="ALTERNATIVE_DIAGNOSIS">Enter Alternative Diagnosis</option>
                <option value="REJECTED">Reject AI Prediction</option>
                <option value="PENDING_VERIFICATION">Mark Pending Verification</option>
              </select>
            </label>
            <label className="text-slate-300">
              Severity Level
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as any)}
                className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-2 text-slate-100"
              >
                <option value="None">None / Healthy</option>
                <option value="Mild">Mild</option>
                <option value="Moderate">Moderate</option>
                <option value="Severe">Severe</option>
                <option value="Critical">Critical</option>
              </select>
            </label>
          </div>

          <label className="block text-xs text-slate-300">
            Expert / Pathologist Name
            <input
              type="text"
              required
              placeholder="e.g. Dr. M. A. Hossain, BARI Plant Pathology"
              value={expertName}
              onChange={(e) => setExpertName(e.target.value)}
              className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-2 text-slate-100"
            />
          </label>

          <label className="block text-xs text-slate-300">
            Confirmed or Alternative Diagnosis
            <input
              type="text"
              required
              placeholder="e.g. Rice Leaf Blast (Magnaporthe oryzae) or Healthy Tissue"
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-2 text-slate-100"
            />
          </label>

          <label className="block text-xs text-slate-300">
            Reference Diagnostic Method
            <input
              type="text"
              required
              value={refMethod}
              onChange={(e) => setRefMethod(e.target.value)}
              className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-2 text-slate-100"
            />
          </label>

          <label className="block text-xs text-slate-300">
            Pathologist Notes
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-2 text-slate-100"
            />
          </label>

          <button
            type="submit"
            disabled={!activeSample}
            className="w-full py-2 px-4 text-xs font-semibold rounded bg-[#00FF88] text-[#060911] hover:bg-[#00FF88]/90 disabled:opacity-40"
          >
            Save Expert Verification Record
          </button>
        </form>

        {/* Farm/Field-Aware Dataset Split & SPAD Calibration */}
        <div className="lg:col-span-6 space-y-5">
          <div className="ppsx-panel rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                <DatabaseZap className="w-4 h-4 text-cyan-400" />
                Farm/Field-Disjoint Dataset Split (Leakage Prevention)
              </h3>
              <span className="font-mono text-xs text-[#00FF88]">{verifiedCount} verified eligible</span>
            </div>
            <p className="text-[11px] text-slate-400">
              All samples from the same physical Field ID (<span className="font-mono">FLD-xxxx</span>) are assigned to a single Train/Val/Test fold so models cannot memorize field backgrounds.
            </p>
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-1.5">Field ID</th>
                  <th className="py-1.5">Samples</th>
                  <th className="py-1.5">Verified Labels</th>
                  <th className="py-1.5 text-right">Assigned Fold</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {fieldSplits.map((f) => (
                  <tr key={f.fieldId}>
                    <td className="py-1.5 text-slate-200">{f.fieldId}</td>
                    <td className="py-1.5 tabular-nums text-slate-300">{f.sampleCount}</td>
                    <td className="py-1.5 tabular-nums text-[#00FF88]">{f.verifiedCount}</td>
                    <td className="py-1.5 text-right text-cyan-300">{f.splitBucket}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Calibration Manager including AS7341 <-> SPAD */}
          <div className="ppsx-panel rounded-lg p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-400" />
              Sensor & SPAD Reference Calibrations
            </h3>
            <div className="space-y-1.5 text-xs">
              {calibrations.map((c) => (
                <div key={c.id} className="flex items-center justify-between bg-[#070B14] border border-slate-800 rounded px-2.5 py-2">
                  <div>
                    <div className="text-slate-200 font-medium">{c.sensorName} ({c.parameter})</div>
                    <div className="text-[11px] text-slate-400">Ref: {c.referenceInstrument}</div>
                  </div>
                  <span className={`font-mono text-[11px] font-semibold ${c.status === 'CALIBRATED' ? 'text-[#00FF88]' : 'text-amber-300'}`}>
                    {c.status}
                  </span>
                </div>
              ))}
            </div>
            <div className="border-t border-slate-800 pt-2.5 flex flex-wrap items-end gap-2 text-xs">
              <label className="text-slate-400">
                SPAD Slope
                <input
                  type="number"
                  step="0.1"
                  value={spadSlope}
                  onChange={(e) => setSpadSlope(e.target.value)}
                  className="mt-1 w-20 bg-[#070B14] border border-slate-700 rounded px-2 py-1 font-mono text-slate-100 block"
                />
              </label>
              <label className="text-slate-400">
                Intercept
                <input
                  type="number"
                  step="0.1"
                  value={spadIntercept}
                  onChange={(e) => setSpadIntercept(e.target.value)}
                  className="mt-1 w-20 bg-[#070B14] border border-slate-700 rounded px-2 py-1 font-mono text-slate-100 block"
                />
              </label>
              <label className="text-slate-400">
                R²
                <input
                  type="number"
                  step="0.01"
                  value={spadR2}
                  onChange={(e) => setSpadR2(e.target.value)}
                  className="mt-1 w-20 bg-[#070B14] border border-slate-700 rounded px-2 py-1 font-mono text-slate-100 block"
                />
              </label>
              <button
                type="button"
                onClick={async () => {
                  await api.saveCalibration({
                    id: 'CAL-SPAD-01',
                    sensorId: 'AS7341-SPECTRAL',
                    sensorName: 'AS7341 Multispectral Sensor',
                    parameter: 'spad_chlorophyll_proxy',
                    referenceInstrument: 'Konica Minolta SPAD-502Plus (Field Regression)',
                    slope: Number(spadSlope) || 10,
                    intercept: Number(spadIntercept) || 4,
                    rSquared: Number(spadR2) || 0.9,
                    calibratedAt: new Date().toISOString(),
                    validUntil: '2027-06-01T00:00:00Z',
                    status: 'CALIBRATED',
                    notes: 'User-entered SPAD regression curve.',
                  });
                  await onRefreshAll();
                  setFeedback('Updated AS7341 SPAD calibration curve.');
                }}
                className="px-3 py-1.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-medium"
              >
                Activate SPAD Curve
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Model Registry */}
      <div className="ppsx-panel rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-100 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-purple-400" />
            AI Model Version Registry (PyTorch / EfficientNet / YOLOv8 / U-Net)
          </h3>
          <span className="text-xs font-mono text-slate-400">{models.length} architectures configured</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-mono">
                <th className="py-2 pr-3">Model ID</th>
                <th className="py-2 pr-3">Name & Architecture</th>
                <th className="py-2 pr-3">Task</th>
                <th className="py-2 pr-3">Version</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Validation Metrics</th>
                <th className="py-2">Split Strategy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {models.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 pr-3 font-mono text-cyan-300">{m.id}</td>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-slate-100">{m.name}</div>
                    <div className="text-[11px] text-slate-400">{m.architecture}</div>
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-slate-300">{m.task}</td>
                  <td className="py-2.5 pr-3 font-mono text-slate-300">{m.version}</td>
                  <td className="py-2.5 pr-3 font-mono font-semibold text-amber-300">{m.status}</td>
                  <td className="py-2.5 pr-3 font-mono text-slate-400">
                    {m.f1Score !== null ? `F1: ${m.f1Score}` : 'Awaiting training'}
                  </td>
                  <td className="py-2.5 text-slate-400">{m.datasetSplitStrategy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
