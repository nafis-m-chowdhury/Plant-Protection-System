import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BrainCircuit,
  Cpu,
  FileText,
  FolderTree,
  LayoutDashboard,
  Menu,
  Microscope,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api, DashboardSummary, SampleBundle } from './api/client';
import {
  CalibrationRecord,
  CropCycle,
  CropReference,
  Farm,
  Field,
  ModelRegistryEntry,
  Sample,
  SamplingEvent,
  SamplingPoint,
} from './core/types';
import { DashboardView, HardwareState } from './components/DashboardView';
import { DataCollectionView } from './components/DataCollectionView';
import { DiagnosisHealthView } from './components/DiagnosisHealthView';
import { FarmSampleView } from './components/FarmSampleView';
import { HistoryReportsView } from './components/HistoryReportsView';
import { MicroscopyImagingView } from './components/MicroscopyImagingView';
import { SoilRiskView } from './components/SoilRiskView';
import { VerificationTrainingView } from './components/VerificationTrainingView';

type TabId =
  | 'dashboard'
  | 'farm-samples'
  | 'collection'
  | 'microscopy'
  | 'diagnosis'
  | 'soil-risk'
  | 'verification'
  | 'history';

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Command Center', icon: LayoutDashboard },
  { id: 'farm-samples', label: 'Farm & Samples', icon: FolderTree },
  { id: 'collection', label: 'Data Collection', icon: Cpu },
  { id: 'microscopy', label: 'Microscopy & Lab', icon: Microscope },
  { id: 'diagnosis', label: 'AI Diagnosis', icon: BrainCircuit },
  { id: 'soil-risk', label: 'Soil & Risk Engine', icon: ShieldAlert },
  { id: 'verification', label: 'Verify & Train', icon: ShieldCheck },
  { id: 'history', label: 'History & Reports', icon: FileText },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [nowClock, setNowClock] = useState(() => new Date());

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [fields, setFields] = useState<Field[]>([]);
  const [crops, setCrops] = useState<CropReference[]>([]);
  const [cycles, setCycles] = useState<CropCycle[]>([]);
  const [events, setEvents] = useState<SamplingEvent[]>([]);
  const [points, setPoints] = useState<SamplingPoint[]>([]);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [models, setModels] = useState<ModelRegistryEntry[]>([]);
  const [calibrations, setCalibrations] = useState<CalibrationRecord[]>([]);

  const [activeSampleId, setActiveSampleId] = useState<string>('');
  const [bundle, setBundle] = useState<SampleBundle | null>(null);
  const [autoAnalyze, setAutoAnalyze] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [hardware, setHardware] = useState<HardwareState>({
    esp32Connected: false,
    esp32PortLabel: 'DISCONNECTED',
    microscopeConnected: false,
    thermalConnected: false,
  });

  useEffect(() => {
    const timer = setInterval(() => setNowClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [sum, fms, flds, crps, cycs, evts, pnts, smps, mdls, cals] = await Promise.all([
        api.getDashboard(),
        api.getFarms(),
        api.getFields(),
        api.getCrops(),
        api.getCycles(),
        api.getEvents(),
        api.getPoints(),
        api.getSamples(),
        api.getModels(),
        api.getCalibrations(),
      ]);
      setSummary(sum);
      setFarms(fms);
      setFields(flds);
      setCrops(crps);
      setCycles(cycs);
      setEvents(evts);
      setPoints(pnts);
      setSamples(smps);
      setModels(mdls);
      setCalibrations(cals);
      setLoadError(null);

      setActiveSampleId((prev) => {
        if (prev && smps.some((s) => s.id === prev)) return prev;
        return smps[0]?.id || '';
      });
    } catch (e: any) {
      setLoadError(e.message || 'Failed to connect to local PPS-X SQLite backend');
    }
  }, []);

  const refreshBundle = useCallback(async () => {
    if (!activeSampleId) {
      setBundle(null);
      return;
    }
    try {
      const b = await api.getSampleBundle(activeSampleId);
      setBundle(b);
      const sum = await api.getDashboard();
      setSummary(sum);
    } catch {
      setBundle(null);
    }
  }, [activeSampleId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    refreshBundle();
  }, [refreshBundle]);

  const activeSample = samples.find((s) => s.id === activeSampleId) || null;
  const activeFarm = farms.find((f) => f.id === activeSample?.farmId);
  const activeField = fields.find((f) => f.id === activeSample?.fieldId);

  const navigate = (tab: string) => {
    setActiveTab(tab as TabId);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen ppsx-grid-bg text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800/90 bg-[#070B14]/95 z-30">
        <div className="px-5 py-4 border-b border-slate-800/90">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-[#00FF88]/15 border border-[#00FF88]/50 flex items-center justify-center text-[#00FF88]">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <div className="font-display text-lg font-bold tracking-wide text-slate-50 leading-none">
                PPS-X
              </div>
              <div className="text-[11px] text-cyan-400 mt-0.5">Plant Protection System</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main modules">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-[#00FF88]/60 ${
                  active
                    ? 'bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/40'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-slate-100 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800/90 space-y-2 text-xs">
          <label className="block text-[11px] text-slate-400">
            Active Sample Context
            <select
              value={activeSampleId}
              onChange={(e) => setActiveSampleId(e.target.value)}
              className="mt-1 w-full bg-[#0B111E] border border-slate-700 rounded px-2 py-1.5 font-mono text-xs text-[#00FF88]"
            >
              {samples.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} ({s.cropName.split(' ')[0]})
                </option>
              ))}
            </select>
          </label>
          <div className="text-[11px] font-mono text-slate-400 flex items-center justify-between pt-1">
            <span>SQLite Local</span>
            <span className="text-[#00FF88]">OFFLINE-READY</span>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 max-w-[80vw] bg-[#070B14] border-r border-slate-800 p-4 flex flex-col z-10">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <span className="font-display font-bold text-lg text-slate-50">PPS-X</span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded text-slate-300 hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="mt-4 space-y-1 flex-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium ${
                      active
                        ? 'bg-[#00FF88]/15 text-[#00FF88] border border-[#00FF88]/40'
                        : 'text-slate-300 hover:bg-slate-800/60'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Clean 3-Zone Top Telemetry Header */}
        <header className="sticky top-0 z-20 h-14 px-4 sm:px-6 border-b border-slate-800/90 bg-[#060911]/95 backdrop-blur flex items-center justify-between gap-3 sm:gap-8">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded text-slate-300 hover:bg-slate-800 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display font-bold text-sm sm:text-base text-slate-100 whitespace-nowrap truncate">
              <span className="sm:hidden">PPS-X Console</span>
              <span className="hidden sm:inline">PPS-X Diagnostic Console</span>
            </span>
          </div>

          <div className="hidden md:flex items-center gap-4 text-xs font-mono text-slate-400 whitespace-nowrap">
            <span>{nowClock.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
            <span className="tabular-nums text-cyan-300">{nowClock.toLocaleTimeString('en-GB')}</span>
            <span className={hardware.esp32Connected ? 'text-[#00FF88]' : 'text-rose-400'}>
              ESP32: {hardware.esp32Connected ? 'CONNECTED' : 'DISCONNECTED'}
            </span>
            <span className={hardware.microscopeConnected ? 'text-[#00FF88]' : 'text-slate-400'}>
              MIC: {hardware.microscopeConnected ? 'CONNECTED' : 'DISCONNECTED'}
            </span>
            <span className={bundle?.weatherObservation || summary?.weatherStationConfigured ? 'text-cyan-300' : 'text-slate-400'}>
              WX: {bundle?.weatherObservation ? 'SYNCED' : summary?.weatherStationConfigured ? 'CONFIGURED' : 'DISCONNECTED'}
            </span>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => navigate('farm-samples')}
              className="px-3 sm:px-3.5 py-1.5 text-xs font-semibold rounded bg-[#00FF88] text-[#060911] hover:bg-[#00FF88]/90 transition-colors whitespace-nowrap shrink-0"
            >
              New Sample Workflow
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {loadError && (
            <div className="mb-4 px-4 py-3 rounded border border-rose-500/40 bg-rose-500/10 text-xs font-mono text-rose-300">
              Backend Connection Error: {loadError}
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              summary={summary}
              activeSample={activeSample}
              hardware={hardware}
              farmName={activeFarm?.name || 'No Farm'}
              fieldName={activeField?.name || 'No Field'}
              onSelectSample={(id) => setActiveSampleId(id)}
              onNavigate={navigate}
            />
          )}

          {activeTab === 'farm-samples' && (
            <FarmSampleView
              farms={farms}
              fields={fields}
              crops={crops}
              cycles={cycles}
              events={events}
              points={points}
              samples={samples}
              activeSampleId={activeSampleId}
              onSelectSample={(id) => setActiveSampleId(id)}
              onRefreshAll={loadAll}
              onProceedToCollection={() => navigate('collection')}
            />
          )}

          {activeTab === 'collection' && (
            <DataCollectionView
              activeSample={activeSample}
              bundle={bundle}
              hardware={hardware}
              setHardware={setHardware}
              autoAnalyze={autoAnalyze}
              setAutoAnalyze={setAutoAnalyze}
              onRefreshBundle={refreshBundle}
              onNavigate={navigate}
            />
          )}

          {activeTab === 'microscopy' && (
            <MicroscopyImagingView
              activeSample={activeSample}
              bundle={bundle}
              calibrations={calibrations}
              hardware={hardware}
              setHardware={setHardware}
              onRefreshBundle={refreshBundle}
            />
          )}

          {activeTab === 'diagnosis' && (
            <DiagnosisHealthView
              activeSample={activeSample}
              bundle={bundle}
              onRefreshBundle={refreshBundle}
              onNavigate={navigate}
            />
          )}

          {activeTab === 'soil-risk' && (
            <SoilRiskView
              activeSample={activeSample}
              bundle={bundle}
              crops={crops}
              onRefreshBundle={refreshBundle}
              onNavigate={navigate}
            />
          )}

          {activeTab === 'verification' && (
            <VerificationTrainingView
              activeSample={activeSample}
              bundle={bundle}
              samples={samples}
              models={models}
              calibrations={calibrations}
              onRefreshAll={async () => {
                await loadAll();
                await refreshBundle();
              }}
            />
          )}

          {activeTab === 'history' && (
            <HistoryReportsView
              farms={farms}
              fields={fields}
              crops={crops}
              samples={samples}
              activeSampleId={activeSampleId}
              onSelectSample={(id) => setActiveSampleId(id)}
              onNavigate={navigate}
            />
          )}
        </main>
      </div>
    </div>
  );
}
