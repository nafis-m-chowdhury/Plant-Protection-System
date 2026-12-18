import React, { useEffect, useState } from 'react';
import { DatabaseBackup, Download, Eye, FileSpreadsheet, FileText, Search } from 'lucide-react';
import { api, SampleBundle } from '../api/client';
import { CropReference, Farm, Field, Sample } from '../core/types';

interface HistoryReportsViewProps {
  farms: Farm[];
  fields: Field[];
  crops: CropReference[];
  samples: Sample[];
  activeSampleId: string;
  onSelectSample: (sampleId: string) => void;
  onNavigate: (tab: string) => void;
}

export const HistoryReportsView: React.FC<HistoryReportsViewProps> = ({
  farms,
  fields,
  crops,
  samples,
  activeSampleId,
  onSelectSample,
  onNavigate,
}) => {
  const [filterFarm, setFilterFarm] = useState('');
  const [filterField, setFilterField] = useState('');
  const [filterCrop, setFilterCrop] = useState('');
  const [filterSampleId, setFilterSampleId] = useState('');
  const [filterDisease, setFilterDisease] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [filteredSamples, setFilteredSamples] = useState<Sample[]>(samples);

  const [compareLeft, setCompareLeft] = useState<SampleBundle | null>(null);
  const [compareRight, setCompareRight] = useState<SampleBundle | null>(null);
  const [activeReportBundle, setActiveReportBundle] = useState<SampleBundle | null>(null);
  const [showReportPreview, setShowReportPreview] = useState(false);
  const [backups, setBackups] = useState<Array<{ fileName: string; sizeBytes: number; createdAt: string }>>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (showReportPreview && activeSampleId) {
      api.getSampleBundle(activeSampleId).then(setActiveReportBundle).catch(() => {});
    }
  }, [showReportPreview, activeSampleId]);

  const runSearch = async () => {
    const res = await api.getSamples({
      farmId: filterFarm,
      fieldId: filterField,
      cropId: filterCrop,
      sampleId: filterSampleId,
      disease: filterDisease,
      dateFrom,
      dateTo,
    });
    setFilteredSamples(res);
  };

  const loadComparison = async (sampleId: string, side: 'left' | 'right') => {
    const b = await api.getSampleBundle(sampleId);
    if (side === 'left') setCompareLeft(b);
    else setCompareRight(b);
  };

  const handleCreateBackup = async () => {
    const res = await api.createBackup();
    const list = await api.getBackups();
    setBackups(list);
    setStatusMsg(`SQLite backup created: ${res.fileName} (${Math.round(res.sizeBytes / 1024)} KB)`);
  };

  const displayed = filteredSamples.length > 0 || filterFarm || filterField || filterCrop || filterSampleId || filterDisease || dateFrom || dateTo
    ? filteredSamples
    : samples;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-50 flex items-center gap-2">
            <FileText className="w-5 h-5 text-cyan-400" />
            Sample History, PDF/CSV Reports & Database Backup
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Search offline SQLite history, compare specimens side-by-side, export CSV/PDF diagnostic reports, and create SQLite database backups.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/export/software-bundle.zip"
            download="PPS-X-Complete-Software.zip"
            className="px-3.5 py-2 text-xs font-semibold rounded bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-500/40 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Download Software (.zip)
          </a>
          <a
            href="/api/export/esp32-firmware.ino"
            download="ppsx_esp32_firmware.ino"
            className="px-3.5 py-2 text-xs font-semibold rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            ESP32 Sketch (.ino)
          </a>
          <a
            href="/api/export/csv"
            download="ppsx-samples-export.csv"
            className="px-3.5 py-2 text-xs font-semibold rounded bg-slate-800 hover:bg-slate-700 text-[#00FF88] border border-slate-700 flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export CSV
          </a>
          {activeSampleId && (
            <>
              <button
                type="button"
                onClick={() => setShowReportPreview(!showReportPreview)}
                className="px-3.5 py-2 text-xs font-semibold rounded bg-purple-500/20 text-purple-200 border border-purple-500/40 hover:bg-purple-500/30 flex items-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" />
                {showReportPreview ? 'Hide 17-Section Preview' : `Preview 17-Section Report (${activeSampleId})`}
              </button>
              <a
                href={`/api/samples/${encodeURIComponent(activeSampleId)}/report.pdf`}
                download={`PPSX-${activeSampleId}-Report.pdf`}
                className="px-3.5 py-2 text-xs font-semibold rounded bg-[#00FF88] text-[#060911] hover:bg-[#00FF88]/90 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Download 17-Section PDF ({activeSampleId})
              </a>
            </>
          )}
        </div>
      </div>

      {statusMsg && (
        <div className="px-4 py-2 rounded border border-[#00FF88]/40 bg-[#00FF88]/10 text-xs font-mono text-[#00FF88]">
          {statusMsg}
        </div>
      )}

      {/* Search & Multi-Filter Bar */}
      <div className="ppsx-panel rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <select
          value={filterFarm}
          onChange={(e) => setFilterFarm(e.target.value)}
          className="bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
          aria-label="Filter by farm"
        >
          <option value="">All Farms</option>
          {farms.map((f) => (
            <option key={f.id} value={f.id}>
              {f.id} · {f.name}
            </option>
          ))}
        </select>
        <select
          value={filterField}
          onChange={(e) => setFilterField(e.target.value)}
          className="bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
          aria-label="Filter by field"
        >
          <option value="">All Fields</option>
          {fields.map((f) => (
            <option key={f.id} value={f.id}>
              {f.id} · {f.name}
            </option>
          ))}
        </select>
        <select
          value={filterCrop}
          onChange={(e) => setFilterCrop(e.target.value)}
          className="bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
          aria-label="Filter by crop"
        >
          <option value="">All Crops</option>
          {crops.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          type="text"
          placeholder="Search Sample ID (e.g. SMP-000001)"
          value={filterSampleId}
          onChange={(e) => setFilterSampleId(e.target.value)}
          className="bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
        />
        <input
          type="text"
          placeholder="Filter by confirmed/predicted disease"
          value={filterDisease}
          onChange={(e) => setFilterDisease(e.target.value)}
          className="bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        />
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          aria-label="Date from"
          className="bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          aria-label="Date to"
          className="bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-slate-100"
        />
        <button
          type="button"
          onClick={runSearch}
          className="px-3 py-1.5 rounded bg-cyan-500 text-[#060911] font-semibold flex items-center justify-center gap-1.5"
        >
          <Search className="w-3.5 h-3.5" />
          Apply Filters
        </button>
      </div>

      {/* Results Table */}
      <div className="ppsx-panel rounded-lg p-4 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400 font-mono">
              <th className="py-2 pr-3">Sample ID</th>
              <th className="py-2 pr-3">Farm / Field</th>
              <th className="py-2 pr-3">Crop & Stage</th>
              <th className="py-2 pr-3">Collected</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {displayed.map((s) => (
              <tr key={s.id} className={s.id === activeSampleId ? 'bg-[#00FF88]/5' : 'hover:bg-slate-800/30'}>
                <td className="py-2.5 pr-3 font-mono text-slate-100 whitespace-nowrap">
                  {s.id} {s.isDemo ? <span className="text-[10px] text-amber-400">[DEMO]</span> : ''}
                </td>
                <td className="py-2.5 pr-3 font-mono text-slate-300">
                  {s.farmId} / {s.fieldId}
                </td>
                <td className="py-2.5 pr-3 text-slate-200">
                  {s.cropName} · <span className="text-slate-400">{s.growthStage}</span>
                </td>
                <td className="py-2.5 pr-3 font-mono text-slate-400">{s.collectedAt.slice(0, 16)}</td>
                <td className="py-2.5 pr-3 font-mono text-cyan-300">{s.status}</td>
                <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectSample(s.id);
                      onNavigate('diagnosis');
                    }}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => loadComparison(s.id, 'left')}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                  >
                    Set A
                  </button>
                  <button
                    type="button"
                    onClick={() => loadComparison(s.id, 'right')}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                  >
                    Set B
                  </button>
                  <a
                    href={`/api/samples/${encodeURIComponent(s.id)}/report.pdf`}
                    download={`PPSX-${s.id}-Report.pdf`}
                    className="inline-block px-2 py-1 rounded bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/30"
                  >
                    PDF
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Side-by-Side Sample Comparison */}
      {(compareLeft || compareRight) && (
        <div className="ppsx-panel rounded-lg p-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-100">Side-by-Side Specimen Comparison</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {[compareLeft, compareRight].map((b, idx) => (
              <div key={idx} className="bg-[#070B14] border border-slate-800 rounded p-3 space-y-2">
                {b ? (
                  <>
                    <div className="font-mono font-bold text-[#00FF88]">
                      {b.sample.id} · {b.sample.cropName}
                    </div>
                    <div className="text-slate-400">
                      Risk Score: {b.analysis?.riskAssessment.diseaseRiskScore ?? 'N/A'}/100 ({b.analysis?.riskAssessment.diseaseRiskBand ?? 'N/A'}) · Abnormal Tissue: {b.analysis?.riskAssessment.abnormalTissuePct ?? 'N/A'}%
                    </div>
                    <div className="text-slate-300">
                      Verification: {b.verification ? `${b.verification.status} — ${b.verification.confirmedDiagnosis}` : 'PENDING_VERIFICATION'}
                    </div>
                  </>
                ) : (
                  <div className="text-slate-500">Click "Set A" or "Set B" on any row above to compare samples.</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 17-Section Integrated Diagnostic Report Live Preview */}
      {showReportPreview && activeReportBundle && (
        <div className="ppsx-panel-glow rounded-lg p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-100">
                17-Section Integrated Diagnostic Report Preview · {activeReportBundle.sample.id}
              </h3>
              <p className="text-xs text-slate-400">Complete audit structure exported into the downloadable PDF report.</p>
            </div>
            <a
              href={`/api/samples/${encodeURIComponent(activeReportBundle.sample.id)}/report.pdf`}
              download={`PPSX-${activeReportBundle.sample.id}-Report.pdf`}
              className="px-3 py-1.5 rounded text-xs font-semibold bg-[#00FF88] text-[#060911]"
            >
              Download Full PDF
            </a>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {[
              ['1. Farm & Field Info', `${activeReportBundle.farm?.name ?? 'N/A'} (${activeReportBundle.sample.farmId}) · ${activeReportBundle.field?.name ?? 'N/A'} (${activeReportBundle.sample.fieldId})`],
              ['2. Crop & Variety', `${activeReportBundle.sample.cropName} · Stage: ${activeReportBundle.sample.growthStage}`],
              ['3. Sample Collection', `ID ${activeReportBundle.sample.id} · Cycle ${activeReportBundle.sample.cropCycleId} · Event ${activeReportBundle.sample.eventId}`],
              ['4. Weather Station Data', activeReportBundle.weatherObservation ? `${activeReportBundle.weatherObservation.stationId} ${activeReportBundle.weatherObservation.stationName} (${activeReportBundle.weatherObservation.distanceKm} km)` : 'Not synced'],
              ['5. Field Sensor Telemetry', `${activeReportBundle.readings.length} reading(s) stored in SQLite`],
              ['6. Data Quality Assessment', `Score: ${activeReportBundle.analysis?.validationSummary?.dataQualityScore ?? activeReportBundle.validationLog?.dataQualityScore ?? 'N/A'}/100`],
              ['7. Source Discrepancy Report', `${activeReportBundle.analysis?.fusionResult?.conflicts.length ?? 0} conflict(s) preserved without blind averaging`],
              ['8. Environmental & Time-Series', `Leaf Wetness Duration: ${activeReportBundle.analysis?.fusionResult?.leafWetnessDuration.status ?? 'N/A'}`],
              ['9. Soil Condition Assessment', activeReportBundle.analysis?.soilAssessment.overallCondition ?? 'Not analyzed'],
              ['10. Plant Health Assessment', activeReportBundle.analysis?.differentialDiagnosis?.separatedIndicators.plantHealthStatus ?? 'Not analyzed'],
              ['11. Microscopy & Imaging', `${activeReportBundle.images.length} asset(s) · Abnormal Tissue: ${activeReportBundle.analysis?.riskAssessment.abnormalTissuePct ?? 'N/A'}%`],
              ['12. AI Differential Diagnosis', activeReportBundle.analysis?.differentialDiagnosis?.primaryHypothesis ?? 'Not analyzed'],
              ['13. Disease Risk Assessment', activeReportBundle.analysis ? `${activeReportBundle.analysis.riskAssessment.diseaseRiskScore}/100 (${activeReportBundle.analysis.riskAssessment.diseaseRiskBand})` : 'Not analyzed'],
              ['14. Separated Indicators & Uncertainty', activeReportBundle.analysis?.modelPrediction.uncertaintyStatus ?? 'N/A'],
              ['15. Confirmatory Tests', activeReportBundle.analysis?.differentialDiagnosis?.candidates[0]?.recommendedConfirmatoryTest ?? 'Expert inspection'],
              ['16. Plant Protection Recommendations', activeReportBundle.analysis?.decisionSupport?.chemicalGuidance.allowedToRecommend ? 'IPM + Labelled Chemical Gate Open' : 'IPM Non-Chemical Gate Active'],
              ['17. Expert Verification Status', activeReportBundle.verification ? `${activeReportBundle.verification.status} (${activeReportBundle.verification.confirmedDiagnosis})` : 'PENDING_VERIFICATION'],
            ].map(([title, body]) => (
              <div key={title} className="bg-[#070B14] border border-slate-800 rounded p-2.5">
                <div className="font-mono font-semibold text-cyan-300">{title}</div>
                <div className="text-slate-300 mt-1">{body}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SQLite Backup & Restore */}
      <div className="ppsx-panel rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <DatabaseBackup className="w-4 h-4 text-[#00FF88]" />
              SQLite Database Backup & Archive
            </h3>
            <p className="text-xs text-slate-400">
              Creates a consistent snapshot of <span className="font-mono">data/ppsx.db</span> using SQLite online backup API.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => setBackups(await api.getBackups())}
              className="px-3 py-1.5 text-xs rounded bg-slate-800 text-slate-300 border border-slate-700"
            >
              Refresh List
            </button>
            <button
              type="button"
              onClick={handleCreateBackup}
              className="px-3.5 py-1.5 text-xs font-semibold rounded bg-[#00FF88] text-[#060911]"
            >
              Create SQLite Backup Now
            </button>
          </div>
        </div>

        {backups.length > 0 && (
          <div className="space-y-1.5 text-xs font-mono">
            {backups.map((b) => (
              <div key={b.fileName} className="flex items-center justify-between bg-[#070B14] border border-slate-800 rounded px-3 py-2">
                <span className="text-slate-200">{b.fileName}</span>
                <div className="flex items-center gap-3">
                  <span className="text-slate-400">{Math.round(b.sizeBytes / 1024)} KB</span>
                  <a
                    href={`/api/backups/${encodeURIComponent(b.fileName)}/download`}
                    className="text-cyan-300 hover:underline"
                  >
                    Download
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
