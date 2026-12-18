import React from 'react';
import {
  Activity,
  AlertTriangle,
  CloudSun,
  Cpu,
  Database,
  FileCheck2,
  Layers,
  Microscope,
  Sprout,
  Thermometer,
} from 'lucide-react';
import { DashboardSummary } from '../api/client';
import { Sample } from '../core/types';
import { CircularGauge, RiskRadarChart } from './Charts';

export interface HardwareState {
  esp32Connected: boolean;
  esp32PortLabel: string;
  microscopeConnected: boolean;
  thermalConnected: boolean;
}

interface DashboardViewProps {
  summary: DashboardSummary | null;
  activeSample: Sample | null;
  hardware: HardwareState;
  farmName: string;
  fieldName: string;
  onSelectSample: (sampleId: string) => void;
  onNavigate: (tab: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  summary,
  activeSample,
  hardware,
  farmName,
  fieldName,
  onSelectSample,
  onNavigate,
}) => {
  if (!summary) {
    return (
      <div className="ppsx-panel rounded-lg p-8 text-center text-slate-400 font-mono text-sm">
        Loading PPS-X diagnostic telemetry from local SQLite database...
      </div>
    );
  }

  const radarAxes = [
    { label: 'RISK', value: summary.indices.diseaseRiskIndex ?? 0 },
    { label: 'VIGOR', value: summary.indices.plantHealthIndex ?? 0 },
    { label: 'SOIL', value: summary.indices.soilConditionIndex ?? 0 },
    { label: 'PEST', value: summary.indices.pestDetectionIndex ?? 0 },
    { label: 'ENV STRESS', value: summary.indices.environmentalStressIndex ?? 0 },
  ];

  const hardwareRows = [
    {
      name: 'ESP32-WROOM-32 Sensor Hub',
      detail: hardware.esp32Connected ? hardware.esp32PortLabel : 'USB Serial (SHT41 / DS18B20 / Soil / AS7341)',
      connected: hardware.esp32Connected,
      icon: Cpu,
    },
    {
      name: 'USB Digital Microscope',
      detail: hardware.microscopeConnected ? 'Live UVC Optical Stream Active' : 'Direct Laptop UVC Interface',
      connected: hardware.microscopeConnected,
      icon: Microscope,
    },
    {
      name: 'MLX90640 Thermal Camera',
      detail: hardware.thermalConnected ? '32x24 IR Array Streaming' : 'USB / I2C Radiometric Bridge',
      connected: hardware.thermalConnected,
      icon: Thermometer,
    },
    {
      name: 'External Weather Station Feed',
      detail: summary.weatherStationConfigured
        ? `${summary.weatherObservationsStored} observation(s) stored · REST/MQTT/Serial/Modbus/CSV/BMD`
        : 'Configurable REST/MQTT/Serial/Modbus/CSV or Open-Meteo BMD bridge',
      connected: summary.weatherObservationsStored > 0,
      statusLabel: summary.weatherObservationsStored > 0 ? 'SYNCED' : summary.weatherStationConfigured ? 'CONFIGURED' : 'DISCONNECTED',
      icon: CloudSun,
    },
    {
      name: 'Local SQLite Database',
      detail: 'data/ppsx.db · Offline Persistence Active',
      connected: true,
      statusLabel: 'CONNECTED',
      icon: Database,
    },
    {
      name: 'Laptop AI Diagnostic Engine',
      detail: summary.hasTrainedModels
        ? 'Validated Crop Weights Loaded'
        : 'Validation + Fusion + Differential Triage Active · Classifier MODEL NOT TRAINED',
      connected: true,
      statusLabel: 'ACTIVE',
      icon: Activity,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Demonstration Notice if dataset is strictly demo */}
      {summary.isDemonstrationDatasetOnly && (
        <div className="ppsx-panel rounded-lg px-4 py-3 border-amber-500/40 bg-amber-500/5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs sm:text-sm text-amber-200 flex-1 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>DEMONSTRATION DATA ACTIVE:</strong> Dashboard indices are computed from stored demonstration specimens in SQLite. Live hardware remains <strong>DISCONNECTED</strong> until connected.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('farm-samples')}
            className="px-3 py-1.5 text-xs font-semibold rounded bg-[#00FF88] text-[#060911] hover:bg-[#00FF88]/90 transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            Register Real Field Sample
          </button>
        </div>
      )}

      {/* Primary KPI & Active Context Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-8 ppsx-panel-glow rounded-lg p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800/90 pb-4">
            <div>
              <p className="text-xs font-mono text-[#00FF88] tracking-wider">ACTIVE WORKFLOW CONTEXT</p>
              <h2 className="text-xl font-bold text-slate-50 mt-1">
                {activeSample ? `${activeSample.id} · ${activeSample.cropName}` : 'No Sample Selected'}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {activeSample
                  ? `${farmName} (${activeSample.farmId}) · ${fieldName} (${activeSample.fieldId}) · Cycle ${activeSample.cropCycleId} · Stage: ${activeSample.growthStage}`
                  : 'Create or select a Farm, Field, Crop Cycle, and Sample ID to begin acquisition.'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('collection')}
                className="px-3.5 py-2 text-xs font-semibold rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-500/25 transition-colors whitespace-nowrap"
              >
                Open Data Collection
              </button>
              <button
                type="button"
                onClick={() => onNavigate('diagnosis')}
                className="px-3.5 py-2 text-xs font-semibold rounded bg-[#00FF88] text-[#060911] hover:bg-[#00FF88]/90 transition-colors whitespace-nowrap"
              >
                Run AI Analysis
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-6 gap-4 pt-4">
            <div>
              <div className="text-xs text-slate-400">Farms Registered</div>
              <div className="text-2xl font-mono font-bold tabular-nums text-slate-100 mt-1">{summary.totalFarms}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Fields Registered</div>
              <div className="text-2xl font-mono font-bold tabular-nums text-slate-100 mt-1">{summary.totalFields}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Samples Analysed</div>
              <div className="text-2xl font-mono font-bold tabular-nums text-cyan-400 mt-1">
                {summary.totalAnalyzed} <span className="text-xs text-slate-500">/ {summary.totalSamples}</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Verified Detections</div>
              <div className="text-2xl font-mono font-bold tabular-nums text-[#00FF88] mt-1">
                {summary.totalVerifiedDetections}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">High-Risk Samples</div>
              <div className="text-2xl font-mono font-bold tabular-nums text-[#FF3B5C] mt-1">
                {summary.highRiskSamples}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Data Quality Index</div>
              <div className="text-2xl font-mono font-bold tabular-nums text-cyan-300 mt-1">
                {summary.indices.dataQualityIndex !== null ? `${summary.indices.dataQualityIndex}%` : 'N/A'}
              </div>
            </div>
          </div>
        </div>

        {/* Laptop-Centered Workstation Visual */}
        <div className="xl:col-span-4 ppsx-panel rounded-lg overflow-hidden flex flex-col">
          <div className="h-40 bg-[#070B14] border-b border-slate-800 overflow-hidden">
            <img
              src="/src/assets/images/ppsx_hardware_rig_1797529375554.jpg"
              alt="PPS-X Laptop-Centered Sensor, Microscope, and Thermal Hardware Architecture"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-3.5 text-xs text-slate-300 space-y-1.5 flex-1">
            <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-800/80">
              <span className="font-semibold text-slate-100 truncate">Laptop-Centered Engine</span>
              <span className="font-mono text-[11px] text-[#00FF88] shrink-0">ESP32 Acquisition</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Calibrations Active</span>
              <span className="font-mono tabular-nums text-cyan-300">
                {summary.calibrationSummary.calibrated} / {summary.calibrationSummary.total} sensors
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">PyTorch / YOLO Weights</span>
              <span className="font-mono text-amber-300">
                {summary.hasTrainedModels ? 'DEPLOYED' : 'MODEL NOT TRAINED'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 5 Graphical Index Gauges */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-semibold text-slate-100 flex items-center gap-2">
            <Sprout className="w-4 h-4 text-[#00FF88]" />
            Agricultural Diagnostic Indices {summary.isDemonstrationDatasetOnly ? '(Demonstration Baseline)' : '(Stored SQLite Data)'}
          </h3>
          <span className="text-xs font-mono text-slate-400">
            Provisional 0–100 interface scale · Separate indicators never conflated
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <CircularGauge
            label="Disease Risk Index"
            value={summary.indices.diseaseRiskIndex}
            sublabel="Multi-modal provisional score"
          />
          <CircularGauge
            label="Plant Health Index"
            value={summary.indices.plantHealthIndex}
            sublabel="Tissue & thermal vigor"
            invertRiskColor
          />
          <CircularGauge
            label="Soil Condition Index"
            value={summary.indices.soilConditionIndex}
            sublabel="Moisture, pH, EC vs crop range"
            invertRiskColor
          />
          <CircularGauge
            label="Pest Detection Index"
            value={summary.indices.pestDetectionIndex}
            sublabel={summary.indices.pestIndexNote}
            color="#A855F7"
          />
          <CircularGauge
            label="Environmental Stress"
            value={summary.indices.environmentalStressIndex}
            sublabel="Conducive RH / temp frequency"
          />
        </div>
      </div>

      {/* Hardware Telemetry + Radar Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Hardware Connection Matrix */}
        <div className="lg:col-span-7 ppsx-panel rounded-lg p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-100">Hardware & Engine Status</h3>
            <button
              type="button"
              onClick={() => onNavigate('collection')}
              className="text-xs text-cyan-400 hover:text-cyan-300 font-medium"
            >
              Configure Ports
            </button>
          </div>
          <div className="divide-y divide-slate-800/80">
            {hardwareRows.map((row) => {
              const Icon = row.icon;
              return (
                <div key={row.name} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-200 truncate">{row.name}</div>
                      <div className="text-[11px] text-slate-400 truncate">{row.detail}</div>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-mono font-semibold whitespace-nowrap shrink-0 ${
                      row.connected ? 'text-[#00FF88]' : (row as any).statusLabel === 'CONFIGURED' ? 'text-cyan-300' : 'text-rose-400'
                    }`}
                  >
                    {(row as any).statusLabel || (row.connected ? 'CONNECTED' : 'DISCONNECTED')}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Multi-Index Radar */}
        <div className="lg:col-span-5 ppsx-panel rounded-lg p-4 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Diagnostic Profile Radar</h3>
            <p className="text-xs text-slate-400 mt-0.5">Aggregated across {summary.totalAnalyzed} analysed samples</p>
          </div>
          <RiskRadarChart axes={radarAxes} />
          <div className="text-[11px] font-mono text-slate-400 text-center">
            0–19 Very Low · 20–39 Low · 40–59 Mod · 60–79 High · 80+ Very High
          </div>
        </div>
      </div>

      {/* Full-Width Recent Diagnostic Activity */}
      <div className="ppsx-panel rounded-lg p-4 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-400" />
            Recent Diagnostic Activity
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs text-cyan-400 hover:text-cyan-300 font-medium"
          >
            View All History
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-mono">
                <th className="py-2 pr-4">Sample</th>
                <th className="py-2 pr-4">Farm / Field</th>
                <th className="py-2 pr-4">Crop</th>
                <th className="py-2 pr-4">Provisional Risk</th>
                <th className="py-2 pr-4">Model / Verified Diagnosis</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {summary.recentActivity.map((act) => (
                <tr key={act.sampleId} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-4 font-mono text-slate-200 whitespace-nowrap">
                    {act.sampleId}
                    {act.isDemo && <span className="ml-1.5 text-[10px] text-amber-400">[DEMO]</span>}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-slate-400 whitespace-nowrap">
                    {act.farmId} / {act.fieldId}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-300 whitespace-nowrap">{act.cropName}</td>
                  <td className="py-2.5 pr-4 font-mono tabular-nums whitespace-nowrap">
                    {act.riskScore !== null ? (
                      <span
                        className={
                          act.riskScore >= 80
                            ? 'text-[#FF3B5C]'
                            : act.riskScore >= 60
                            ? 'text-orange-400'
                            : act.riskScore >= 40
                            ? 'text-yellow-300'
                            : 'text-[#00FF88]'
                        }
                      >
                        {act.riskScore} ({act.riskBand})
                      </span>
                    ) : (
                      <span className="text-slate-500">N/A</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-300 whitespace-nowrap">
                    {act.verifiedDiagnosis ? (
                      <span className="text-[#00FF88] inline-flex items-center gap-1">
                        <FileCheck2 className="w-3 h-3 shrink-0" />
                        {act.verifiedDiagnosis}
                      </span>
                    ) : (
                      <span className="text-amber-300 font-mono">{act.predictedDisease}</span>
                    )}
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSample(act.sampleId);
                        onNavigate('diagnosis');
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 transition-colors"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
