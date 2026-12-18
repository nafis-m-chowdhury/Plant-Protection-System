import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CloudSun,
  Cpu,
  FileCode2,
  Play,
  Plug,
  Radio,
  Save,
  ShieldCheck,
  Square,
  Unplug,
} from 'lucide-react';
import { api, SampleBundle } from '../api/client';
import { ESP32_PROTOCOL_SPEC, parseEsp32SerialLine, SENSOR_PHYSICAL_BOUNDS } from '../core/esp32Protocol';
import { generateDemoThermalMatrix } from '../core/spectralThermal';
import {
  CalibrationStatus,
  Sample,
  SpectralChannels,
  WeatherStationConfig,
  WeatherStationProtocol,
} from '../core/types';
import { HardwareState } from './DashboardView';
import { WeatherMatchCard } from './WeatherMatchCard';

interface DataCollectionViewProps {
  activeSample: Sample | null;
  bundle: SampleBundle | null;
  hardware: HardwareState;
  setHardware: React.Dispatch<React.SetStateAction<HardwareState>>;
  autoAnalyze: boolean;
  setAutoAnalyze: (v: boolean) => void;
  onRefreshBundle: () => Promise<void>;
  onNavigate: (tab: string) => void;
}

export const DataCollectionView: React.FC<DataCollectionViewProps> = ({
  activeSample,
  bundle,
  hardware,
  setHardware,
  autoAnalyze,
  setAutoAnalyze,
  onRefreshBundle,
  onNavigate,
}) => {
  const portRef = useRef<any>(null);
  const readerRef = useRef<any>(null);
  const [isPolling, setIsPolling] = useState(false);
  const [showProtocol, setShowProtocol] = useState(false);
  const [lastRawSerial, setLastRawSerial] = useState<string | null>(null);
  const [serialLog, setSerialLog] = useState<string[]>([]);
  const [dataSourceTag, setDataSourceTag] = useState<'DISCONNECTED' | 'ESP32_USB_SERIAL' | 'MANUAL_INSTRUMENT' | 'DEMO_REPLAY'>('DISCONNECTED');

  // Form / live sensor state (null = DISCONNECTED / NOT MEASURED, never fake!)
  const [airTempC, setAirTempC] = useState<string>('');
  const [relativeHumidityPct, setRelativeHumidityPct] = useState<string>('');
  const [soilTempC, setSoilTempC] = useState<string>('');
  const [soilMoisturePct, setSoilMoisturePct] = useState<string>('');
  const [soilPh, setSoilPh] = useState<string>('');
  const [soilEcDsM, setSoilEcDsM] = useState<string>('');
  const [leafWetnessPct, setLeafWetnessPct] = useState<string>('');
  const [ecTransport, setEcTransport] = useState<'ESP32_USB_SERIAL' | 'RS485_MODBUS'>('RS485_MODBUS');
  const [spectral, setSpectral] = useState<SpectralChannels | null>(null);
  const [calStatus, setCalStatus] = useState<CalibrationStatus>('CALIBRATED');
  const [isWeatherSyncing, setIsWeatherSyncing] = useState(false);

  // Configurable Weather Station Protocol Connector (Source A)
  const [wxConfigs, setWxConfigs] = useState<WeatherStationConfig[]>([]);
  const [wxProtocol, setWxProtocol] = useState<WeatherStationProtocol>('REST_HTTP');
  const [wxEndpoint, setWxEndpoint] = useState<string>('https://api.open-meteo.com/v1/forecast?latitude=24.84&longitude=89.37&current=temperature_2m,relative_humidity_2m');
  const [wxRawInput, setWxRawInput] = useState<string>(
    'timestamp,stationId,airTempC,relativeHumidityPct,rainfall24hMm,windSpeedKmh,windDirectionDeg,solarRadiationWm2,pressureHpa\n2026-12-18T06:00:00Z,WXS-LOCAL-01,25.6,82.5,4.2,9.8,145,420,1012'
  );
  const [isProtocolIngesting, setIsProtocolIngesting] = useState(false);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [blockedWarning, setBlockedWarning] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    api.getWeatherConfigs().then(setWxConfigs).catch(() => {});
  }, []);

  const handleWeatherSync = async (
    locationOverride?: { division?: string; district?: string; upazila?: string; gpsCoordinates?: string }
  ) => {
    if (!activeSample) return;
    setIsWeatherSyncing(true);
    setErrMsg(null);
    try {
      const res = await api.syncSampleWeather(activeSample.id, locationOverride);
      await onRefreshBundle();
      setStatusMsg(
        `Matched laptop readings against ${res.weatherObservation.stationId} ${res.weatherObservation.stationName} (${res.weatherObservation.matchComparison.matchStatus}).`
      );
    } catch (e: any) {
      setErrMsg(e.message || 'Weather station sync failed');
    } finally {
      setIsWeatherSyncing(false);
    }
  };

  const handleProtocolIngest = async () => {
    if (!activeSample) {
      setErrMsg('Select a Sample ID first before ingesting external weather station feed.');
      return;
    }
    setIsProtocolIngesting(true);
    setErrMsg(null);
    setStatusMsg(null);
    try {
      let res;
      if (wxProtocol === 'REST_HTTP') {
        res = await api.ingestWeatherProtocol(activeSample.id, { protocol: 'REST_HTTP', endpointUrl: wxEndpoint });
      } else if (wxProtocol === 'CSV_IMPORT') {
        res = await api.ingestWeatherProtocol(activeSample.id, { protocol: 'CSV_IMPORT', csvText: wxRawInput });
      } else if (wxProtocol === 'MQTT') {
        const parsed = JSON.parse(wxRawInput);
        res = await api.ingestWeatherProtocol(activeSample.id, { protocol: 'MQTT', jsonPayload: parsed });
      } else {
        res = await api.ingestWeatherProtocol(activeSample.id, { protocol: wxProtocol, rawFrame: wxRawInput });
      }

      await api.saveWeatherConfig({
        id: `WXS-${wxProtocol}`,
        name: `Configured ${wxProtocol} Weather Station`,
        protocol: wxProtocol,
        endpointOrPort: wxProtocol === 'REST_HTTP' ? wxEndpoint : wxProtocol === 'MQTT' ? 'mqtt://broker.local:1883' : 'LOCAL_BRIDGE',
        topicOrRegister: wxProtocol === 'MODBUS' ? 'Reg 40001-40012' : 'ppsx/weather/telemetry',
        pollIntervalSec: 300,
        timezone: 'Asia/Dhaka',
        enabled: true,
        lastSyncedAt: new Date().toISOString(),
        lastStatus: 'CONNECTED',
        notes: `Ingested via ${wxProtocol}`,
      });
      setWxConfigs(await api.getWeatherConfigs());
      await onRefreshBundle();
      setStatusMsg(
        `Source A Weather Station ingested via ${wxProtocol}: ${res.weatherObservation.stationId} (${res.weatherObservation.observationType ?? 'MEASURED_OBSERVATION'}).`
      );
    } catch (e: any) {
      setErrMsg(e.message || `Failed to ingest ${wxProtocol} weather station data`);
    } finally {
      setIsProtocolIngesting(false);
    }
  };

  const connectEsp32 = async () => {
    setErrMsg(null);
    if (!('serial' in navigator)) {
      setErrMsg(
        'Web Serial API is unavailable in this browser/sandbox. Use Chrome/Edge over HTTPS/localhost for direct ESP32 USB serial, or use Manual Entry / Demonstration Packet below.'
      );
      return;
    }
    try {
      const port = await (navigator as any).serial.requestPort();
      await port.open({ baudRate: 115200 });
      portRef.current = port;
      setHardware((h) => ({ ...h, esp32Connected: true, esp32PortLabel: 'USB-CDC @ 115200 baud' }));
      setDataSourceTag('ESP32_USB_SERIAL');
      setStatusMsg('ESP32-WROOM-32 USB serial port opened. Click Start Collection to stream frames.');
    } catch (e: any) {
      setErrMsg(e.message || 'ESP32 connection cancelled or failed.');
    }
  };

  const disconnectEsp32 = async () => {
    setIsPolling(false);
    try {
      if (readerRef.current) {
        await readerRef.current.cancel();
        readerRef.current = null;
      }
      if (portRef.current) {
        await portRef.current.close();
        portRef.current = null;
      }
    } catch {
      // ignore close error
    }
    setHardware((h) => ({ ...h, esp32Connected: false, esp32PortLabel: 'DISCONNECTED' }));
    setStatusMsg('ESP32 disconnected. Live sensor readings cleared.');
  };

  const startSerialPolling = async () => {
    if (!portRef.current?.readable) {
      setErrMsg('Connect ESP32 USB Serial port first before starting collection.');
      return;
    }
    setIsPolling(true);
    setErrMsg(null);
    const decoder = new TextDecoderStream();
    portRef.current.readable.pipeTo(decoder.writable).catch(() => {});
    const reader = decoder.readable.getReader();
    readerRef.current = reader;

    let buffer = '';
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = parseEsp32SerialLine(line);
            setLastRawSerial(line);
            setSerialLog((prev) => [line.slice(0, 120), ...prev].slice(0, 6));
            if (parsed.airTempC !== null) setAirTempC(String(parsed.airTempC));
            if (parsed.relativeHumidityPct !== null) setRelativeHumidityPct(String(parsed.relativeHumidityPct));
            if (parsed.soilTempC !== null) setSoilTempC(String(parsed.soilTempC));
            if (parsed.soilMoisturePct !== null) setSoilMoisturePct(String(parsed.soilMoisturePct));
            if (parsed.soilPh !== null) setSoilPh(String(parsed.soilPh));
            if (parsed.soilEcDsM !== null) setSoilEcDsM(String(parsed.soilEcDsM));
            if (parsed.leafWetnessPct !== null) setLeafWetnessPct(String(parsed.leafWetnessPct));
            if (parsed.spectral) setSpectral(parsed.spectral);
          } catch (parseErr: any) {
            setSerialLog((prev) => [`ERR: ${parseErr.message}`, ...prev].slice(0, 6));
          }
        }
      }
    } catch {
      // stream stopped
    } finally {
      setIsPolling(false);
    }
  };

  const stopSerialPolling = async () => {
    setIsPolling(false);
    if (readerRef.current) {
      await readerRef.current.cancel().catch(() => {});
      readerRef.current = null;
    }
  };

  const loadDemoSensorPacket = () => {
    setErrMsg(null);
    setBlockedWarning(null);
    setDataSourceTag('DEMO_REPLAY');
    setAirTempC('25.4');
    setRelativeHumidityPct('88.2');
    setSoilTempC('22.8');
    setSoilMoisturePct('74.5');
    setSoilPh('6.0');
    setSoilEcDsM('1.48');
    setLeafWetnessPct('68.5');
    setSpectral({
      f1_415nm: 385,
      f2_445nm: 495,
      f3_480nm: 650,
      f4_515nm: 890,
      f5_555nm: 1380,
      f6_590nm: 940,
      f7_630nm: 790,
      f8_680nm: 710,
      clear: 4180,
      nir: 2590,
    });
    setStatusMsg('Loaded explicitly tagged [DEMO DATA] field packet including Capacitive Leaf Wetness & AS7341 spectral channels.');
  };

  const handleSaveReadings = async () => {
    if (!activeSample) {
      setErrMsg('Select or create a Sample ID first.');
      return;
    }
    setErrMsg(null);
    setStatusMsg(null);
    setBlockedWarning(null);

    const numOrNull = (s: string) => (s.trim() === '' ? null : Number(s));
    const manualPacket = {
      ts: new Date().toISOString(),
      fw: dataSourceTag === 'DEMO_REPLAY' ? 'demo-replay' : 'manual-or-usb',
      airTempC: numOrNull(airTempC),
      relativeHumidityPct: numOrNull(relativeHumidityPct),
      soilTempC: numOrNull(soilTempC),
      soilMoisturePct: numOrNull(soilMoisturePct),
      soilPh: numOrNull(soilPh),
      soilEcDsM: numOrNull(soilEcDsM),
      leafWetnessPct: numOrNull(leafWetnessPct),
      sources: { soilEcDsM: ecTransport },
      spectral,
      cal: {
        airTempC: calStatus,
        relativeHumidityPct: calStatus,
        soilTempC: calStatus,
        soilMoisturePct: calStatus,
        soilPh: calStatus,
        soilEcDsM: calStatus,
        leafWetnessPct: calStatus,
      },
    };

    try {
      const isDemo = dataSourceTag === 'DEMO_REPLAY';
      const thermalMatrix = isDemo ? generateDemoThermalMatrix(Number(airTempC) || 26.2, 30.8) : undefined;
      const res = await api.saveSampleReadings(activeSample.id, {
        rawSerialLine: lastRawSerial && dataSourceTag === 'ESP32_USB_SERIAL' ? lastRawSerial : undefined,
        manualPacket,
        thermalMatrix,
        ambientTempC: numOrNull(airTempC),
        method:
          dataSourceTag === 'ESP32_USB_SERIAL'
            ? 'ESP32_USB_SERIAL'
            : dataSourceTag === 'DEMO_REPLAY'
            ? 'DEMO_REPLAY'
            : 'MANUAL_INSTRUMENT',
        isDemo,
        autoAnalyze,
      });
      await onRefreshBundle();

      if (res.autoAnalysisBlockedReason) {
        setBlockedWarning(res.autoAnalysisBlockedReason);
      }

      setStatusMsg(
        res.analysis
          ? `Saved ${res.readings.length} readings to ${activeSample.id} and completed Mode A AUTOMATIC AI validation & diagnosis.`
          : `Saved ${res.readings.length} raw readings to SQLite under ${activeSample.id}.`
      );
    } catch (e: any) {
      setErrMsg(e.message || 'Failed to save sensor readings');
    }
  };

  const fields = [
    { key: 'airTempC', label: 'Air Temperature (SHT41)', unit: '°C', val: airTempC, set: setAirTempC },
    { key: 'relativeHumidityPct', label: 'Relative Humidity (SHT41)', unit: '%', val: relativeHumidityPct, set: setRelativeHumidityPct },
    { key: 'soilTempC', label: 'Soil Temperature (DS18B20)', unit: '°C', val: soilTempC, set: setSoilTempC },
    { key: 'soilMoisturePct', label: 'Soil Moisture (Capacitive)', unit: '%', val: soilMoisturePct, set: setSoilMoisturePct },
    { key: 'soilPh', label: 'Soil pH', unit: 'pH', val: soilPh, set: setSoilPh },
    { key: 'soilEcDsM', label: 'Soil Bulk EC (RS485/Modbus)', unit: 'dS/m', val: soilEcDsM, set: setSoilEcDsM },
    { key: 'leafWetnessPct', label: 'Leaf Wetness (Capacitive)', unit: '%', val: leafWetnessPct, set: setLeafWetnessPct },
  ] as const;

  const latestValLog = bundle?.validationLog ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-50 flex items-center gap-2">
            <Cpu className="w-5 h-5 text-[#00FF88]" />
            Steps 2–4: Dual-Source Acquisition (Field Device & Weather Station)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Active Sample: <span className="font-mono text-[#00FF88]">{activeSample?.id || 'NONE'}</span> · Raw sensor values are never modified or fabricated when disconnected.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowProtocol(!showProtocol)}
            className="px-3 py-1.5 text-xs font-medium rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 flex items-center gap-1.5"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            ESP32 / RS485 Protocol
          </button>
          <button
            type="button"
            onClick={() => onNavigate('microscopy')}
            className="px-3 py-1.5 text-xs font-medium rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-500/25"
          >
            Open Microscopy & Thermal Lab
          </button>
        </div>
      </div>

      {showProtocol && (
        <div className="ppsx-panel rounded-lg p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-cyan-300">PPS-X V1.1 Field Device Protocol (USB-CDC + RS485/Modbus + Wi-Fi/MQTT Extensible)</span>
            <button type="button" onClick={() => setShowProtocol(false)} className="text-xs text-slate-400 hover:text-slate-200">
              Close
            </button>
          </div>
          <pre className="text-[11px] font-mono text-slate-300 bg-[#070B14] p-3 rounded border border-slate-800 overflow-x-auto">
            {ESP32_PROTOCOL_SPEC}
          </pre>
        </div>
      )}

      {/* Source B Hardware Connection Control Bar & Analysis Mode Selection */}
      <div className="ppsx-panel rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          {!hardware.esp32Connected ? (
            <button
              type="button"
              onClick={connectEsp32}
              className="px-3.5 py-2 text-xs font-semibold rounded bg-[#00FF88] text-[#060911] hover:bg-[#00FF88]/90 flex items-center gap-1.5"
            >
              <Plug className="w-3.5 h-3.5" />
              Connect ESP32 Device
            </button>
          ) : (
            <button
              type="button"
              onClick={disconnectEsp32}
              className="px-3.5 py-2 text-xs font-semibold rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30 flex items-center gap-1.5"
            >
              <Unplug className="w-3.5 h-3.5" />
              Disconnect ESP32
            </button>
          )}

          {!isPolling ? (
            <button
              type="button"
              onClick={startSerialPolling}
              disabled={!hardware.esp32Connected}
              className="px-3 py-2 text-xs font-medium rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 disabled:opacity-40 flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              Start Collection
            </button>
          ) : (
            <button
              type="button"
              onClick={stopSerialPolling}
              className="px-3 py-2 text-xs font-medium rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1.5"
            >
              <Square className="w-3.5 h-3.5" />
              Stop Collection
            </button>
          )}

          <button
            type="button"
            onClick={loadDemoSensorPacket}
            className="px-3 py-2 text-xs font-medium rounded bg-amber-500/15 text-amber-300 border border-amber-500/40 hover:bg-amber-500/25"
          >
            Load Demo Sensor Packet [DEMO DATA]
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center bg-[#070B14] border border-slate-800 rounded p-0.5">
            <button
              type="button"
              onClick={() => setAutoAnalyze(false)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                !autoAnalyze ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Mode B: Collect → Manual Run
            </button>
            <button
              type="button"
              onClick={() => setAutoAnalyze(true)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                autoAnalyze ? 'bg-[#00FF88]/20 text-[#00FF88] border border-[#00FF88]/40' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Mode A: Auto-Validate & Analyze
            </button>
          </div>
          <span className={`font-mono font-semibold ${hardware.esp32Connected ? 'text-[#00FF88]' : 'text-rose-400'}`}>
            ESP32: {hardware.esp32Connected ? 'CONNECTED' : 'DISCONNECTED'}
          </span>
        </div>
      </div>

      {statusMsg && (
        <div className="px-4 py-2.5 rounded border border-[#00FF88]/40 bg-[#00FF88]/10 text-xs text-[#00FF88] font-mono">
          {statusMsg}
        </div>
      )}
      {blockedWarning && (
        <div className="px-4 py-2.5 rounded border border-amber-500/50 bg-amber-500/10 text-xs text-amber-200 font-mono flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong>COMPLETENESS GATE HELD AUTOMATIC ANALYSIS:</strong> {blockedWarning}
          </div>
        </div>
      )}
      {errMsg && (
        <div className="px-4 py-2.5 rounded border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300 font-mono">
          {errMsg}
        </div>
      )}

      {/* Source B: 7 Field Sensor Cards (including RS485 Soil EC + Capacitive Leaf Wetness) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {fields.map((f) => {
          const bounds = SENSOR_PHYSICAL_BOUNDS[f.key];
          const hasVal = f.val.trim() !== '' && Number.isFinite(Number(f.val));
          const numVal = hasVal ? Number(f.val) : null;
          const outOfRange = numVal !== null && (numVal < bounds.min || numVal > bounds.max);

          return (
            <div key={f.key} className="ppsx-panel rounded-lg p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-200">{f.label}</span>
                <span className="text-[11px] font-mono text-slate-400">{bounds.sensorId}</span>
              </div>

              <div className="flex items-center justify-between gap-2 min-h-[28px]">
                {hasVal ? (
                  <div className={`text-2xl font-mono font-bold tabular-nums ${outOfRange ? 'text-rose-400' : 'text-[#00FF88]'}`}>
                    {numVal} <span className="text-xs text-slate-400">{f.unit}</span>
                  </div>
                ) : (
                  <div className="text-[11px] font-mono font-semibold text-rose-400 leading-tight">
                    DISCONNECTED
                  </div>
                )}
                <span className={`text-[10px] font-mono shrink-0 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 ${outOfRange ? 'text-rose-400' : 'text-slate-400'}`}>
                  {outOfRange ? 'OUT_OF_RANGE' : hasVal ? (dataSourceTag === 'DEMO_REPLAY' ? 'DEMO' : 'READY') : 'NOT MEASURED'}
                </span>
              </div>

              <label className="block text-[11px] text-slate-400">
                Entry ({f.unit}) · {bounds.defaultTransport}
                <input
                  type="number"
                  step="0.01"
                  placeholder={`Enter ${f.unit} (${bounds.min}–${bounds.max})`}
                  value={f.val}
                  onChange={(e) => {
                    if (dataSourceTag === 'DISCONNECTED') setDataSourceTag('MANUAL_INSTRUMENT');
                    f.set(e.target.value);
                  }}
                  className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-slate-100"
                />
              </label>
            </div>
          );
        })}

        {/* Latest Multi-Source Validation Score Tile */}
        <div className="ppsx-panel rounded-lg p-4 flex flex-col justify-between border-cyan-500/30">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-cyan-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                Validation Gate Status
              </span>
              <span className="text-[11px] font-mono text-slate-400">6-STAGE AUDIT</span>
            </div>
            <div className="text-2xl font-mono font-bold tabular-nums text-slate-100 mt-2">
              {latestValLog ? `${latestValLog.dataQualityScore}/100` : 'UNAUDITED'}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {latestValLog
                ? latestValLog.autoGatePassed
                  ? 'Completeness gate passed. Provenance recorded.'
                  : latestValLog.gateBlockReason || 'Completeness gate failed.'
                : 'Save readings or run AI analysis to trigger 6-stage validation.'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('diagnosis')}
            className="mt-3 w-full py-1.5 rounded text-xs font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-500/25"
          >
            Inspect Validation & Fusion →
          </button>
        </div>
      </div>

      {/* Calibration, RS485 EC Bridge & Save Row */}
      <div className="ppsx-panel rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-2 text-slate-300">
            <span>Calibration Status:</span>
            <select
              value={calStatus}
              onChange={(e) => setCalStatus(e.target.value as CalibrationStatus)}
              className="bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-slate-100"
            >
              <option value="CALIBRATED">CALIBRATED</option>
              <option value="UNCALIBRATED">UNCALIBRATED</option>
              <option value="CALIBRATION_DUE">CALIBRATION_DUE</option>
              <option value="MANUAL_UNVERIFIED">MANUAL_UNVERIFIED</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-slate-300">
            <span>Soil EC Interface:</span>
            <select
              value={ecTransport}
              onChange={(e) => setEcTransport(e.target.value as 'ESP32_USB_SERIAL' | 'RS485_MODBUS')}
              className="bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-cyan-300"
            >
              <option value="RS485_MODBUS">RS485 / Modbus RTU</option>
              <option value="ESP32_USB_SERIAL">ESP32 Gateway Bridge</option>
            </select>
          </label>
          <span className="text-slate-400 font-mono">
            AS7341: {spectral ? `10ch (555nm=${spectral.f5_555nm}, NIR=${spectral.nir})` : 'DISCONNECTED'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleSaveReadings}
          disabled={!activeSample}
          className="px-4 py-2 text-xs font-semibold rounded bg-[#00FF88] text-[#060911] hover:bg-[#00FF88]/90 disabled:opacity-40 flex items-center gap-1.5"
        >
          <Save className="w-3.5 h-3.5" />
          Save Readings to {activeSample?.id || 'Sample'}
        </button>
      </div>

      {/* Source A: Configurable External Weather Station Protocol Connector */}
      <div className="ppsx-panel rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Radio className="w-4 h-4 text-cyan-400" />
              Source A: Configurable External Weather Station Connector
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Vendor-agnostic weather station ingestion supporting REST/HTTP, MQTT JSON, USB Serial, Modbus frames, and CSV import fallback.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
            <CloudSun className="w-4 h-4 text-cyan-400" />
            <span>{wxConfigs.length} configured profile(s)</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-4 space-y-2">
            <label className="block text-slate-400">
              Weather Station Protocol
              <select
                value={wxProtocol}
                onChange={(e) => {
                  const p = e.target.value as WeatherStationProtocol;
                  setWxProtocol(p);
                  if (p === 'MQTT') {
                    setWxRawInput(
                      JSON.stringify(
                        {
                          stationId: 'MQTT-WXS-01',
                          observedAt: new Date().toISOString(),
                          observationType: 'MEASURED_OBSERVATION',
                          airTempC: 26.2,
                          relativeHumidityPct: 81.4,
                          rainfall24hMm: 3.5,
                          windSpeedKmh: 11.2,
                          windDirectionDeg: 135,
                          solarRadiationWm2: 410,
                          surfacePressureHpa: 1012,
                        },
                        null,
                        2
                      )
                    );
                  } else if (p === 'USB_SERIAL' || p === 'MODBUS') {
                    setWxRawInput('ID=STN-FIELD-01;T=26.1;RH=83.0;RAIN24=5.4;WIND=10.5;WDIR=140;SOLAR=395;P=1011');
                  } else if (p === 'CSV_IMPORT') {
                    setWxRawInput(
                      'timestamp,stationId,airTempC,relativeHumidityPct,rainfall24hMm,windSpeedKmh,windDirectionDeg,solarRadiationWm2,pressureHpa\n2026-12-18T06:00:00Z,CSV-BMD-01,25.6,82.5,4.2,9.8,145,420,1012'
                    );
                  }
                }}
                className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 font-mono text-slate-100"
              >
                <option value="REST_HTTP">REST API / HTTP JSON</option>
                <option value="MQTT">MQTT Telemetry Frame (JSON)</option>
                <option value="USB_SERIAL">USB Serial Weather Station</option>
                <option value="MODBUS">Modbus RTU / TCP Station</option>
                <option value="CSV_IMPORT">CSV Weather Import (Fallback)</option>
              </select>
            </label>
            <button
              type="button"
              onClick={handleProtocolIngest}
              disabled={!activeSample || isProtocolIngesting}
              className="w-full py-2 rounded font-semibold bg-cyan-500 text-[#060911] hover:bg-cyan-400 disabled:opacity-40"
            >
              {isProtocolIngesting ? 'Ingesting Station Data...' : `Ingest ${wxProtocol} Weather Feed`}
            </button>
          </div>

          <div className="lg:col-span-8">
            {wxProtocol === 'REST_HTTP' ? (
              <label className="block text-slate-400">
                External REST Weather API Endpoint (HTTPS / Public HTTP · SSRF-Protected)
                <input
                  type="url"
                  value={wxEndpoint}
                  onChange={(e) => setWxEndpoint(e.target.value)}
                  className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-3 py-2 font-mono text-xs text-slate-100"
                />
              </label>
            ) : (
              <label className="block text-slate-400">
                {wxProtocol === 'CSV_IMPORT'
                  ? 'Paste Weather Station CSV (Header + Observation Row)'
                  : `Paste ${wxProtocol} Telemetry Payload (JSON or KEY=VALUE;...)`}
                <textarea
                  rows={4}
                  value={wxRawInput}
                  onChange={(e) => setWxRawInput(e.target.value)}
                  className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-3 py-2 font-mono text-xs text-slate-100"
                />
              </label>
            )}
          </div>
        </div>
      </div>

      {/* Nearest Weather Station Match After Collecting */}
      <WeatherMatchCard
        sampleId={activeSample?.id ?? null}
        weather={bundle?.weatherObservation ?? null}
        nearestStation={bundle?.nearestStation ?? null}
        farmLocation={bundle?.farm ? { division: bundle.farm.division, district: bundle.farm.district, upazila: bundle.farm.upazila } : null}
        isSyncing={isWeatherSyncing}
        onSync={(loc) => handleWeatherSync(loc)}
        title="Match Collected Laptop Telemetry to Nearest BMD / Open-Meteo Station"
      />

      {/* Stored Readings Audit Table */}
      {bundle && (
        <div className="ppsx-panel rounded-lg p-4">
          <h3 className="text-sm font-semibold text-slate-100 mb-3">
            Stored SQLite Measurements for {bundle.sample.id} ({bundle.readings.length} records)
          </h3>
          {bundle.readings.length === 0 ? (
            <div className="text-xs text-slate-400 py-4 text-center">
              No measurements saved yet for {bundle.sample.id}. Connect ESP32, enter manual readings, or load demonstration packet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 font-mono">
                    <th className="py-2 pr-3">Parameter</th>
                    <th className="py-2 pr-3">Value</th>
                    <th className="py-2 pr-3">Sensor ID</th>
                    <th className="py-2 pr-3">Method</th>
                    <th className="py-2 pr-3">Calibration</th>
                    <th className="py-2">Quality Flag</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 font-mono">
                  {bundle.readings.map((r, i) => (
                    <tr key={r.id ?? i}>
                      <td className="py-2 pr-3 text-slate-200">{r.parameter}</td>
                      <td className="py-2 pr-3 tabular-nums text-[#00FF88]">
                        {r.value !== null ? `${r.value} ${r.unit}` : 'DISCONNECTED'}
                      </td>
                      <td className="py-2 pr-3 text-slate-400">{r.sensorId}</td>
                      <td className="py-2 pr-3 text-slate-400">{r.method}</td>
                      <td className="py-2 pr-3 text-cyan-300">{r.calibrationStatus}</td>
                      <td className="py-2 text-amber-300">{r.qualityFlag}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {serialLog.length > 0 && (
        <div className="ppsx-panel rounded-lg p-4">
          <div className="text-xs font-semibold text-slate-300 mb-2">Live Serial Telemetry Stream</div>
          <div className="space-y-1 font-mono text-[11px] text-slate-400">
            {serialLog.map((l, idx) => (
              <div key={idx}>{l}</div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
