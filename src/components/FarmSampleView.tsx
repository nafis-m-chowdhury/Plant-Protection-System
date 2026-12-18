import React, { useEffect, useMemo, useState } from 'react';
import { Compass, FolderTree, Plus, Sprout } from 'lucide-react';
import { api, CustomUpazilaRecord } from '../api/client';
import {
  BANGLADESH_DIVISIONS,
  BangladeshDivision,
  findDistrictEntry,
  getDistrictsByDivision,
  getUpazilasByDistrict,
} from '../core/bangladeshLocations';
import { findNearestWeatherStation } from '../core/weatherStation';
import {
  CropCycle,
  CropReference,
  Farm,
  Field,
  Sample,
  SampleType,
  SamplingEvent,
  SamplingPoint,
} from '../core/types';

interface FarmSampleViewProps {
  farms: Farm[];
  fields: Field[];
  crops: CropReference[];
  cycles: CropCycle[];
  events: SamplingEvent[];
  points: SamplingPoint[];
  samples: Sample[];
  activeSampleId: string;
  onSelectSample: (sampleId: string) => void;
  onRefreshAll: () => Promise<void>;
  onProceedToCollection: () => void;
}

export const FarmSampleView: React.FC<FarmSampleViewProps> = ({
  farms,
  fields,
  crops,
  cycles,
  events,
  points,
  samples,
  activeSampleId,
  onSelectSample,
  onRefreshAll,
  onProceedToCollection,
}) => {
  const [selectedFarmId, setSelectedFarmId] = useState(farms[0]?.id || '');
  const [selectedFieldId, setSelectedFieldId] = useState(fields[0]?.id || '');
  const [selectedCycleId, setSelectedCycleId] = useState(cycles[0]?.id || '');
  const [selectedEventId, setSelectedEventId] = useState(events[0]?.id || '');
  const [selectedPointId, setSelectedPointId] = useState(points[0]?.id || '');

  // Creation forms state
  const [farmName, setFarmName] = useState('');
  const [farmDivision, setFarmDivision] = useState<BangladeshDivision>('Dhaka');
  const [farmDistrict, setFarmDistrict] = useState('Dhaka');
  const [farmUpazila, setFarmUpazila] = useState('Savar');
  const [isCustomUpazila, setIsCustomUpazila] = useState(false);
  const [customUpazilaName, setCustomUpazilaName] = useState('');
  const [customUpazilaGps, setCustomUpazilaGps] = useState('');
  const [customUpazilas, setCustomUpazilas] = useState<CustomUpazilaRecord[]>([]);
  const [farmOwner, setFarmOwner] = useState('');

  const [fieldName, setFieldName] = useState('');
  const [fieldSoil, setFieldSoil] = useState('Silty Clay Loam');
  const [fieldGps, setFieldGps] = useState('');

  useEffect(() => {
    api
      .getBangladeshLocations()
      .then((res) => setCustomUpazilas(res.customUpazilas || []))
      .catch(() => {});
  }, []);

  const districtsInDivision = useMemo(() => getDistrictsByDivision(farmDivision), [farmDivision]);

  const upazilasInDistrict = useMemo(() => {
    const builtIn = getUpazilasByDistrict(farmDistrict).map((u) => u.name);
    const saved = customUpazilas
      .filter((c) => c.district.toLowerCase() === farmDistrict.toLowerCase())
      .map((c) => c.name);
    return Array.from(new Set([...builtIn, ...saved]));
  }, [farmDistrict, customUpazilas]);

  const effectiveUpazilaName = isCustomUpazila ? customUpazilaName.trim() : farmUpazila;

  const previewNearestStation = useMemo(() => {
    if (isCustomUpazila && customUpazilaGps.trim()) {
      return findNearestWeatherStation(customUpazilaGps.trim(), farmDistrict, effectiveUpazilaName, farmDivision);
    }
    const savedCustom = customUpazilas.find(
      (c) =>
        c.district.toLowerCase() === farmDistrict.toLowerCase() &&
        c.name.toLowerCase() === effectiveUpazilaName.toLowerCase() &&
        c.lat !== null &&
        c.lon !== null
    );
    if (savedCustom && savedCustom.lat !== null && savedCustom.lon !== null) {
      return findNearestWeatherStation(
        `${savedCustom.lat}, ${savedCustom.lon}`,
        farmDistrict,
        effectiveUpazilaName,
        farmDivision
      );
    }
    return findNearestWeatherStation(null, farmDistrict, effectiveUpazilaName, farmDivision);
  }, [farmDivision, farmDistrict, effectiveUpazilaName, isCustomUpazila, customUpazilaGps, customUpazilas]);

  const [cycleCropId, setCycleCropId] = useState(crops[0]?.id || 'CROP-RICE-BORO');
  const [cycleVariety, setCycleVariety] = useState('');
  const [cyclePlantDate, setCyclePlantDate] = useState(new Date().toISOString().slice(0, 10));

  const [eventStage, setEventStage] = useState('Active Tillering');
  const [eventCollector, setEventCollector] = useState('');
  const [eventRainfallMissing, setEventRainfallMissing] = useState(true);
  const [eventRainfallMm, setEventRainfallMm] = useState('0');

  const [pointLabel, setPointLabel] = useState('');
  const [sampleType, setSampleType] = useState<SampleType>('leaf');
  const [sampleNotes, setSampleNotes] = useState('');

  // Custom crop add state
  const [showAddCrop, setShowAddCrop] = useState(false);
  const [newCropName, setNewCropName] = useState('');
  const [newCropSci, setNewCropSci] = useState('');
  const [newCropBn, setNewCropBn] = useState('');
  const [newCropSeason, setNewCropSeason] = useState<CropReference['season']>('Rabi');
  const [newCropPhMin, setNewCropPhMin] = useState('5.5');
  const [newCropPhMax, setNewCropPhMax] = useState('7.0');
  const [newCropEcMax, setNewCropEcMax] = useState('2.0');

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fieldsForFarm = fields.filter((f) => !selectedFarmId || f.farmId === selectedFarmId);
  const cyclesForField = cycles.filter((c) => !selectedFieldId || c.fieldId === selectedFieldId);
  const eventsForCycle = events.filter((e) => !selectedCycleId || e.cropCycleId === selectedCycleId);
  const pointsForEvent = points.filter((p) => !selectedEventId || p.eventId === selectedEventId);

  const activeCycle = cycles.find((c) => c.id === selectedCycleId);
  const activeCrop = crops.find((c) => c.id === (activeCycle?.cropId || cycleCropId)) || crops[0];

  const handleAction = async (fn: () => Promise<void>, okMsg: string) => {
    setError(null);
    setFeedback(null);
    try {
      await fn();
      await onRefreshAll();
      setFeedback(okMsg);
    } catch (e: any) {
      setError(e.message || 'Operation failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-50 flex items-center gap-2">
            <FolderTree className="w-5 h-5 text-[#00FF88]" />
            Step 1: Farm, Field, Crop Cycle & Sample Hierarchy
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Physical fields retain their <span className="font-mono text-cyan-300">FLD-xxxx</span> ID across crop rotations; each planting period receives a new <span className="font-mono text-cyan-300">CYC-xxxx</span> ID.
          </p>
        </div>
        <button
          type="button"
          onClick={onProceedToCollection}
          disabled={!activeSampleId}
          className="px-4 py-2 text-xs font-semibold rounded bg-[#00FF88] text-[#060911] hover:bg-[#00FF88]/90 disabled:opacity-40 transition-colors"
        >
          Step 2: Collect Sensor & Image Data ({activeSampleId || 'Select Sample'})
        </button>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 rounded border border-[#00FF88]/40 bg-[#00FF88]/10 text-xs text-[#00FF88] font-mono">
          {feedback}
        </div>
      )}
      {error && (
        <div className="px-4 py-2.5 rounded border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300 font-mono">
          {error}
        </div>
      )}

      {/* 6-Level Hierarchy Creation & Selection Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {/* 1. Farm */}
        <section className="ppsx-panel rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">1. Farm (FRM-0001)</h3>
            <span className="text-xs font-mono text-slate-400">{farms.length} registered</span>
          </div>
          <label className="block text-xs text-slate-400">
            Select Active Farm
            <select
              value={selectedFarmId}
              onChange={(e) => {
                setSelectedFarmId(e.target.value);
                const firstF = fields.find((f) => f.farmId === e.target.value);
                if (firstF) setSelectedFieldId(firstF.id);
              }}
              className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-2 text-xs text-slate-100"
            >
              {farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.id} · {f.name} ({f.upazila}, {f.district}, {f.division || findDistrictEntry(f.district)?.division || 'BD'})
                </option>
              ))}
            </select>
          </label>
          <div className="border-t border-slate-800 pt-3 space-y-2">
            <div className="text-xs font-medium text-cyan-300">Register New Farm (All 8 Divisions · 64 Districts · Upazila)</div>
            <input
              type="text"
              placeholder="Farm name (e.g. Barind Agro Block)"
              value={farmName}
              onChange={(e) => setFarmName(e.target.value)}
              className="w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] text-slate-400">
                Division (8)
                <select
                  aria-label="Farm Division"
                  value={farmDivision}
                  onChange={(e) => {
                    const div = e.target.value as BangladeshDivision;
                    setFarmDivision(div);
                    const dists = getDistrictsByDivision(div);
                    const firstDist = dists[0]?.name || 'Dhaka';
                    setFarmDistrict(firstDist);
                    const upzs = getUpazilasByDistrict(firstDist);
                    setFarmUpazila(upzs[0]?.name || 'Sadar');
                    setIsCustomUpazila(false);
                  }}
                  className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
                >
                  {BANGLADESH_DIVISIONS.map((div) => (
                    <option key={div} value={div}>
                      {div} Division
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-[11px] text-slate-400">
                District ({districtsInDivision.length} in div / 64 total)
                <select
                  aria-label="Farm District"
                  value={farmDistrict}
                  onChange={(e) => {
                    const dist = e.target.value;
                    setFarmDistrict(dist);
                    const upzs = getUpazilasByDistrict(dist);
                    setFarmUpazila(upzs[0]?.name || 'Sadar');
                    setIsCustomUpazila(false);
                  }}
                  className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
                >
                  {districtsInDivision.map((d) => (
                    <option key={d.name} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Upazila ({upazilasInDistrict.length} listed)</span>
                <button
                  type="button"
                  onClick={() => setIsCustomUpazila((v) => !v)}
                  className="text-cyan-300 hover:underline font-mono text-[10px]"
                >
                  {isCustomUpazila ? 'Choose From List' : '+ Add Custom Upazila'}
                </button>
              </div>
              {!isCustomUpazila ? (
                <select
                  aria-label="Farm Upazila"
                  value={farmUpazila}
                  onChange={(e) => setFarmUpazila(e.target.value)}
                  className="w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {upazilasInDistrict.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    aria-label="Custom Upazila Name"
                    placeholder="New Upazila name"
                    value={customUpazilaName}
                    onChange={(e) => setCustomUpazilaName(e.target.value)}
                    className="bg-[#070B14] border border-cyan-500/40 rounded px-2.5 py-1.5 text-xs text-slate-100"
                  />
                  <input
                    type="text"
                    aria-label="Custom Upazila GPS"
                    placeholder="Optional Lat, Lon"
                    value={customUpazilaGps}
                    onChange={(e) => setCustomUpazilaGps(e.target.value)}
                    className="bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-slate-100"
                  />
                </div>
              )}
            </div>

            <div className="bg-[#050810] border border-slate-800 rounded px-2.5 py-1.5 text-[11px] font-mono text-cyan-300 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-[#00FF88] shrink-0" />
              <span className="truncate">
                Nearest Station: WMO {previewNearestStation.stationId} · {previewNearestStation.stationName} ({previewNearestStation.distanceKm} km)
              </span>
            </div>

            <input
              type="text"
              placeholder="Owner / Officer Name"
              value={farmOwner}
              onChange={(e) => setFarmOwner(e.target.value)}
              className="w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
            />
            <button
              type="button"
              onClick={() =>
                handleAction(async () => {
                  if (!farmName.trim()) throw new Error('Farm name is required');
                  const chosenUpazila = effectiveUpazilaName || 'Sadar';
                  if (isCustomUpazila && customUpazilaName.trim()) {
                    const coordMatch = customUpazilaGps.match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/);
                    const lat = coordMatch ? Number(coordMatch[1]) : null;
                    const lon = coordMatch ? Number(coordMatch[2]) : null;
                    const saved = await api.saveCustomUpazila({
                      name: chosenUpazila,
                      district: farmDistrict,
                      division: farmDivision,
                      lat,
                      lon,
                    });
                    setCustomUpazilas((prev) => [...prev.filter((x) => !(x.name === saved.upazila.name && x.district === saved.upazila.district)), saved.upazila]);
                  }
                  const created = await api.createFarm({
                    name: farmName.trim(),
                    division: farmDivision,
                    district: farmDistrict,
                    upazila: chosenUpazila,
                    ownerName: farmOwner.trim() || 'Field Agronomist',
                    areaHectares: 1.0,
                    notes: '',
                  });
                  setSelectedFarmId(created.id);
                  setFarmName('');
                  setCustomUpazilaName('');
                  setCustomUpazilaGps('');
                  setIsCustomUpazila(false);
                }, 'Farm registered with Division, District, Upazila & nearest weather station mapping')
              }
              className="w-full py-1.5 px-3 text-xs font-semibold rounded bg-slate-800 hover:bg-slate-700 text-[#00FF88] border border-slate-700 transition-colors"
            >
              Create Farm
            </button>
          </div>
        </section>

        {/* 2. Field */}
        <section className="ppsx-panel rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">2. Physical Field (FLD-0001)</h3>
            <span className="text-xs font-mono text-slate-400">{fieldsForFarm.length} in farm</span>
          </div>
          <label className="block text-xs text-slate-400">
            Select Physical Field
            <select
              value={selectedFieldId}
              onChange={(e) => setSelectedFieldId(e.target.value)}
              className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-2 text-xs text-slate-100"
            >
              {fieldsForFarm.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.id} · {f.name} ({f.soilTexture})
                </option>
              ))}
            </select>
          </label>
          <div className="border-t border-slate-800 pt-3 space-y-2">
            <div className="text-xs font-medium text-cyan-300">Add Physical Field to {selectedFarmId}</div>
            <input
              type="text"
              placeholder="Field name (e.g. South Plot B)"
              value={fieldName}
              onChange={(e) => setFieldName(e.target.value)}
              className="w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Soil texture (e.g. Clay Loam)"
                value={fieldSoil}
                onChange={(e) => setFieldSoil(e.target.value)}
                className="bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
              />
              <input
                type="text"
                placeholder="GPS Lat, Lon (optional)"
                value={fieldGps}
                onChange={(e) => setFieldGps(e.target.value)}
                className="bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-slate-100"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                handleAction(async () => {
                  if (!selectedFarmId || !fieldName.trim()) throw new Error('Select a farm and enter field name');
                  const created = await api.createField({
                    farmId: selectedFarmId,
                    name: fieldName.trim(),
                    soilTexture: fieldSoil.trim() || 'Loam',
                    areaDecimals: 50,
                    gpsCoordinates: fieldGps.trim(),
                  });
                  setSelectedFieldId(created.id);
                  setFieldName('');
                  setFieldGps('');
                }, 'Field registered (retains FLD ID across crop rotations)')
              }
              className="w-full py-1.5 px-3 text-xs font-semibold rounded bg-slate-800 hover:bg-slate-700 text-[#00FF88] border border-slate-700 transition-colors"
            >
              Create Field
            </button>
          </div>
        </section>

        {/* 3. Crop & Crop Cycle */}
        <section className="ppsx-panel rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">3. Crop & Cycle (CYC-0001)</h3>
            <span className="text-xs font-mono text-slate-400">{cyclesForField.length} cycles</span>
          </div>
          <label className="block text-xs text-slate-400">
            Select Planting Cycle
            <select
              value={selectedCycleId}
              onChange={(e) => setSelectedCycleId(e.target.value)}
              className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-2 text-xs text-slate-100"
            >
              {cyclesForField.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id} · {c.cropName} ({c.plantingDate})
                </option>
              ))}
            </select>
          </label>
          <div className="border-t border-slate-800 pt-3 space-y-2">
            <div className="text-xs font-medium text-cyan-300">Start New Crop Cycle on {selectedFieldId}</div>
            <select
              value={cycleCropId}
              onChange={(e) => setCycleCropId(e.target.value)}
              className="w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
            >
              {crops.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.localNameBn})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Variety (e.g. BRRI-29)"
                value={cycleVariety}
                onChange={(e) => setCycleVariety(e.target.value)}
                className="bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
              />
              <input
                type="date"
                value={cyclePlantDate}
                onChange={(e) => setCyclePlantDate(e.target.value)}
                className="bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                handleAction(async () => {
                  const chosenCrop = crops.find((c) => c.id === cycleCropId);
                  if (!selectedFieldId || !chosenCrop) throw new Error('Select field and crop');
                  const created = await api.createCycle({
                    fieldId: selectedFieldId,
                    cropId: chosenCrop.id,
                    cropName: chosenCrop.name,
                    variety: cycleVariety.trim() || chosenCrop.name,
                    plantingDate: cyclePlantDate,
                    season: chosenCrop.season,
                    status: 'ACTIVE',
                  });
                  setSelectedCycleId(created.id);
                }, 'New crop cycle created with unique CYC ID')
              }
              className="w-full py-1.5 px-3 text-xs font-semibold rounded bg-slate-800 hover:bg-slate-700 text-[#00FF88] border border-slate-700 transition-colors"
            >
              Start Crop Cycle
            </button>
          </div>
        </section>

        {/* 4. Sampling Event */}
        <section className="ppsx-panel rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">4. Sampling Event (EVT-0001)</h3>
            <span className="text-xs font-mono text-slate-400">{eventsForCycle.length} events</span>
          </div>
          <label className="block text-xs text-slate-400">
            Select Event
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-2 text-xs text-slate-100"
            >
              {eventsForCycle.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.id} · {ev.eventDate} ({ev.growthStage})
                </option>
              ))}
            </select>
          </label>
          <div className="border-t border-slate-800 pt-3 space-y-2">
            <div className="text-xs font-medium text-cyan-300">Create Sampling Event</div>
            <select
              value={eventStage}
              onChange={(e) => setEventStage(e.target.value)}
              className="w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
            >
              {(activeCrop?.growthStages || ['Seedling', 'Vegetative', 'Flowering', 'Fruiting']).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Collector / Agronomist name"
              value={eventCollector}
              onChange={(e) => setEventCollector(e.target.value)}
              className="w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
            />
            <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={eventRainfallMissing}
                  onChange={(e) => setEventRainfallMissing(e.target.checked)}
                />
                <span>Rainfall missing (do not assume 0)</span>
              </label>
              {!eventRainfallMissing && (
                <input
                  type="number"
                  step="0.1"
                  value={eventRainfallMm}
                  onChange={(e) => setEventRainfallMm(e.target.value)}
                  className="w-20 bg-[#070B14] border border-slate-700 rounded px-2 py-1 text-xs font-mono"
                  aria-label="24h rainfall mm"
                />
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                handleAction(async () => {
                  if (!selectedCycleId) throw new Error('Select a crop cycle first');
                  const created = await api.createEvent({
                    cropCycleId: selectedCycleId,
                    eventDate: new Date().toISOString().slice(0, 10),
                    growthStage: eventStage,
                    collectorName: eventCollector.trim() || 'Field Agronomist',
                    weatherNote: '',
                    rainfallMm: eventRainfallMissing ? null : Number(eventRainfallMm) || 0,
                  });
                  setSelectedEventId(created.id);
                }, 'Sampling event created')
              }
              className="w-full py-1.5 px-3 text-xs font-semibold rounded bg-slate-800 hover:bg-slate-700 text-[#00FF88] border border-slate-700 transition-colors"
            >
              Create Event
            </button>
          </div>
        </section>

        {/* 5. Sampling Point */}
        <section className="ppsx-panel rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">5. Sampling Point (PNT-001)</h3>
            <span className="text-xs font-mono text-slate-400">{pointsForEvent.length} points</span>
          </div>
          <label className="block text-xs text-slate-400">
            Select Sampling Point
            <select
              value={selectedPointId}
              onChange={(e) => setSelectedPointId(e.target.value)}
              className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-2 text-xs text-slate-100"
            >
              {pointsForEvent.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} · {p.label}
                </option>
              ))}
            </select>
          </label>
          <div className="border-t border-slate-800 pt-3 space-y-2">
            <div className="text-xs font-medium text-cyan-300">Add Sampling Point</div>
            <input
              type="text"
              placeholder="Point label (e.g. Northwest Quad-2)"
              value={pointLabel}
              onChange={(e) => setPointLabel(e.target.value)}
              className="w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
            />
            <button
              type="button"
              onClick={() =>
                handleAction(async () => {
                  if (!selectedEventId || !pointLabel.trim()) throw new Error('Select event and enter point label');
                  const created = await api.createPoint({
                    eventId: selectedEventId,
                    label: pointLabel.trim(),
                    zoneNote: '',
                  });
                  setSelectedPointId(created.id);
                  setPointLabel('');
                }, 'Sampling point created')
              }
              className="w-full py-1.5 px-3 text-xs font-semibold rounded bg-slate-800 hover:bg-slate-700 text-[#00FF88] border border-slate-700 transition-colors"
            >
              Create Point
            </button>
          </div>
        </section>

        {/* 6. Sample Registration */}
        <section className="ppsx-panel-glow rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">6. Sample ID (SMP-000001)</h3>
            <span className="text-xs font-mono text-[#00FF88]">{activeSampleId}</span>
          </div>
          <label className="block text-xs text-slate-400">
            Select Active Sample
            <select
              value={activeSampleId}
              onChange={(e) => onSelectSample(e.target.value)}
              className="mt-1 w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-2 text-xs text-slate-100 font-mono"
            >
              {samples.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id} · {s.cropName} ({s.sampleType}) {s.isDemo ? '[DEMO]' : ''}
                </option>
              ))}
            </select>
          </label>
          <div className="border-t border-slate-800 pt-3 space-y-2">
            <div className="text-xs font-medium text-cyan-300">Generate New Sample ID</div>
            <select
              value={sampleType}
              onChange={(e) => setSampleType(e.target.value as SampleType)}
              className="w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
            >
              <option value="leaf">Leaf Specimen</option>
              <option value="stem">Stem / Sheath Specimen</option>
              <option value="root">Root / Collar Specimen</option>
              <option value="fruit">Fruit / Panicle Specimen</option>
              <option value="soil">Soil Core Specimen</option>
              <option value="whole_plant">Whole Plant</option>
            </select>
            <input
              type="text"
              placeholder="Field symptom notes (optional)"
              value={sampleNotes}
              onChange={(e) => setSampleNotes(e.target.value)}
              className="w-full bg-[#070B14] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
            />
            <button
              type="button"
              onClick={() =>
                handleAction(async () => {
                  const cyc = cycles.find((c) => c.id === selectedCycleId);
                  if (!selectedFarmId || !selectedFieldId || !cyc || !selectedEventId || !selectedPointId) {
                    throw new Error('Complete Farm -> Field -> Cycle -> Event -> Point selection first');
                  }
                  const created = await api.createSample({
                    farmId: selectedFarmId,
                    fieldId: selectedFieldId,
                    cropId: cyc.cropId,
                    cropName: cyc.cropName,
                    cropCycleId: cyc.id,
                    eventId: selectedEventId,
                    pointId: selectedPointId,
                    growthStage: events.find((e) => e.id === selectedEventId)?.growthStage || 'Vegetative',
                    sampleType,
                    notes: sampleNotes.trim(),
                    isDemo: 0,
                  });
                  onSelectSample(created.id);
                  setSampleNotes('');
                }, 'New Sample ID generated and activated')
              }
              className="w-full py-2 px-3 text-xs font-semibold rounded bg-[#00FF88] text-[#060911] hover:bg-[#00FF88]/90 transition-colors"
            >
              Generate Sample ID
            </button>
          </div>
        </section>
      </div>

      {/* Expandable Bangladesh Crop Reference Database */}
      <div className="ppsx-panel rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-100 flex items-center gap-2">
              <Sprout className="w-4 h-4 text-[#00FF88]" />
              Expandable Bangladesh Crop Reference Database
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Agronomic baseline thresholds stored in SQLite for soil, salinity, moisture, and disease-conducive microclimate evaluation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddCrop(!showAddCrop)}
            className="px-3 py-1.5 text-xs font-medium rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700 flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            {showAddCrop ? 'Close Crop Editor' : 'Add Custom Bangladesh Crop'}
          </button>
        </div>

        {showAddCrop && (
          <div className="p-4 rounded bg-[#070B14] border border-cyan-500/30 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              placeholder="Crop Name (e.g. Onion BARI-1)"
              value={newCropName}
              onChange={(e) => setNewCropName(e.target.value)}
              className="bg-[#0B111E] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
            />
            <input
              type="text"
              placeholder="Scientific Name"
              value={newCropSci}
              onChange={(e) => setNewCropSci(e.target.value)}
              className="bg-[#0B111E] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
            />
            <input
              type="text"
              placeholder="Bangla Name"
              value={newCropBn}
              onChange={(e) => setNewCropBn(e.target.value)}
              className="bg-[#0B111E] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
            />
            <select
              value={newCropSeason}
              onChange={(e) => setNewCropSeason(e.target.value as CropReference['season'])}
              className="bg-[#0B111E] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
            >
              <option value="Rabi">Rabi</option>
              <option value="Boro">Boro</option>
              <option value="Aman">Aman</option>
              <option value="Kharif-1">Kharif-1</option>
              <option value="Year-Round">Year-Round</option>
            </select>
            <input
              type="number"
              step="0.1"
              placeholder="pH Min"
              value={newCropPhMin}
              onChange={(e) => setNewCropPhMin(e.target.value)}
              className="bg-[#0B111E] border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-slate-100"
            />
            <input
              type="number"
              step="0.1"
              placeholder="pH Max"
              value={newCropPhMax}
              onChange={(e) => setNewCropPhMax(e.target.value)}
              className="bg-[#0B111E] border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-slate-100"
            />
            <input
              type="number"
              step="0.1"
              placeholder="Optimal Max EC (dS/m)"
              value={newCropEcMax}
              onChange={(e) => setNewCropEcMax(e.target.value)}
              className="bg-[#0B111E] border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-slate-100"
            />
            <button
              type="button"
              onClick={() =>
                handleAction(async () => {
                  if (!newCropName.trim()) throw new Error('Crop name is required');
                  await api.saveCrop({
                    id: `CROP-${newCropName.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '-')}`,
                    name: newCropName.trim(),
                    scientificName: newCropSci.trim() || 'Species pending',
                    localNameBn: newCropBn.trim() || '-',
                    season: newCropSeason,
                    growthStages: ['Seedling', 'Vegetative', 'Flowering', 'Maturity'],
                    phMin: Number(newCropPhMin) || 5.5,
                    phMax: Number(newCropPhMax) || 7.0,
                    ecOptimalMaxDsM: Number(newCropEcMax) || 2.0,
                    ecHighSalinityDsM: (Number(newCropEcMax) || 2.0) + 1.0,
                    moistureMinPct: 50,
                    moistureMaxPct: 75,
                    soilTempMinC: 16,
                    soilTempMaxC: 30,
                    airTempMinC: 18,
                    airTempMaxC: 32,
                    rhConduciveDiseasePct: 82,
                    majorDiseases: ['User-defined foliar disease'],
                    majorPests: ['User-defined pest'],
                    notes: 'User-added Bangladesh crop profile.',
                  });
                  setNewCropName('');
                  setShowAddCrop(false);
                }, 'Crop added to Bangladesh reference database')
              }
              className="py-1.5 px-3 text-xs font-semibold rounded bg-[#00FF88] text-[#060911]"
            >
              Save Crop Profile
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-mono">
                <th className="py-2 pr-3">Crop</th>
                <th className="py-2 pr-3">Season</th>
                <th className="py-2 pr-3">pH Range</th>
                <th className="py-2 pr-3">Optimal EC</th>
                <th className="py-2 pr-3">Moisture</th>
                <th className="py-2 pr-3">Conducive RH</th>
                <th className="py-2">Key Pathogens</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {crops.map((c) => (
                <tr key={c.id} className="hover:bg-slate-800/30">
                  <td className="py-2 pr-3">
                    <div className="font-medium text-slate-100">{c.name}</div>
                    <div className="text-[11px] text-slate-400 italic">
                      {c.scientificName} · {c.localNameBn}
                    </div>
                  </td>
                  <td className="py-2 pr-3 font-mono text-cyan-300">{c.season}</td>
                  <td className="py-2 pr-3 font-mono tabular-nums text-slate-300">
                    {c.phMin}–{c.phMax}
                  </td>
                  <td className="py-2 pr-3 font-mono tabular-nums text-slate-300">≤ {c.ecOptimalMaxDsM} dS/m</td>
                  <td className="py-2 pr-3 font-mono tabular-nums text-slate-300">
                    {c.moistureMinPct}–{c.moistureMaxPct}%
                  </td>
                  <td className="py-2 pr-3 font-mono tabular-nums text-amber-300">≥ {c.rhConduciveDiseasePct}%</td>
                  <td className="py-2 text-slate-400 max-w-[260px] truncate">{c.majorDiseases.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
