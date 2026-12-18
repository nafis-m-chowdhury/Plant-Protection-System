import { GoogleGenAI } from '@google/genai';
import express from 'express';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { BANGLADESH_DISTRICTS, BANGLADESH_DIVISIONS } from './src/core/bangladeshLocations';
import { ESP32_PROTOCOL_SPEC, parseEsp32SerialLine, packetToSensorReadings } from './src/core/esp32Protocol';
import { computeThermalStats } from './src/core/spectralThermal';
import { BANGLADESH_WEATHER_STATIONS } from './src/core/weatherStation';
import { PpsxDatabase } from './server/db';
import { buildSamplePdfBuffer } from './server/pdfReport';

const PORT = 3000;
const ROOT_DIR = process.cwd();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  const db = new PpsxDatabase(ROOT_DIR);

  // Serve stored images cleanly
  app.use('/data/images', express.static(db.paths.imagesDir));

  // ---- System Status & Protocol ----
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'NOMINAL',
      app: 'PPS-X',
      offlineReady: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/protocol/esp32', (_req, res) => {
    res.json({ spec: ESP32_PROTOCOL_SPEC });
  });

  // ---- Dashboard ----
  app.get('/api/dashboard', (_req, res) => {
    res.json(db.getDashboardSummary());
  });

  // ---- Crop Reference Database ----
  app.get('/api/crops', (_req, res) => {
    res.json(db.listCrops());
  });

  app.post('/api/crops', (req, res) => {
    try {
      const saved = db.upsertCrop(req.body);
      res.json(saved);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // ---- Farm / Field / Cycle / Event / Point / Sample Hierarchy ----
  app.get('/api/farms', (_req, res) => res.json(db.listFarms()));
  app.post('/api/farms', (req, res) => {
    try {
      if (!req.body?.name || !req.body?.district) {
        res.status(400).json({ error: 'Farm name and district are required.' });
        return;
      }
      res.status(201).json(db.createFarm(req.body));
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/fields', (req, res) => {
    const farmId = typeof req.query.farmId === 'string' ? req.query.farmId : undefined;
    res.json(db.listFields(farmId));
  });
  app.post('/api/fields', (req, res) => {
    try {
      if (!req.body?.farmId || !req.body?.name) {
        res.status(400).json({ error: 'farmId and field name are required.' });
        return;
      }
      res.status(201).json(db.createField(req.body));
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/cycles', (req, res) => {
    const fieldId = typeof req.query.fieldId === 'string' ? req.query.fieldId : undefined;
    res.json(db.listCropCycles(fieldId));
  });
  app.post('/api/cycles', (req, res) => {
    try {
      if (!req.body?.fieldId || !req.body?.cropId) {
        res.status(400).json({ error: 'fieldId and cropId are required.' });
        return;
      }
      res.status(201).json(db.createCropCycle(req.body));
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/events', (req, res) => {
    const cropCycleId = typeof req.query.cropCycleId === 'string' ? req.query.cropCycleId : undefined;
    res.json(db.listSamplingEvents(cropCycleId));
  });
  app.post('/api/events', (req, res) => {
    try {
      if (!req.body?.cropCycleId || !req.body?.growthStage) {
        res.status(400).json({ error: 'cropCycleId and growthStage are required.' });
        return;
      }
      res.status(201).json(db.createSamplingEvent(req.body));
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/points', (req, res) => {
    const eventId = typeof req.query.eventId === 'string' ? req.query.eventId : undefined;
    res.json(db.listSamplingPoints(eventId));
  });
  app.post('/api/points', (req, res) => {
    try {
      if (!req.body?.eventId || !req.body?.label) {
        res.status(400).json({ error: 'eventId and label are required.' });
        return;
      }
      res.status(201).json(db.createSamplingPoint(req.body));
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/samples', (req, res) => {
    const filters = {
      farmId: typeof req.query.farmId === 'string' ? req.query.farmId : undefined,
      fieldId: typeof req.query.fieldId === 'string' ? req.query.fieldId : undefined,
      cropId: typeof req.query.cropId === 'string' ? req.query.cropId : undefined,
      sampleId: typeof req.query.sampleId === 'string' ? req.query.sampleId : undefined,
      disease: typeof req.query.disease === 'string' ? req.query.disease : undefined,
      dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
      dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
    };
    res.json(db.listSamples(filters));
  });

  app.post('/api/samples', (req, res) => {
    try {
      const b = req.body;
      if (!b?.farmId || !b?.fieldId || !b?.cropId || !b?.cropCycleId || !b?.eventId || !b?.pointId) {
        res.status(400).json({ error: 'Complete Farm -> Field -> Cycle -> Event -> Point hierarchy is required.' });
        return;
      }
      res.status(201).json(db.createSample(b));
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // ---- Sample Full Bundle ----
  app.get('/api/samples/:sampleId/bundle', (req, res) => {
    const { sampleId } = req.params;
    const sample = db.listSamples({ sampleId }).find((s) => s.id === sampleId);
    if (!sample) {
      res.status(404).json({ error: `Sample ${sampleId} not found` });
      return;
    }
    const readings = db.getSampleReadings(sampleId);
    const images = db.getSampleImages(sampleId);
    const analysis = db.getLatestAnalysis(sampleId);
    const verification = db.getLatestVerification(sampleId);
    const event = db.listSamplingEvents(sample.cropCycleId).find((e) => e.id === sample.eventId) ?? null;
    const farm = db.listFarms().find((f) => f.id === sample.farmId) ?? null;
    const field = db.listFields(sample.farmId).find((f) => f.id === sample.fieldId) ?? null;
    const nearestStation = db.resolveNearestStationForLocation({
      fieldGps: field?.gpsCoordinates,
      division: farm?.division,
      district: farm?.district,
      upazila: farm?.upazila,
    });
    const weatherObservation = db.recomputeSampleWeatherMatch(sampleId) ?? db.getLatestWeatherObservation(sampleId);
    const validationLog = db.getLatestValidationLog(sampleId);
    res.json({ sample, farm, field, event, readings, images, analysis, verification, weatherObservation, nearestStation, validationLog });
  });

  // ---- Bangladesh Administrative Directory & Custom Upazilas ----
  app.get('/api/locations/bangladesh', (_req, res) => {
    res.json({
      divisions: BANGLADESH_DIVISIONS,
      districts: BANGLADESH_DISTRICTS,
      customUpazilas: db.listCustomUpazilas(),
    });
  });

  app.post('/api/locations/upazilas', (req, res) => {
    try {
      const { name, district, division, lat, lon } = req.body || {};
      if (!name || !district) {
        res.status(400).json({ error: 'Upazila name and district are required.' });
        return;
      }
      const saved = db.saveCustomUpazila({
        name: String(name),
        district: String(district),
        division: division ? String(division) : undefined,
        lat: typeof lat === 'number' && Number.isFinite(lat) ? lat : null,
        lon: typeof lon === 'number' && Number.isFinite(lon) ? lon : null,
      });
      const nearestStation = db.resolveNearestStationForLocation({
        division: saved.division,
        district: saved.district,
        upazila: saved.name,
      });
      res.status(201).json({ upazila: saved, nearestStation });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to save upazila' });
    }
  });

  // ---- Nearest Meteorological Station Lookup, Configurable Connectors & Ingestion ----
  app.get('/api/weather/stations', (_req, res) => {
    res.json({ stations: BANGLADESH_WEATHER_STATIONS });
  });

  app.get('/api/weather/configs', (_req, res) => {
    res.json(db.listWeatherStationConfigs());
  });

  app.post('/api/weather/configs', (req, res) => {
    try {
      res.json(db.upsertWeatherStationConfig(req.body));
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to save weather station config' });
    }
  });

  app.post('/api/samples/:sampleId/weather-ingest', async (req, res) => {
    try {
      const { sampleId } = req.params;
      const weatherObservation = await db.ingestWeatherFromConfiguredProtocol(sampleId, req.body || {});
      res.json({ weatherObservation });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Weather protocol ingestion failed' });
    }
  });

  app.post('/api/samples/:sampleId/weather-sync', async (req, res) => {
    try {
      const { sampleId } = req.params;
      const body = req.body || {};
      const locationOverride =
        body.district || body.upazila || body.division || body.gpsCoordinates
          ? {
              division: typeof body.division === 'string' ? body.division : undefined,
              district: typeof body.district === 'string' ? body.district : undefined,
              upazila: typeof body.upazila === 'string' ? body.upazila : undefined,
              gpsCoordinates: typeof body.gpsCoordinates === 'string' ? body.gpsCoordinates : undefined,
            }
          : undefined;
      const weatherObservation = await db.syncAndMatchWeatherForSample(sampleId, locationOverride);
      res.json({ weatherObservation });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Weather station sync failed' });
    }
  });

  // ---- Disease Knowledge Base & Field Condition ----
  app.get('/api/knowledge-base', (_req, res) => {
    res.json(db.listDiseaseKnowledge());
  });

  app.post('/api/knowledge-base', (req, res) => {
    try {
      res.status(201).json(db.upsertDiseaseKnowledge(req.body));
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Failed to save knowledge base entry' });
    }
  });

  app.get('/api/samples/:sampleId/validation', (req, res) => {
    res.json(db.getLatestValidationLog(req.params.sampleId));
  });

  // ---- Save Readings (ESP32 Serial / Wi-Fi / MQTT / RS485 / Manual / Demo Replay / Thermal Matrix) ----
  app.post('/api/samples/:sampleId/readings', (req, res) => {
    try {
      const { sampleId } = req.params;
      const { rawSerialLine, manualPacket, thermalMatrix, ambientTempC, method = 'MANUAL_INSTRUMENT', isDemo = false, autoAnalyze = false } = req.body;

      if (rawSerialLine) {
        const parsed = parseEsp32SerialLine(rawSerialLine);
        const readings = packetToSensorReadings(sampleId, parsed, method, Boolean(isDemo));
        db.saveSensorReadings(readings);
      } else if (manualPacket) {
        const parsed = parseEsp32SerialLine(JSON.stringify(manualPacket));
        const readings = packetToSensorReadings(sampleId, parsed, method, Boolean(isDemo));
        db.saveSensorReadings(readings);
      }

      if (Array.isArray(thermalMatrix) && thermalMatrix.length > 0) {
        const stats = computeThermalStats(thermalMatrix, 24, 32, ambientTempC ?? null);
        db.saveSensorReadings([
          {
            sampleId,
            recordedAt: new Date().toISOString(),
            sensorId: 'MLX90640-THERMAL',
            parameter: 'thermal_matrix_32x24',
            value: stats.meanTempC,
            unit: '°C',
            method: isDemo ? 'DEMO_REPLAY' : 'MLX90640_THERMAL',
            calibrationStatus: 'CALIBRATED',
            qualityFlag: isDemo ? 'DEMO_DATA' : 'VALID',
            rawPayload: JSON.stringify(stats),
          },
        ]);
      }

      let analysis = null;
      let autoAnalysisBlockedReason: string | null = null;
      if (autoAnalyze) {
        try {
          analysis = db.runSampleDiagnosticAnalysis(sampleId, 'AUTOMATIC');
        } catch (gateErr: any) {
          if (typeof gateErr.message === 'string' && gateErr.message.startsWith('AUTO_DIAGNOSIS_BLOCKED:')) {
            autoAnalysisBlockedReason = gateErr.message.replace('AUTO_DIAGNOSIS_BLOCKED:', '').trim();
          } else {
            throw gateErr;
          }
        }
      }

      res.json({ ok: true, readings: db.getSampleReadings(sampleId), analysis, autoAnalysisBlockedReason });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // ---- Save & Update Sample Images ----
  app.post('/api/samples/:sampleId/images', (req, res) => {
    try {
      const { sampleId } = req.params;
      const img = db.saveImageAsset({
        sampleId,
        modality: req.body.modality || 'RGB_MACRO',
        dataUrlOrPath: req.body.dataUrlOrPath,
        magnification: req.body.magnification || '1x Macro',
        illumination: req.body.illumination || 'Controlled LED Ring 5000K',
        qualityJson: req.body.qualityJson || null,
        annotationsJson: req.body.annotationsJson || [],
        segmentationJson: req.body.segmentationJson || null,
        isDemo: req.body.isDemo ? 1 : 0,
      });
      res.status(201).json(img);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  app.patch('/api/images/:imageId', (req, res) => {
    try {
      db.updateImageMetadata(req.params.imageId, req.body);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // ---- Run AI Analysis (Laptop Engine — auto-collects nearest weather station telemetry) ----
  app.post('/api/samples/:sampleId/analyze', async (req, res) => {
    try {
      const { sampleId } = req.params;
      const mode = req.body?.mode === 'AUTOMATIC' ? 'AUTOMATIC' : 'MANUAL';
      const collectWeather = req.body?.collectWeather !== false;
      const geminiAssistNote = typeof req.body?.geminiAssistNote === 'string' ? req.body.geminiAssistNote : null;
      if (collectWeather) {
        await db.syncAndMatchWeatherForSample(sampleId);
      }
      const analysis = db.runSampleDiagnosticAnalysis(sampleId, mode, geminiAssistNote);
      res.json(analysis);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // ---- Optional Server-Side Gemini Vision Morphology Assist ----
  app.post('/api/ai/vision-assist', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(400).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets. Offline PPS-X modules remain fully operational.' });
      return;
    }

    try {
      const { sampleId, imagePath, cropName } = req.body;
      if (!imagePath) {
        res.status(400).json({ error: 'imagePath is required' });
        return;
      }

      const rel = imagePath.replace(/^\/+/, '');
      const absPath = path.join(ROOT_DIR, rel);
      if (!fs.existsSync(absPath)) {
        res.status(404).json({ error: 'Specimen image file not found on disk.' });
        return;
      }
      const b64 = fs.readFileSync(absPath).toString('base64');
      const mimeType = absPath.endsWith('.png') ? 'image/png' : 'image/jpeg';

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const wx = db.getLatestWeatherObservation(sampleId);
      const wxContext = wx
        ? ` Nearest BMD Station (${wx.stationId} ${wx.stationName}, ${wx.distanceKm} km): Air=${wx.airTempC ?? 'N/A'}°C, RH=${wx.relativeHumidityPct ?? 'N/A'}%, DewPoint=${wx.dewPointC ?? 'N/A'}°C, 24hRain=${wx.rainfall24hMm ?? 'N/A'}mm, LaptopMatch=${wx.matchComparison.matchStatus} (${wx.matchComparison.summary}).`
        : '';

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          'You are an agricultural plant pathology research assistant. Describe ONLY observable visual morphology (lesion color, margin shape, chlorosis, fungal hyphae-like structures, insect eggs/damage) in concise scientific bullet points. Explicitly state that morphology alone cannot confirm pathogen species without laboratory verification, and NEVER prescribe chemical pesticides.',
        input: [
          {
            type: 'text',
            text: `Sample ${sampleId} (${cropName}).${wxContext} Provide structured visual morphology observation, weather-infection context, and recommended non-chemical diagnostic verification steps.`,
          },
          {
            type: 'image',
            data: b64,
            mime_type: mimeType,
          },
        ],
      });

      const rawOutputs: any[] =
        (interaction as any).outputs ??
        (interaction as any).steps?.flatMap((s: any) => s.outputs ?? s.content ?? []) ??
        [];
      const textOut =
        rawOutputs
          .filter((o: any) => o.type === 'text' && typeof o.text === 'string')
          .map((o: any) => o.text)
          .join('\n') || 'No observation returned.';

      res.json({
        note: `[EXPERIMENTAL GEMINI VISION ASSIST — NOT A VALIDATED CLINICAL DIAGNOSIS]\n${textOut}`,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Vision assist failed' });
    }
  });

  // ---- Expert Verification ----
  app.post('/api/samples/:sampleId/verify', (req, res) => {
    try {
      const { sampleId } = req.params;
      const b = req.body;
      if (!b?.expertName || !b?.confirmedDiagnosis || !b?.referenceMethod) {
        res.status(400).json({ error: 'Expert name, diagnosis, and reference diagnostic method are required.' });
        return;
      }
      const ver = db.saveExpertVerification({
        sampleId,
        analysisId: b.analysisId || 'MANUAL',
        status: b.status || 'CONFIRMED',
        expertName: b.expertName,
        confirmedDiagnosis: b.confirmedDiagnosis,
        severityLevel: b.severityLevel || 'Moderate',
        referenceMethod: b.referenceMethod,
        notes: b.notes || '',
      });
      res.status(201).json(ver);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // ---- Model Registry & Calibrations ----
  app.get('/api/models', (_req, res) => res.json(db.listModels()));
  app.patch('/api/models/:id', (req, res) => {
    db.updateModelEntry(req.params.id, req.body);
    res.json({ ok: true });
  });

  app.get('/api/calibrations', (_req, res) => res.json(db.listCalibrations()));
  app.post('/api/calibrations', (req, res) => {
    try {
      res.json(db.upsertCalibration(req.body));
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // ---- Exports & SQLite Backup ----
  app.get('/api/export/csv', (_req, res) => {
    const csv = db.exportSamplesCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ppsx-samples-export.csv"');
    res.send(csv);
  });

  app.get('/api/export/esp32-firmware.ino', (_req, res) => {
    const fwPath = path.join(ROOT_DIR, 'ppsx_desktop', 'hardware', 'ppsx_esp32_firmware', 'ppsx_esp32_firmware.ino');
    if (!fs.existsSync(fwPath)) {
      res.status(404).json({ error: 'Firmware file not found' });
      return;
    }
    res.download(fwPath, 'ppsx_esp32_firmware.ino');
  });

  app.get('/api/export/software-bundle.zip', (_req, res) => {
    try {
      const zipOut = path.join(db.paths.dataDir, 'ppsx-software-bundle.zip');
      const pyScript = `
import os, zipfile
root = os.getcwd()
out = ${JSON.stringify(zipOut)}
skip_dirs = {'node_modules', 'dist', '.git', '.playwright-cli', '__pycache__', 'backups'}
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as zf:
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in skip_dirs]
        for fn in filenames:
            if fn.endswith('.zip') or fn.endswith('.sqlite') or fn.endswith('.db-wal') or fn.endswith('.db-shm'):
                continue
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, root)
            zf.write(full, os.path.join('PPS-X', rel))
`;
      execFileSync('python3', ['-c', pyScript], { cwd: ROOT_DIR });
      res.download(zipOut, 'PPS-X-Complete-Software.zip');
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to package software bundle' });
    }
  });

  app.get('/api/samples/:sampleId/report.pdf', async (req, res) => {
    try {
      const pdfBuf = await buildSamplePdfBuffer(db, req.params.sampleId, ROOT_DIR);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="PPSX-${req.params.sampleId}-Report.pdf"`);
      res.send(pdfBuf);
    } catch (err: any) {
      res.status(404).json({ error: err.message });
    }
  });

  app.get('/api/backups', (_req, res) => res.json(db.listBackups()));
  app.post('/api/backups', async (_req, res) => {
    try {
      const b = await db.createBackup();
      res.status(201).json(b);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/backups/:fileName/download', (req, res) => {
    const safeName = path.basename(req.params.fileName);
    const fullPath = path.join(db.paths.backupsDir, safeName);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Backup file not found' });
      return;
    }
    res.download(fullPath, safeName);
  });

  // ---- Vite Dev / Prod Static Serving ----
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(ROOT_DIR, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(ROOT_DIR, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PPS-X Command Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
