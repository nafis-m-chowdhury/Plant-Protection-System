import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';
import { DEFAULT_BANGLADESH_CROPS } from '../src/core/bangladeshCrops';
import { findDistrictEntry } from '../src/core/bangladeshLocations';
import {
  buildFieldConditionAssessment,
  generateDifferentialDiagnosis,
  generateProtectionDecisionPlan,
} from '../src/core/differentialDiagnosis';
import { DEFAULT_DISEASE_KNOWLEDGE_BASE } from '../src/core/diseaseKnowledgeBase';
import { runIntelligentDataFusion } from '../src/core/fusionEngine';
import { nextStructuredId } from '../src/core/idGenerator';
import { synthesizeRiskAssessment } from '../src/core/riskEngine';
import { assessSoilAndEnvironment } from '../src/core/soilEngine';
import { analyzeSpectralChannels, computeThermalStats, generateDemoThermalMatrix } from '../src/core/spectralThermal';
import { detectCombinedAbnormalities } from '../src/core/abnormalityEngine';
import { runMultiSourceValidation } from '../src/core/validationEngine';
import {
  parseSerialOrModbusStationFrame,
  parseWeatherCsvText,
  parseWeatherStationJsonPayload,
  validateSafeExternalWeatherUrl,
} from '../src/core/weatherConnectors';
import {
  analyzeFavourableAndUpcomingThreats,
  fetchOpenMeteoStationObservation,
  findNearestWeatherStation,
  matchFieldAndStationWeather,
} from '../src/core/weatherStation';
import {
  CalibrationRecord,
  CropCycle,
  CropReference,
  DeviceConfig,
  DiagnosticAnalysisRecord,
  DiseaseKnowledgeEntry,
  ExpertVerification,
  Farm,
  Field,
  ImageAsset,
  ModelPredictionResult,
  ModelRegistryEntry,
  Sample,
  SamplingEvent,
  SamplingPoint,
  SegmentationMetrics,
  SensorReading,
  SpectralChannels,
  ThermalMatrixStats,
  WeatherObservationRecord,
  WeatherStationConfig,
  WeatherStationProtocol,
} from '../src/core/types';

export interface DbPaths {
  dataDir: string;
  dbPath: string;
  imagesDir: string;
  backupsDir: string;
}

export function resolveDbPaths(rootDir = process.cwd()): DbPaths {
  const dataDir = path.join(rootDir, 'data');
  return {
    dataDir,
    dbPath: path.join(dataDir, 'ppsx.db'),
    imagesDir: path.join(dataDir, 'images'),
    backupsDir: path.join(dataDir, 'backups'),
  };
}

export class PpsxDatabase {
  public db: DatabaseSync;
  public paths: DbPaths;

  constructor(rootDir = process.cwd(), customDbPath?: string) {
    this.paths = resolveDbPaths(rootDir);
    if (customDbPath) {
      this.paths.dbPath = customDbPath;
    }
    fs.mkdirSync(this.paths.dataDir, { recursive: true });
    fs.mkdirSync(this.paths.imagesDir, { recursive: true });
    fs.mkdirSync(this.paths.backupsDir, { recursive: true });

    this.db = new DatabaseSync(this.paths.dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
    this.seedDefaultsIfEmpty(rootDir);
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS farms (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        division TEXT NOT NULL DEFAULT '',
        district TEXT NOT NULL,
        upazila TEXT NOT NULL,
        owner_name TEXT NOT NULL,
        area_hectares REAL NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS fields (
        id TEXT PRIMARY KEY,
        farm_id TEXT NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        soil_texture TEXT NOT NULL,
        area_decimals REAL NOT NULL DEFAULT 0,
        gps_coordinates TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS crop_references (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        scientific_name TEXT NOT NULL,
        local_name_bn TEXT NOT NULL,
        season TEXT NOT NULL,
        growth_stages_json TEXT NOT NULL,
        ph_min REAL NOT NULL,
        ph_max REAL NOT NULL,
        ec_optimal_max_dsm REAL NOT NULL,
        ec_high_salinity_dsm REAL NOT NULL,
        moisture_min_pct REAL NOT NULL,
        moisture_max_pct REAL NOT NULL,
        soil_temp_min_c REAL NOT NULL,
        soil_temp_max_c REAL NOT NULL,
        air_temp_min_c REAL NOT NULL,
        air_temp_max_c REAL NOT NULL,
        rh_conducive_disease_pct REAL NOT NULL,
        major_diseases_json TEXT NOT NULL,
        major_pests_json TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS crop_cycles (
        id TEXT PRIMARY KEY,
        field_id TEXT NOT NULL REFERENCES fields(id) ON DELETE CASCADE,
        crop_id TEXT NOT NULL REFERENCES crop_references(id),
        crop_name TEXT NOT NULL,
        variety TEXT NOT NULL DEFAULT '',
        planting_date TEXT NOT NULL,
        season TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'ACTIVE',
        created_at TEXT NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS sampling_events (
        id TEXT PRIMARY KEY,
        crop_cycle_id TEXT NOT NULL REFERENCES crop_cycles(id) ON DELETE CASCADE,
        event_date TEXT NOT NULL,
        growth_stage TEXT NOT NULL,
        collector_name TEXT NOT NULL,
        weather_note TEXT NOT NULL DEFAULT '',
        rainfall_mm REAL,
        created_at TEXT NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS sampling_points (
        id TEXT PRIMARY KEY,
        event_id TEXT NOT NULL REFERENCES sampling_events(id) ON DELETE CASCADE,
        label TEXT NOT NULL,
        zone_note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS samples (
        id TEXT PRIMARY KEY,
        farm_id TEXT NOT NULL REFERENCES farms(id),
        field_id TEXT NOT NULL REFERENCES fields(id),
        crop_id TEXT NOT NULL REFERENCES crop_references(id),
        crop_name TEXT NOT NULL,
        crop_cycle_id TEXT NOT NULL REFERENCES crop_cycles(id),
        event_id TEXT NOT NULL REFERENCES sampling_events(id),
        point_id TEXT NOT NULL REFERENCES sampling_points(id),
        growth_stage TEXT NOT NULL,
        sample_type TEXT NOT NULL,
        collected_at TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'COLLECTED',
        notes TEXT NOT NULL DEFAULT '',
        is_demo INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS sensor_readings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        sample_id TEXT NOT NULL REFERENCES samples(id) ON DELETE CASCADE,
        recorded_at TEXT NOT NULL,
        sensor_id TEXT NOT NULL,
        parameter TEXT NOT NULL,
        value REAL,
        unit TEXT NOT NULL,
        method TEXT NOT NULL,
        calibration_status TEXT NOT NULL,
        quality_flag TEXT NOT NULL,
        raw_payload TEXT
      );

      CREATE TABLE IF NOT EXISTS images (
        id TEXT PRIMARY KEY,
        sample_id TEXT NOT NULL REFERENCES samples(id) ON DELETE CASCADE,
        modality TEXT NOT NULL,
        file_path TEXT NOT NULL,
        magnification TEXT NOT NULL DEFAULT '1x Macro',
        illumination TEXT NOT NULL DEFAULT 'Controlled LED Ring',
        captured_at TEXT NOT NULL,
        quality_json TEXT,
        annotations_json TEXT NOT NULL DEFAULT '[]',
        segmentation_json TEXT,
        is_demo INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS ai_predictions (
        id TEXT PRIMARY KEY,
        sample_id TEXT NOT NULL REFERENCES samples(id) ON DELETE CASCADE,
        analyzed_at TEXT NOT NULL,
        mode TEXT NOT NULL,
        model_prediction_json TEXT NOT NULL,
        segmentation_json TEXT,
        soil_assessment_json TEXT NOT NULL,
        thermal_stats_json TEXT,
        spectral_summary_json TEXT NOT NULL,
        weather_observation_json TEXT,
        abnormalities_json TEXT,
        risk_assessment_json TEXT NOT NULL,
        gemini_assist_note TEXT
      );

      CREATE TABLE IF NOT EXISTS weather_observations (
        id TEXT PRIMARY KEY,
        sample_id TEXT NOT NULL REFERENCES samples(id) ON DELETE CASCADE,
        farm_id TEXT NOT NULL,
        field_id TEXT NOT NULL,
        station_id TEXT NOT NULL,
        station_name TEXT NOT NULL,
        station_district TEXT NOT NULL,
        station_lat REAL NOT NULL,
        station_lon REAL NOT NULL,
        distance_km REAL NOT NULL,
        match_basis TEXT NOT NULL,
        observed_at TEXT NOT NULL,
        fetched_at TEXT NOT NULL,
        source TEXT NOT NULL,
        air_temp_c REAL,
        relative_humidity_pct REAL,
        dew_point_c REAL,
        rainfall_current_mm REAL,
        rainfall_24h_mm REAL,
        wind_speed_kmh REAL,
        surface_pressure_hpa REAL,
        cloud_cover_pct REAL,
        solar_radiation_wm2 REAL,
        vpd_kpa REAL,
        match_comparison_json TEXT NOT NULL,
        forecast_summary_json TEXT,
        raw_payload TEXT
      );

      CREATE TABLE IF NOT EXISTS expert_verifications (
        id TEXT PRIMARY KEY,
        sample_id TEXT NOT NULL REFERENCES samples(id) ON DELETE CASCADE,
        analysis_id TEXT NOT NULL,
        status TEXT NOT NULL,
        expert_name TEXT NOT NULL,
        confirmed_diagnosis TEXT NOT NULL,
        severity_level TEXT NOT NULL,
        reference_method TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        verified_at TEXT NOT NULL,
        eligible_for_training INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS reports (
        id TEXT PRIMARY KEY,
        sample_id TEXT NOT NULL REFERENCES samples(id) ON DELETE CASCADE,
        format TEXT NOT NULL,
        generated_at TEXT NOT NULL,
        file_name TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS device_configs (
        id TEXT PRIMARY KEY,
        device_name TEXT NOT NULL,
        interface_type TEXT NOT NULL,
        port_or_address TEXT NOT NULL,
        baud_rate INTEGER NOT NULL DEFAULT 115200,
        polling_interval_ms INTEGER NOT NULL DEFAULT 2000,
        enabled INTEGER NOT NULL DEFAULT 1,
        notes TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS calibration_records (
        id TEXT PRIMARY KEY,
        sensor_id TEXT NOT NULL,
        sensor_name TEXT NOT NULL,
        parameter TEXT NOT NULL,
        reference_instrument TEXT NOT NULL,
        slope REAL NOT NULL DEFAULT 1,
        intercept REAL NOT NULL DEFAULT 0,
        r_squared REAL,
        calibrated_at TEXT NOT NULL,
        valid_until TEXT NOT NULL,
        status TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS model_registry (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        crop_id TEXT NOT NULL,
        task TEXT NOT NULL,
        architecture TEXT NOT NULL,
        version TEXT NOT NULL,
        status TEXT NOT NULL,
        f1_score REAL,
        map50 REAL,
        iou_score REAL,
        dataset_split_strategy TEXT NOT NULL,
        trained_at TEXT,
        notes TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS custom_upazilas (
        name TEXT NOT NULL,
        district TEXT NOT NULL,
        division TEXT NOT NULL,
        lat REAL,
        lon REAL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (name, district)
      );

      CREATE TABLE IF NOT EXISTS weather_station_configs (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        protocol TEXT NOT NULL,
        endpoint_or_port TEXT NOT NULL DEFAULT '',
        topic_or_register TEXT NOT NULL DEFAULT '',
        poll_interval_sec INTEGER NOT NULL DEFAULT 900,
        timezone TEXT NOT NULL DEFAULT 'Asia/Dhaka',
        enabled INTEGER NOT NULL DEFAULT 1,
        last_synced_at TEXT,
        last_status TEXT NOT NULL DEFAULT 'DISCONNECTED',
        notes TEXT NOT NULL DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS validation_logs (
        id TEXT PRIMARY KEY,
        sample_id TEXT NOT NULL REFERENCES samples(id) ON DELETE CASCADE,
        analysis_id TEXT,
        validated_at TEXT NOT NULL,
        data_quality_score INTEGER NOT NULL,
        auto_gate_passed INTEGER NOT NULL,
        gate_block_reason TEXT,
        summary_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS disease_knowledge_base (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        causal_organism TEXT NOT NULL,
        category TEXT NOT NULL,
        biotic_or_abiotic TEXT NOT NULL,
        host_crop_ids_json TEXT NOT NULL,
        symptoms_json TEXT NOT NULL,
        microscopic_json TEXT NOT NULL,
        favorable_conditions_json TEXT NOT NULL,
        differential_group TEXT NOT NULL,
        confirmatory_methods_json TEXT NOT NULL,
        management_json TEXT NOT NULL,
        is_custom INTEGER NOT NULL DEFAULT 0
      );
    `);

    // Safe forward migration for existing local databases
    const farmCols = this.db.prepare('PRAGMA table_info(farms)').all() as Array<{ name: string }>;
    if (!farmCols.some((c) => c.name === 'division')) {
      this.db.exec("ALTER TABLE farms ADD COLUMN division TEXT NOT NULL DEFAULT '';");
    }
    const existingFarms = this.db.prepare("SELECT id, district, division FROM farms WHERE division = '' OR division IS NULL").all() as any[];
    for (const f of existingFarms) {
      const resolvedDiv = findDistrictEntry(f.district)?.division || '';
      if (resolvedDiv) {
        this.db.prepare('UPDATE farms SET division = ? WHERE id = ?').run(resolvedDiv, f.id);
      }
    }

    const cols = this.db.prepare('PRAGMA table_info(ai_predictions)').all() as Array<{ name: string }>;
    for (const colName of [
      'weather_observation_json',
      'abnormalities_json',
      'validation_summary_json',
      'fusion_result_json',
      'differential_diagnosis_json',
      'decision_support_json',
      'field_condition_json',
    ]) {
      if (!cols.some((c) => c.name === colName)) {
        this.db.exec(`ALTER TABLE ai_predictions ADD COLUMN ${colName} TEXT;`);
      }
    }
    const wxCols = this.db.prepare('PRAGMA table_info(weather_observations)').all() as Array<{ name: string }>;
    if (!wxCols.some((c) => c.name === 'forecast_summary_json')) {
      this.db.exec('ALTER TABLE weather_observations ADD COLUMN forecast_summary_json TEXT;');
    }
    if (!wxCols.some((c) => c.name === 'observation_type')) {
      this.db.exec("ALTER TABLE weather_observations ADD COLUMN observation_type TEXT NOT NULL DEFAULT 'MEASURED_OBSERVATION';");
    }
    if (!wxCols.some((c) => c.name === 'protocol')) {
      this.db.exec("ALTER TABLE weather_observations ADD COLUMN protocol TEXT NOT NULL DEFAULT 'OPEN_METEO_BMD';");
    }
    if (!wxCols.some((c) => c.name === 'wind_direction_deg')) {
      this.db.exec('ALTER TABLE weather_observations ADD COLUMN wind_direction_deg REAL;');
    }
  }

  private seedDefaultsIfEmpty(rootDir: string): void {
    // Upsert Bangladesh crop catalog so newly added crops (Onion, Garlic, Cucurbits, Banana, Papaya, Pulses) appear even on existing DBs
    const stmtCrop = this.db.prepare(`
      INSERT INTO crop_references (
        id, name, scientific_name, local_name_bn, season, growth_stages_json,
        ph_min, ph_max, ec_optimal_max_dsm, ec_high_salinity_dsm,
        moisture_min_pct, moisture_max_pct, soil_temp_min_c, soil_temp_max_c,
        air_temp_min_c, air_temp_max_c, rh_conducive_disease_pct,
        major_diseases_json, major_pests_json, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING
    `);
    for (const c of DEFAULT_BANGLADESH_CROPS) {
      stmtCrop.run(
        c.id,
        c.name,
        c.scientificName,
        c.localNameBn,
        c.season,
        JSON.stringify(c.growthStages),
        c.phMin,
        c.phMax,
        c.ecOptimalMaxDsM,
        c.ecHighSalinityDsM,
        c.moistureMinPct,
        c.moistureMaxPct,
        c.soilTempMinC,
        c.soilTempMaxC,
        c.airTempMinC,
        c.airTempMaxC,
        c.rhConduciveDiseasePct,
        JSON.stringify(c.majorDiseases),
        JSON.stringify(c.majorPests),
        c.notes
      );
    }

    // Seed Bangladesh Biotic & Abiotic Disease Knowledge Base
    const kbStmt = this.db.prepare(`
      INSERT INTO disease_knowledge_base (
        id, name, causal_organism, category, biotic_or_abiotic, host_crop_ids_json,
        symptoms_json, microscopic_json, favorable_conditions_json, differential_group,
        confirmatory_methods_json, management_json, is_custom
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING
    `);
    for (const kb of DEFAULT_DISEASE_KNOWLEDGE_BASE) {
      kbStmt.run(
        kb.id,
        kb.name,
        kb.causalOrganism,
        kb.category,
        kb.bioticOrAbiotic,
        JSON.stringify(kb.hostCropIds),
        JSON.stringify(kb.symptoms),
        JSON.stringify(kb.microscopicCharacteristics),
        JSON.stringify(kb.favorableConditions),
        kb.differentialGroup,
        JSON.stringify(kb.confirmatoryMethods),
        JSON.stringify(kb.managementRecommendations),
        0
      );
    }

    const devCount = (this.db.prepare('SELECT COUNT(*) as cnt FROM device_configs').get() as { cnt: number }).cnt;
    if (devCount === 0) {
      const stmt = this.db.prepare(`
        INSERT INTO device_configs (id, device_name, interface_type, port_or_address, baud_rate, polling_interval_ms, enabled, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      stmt.run('DEV-ESP32', 'ESP32-WROOM-32 DevKit V1 Hub', 'USB_SERIAL', 'WebSerial / COM-USB', 115200, 2000, 1, 'SHT41, DS3231, DS18B20, Soil Moisture/pH, AS7341, Capacitive Leaf Wetness (extensible to Wi-Fi/MQTT)');
      stmt.run('DEV-RS485-EC', 'RS485/Modbus Soil EC Probe', 'RS485_MODBUS', 'COM-RS485 / Slave 0x01', 9600, 2000, 1, 'Dedicated industrial soil EC probe (dS/m)');
      stmt.run('DEV-MIC', 'USB Digital Microscope (UVC)', 'USB_UVC', 'MediaDevices Video Input', 0, 0, 1, 'Controlled LED ring illumination; 40x–200x optical inspection');
      stmt.run('DEV-THERMAL', 'MLX90640 Thermal Array (32x24)', 'THERMAL_BRIDGE', 'USB Serial / I2C Bridge', 115200, 1000, 1, '768-pixel IR thermal radiometric frame');
    }

    const wxCfgCount = (this.db.prepare('SELECT COUNT(*) as cnt FROM weather_station_configs').get() as { cnt: number }).cnt;
    if (wxCfgCount === 0) {
      const wxCfgStmt = this.db.prepare(`
        INSERT INTO weather_station_configs (id, name, protocol, endpoint_or_port, topic_or_register, poll_interval_sec, timezone, enabled, last_synced_at, last_status, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 'DISCONNECTED', ?)
      `);
      wxCfgStmt.run('WXS-BMD-OPENMETEO', 'Bangladesh BMD Nearest Observatory (Open-Meteo)', 'OPEN_METEO_BMD', 'https://api.open-meteo.com/v1/forecast', 'upazila_gps_match', 900, 'Asia/Dhaka', 1, 'Built-in 37 BMD station directory across 64 Bangladesh districts');
      wxCfgStmt.run('WXS-CUSTOM-REST', 'External Field Weather Station REST API', 'REST_HTTP', '', 'GET /observations/latest', 300, 'Asia/Dhaka', 0, 'Vendor-agnostic HTTP JSON endpoint (SSRF-validated)');
      wxCfgStmt.run('WXS-MQTT-FEED', 'Weather Station MQTT Gateway Feed', 'MQTT', 'mqtt://broker.local:1883', 'ppsx/weather/station/+', 60, 'Asia/Dhaka', 0, 'Ingests MQTT JSON weather packets');
      wxCfgStmt.run('WXS-USB-SERIAL', 'Local Weather Console USB Serial', 'USB_SERIAL', 'COM-WX / 9600 baud', 'ASCII/JSON telemetry', 60, 'Asia/Dhaka', 0, 'Direct USB serial weather station receiver');
      wxCfgStmt.run('WXS-MODBUS-RTU', 'RS485 Modbus Weather Station', 'MODBUS', 'Slave ID 0x02 / 9600 baud', 'Registers 0x0000-0x0010', 120, 'Asia/Dhaka', 0, 'Industrial Davis/RS485 agricultural weather hub');
      wxCfgStmt.run('WXS-CSV-FALLBACK', 'Manual / Offline Station CSV Importer', 'CSV_IMPORT', 'CSV Upload / Paste', 'observedAt,airTempC,rh,...', 0, 'Asia/Dhaka', 1, 'Offline fallback import for BMD or logger CSV exports');
    }

    const calCount = (this.db.prepare('SELECT COUNT(*) as cnt FROM calibration_records').get() as { cnt: number }).cnt;
    if (calCount === 0) {
      const stmt = this.db.prepare(`
        INSERT INTO calibration_records (id, sensor_id, sensor_name, parameter, reference_instrument, slope, intercept, r_squared, calibrated_at, valid_until, status, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      stmt.run('CAL-PH-01', 'SOIL-PH-PROBE', 'Soil pH Glass Electrode', 'soilPh', 'pH 4.01 / 7.00 NIST Buffers', 1.0, 0.0, 0.996, '2026-11-28T08:00:00Z', '2027-02-28T08:00:00Z', 'CALIBRATED', 'Two-point buffer calibration verified.');
      stmt.run('CAL-EC-01', 'RS485-SOIL-EC', 'RS485 Soil EC Stainless Probe', 'soilEcDsM', '1.413 mS/cm KCl Standard', 1.0, 0.0, 0.994, '2026-11-28T08:15:00Z', '2027-02-28T08:15:00Z', 'CALIBRATED', 'Temperature compensated to 25°C.');
      stmt.run('CAL-LEAF-WET', 'CAP-LEAF-WETNESS', 'Capacitive Leaf Wetness Sensor', 'leafWetnessPct', 'Dry Air (0%) / Mist Saturated (100%)', 1.0, 0.0, 0.99, '2026-11-28T08:20:00Z', '2027-02-28T08:20:00Z', 'CALIBRATED', 'Dielectric surface calibration.');
      stmt.run('CAL-SPAD-01', 'AS7341-SPECTRAL', 'AS7341 Multispectral Sensor', 'spad_chlorophyll_proxy', 'Konica Minolta SPAD-502Plus (PENDING)', 1.0, 0.0, null, '2026-12-01T00:00:00Z', '2027-03-01T00:00:00Z', 'UNCALIBRATED', 'Chlorophyll estimation disabled until paired SPAD regression is recorded.');
    }

    const modelCount = (this.db.prepare('SELECT COUNT(*) as cnt FROM model_registry').get() as { cnt: number }).cnt;
    if (modelCount === 0) {
      const stmt = this.db.prepare(`
        INSERT INTO model_registry (id, name, crop_id, task, architecture, version, status, f1_score, map50, iou_score, dataset_split_strategy, trained_at, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      stmt.run('MDL-RICE-CLS', 'Rice Foliar Disease Classifier', 'CROP-RICE-BORO', 'CLASSIFICATION', 'EfficientNet-B3 (PyTorch)', '0.0.0-untrained', 'NOT_TRAINED', null, null, null, 'Farm/Field-Disjoint GroupKFold', null, 'Awaiting expert-verified Bangladesh rice leaf dataset.');
      stmt.run('MDL-TOMATO-CLS', 'Tomato Blight & Viral Classifier', 'CROP-TOMATO', 'CLASSIFICATION', 'EfficientNet-B3 (PyTorch)', '0.0.0-untrained', 'NOT_TRAINED', null, null, null, 'Farm/Field-Disjoint GroupKFold', null, 'Awaiting expert-verified tomato specimens.');
      stmt.run('MDL-PEST-DET', 'Multi-Crop Pest & Egg Detector', 'CROP-BRINJAL', 'DETECTION', 'YOLOv8n (Ultralytics)', '0.0.0-untrained', 'NOT_TRAINED', null, null, null, 'Farm/Field-Disjoint GroupKFold', null, 'Requires verified bounding-box annotations before training.');
      stmt.run('MDL-LEAF-SEG', 'Lesion Boundary U-Net', 'CROP-RICE-BORO', 'SEGMENTATION', 'U-Net + HSV Baseline', '0.1.0-hsv-baseline', 'VALIDATION_REQUIRED', null, null, null, 'Farm/Field-Disjoint GroupKFold', null, 'Colorimetric HSV segmentation active; deep U-Net weights pending.');
    }

    const farmCount = (this.db.prepare('SELECT COUNT(*) as cnt FROM farms').get() as { cnt: number }).cnt;
    if (farmCount === 0) {
      this.seedDemoRecords(rootDir);
    }
  }

  private copyAssetToImages(rootDir: string, sourceFileName: string, destFileName: string): string {
    const src = path.join(rootDir, 'src', 'assets', 'images', sourceFileName);
    const dest = path.join(this.paths.imagesDir, destFileName);
    if (fs.existsSync(src) && !fs.existsSync(dest)) {
      fs.copyFileSync(src, dest);
    }
    return `/data/images/${destFileName}`;
  }

  private seedDemoRecords(rootDir: string): void {
    const riceImgPath = this.copyAssetToImages(rootDir, 'demo_rice_leaf_blast_1797529373897.jpg', 'demo_rice_leaf_blast.jpg');
    const tomatoImgPath = this.copyAssetToImages(rootDir, 'demo_tomato_blight_micro_1797529373820.jpg', 'demo_tomato_blight_micro.jpg');
    const brinjalImgPath = this.copyAssetToImages(rootDir, 'demo_brinjal_pest_leaf_1797529372849.jpg', 'demo_brinjal_pest_leaf.jpg');

    // Demo Farms
    this.db.prepare(`
      INSERT INTO farms (id, name, division, district, upazila, owner_name, area_hectares, notes, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run('FRM-0001', 'Padma Agro Research Block [DEMO]', 'Rajshahi', 'Bogura', 'Sherpur', 'Dr. Rahman Agro Plot', 4.2, 'Demonstration farm for Boro Rice & Rabi Solanaceae diagnostics.', '2026-12-01T06:00:00Z');

    this.db.prepare(`
      INSERT INTO farms (id, name, division, district, upazila, owner_name, area_hectares, notes, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run('FRM-0002', 'Meghna Coastal Trial Station [DEMO]', 'Chattogram', 'Cumilla', 'Chandina', 'Coastal Extension Unit', 2.8, 'Demonstration farm monitoring salinity EC and brinjal pest pressure.', '2026-12-02T06:00:00Z');

    // Demo Fields
    this.db.prepare(`
      INSERT INTO fields (id, farm_id, name, soil_texture, area_decimals, gps_coordinates, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `).run('FLD-0001', 'FRM-0001', 'North Irrigated Paddy Plot', 'Silty Clay Loam', 85, '24.6712° N, 89.4188° E', '2026-12-01T06:05:00Z');
    this.db.prepare(`
      INSERT INTO fields (id, farm_id, name, soil_texture, area_decimals, gps_coordinates, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `).run('FLD-0002', 'FRM-0001', 'Highland Rabi Vegetable Bed', 'Sandy Loam', 42, '24.6725° N, 89.4201° E', '2026-12-01T06:10:00Z');
    this.db.prepare(`
      INSERT INTO fields (id, farm_id, name, soil_texture, area_decimals, gps_coordinates, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `).run('FLD-0003', 'FRM-0002', 'East Saline Margin Plot', 'Clay Loam', 60, '23.4890° N, 91.0042° E', '2026-12-02T06:15:00Z');

    // Demo Crop Cycles
    this.db.prepare(`
      INSERT INTO crop_cycles (id, field_id, crop_id, crop_name, variety, planting_date, season, status, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, 1)
    `).run('CYC-0001', 'FLD-0001', 'CROP-RICE-BORO', 'Rice (Boro — BRRI dhan28/29)', 'BRRI dhan28', '2026-11-18', 'Boro', '2026-12-01T06:20:00Z');
    this.db.prepare(`
      INSERT INTO crop_cycles (id, field_id, crop_id, crop_name, variety, planting_date, season, status, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, 1)
    `).run('CYC-0002', 'FLD-0002', 'CROP-TOMATO', 'Tomato (BARI Tomato-14)', 'BARI Tomato-14', '2026-11-10', 'Rabi', '2026-12-01T06:25:00Z');
    this.db.prepare(`
      INSERT INTO crop_cycles (id, field_id, crop_id, crop_name, variety, planting_date, season, status, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, 1)
    `).run('CYC-0003', 'FLD-0003', 'CROP-BRINJAL', 'Brinjal / Eggplant (BARI Begun-8)', 'BARI Begun-8', '2026-10-25', 'Year-Round', '2026-12-02T06:30:00Z');

    // Demo Sampling Events & Points
    this.db.prepare(`
      INSERT INTO sampling_events (id, crop_cycle_id, event_date, growth_stage, collector_name, weather_note, rainfall_mm, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run('EVT-0001', 'CYC-0001', '2026-12-15', 'Active Tillering', 'Field Officer Karim [DEMO]', 'Morning dew & high canopy humidity', 0.0, '2026-12-15T08:30:00Z');
    this.db.prepare(`
      INSERT INTO sampling_events (id, crop_cycle_id, event_date, growth_stage, collector_name, weather_note, rainfall_mm, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run('EVT-0002', 'CYC-0002', '2026-12-16', 'Flowering', 'Field Officer Karim [DEMO]', 'Cool foggy morning; rainfall unmeasured', null, '2026-12-16T07:45:00Z');
    this.db.prepare(`
      INSERT INTO sampling_events (id, crop_cycle_id, event_date, growth_stage, collector_name, weather_note, rainfall_mm, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run('EVT-0003', 'CYC-0003', '2026-12-16', 'Fruiting', 'Salinity Monitoring Team [DEMO]', 'Dry afternoon breeze', 0.0, '2026-12-16T14:10:00Z');

    this.db.prepare(`INSERT INTO sampling_points (id, event_id, label, zone_note, created_at, is_demo) VALUES (?, ?, ?, ?, ?, 1)`).run('PNT-001', 'EVT-0001', 'Plot Center Quad-A', 'Elliptical leaf spots observed on lower blades', '2026-12-15T08:32:00Z');
    this.db.prepare(`INSERT INTO sampling_points (id, event_id, label, zone_note, created_at, is_demo) VALUES (?, ?, ?, ?, ?, 1)`).run('PNT-002', 'EVT-0002', 'Row 4 Mid-Canopy', 'Water-soaked lesions on older leaflet', '2026-12-16T07:50:00Z');
    this.db.prepare(`INSERT INTO sampling_points (id, event_id, label, zone_note, created_at, is_demo) VALUES (?, ?, ?, ?, ?, 1)`).run('PNT-003', 'EVT-0003', 'Saline Edge Row-1', 'Leaf underside eggs & feeding holes', '2026-12-16T14:15:00Z');

    // Demo Samples
    this.db.prepare(`
      INSERT INTO samples (id, farm_id, field_id, crop_id, crop_name, crop_cycle_id, event_id, point_id, growth_stage, sample_type, collected_at, status, notes, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'VERIFIED', ?, 1)
    `).run('SMP-000001', 'FRM-0001', 'FLD-0001', 'CROP-RICE-BORO', 'Rice (Boro — BRRI dhan28/29)', 'CYC-0001', 'EVT-0001', 'PNT-001', 'Active Tillering', 'leaf', '2026-12-15T08:35:00Z', '[DEMO DATA] Elliptical necrotic lesions with gray centers on Boro rice leaf.');

    this.db.prepare(`
      INSERT INTO samples (id, farm_id, field_id, crop_id, crop_name, crop_cycle_id, event_id, point_id, growth_stage, sample_type, collected_at, status, notes, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ANALYZED', ?, 1)
    `).run('SMP-000002', 'FRM-0001', 'FLD-0002', 'CROP-TOMATO', 'Tomato (BARI Tomato-14)', 'CYC-0002', 'EVT-0002', 'PNT-002', 'Flowering', 'leaf', '2026-12-16T07:55:00Z', '[DEMO DATA] 40x USB microscope inspection of dark necrotic margin.');

    this.db.prepare(`
      INSERT INTO samples (id, farm_id, field_id, crop_id, crop_name, crop_cycle_id, event_id, point_id, growth_stage, sample_type, collected_at, status, notes, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ANALYZED', ?, 1)
    `).run('SMP-000003', 'FRM-0002', 'FLD-0003', 'CROP-BRINJAL', 'Brinjal / Eggplant (BARI Begun-8)', 'CYC-0003', 'EVT-0003', 'PNT-003', 'Fruiting', 'leaf', '2026-12-16T14:20:00Z', '[DEMO DATA] Coastal plot brinjal leaf showing chewing damage and egg cluster.');

    // Demo Sensor Readings
    const insertReading = this.db.prepare(`
      INSERT INTO sensor_readings (sample_id, recorded_at, sensor_id, parameter, value, unit, method, calibration_status, quality_flag, raw_payload)
      VALUES (?, ?, ?, ?, ?, ?, 'DEMO_REPLAY', ?, 'DEMO_DATA', ?)
    `);

    const demoSensors: Array<{ sampleId: string; ts: string; airT: number; rh: number; soilT: number; moist: number; ph: number; ec: number; leafWet: number; spec: SpectralChannels; thermBase: number; thermHot: number }> = [
      {
        sampleId: 'SMP-000001',
        ts: '2026-12-15T08:35:00Z',
        airT: 24.8,
        rh: 89.4,
        soilT: 22.1,
        moist: 78.5,
        ph: 6.1,
        ec: 1.35,
        leafWet: 68.0,
        spec: { f1_415nm: 390, f2_445nm: 510, f3_480nm: 670, f4_515nm: 920, f5_555nm: 1410, f6_590nm: 980, f7_630nm: 810, f8_680nm: 740, clear: 4280, nir: 2640 },
        thermBase: 25.1,
        thermHot: 29.8,
      },
      {
        sampleId: 'SMP-000002',
        ts: '2026-12-16T07:55:00Z',
        airT: 18.6,
        rh: 91.2,
        soilT: 17.4,
        moist: 68.0,
        ph: 6.3,
        ec: 1.82,
        leafWet: 74.0,
        spec: { f1_415nm: 340, f2_445nm: 460, f3_480nm: 610, f4_515nm: 840, f5_555nm: 1180, f6_590nm: 1020, f7_630nm: 910, f8_680nm: 850, clear: 3890, nir: 2120 },
        thermBase: 19.2,
        thermHot: 23.6,
      },
      {
        sampleId: 'SMP-000003',
        ts: '2026-12-16T14:20:00Z',
        airT: 29.4,
        rh: 71.0,
        soilT: 27.8,
        moist: 44.5,
        ph: 7.1,
        ec: 3.42,
        leafWet: 18.0,
        spec: { f1_415nm: 420, f2_445nm: 540, f3_480nm: 710, f4_515nm: 960, f5_555nm: 1510, f6_590nm: 990, f7_630nm: 790, f8_680nm: 690, clear: 4510, nir: 2890 },
        thermBase: 29.8,
        thermHot: 32.1,
      },
    ];

    for (const s of demoSensors) {
      insertReading.run(s.sampleId, s.ts, 'SHT41-AIR-TEMP', 'airTempC', s.airT, '°C', 'CALIBRATED', null);
      insertReading.run(s.sampleId, s.ts, 'SHT41-AIR-RH', 'relativeHumidityPct', s.rh, '%', 'CALIBRATED', null);
      insertReading.run(s.sampleId, s.ts, 'DS18B20-SOIL-TEMP', 'soilTempC', s.soilT, '°C', 'CALIBRATED', null);
      insertReading.run(s.sampleId, s.ts, 'CAP-MOIST-V2', 'soilMoisturePct', s.moist, '%', 'CALIBRATED', null);
      insertReading.run(s.sampleId, s.ts, 'SOIL-PH-PROBE', 'soilPh', s.ph, 'pH', 'CALIBRATED', null);
      insertReading.run(s.sampleId, s.ts, 'RS485-SOIL-EC', 'soilEcDsM', s.ec, 'dS/m', 'CALIBRATED', null);
      insertReading.run(s.sampleId, s.ts, 'CAP-LEAF-WETNESS', 'leafWetnessPct', s.leafWet, '%', 'CALIBRATED', null);
      insertReading.run(s.sampleId, s.ts, 'AS7341-SPECTRAL', 'spectral_10ch', s.spec.nir, 'raw_counts', 'UNCALIBRATED', JSON.stringify(s.spec));
      const thermalStats = computeThermalStats(generateDemoThermalMatrix(s.thermBase, s.thermHot), 24, 32, s.airT);
      insertReading.run(s.sampleId, s.ts, 'MLX90640-THERMAL', 'thermal_matrix_32x24', thermalStats.meanTempC, '°C', 'CALIBRATED', JSON.stringify(thermalStats));
    }

    // Demo Images
    const insertImg = this.db.prepare(`
      INSERT INTO images (id, sample_id, modality, file_path, magnification, illumination, captured_at, quality_json, annotations_json, segmentation_json, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const seg1: SegmentationMetrics = {
      leafCoveragePct: 58.4,
      healthyGreenPct: 79.8,
      chlorosisYellowPct: 5.4,
      necrosisDarkPct: 14.8,
      abnormalTissuePct: 20.2,
      detectedRegions: [{ xPct: 37.5, yPct: 33.3, wPct: 25.0, hPct: 33.3, severity: 'High Necrotic/Chlorotic Density' }],
      methodNote: 'Colorimetric HSV tissue segmentation (demo specimen baseline).',
    };
    insertImg.run(
      'IMG-DEMO-001',
      'SMP-000001',
      'RGB_MACRO',
      riceImgPath,
      '2x Macro Stage',
      'Controlled LED Ring 5000K',
      '2026-12-15T08:36:00Z',
      JSON.stringify({ width: 1200, height: 900, brightnessMean: 118.4, contrastStd: 48.2, sharpnessScore: 184.5, status: 'ACCEPTABLE', warnings: [] }),
      JSON.stringify([{ id: 'ANN-1', xPct: 50, yPct: 49, label: 'Necrotic lesion', note: 'Elliptical gray-white center with reddish-brown margin' }]),
      JSON.stringify(seg1)
    );

    const seg2: SegmentationMetrics = {
      leafCoveragePct: 92.1,
      healthyGreenPct: 62.5,
      chlorosisYellowPct: 12.1,
      necrosisDarkPct: 25.4,
      abnormalTissuePct: 37.5,
      detectedRegions: [{ xPct: 25.0, yPct: 16.7, wPct: 50.0, hPct: 66.7, severity: 'High Necrotic/Chlorotic Density' }],
      methodNote: 'Colorimetric HSV tissue segmentation (demo microscopy specimen).',
    };
    insertImg.run(
      'IMG-DEMO-002',
      'SMP-000002',
      'MICROSCOPY',
      tomatoImgPath,
      '40x USB Microscope',
      'Controlled LED Ring 5000K',
      '2026-12-16T07:57:00Z',
      JSON.stringify({ width: 1200, height: 900, brightnessMean: 134.2, contrastStd: 42.1, sharpnessScore: 212.0, status: 'ACCEPTABLE', warnings: [] }),
      JSON.stringify([
        { id: 'ANN-2', xPct: 46, yPct: 48, label: 'Fungal hyphae-like structure', note: 'Branching hyaline filamentous structures across dark lesion margin' },
        { id: 'ANN-3', xPct: 58, yPct: 62, label: 'Tissue abnormality', note: 'Water-soaked epidermal cell collapse' },
      ]),
      JSON.stringify(seg2)
    );

    const seg3: SegmentationMetrics = {
      leafCoveragePct: 66.0,
      healthyGreenPct: 81.4,
      chlorosisYellowPct: 6.2,
      necrosisDarkPct: 12.4,
      abnormalTissuePct: 18.6,
      detectedRegions: [{ xPct: 50.0, yPct: 50.0, wPct: 37.5, hPct: 33.3, severity: 'Moderate Tissue Abnormality' }],
      methodNote: 'Colorimetric HSV tissue segmentation (demo specimen).',
    };
    insertImg.run(
      'IMG-DEMO-003',
      'SMP-000003',
      'RGB_MACRO',
      brinjalImgPath,
      '4x Macro Stage',
      'Controlled LED Ring 5000K',
      '2026-12-16T14:22:00Z',
      JSON.stringify({ width: 1200, height: 900, brightnessMean: 112.0, contrastStd: 46.8, sharpnessScore: 176.2, status: 'ACCEPTABLE', warnings: [] }),
      JSON.stringify([{ id: 'ANN-4', xPct: 49, yPct: 49, label: 'Insect eggs', note: 'Clustered pale spherical eggs adjacent to midrib vein + chewing holes' }]),
      JSON.stringify(seg3)
    );

    // Run real scientific analysis on all 3 demo samples
    const a1 = this.runSampleDiagnosticAnalysis('SMP-000001', 'MANUAL');
    this.runSampleDiagnosticAnalysis('SMP-000002', 'MANUAL');
    this.runSampleDiagnosticAnalysis('SMP-000003', 'MANUAL');

    // Expert verify SMP-000001 as ground-truth reference demonstration
    this.saveExpertVerification({
      sampleId: 'SMP-000001',
      analysisId: a1.id,
      status: 'CONFIRMED',
      expertName: 'Dr. M. A. Hossain (Plant Pathologist)',
      confirmedDiagnosis: 'Rice Leaf Blast (Magnaporthe oryzae)',
      severityLevel: 'Moderate',
      referenceMethod: 'Microscopic Conidia Examination + Lesion Morphology',
      notes: 'Pyriform conidia confirmed on incubated leaf segment; eligible for future training split.',
    });
  }

  // ---- Crop Reference Queries ----
  listCrops(): CropReference[] {
    const rows = this.db.prepare('SELECT * FROM crop_references ORDER BY name ASC').all() as any[];
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      scientificName: r.scientific_name,
      localNameBn: r.local_name_bn,
      season: r.season,
      growthStages: JSON.parse(r.growth_stages_json),
      phMin: r.ph_min,
      phMax: r.ph_max,
      ecOptimalMaxDsM: r.ec_optimal_max_dsm,
      ecHighSalinityDsM: r.ec_high_salinity_dsm,
      moistureMinPct: r.moisture_min_pct,
      moistureMaxPct: r.moisture_max_pct,
      soilTempMinC: r.soil_temp_min_c,
      soilTempMaxC: r.soil_temp_max_c,
      airTempMinC: r.air_temp_min_c,
      airTempMaxC: r.air_temp_max_c,
      rhConduciveDiseasePct: r.rh_conducive_disease_pct,
      majorDiseases: JSON.parse(r.major_diseases_json),
      majorPests: JSON.parse(r.major_pests_json),
      notes: r.notes,
    }));
  }

  upsertCrop(crop: CropReference): CropReference {
    this.db.prepare(`
      INSERT INTO crop_references (
        id, name, scientific_name, local_name_bn, season, growth_stages_json,
        ph_min, ph_max, ec_optimal_max_dsm, ec_high_salinity_dsm,
        moisture_min_pct, moisture_max_pct, soil_temp_min_c, soil_temp_max_c,
        air_temp_min_c, air_temp_max_c, rh_conducive_disease_pct,
        major_diseases_json, major_pests_json, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name=excluded.name, scientific_name=excluded.scientific_name, local_name_bn=excluded.local_name_bn,
        season=excluded.season, growth_stages_json=excluded.growth_stages_json,
        ph_min=excluded.ph_min, ph_max=excluded.ph_max,
        ec_optimal_max_dsm=excluded.ec_optimal_max_dsm, ec_high_salinity_dsm=excluded.ec_high_salinity_dsm,
        moisture_min_pct=excluded.moisture_min_pct, moisture_max_pct=excluded.moisture_max_pct,
        soil_temp_min_c=excluded.soil_temp_min_c, soil_temp_max_c=excluded.soil_temp_max_c,
        air_temp_min_c=excluded.air_temp_min_c, air_temp_max_c=excluded.air_temp_max_c,
        rh_conducive_disease_pct=excluded.rh_conducive_disease_pct,
        major_diseases_json=excluded.major_diseases_json, major_pests_json=excluded.major_pests_json,
        notes=excluded.notes
    `).run(
      crop.id,
      crop.name,
      crop.scientificName,
      crop.localNameBn,
      crop.season,
      JSON.stringify(crop.growthStages),
      crop.phMin,
      crop.phMax,
      crop.ecOptimalMaxDsM,
      crop.ecHighSalinityDsM,
      crop.moistureMinPct,
      crop.moistureMaxPct,
      crop.soilTempMinC,
      crop.soilTempMaxC,
      crop.airTempMinC,
      crop.airTempMaxC,
      crop.rhConduciveDiseasePct,
      JSON.stringify(crop.majorDiseases),
      JSON.stringify(crop.majorPests),
      crop.notes
    );
    return crop;
  }

  // ---- Custom Upazila Directory ----
  listCustomUpazilas(): Array<{ name: string; district: string; division: string; lat: number | null; lon: number | null }> {
    return (this.db.prepare('SELECT name, district, division, lat, lon FROM custom_upazilas ORDER BY district ASC, name ASC').all() as any[]).map((r) => ({
      name: r.name,
      district: r.district,
      division: r.division,
      lat: r.lat ?? null,
      lon: r.lon ?? null,
    }));
  }

  saveCustomUpazila(input: { name: string; district: string; division?: string; lat?: number | null; lon?: number | null }) {
    const cleanName = input.name.trim();
    const cleanDist = input.district.trim();
    const resolvedDiv = input.division?.trim() || findDistrictEntry(cleanDist)?.division || 'Dhaka';
    const createdAt = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO custom_upazilas (name, district, division, lat, lon, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(name, district) DO UPDATE SET division = excluded.division, lat = COALESCE(excluded.lat, custom_upazilas.lat), lon = COALESCE(excluded.lon, custom_upazilas.lon)
    `).run(cleanName, cleanDist, resolvedDiv, input.lat ?? null, input.lon ?? null, createdAt);
    return { name: cleanName, district: cleanDist, division: resolvedDiv, lat: input.lat ?? null, lon: input.lon ?? null };
  }

  resolveNearestStationForLocation(opts: {
    fieldGps?: string | null;
    division?: string | null;
    district?: string | null;
    upazila?: string | null;
  }) {
    if (opts.fieldGps && opts.fieldGps.trim()) {
      return findNearestWeatherStation(opts.fieldGps, opts.district, opts.upazila, opts.division);
    }
    if (opts.upazila && opts.district) {
      const custom = this.db
        .prepare('SELECT lat, lon FROM custom_upazilas WHERE LOWER(name) = LOWER(?) AND LOWER(district) = LOWER(?)')
        .get(opts.upazila.trim(), opts.district.trim()) as any;
      if (custom && typeof custom.lat === 'number' && typeof custom.lon === 'number') {
        return findNearestWeatherStation(`${custom.lat}, ${custom.lon}`, opts.district, opts.upazila, opts.division);
      }
    }
    return findNearestWeatherStation(null, opts.district, opts.upazila, opts.division);
  }

  // ---- Farm / Field / Cycle / Event / Point / Sample Hierarchy ----
  listFarms(): Farm[] {
    return (this.db.prepare('SELECT * FROM farms ORDER BY id ASC').all() as any[]).map((r) => ({
      id: r.id,
      name: r.name,
      division: r.division || findDistrictEntry(r.district)?.division || '',
      district: r.district,
      upazila: r.upazila,
      ownerName: r.owner_name,
      areaHectares: r.area_hectares,
      notes: r.notes,
      createdAt: r.created_at,
      isDemo: r.is_demo,
    }));
  }

  createFarm(input: Omit<Farm, 'id' | 'createdAt'>): Farm {
    const ids = (this.db.prepare('SELECT id FROM farms').all() as any[]).map((r) => r.id);
    const id = nextStructuredId('FRM', ids);
    const createdAt = new Date().toISOString();
    const resolvedDivision = input.division?.trim() || findDistrictEntry(input.district)?.division || '';
    this.db.prepare(`
      INSERT INTO farms (id, name, division, district, upazila, owner_name, area_hectares, notes, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(id, input.name, resolvedDivision, input.district, input.upazila, input.ownerName, input.areaHectares || 0, input.notes || '', createdAt);
    return { ...input, division: resolvedDivision, id, createdAt, isDemo: 0 };
  }

  listFields(farmId?: string): Field[] {
    const sql = farmId ? 'SELECT * FROM fields WHERE farm_id = ? ORDER BY id ASC' : 'SELECT * FROM fields ORDER BY id ASC';
    const rows = (farmId ? this.db.prepare(sql).all(farmId) : this.db.prepare(sql).all()) as any[];
    return rows.map((r) => ({
      id: r.id,
      farmId: r.farm_id,
      name: r.name,
      soilTexture: r.soil_texture,
      areaDecimals: r.area_decimals,
      gpsCoordinates: r.gps_coordinates,
      createdAt: r.created_at,
      isDemo: r.is_demo,
    }));
  }

  createField(input: Omit<Field, 'id' | 'createdAt'>): Field {
    const ids = (this.db.prepare('SELECT id FROM fields').all() as any[]).map((r) => r.id);
    const id = nextStructuredId('FLD', ids);
    const createdAt = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO fields (id, farm_id, name, soil_texture, area_decimals, gps_coordinates, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0)
    `).run(id, input.farmId, input.name, input.soilTexture, input.areaDecimals || 0, input.gpsCoordinates || '', createdAt);
    return { ...input, id, createdAt, isDemo: 0 };
  }

  listCropCycles(fieldId?: string): CropCycle[] {
    const sql = fieldId ? 'SELECT * FROM crop_cycles WHERE field_id = ? ORDER BY id DESC' : 'SELECT * FROM crop_cycles ORDER BY id DESC';
    const rows = (fieldId ? this.db.prepare(sql).all(fieldId) : this.db.prepare(sql).all()) as any[];
    return rows.map((r) => ({
      id: r.id,
      fieldId: r.field_id,
      cropId: r.crop_id,
      cropName: r.crop_name,
      variety: r.variety,
      plantingDate: r.planting_date,
      season: r.season,
      status: r.status,
      createdAt: r.created_at,
      isDemo: r.is_demo,
    }));
  }

  createCropCycle(input: Omit<CropCycle, 'id' | 'createdAt'>): CropCycle {
    const ids = (this.db.prepare('SELECT id FROM crop_cycles').all() as any[]).map((r) => r.id);
    const id = nextStructuredId('CYC', ids);
    const createdAt = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO crop_cycles (id, field_id, crop_id, crop_name, variety, planting_date, season, status, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(id, input.fieldId, input.cropId, input.cropName, input.variety || '', input.plantingDate, input.season, input.status || 'ACTIVE', createdAt);
    return { ...input, id, createdAt, isDemo: 0 };
  }

  listSamplingEvents(cropCycleId?: string): SamplingEvent[] {
    const sql = cropCycleId ? 'SELECT * FROM sampling_events WHERE crop_cycle_id = ? ORDER BY id DESC' : 'SELECT * FROM sampling_events ORDER BY id DESC';
    const rows = (cropCycleId ? this.db.prepare(sql).all(cropCycleId) : this.db.prepare(sql).all()) as any[];
    return rows.map((r) => ({
      id: r.id,
      cropCycleId: r.crop_cycle_id,
      eventDate: r.event_date,
      growthStage: r.growth_stage,
      collectorName: r.collector_name,
      weatherNote: r.weather_note,
      rainfallMm: r.rainfall_mm,
      createdAt: r.created_at,
      isDemo: r.is_demo,
    }));
  }

  createSamplingEvent(input: Omit<SamplingEvent, 'id' | 'createdAt'>): SamplingEvent {
    const ids = (this.db.prepare('SELECT id FROM sampling_events').all() as any[]).map((r) => r.id);
    const id = nextStructuredId('EVT', ids);
    const createdAt = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO sampling_events (id, crop_cycle_id, event_date, growth_stage, collector_name, weather_note, rainfall_mm, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(id, input.cropCycleId, input.eventDate, input.growthStage, input.collectorName, input.weatherNote || '', input.rainfallMm ?? null, createdAt);
    return { ...input, id, createdAt, isDemo: 0 };
  }

  listSamplingPoints(eventId?: string): SamplingPoint[] {
    const sql = eventId ? 'SELECT * FROM sampling_points WHERE event_id = ? ORDER BY id ASC' : 'SELECT * FROM sampling_points ORDER BY id ASC';
    const rows = (eventId ? this.db.prepare(sql).all(eventId) : this.db.prepare(sql).all()) as any[];
    return rows.map((r) => ({
      id: r.id,
      eventId: r.event_id,
      label: r.label,
      zoneNote: r.zone_note,
      createdAt: r.created_at,
      isDemo: r.is_demo,
    }));
  }

  createSamplingPoint(input: Omit<SamplingPoint, 'id' | 'createdAt'>): SamplingPoint {
    const ids = (this.db.prepare('SELECT id FROM sampling_points').all() as any[]).map((r) => r.id);
    const id = nextStructuredId('PNT', ids);
    const createdAt = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO sampling_points (id, event_id, label, zone_note, created_at, is_demo)
      VALUES (?, ?, ?, ?, ?, 0)
    `).run(id, input.eventId, input.label, input.zoneNote || '', createdAt);
    return { ...input, id, createdAt, isDemo: 0 };
  }

  listSamples(filters?: { farmId?: string; fieldId?: string; cropId?: string; sampleId?: string; disease?: string; dateFrom?: string; dateTo?: string }): Sample[] {
    let sql = 'SELECT s.* FROM samples s WHERE 1=1';
    const params: any[] = [];
    if (filters?.farmId) {
      sql += ' AND s.farm_id = ?';
      params.push(filters.farmId);
    }
    if (filters?.fieldId) {
      sql += ' AND s.field_id = ?';
      params.push(filters.fieldId);
    }
    if (filters?.cropId) {
      sql += ' AND s.crop_id = ?';
      params.push(filters.cropId);
    }
    if (filters?.sampleId) {
      sql += ' AND UPPER(s.id) LIKE ?';
      params.push(`%${filters.sampleId.trim().toUpperCase()}%`);
    }
    if (filters?.dateFrom) {
      sql += ' AND substr(s.collected_at, 1, 10) >= ?';
      params.push(filters.dateFrom);
    }
    if (filters?.dateTo) {
      sql += ' AND substr(s.collected_at, 1, 10) <= ?';
      params.push(filters.dateTo);
    }
    sql += ' ORDER BY s.collected_at DESC, s.id DESC';
    const rows = this.db.prepare(sql).all(...params) as any[];
    let samples = rows.map((r) => ({
      id: r.id,
      farmId: r.farm_id,
      fieldId: r.field_id,
      cropId: r.crop_id,
      cropName: r.crop_name,
      cropCycleId: r.crop_cycle_id,
      eventId: r.event_id,
      pointId: r.point_id,
      growthStage: r.growth_stage,
      sampleType: r.sample_type,
      collectedAt: r.collected_at,
      status: r.status,
      notes: r.notes,
      isDemo: r.is_demo,
    }));

    if (filters?.disease) {
      const q = filters.disease.trim().toLowerCase();
      samples = samples.filter((s) => {
        const latestVer = this.getLatestVerification(s.id);
        const latestPred = this.getLatestAnalysis(s.id);
        const matchVer = latestVer?.confirmedDiagnosis.toLowerCase().includes(q);
        const matchPred = latestPred?.modelPrediction.predictedDisease.toLowerCase().includes(q);
        return Boolean(matchVer || matchPred);
      });
    }
    return samples;
  }

  createSample(input: Omit<Sample, 'id' | 'collectedAt' | 'status'>): Sample {
    const ids = (this.db.prepare('SELECT id FROM samples').all() as any[]).map((r) => r.id);
    const id = nextStructuredId('SMP', ids);
    const collectedAt = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO samples (id, farm_id, field_id, crop_id, crop_name, crop_cycle_id, event_id, point_id, growth_stage, sample_type, collected_at, status, notes, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'COLLECTED', ?, ?)
    `).run(
      id,
      input.farmId,
      input.fieldId,
      input.cropId,
      input.cropName,
      input.cropCycleId,
      input.eventId,
      input.pointId,
      input.growthStage,
      input.sampleType,
      collectedAt,
      input.notes || '',
      input.isDemo ? 1 : 0
    );
    return { ...input, id, collectedAt, status: 'COLLECTED' };
  }

  // ---- Sensor Readings & Images ----
  saveSensorReadings(readings: SensorReading[]): void {
    const insert = this.db.prepare(`
      INSERT INTO sensor_readings (sample_id, recorded_at, sensor_id, parameter, value, unit, method, calibration_status, quality_flag, raw_payload)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const sampleIds = new Set<string>();
    for (const r of readings) {
      sampleIds.add(r.sampleId);
      insert.run(
        r.sampleId,
        r.recordedAt,
        r.sensorId,
        r.parameter,
        r.value,
        r.unit,
        r.method,
        r.calibrationStatus,
        r.qualityFlag,
        r.rawPayload ?? null
      );
    }
    for (const sid of sampleIds) {
      this.db.prepare(`UPDATE samples SET status = CASE WHEN status = 'COLLECTED' THEN 'VALIDATED' ELSE status END WHERE id = ?`).run(sid);
      this.recomputeSampleWeatherMatch(sid);
    }
  }

  getSampleReadings(sampleId: string): SensorReading[] {
    const rows = this.db.prepare('SELECT * FROM sensor_readings WHERE sample_id = ? ORDER BY id DESC').all(sampleId) as any[];
    return rows.map((r) => ({
      id: r.id,
      sampleId: r.sample_id,
      recordedAt: r.recorded_at,
      sensorId: r.sensor_id,
      parameter: r.parameter,
      value: r.value,
      unit: r.unit,
      method: r.method,
      calibrationStatus: r.calibration_status,
      qualityFlag: r.quality_flag,
      rawPayload: r.raw_payload,
    }));
  }

  saveImageAsset(params: {
    sampleId: string;
    modality: ImageAsset['modality'];
    dataUrlOrPath: string;
    magnification: string;
    illumination: string;
    qualityJson: ImageAsset['qualityJson'];
    annotationsJson: ImageAsset['annotationsJson'];
    segmentationJson: ImageAsset['segmentationJson'];
    isDemo?: number;
  }): ImageAsset {
    const id = `IMG-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const capturedAt = new Date().toISOString();
    let filePath = params.dataUrlOrPath;

    // Persist base64 image data separately on disk inside data/images/<sampleId>/
    if (params.dataUrlOrPath.startsWith('data:image/')) {
      const match = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/.exec(params.dataUrlOrPath);
      if (match) {
        const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
        const sampleImgDir = path.join(this.paths.imagesDir, params.sampleId);
        fs.mkdirSync(sampleImgDir, { recursive: true });
        const fileName = `${params.modality.toLowerCase()}_${Date.now()}.${ext}`;
        const fullDest = path.join(sampleImgDir, fileName);
        fs.writeFileSync(fullDest, Buffer.from(match[2], 'base64'));
        filePath = `/data/images/${params.sampleId}/${fileName}`;
      }
    }

    this.db.prepare(`
      INSERT INTO images (id, sample_id, modality, file_path, magnification, illumination, captured_at, quality_json, annotations_json, segmentation_json, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      params.sampleId,
      params.modality,
      filePath,
      params.magnification,
      params.illumination,
      capturedAt,
      params.qualityJson ? JSON.stringify(params.qualityJson) : null,
      JSON.stringify(params.annotationsJson || []),
      params.segmentationJson ? JSON.stringify(params.segmentationJson) : null,
      params.isDemo ? 1 : 0
    );

    return {
      id,
      sampleId: params.sampleId,
      modality: params.modality,
      filePath,
      magnification: params.magnification,
      illumination: params.illumination,
      capturedAt,
      qualityJson: params.qualityJson,
      annotationsJson: params.annotationsJson || [],
      segmentationJson: params.segmentationJson,
      isDemo: params.isDemo ? 1 : 0,
    };
  }

  updateImageMetadata(imageId: string, updates: Partial<Pick<ImageAsset, 'annotationsJson' | 'segmentationJson' | 'qualityJson' | 'magnification'>>): void {
    const existing = this.db.prepare('SELECT * FROM images WHERE id = ?').get(imageId) as any;
    if (!existing) return;
    this.db.prepare(`
      UPDATE images SET
        annotations_json = ?,
        segmentation_json = ?,
        quality_json = ?,
        magnification = ?
      WHERE id = ?
    `).run(
      updates.annotationsJson ? JSON.stringify(updates.annotationsJson) : existing.annotations_json,
      updates.segmentationJson ? JSON.stringify(updates.segmentationJson) : existing.segmentation_json,
      updates.qualityJson ? JSON.stringify(updates.qualityJson) : existing.quality_json,
      updates.magnification ?? existing.magnification,
      imageId
    );
  }

  getSampleImages(sampleId: string): ImageAsset[] {
    const rows = this.db.prepare('SELECT * FROM images WHERE sample_id = ? ORDER BY captured_at DESC').all(sampleId) as any[];
    return rows.map((r) => ({
      id: r.id,
      sampleId: r.sample_id,
      modality: r.modality,
      filePath: r.file_path,
      magnification: r.magnification,
      illumination: r.illumination,
      capturedAt: r.captured_at,
      qualityJson: r.quality_json ? JSON.parse(r.quality_json) : null,
      annotationsJson: r.annotations_json ? JSON.parse(r.annotations_json) : [],
      segmentationJson: r.segmentation_json ? JSON.parse(r.segmentation_json) : null,
      isDemo: r.is_demo,
    }));
  }

  // ---- Calibrations & Models ----
  listCalibrations(): CalibrationRecord[] {
    return (this.db.prepare('SELECT * FROM calibration_records ORDER BY calibrated_at DESC').all() as any[]).map((r) => ({
      id: r.id,
      sensorId: r.sensor_id,
      sensorName: r.sensor_name,
      parameter: r.parameter,
      referenceInstrument: r.reference_instrument,
      slope: r.slope,
      intercept: r.intercept,
      rSquared: r.r_squared,
      calibratedAt: r.calibrated_at,
      validUntil: r.valid_until,
      status: r.status,
      notes: r.notes,
    }));
  }

  upsertCalibration(rec: CalibrationRecord): CalibrationRecord {
    this.db.prepare(`
      INSERT INTO calibration_records (id, sensor_id, sensor_name, parameter, reference_instrument, slope, intercept, r_squared, calibrated_at, valid_until, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        slope=excluded.slope, intercept=excluded.intercept, r_squared=excluded.r_squared,
        calibrated_at=excluded.calibrated_at, valid_until=excluded.valid_until, status=excluded.status, notes=excluded.notes
    `).run(
      rec.id,
      rec.sensorId,
      rec.sensorName,
      rec.parameter,
      rec.referenceInstrument,
      rec.slope,
      rec.intercept,
      rec.rSquared ?? null,
      rec.calibratedAt,
      rec.validUntil,
      rec.status,
      rec.notes
    );
    return rec;
  }

  listModels(): ModelRegistryEntry[] {
    return (this.db.prepare('SELECT * FROM model_registry ORDER BY crop_id ASC, task ASC').all() as any[]).map((r) => ({
      id: r.id,
      name: r.name,
      cropId: r.crop_id,
      task: r.task,
      architecture: r.architecture,
      version: r.version,
      status: r.status,
      f1Score: r.f1_score,
      mAP50: r.map50,
      iouScore: r.iou_score,
      datasetSplitStrategy: r.dataset_split_strategy,
      trainedAt: r.trained_at,
      notes: r.notes,
    }));
  }

  updateModelEntry(id: string, updates: Partial<ModelRegistryEntry>): void {
    const cur = this.db.prepare('SELECT * FROM model_registry WHERE id = ?').get(id) as any;
    if (!cur) return;
    this.db.prepare(`
      UPDATE model_registry SET
        version = ?, status = ?, f1_score = ?, map50 = ?, iou_score = ?, trained_at = ?, notes = ?
      WHERE id = ?
    `).run(
      updates.version ?? cur.version,
      updates.status ?? cur.status,
      updates.f1Score !== undefined ? updates.f1Score : cur.f1_score,
      updates.mAP50 !== undefined ? updates.mAP50 : cur.map50,
      updates.iouScore !== undefined ? updates.iouScore : cur.iou_score,
      updates.trainedAt !== undefined ? updates.trainedAt : cur.trained_at,
      updates.notes ?? cur.notes,
      id
    );
  }

  // ---- Expandable Disease Knowledge Base & Weather Station Connectors ----
  listDiseaseKnowledge(): DiseaseKnowledgeEntry[] {
    const rows = this.db.prepare('SELECT * FROM disease_knowledge_base ORDER BY biotic_or_abiotic ASC, name ASC').all() as any[];
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      causalOrganism: r.causal_organism,
      category: r.category,
      bioticOrAbiotic: r.biotic_or_abiotic,
      hostCropIds: JSON.parse(r.host_crop_ids_json),
      symptoms: JSON.parse(r.symptoms_json),
      microscopicCharacteristics: JSON.parse(r.microscopic_json),
      favorableConditions: JSON.parse(r.favorable_conditions_json),
      differentialGroup: r.differential_group,
      confirmatoryMethods: JSON.parse(r.confirmatory_methods_json),
      managementRecommendations: JSON.parse(r.management_json),
      isCustom: Boolean(r.is_custom),
    }));
  }

  upsertDiseaseKnowledge(entry: DiseaseKnowledgeEntry): DiseaseKnowledgeEntry {
    this.db.prepare(`
      INSERT INTO disease_knowledge_base (
        id, name, causal_organism, category, biotic_or_abiotic, host_crop_ids_json,
        symptoms_json, microscopic_json, favorable_conditions_json, differential_group,
        confirmatory_methods_json, management_json, is_custom
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      ON CONFLICT(id) DO UPDATE SET
        name=excluded.name, causal_organism=excluded.causal_organism, category=excluded.category,
        biotic_or_abiotic=excluded.biotic_or_abiotic, host_crop_ids_json=excluded.host_crop_ids_json,
        symptoms_json=excluded.symptoms_json, microscopic_json=excluded.microscopic_json,
        favorable_conditions_json=excluded.favorable_conditions_json, differential_group=excluded.differential_group,
        confirmatory_methods_json=excluded.confirmatory_methods_json, management_json=excluded.management_json
    `).run(
      entry.id,
      entry.name,
      entry.causalOrganism,
      entry.category,
      entry.bioticOrAbiotic,
      JSON.stringify(entry.hostCropIds),
      JSON.stringify(entry.symptoms),
      JSON.stringify(entry.microscopicCharacteristics),
      JSON.stringify(entry.favorableConditions),
      entry.differentialGroup,
      JSON.stringify(entry.confirmatoryMethods),
      JSON.stringify(entry.managementRecommendations)
    );
    return entry;
  }

  listWeatherStationConfigs(): WeatherStationConfig[] {
    return (this.db.prepare('SELECT * FROM weather_station_configs ORDER BY id ASC').all() as any[]).map((r) => ({
      id: r.id,
      name: r.name,
      protocol: r.protocol,
      endpointOrPort: r.endpoint_or_port,
      topicOrRegister: r.topic_or_register,
      pollIntervalSec: r.poll_interval_sec,
      timezone: r.timezone,
      enabled: Boolean(r.enabled),
      lastSyncedAt: r.last_synced_at,
      lastStatus: r.last_status,
      notes: r.notes,
    }));
  }

  upsertWeatherStationConfig(cfg: WeatherStationConfig): WeatherStationConfig {
    this.db.prepare(`
      INSERT INTO weather_station_configs (
        id, name, protocol, endpoint_or_port, topic_or_register, poll_interval_sec, timezone, enabled, last_synced_at, last_status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name=excluded.name, protocol=excluded.protocol, endpoint_or_port=excluded.endpoint_or_port,
        topic_or_register=excluded.topic_or_register, poll_interval_sec=excluded.poll_interval_sec,
        timezone=excluded.timezone, enabled=excluded.enabled, last_synced_at=excluded.last_synced_at,
        last_status=excluded.last_status, notes=excluded.notes
    `).run(
      cfg.id,
      cfg.name,
      cfg.protocol,
      cfg.endpointOrPort,
      cfg.topicOrRegister,
      cfg.pollIntervalSec,
      cfg.timezone || 'Asia/Dhaka',
      cfg.enabled ? 1 : 0,
      cfg.lastSyncedAt ?? null,
      cfg.lastStatus || 'DISCONNECTED',
      cfg.notes || ''
    );
    return cfg;
  }

  getLatestValidationLog(sampleId: string) {
    const row = this.db
      .prepare('SELECT * FROM validation_logs WHERE sample_id = ? ORDER BY validated_at DESC LIMIT 1')
      .get(sampleId) as any;
    if (!row) return null;
    return {
      id: row.id,
      sampleId: row.sample_id,
      analysisId: row.analysis_id,
      validatedAt: row.validated_at,
      dataQualityScore: row.data_quality_score,
      autoGatePassed: Boolean(row.auto_gate_passed),
      gateBlockReason: row.gate_block_reason,
      summary: JSON.parse(row.summary_json),
    };
  }

  // ---- Meteorological Station Sync & Multi-Protocol Connector ----
  private rowToWeatherObservation(r: any): WeatherObservationRecord {
    return {
      id: r.id,
      sampleId: r.sample_id,
      farmId: r.farm_id,
      fieldId: r.field_id,
      stationId: r.station_id,
      stationName: r.station_name,
      stationDistrict: r.station_district,
      stationLat: r.station_lat,
      stationLon: r.station_lon,
      distanceKm: r.distance_km,
      matchBasis: r.match_basis,
      observedAt: r.observed_at,
      fetchedAt: r.fetched_at,
      source: r.source,
      observationType: r.observation_type || 'MEASURED_OBSERVATION',
      protocol: r.protocol || 'OPEN_METEO_BMD',
      airTempC: r.air_temp_c,
      relativeHumidityPct: r.relative_humidity_pct,
      dewPointC: r.dew_point_c,
      rainfallCurrentMm: r.rainfall_current_mm,
      rainfall24hMm: r.rainfall_24h_mm,
      windSpeedKmh: r.wind_speed_kmh,
      windDirectionDeg: r.wind_direction_deg ?? null,
      surfacePressureHpa: r.surface_pressure_hpa,
      cloudCoverPct: r.cloud_cover_pct,
      solarRadiationWm2: r.solar_radiation_wm2,
      vpdKpa: r.vpd_kpa,
      matchComparison: JSON.parse(r.match_comparison_json),
      forecastSummary: r.forecast_summary_json ? JSON.parse(r.forecast_summary_json) : null,
      rawPayload: r.raw_payload,
    };
  }

  getLatestWeatherObservation(sampleId: string): WeatherObservationRecord | null {
    const r = this.db
      .prepare('SELECT * FROM weather_observations WHERE sample_id = ? ORDER BY fetched_at DESC LIMIT 1')
      .get(sampleId) as any;
    return r ? this.rowToWeatherObservation(r) : null;
  }

  saveWeatherObservation(rec: WeatherObservationRecord): WeatherObservationRecord {
    this.db.prepare(`
      INSERT INTO weather_observations (
        id, sample_id, farm_id, field_id, station_id, station_name, station_district,
        station_lat, station_lon, distance_km, match_basis, observed_at, fetched_at, source,
        observation_type, protocol, air_temp_c, relative_humidity_pct, dew_point_c, rainfall_current_mm, rainfall_24h_mm,
        wind_speed_kmh, wind_direction_deg, surface_pressure_hpa, cloud_cover_pct, solar_radiation_wm2, vpd_kpa,
        match_comparison_json, forecast_summary_json, raw_payload
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      rec.id,
      rec.sampleId,
      rec.farmId,
      rec.fieldId,
      rec.stationId,
      rec.stationName,
      rec.stationDistrict,
      rec.stationLat,
      rec.stationLon,
      rec.distanceKm,
      rec.matchBasis,
      rec.observedAt,
      rec.fetchedAt,
      rec.source,
      rec.observationType || 'MEASURED_OBSERVATION',
      rec.protocol || 'OPEN_METEO_BMD',
      rec.airTempC,
      rec.relativeHumidityPct,
      rec.dewPointC,
      rec.rainfallCurrentMm,
      rec.rainfall24hMm,
      rec.windSpeedKmh,
      rec.windDirectionDeg ?? null,
      rec.surfacePressureHpa,
      rec.cloudCoverPct,
      rec.solarRadiationWm2,
      rec.vpdKpa,
      JSON.stringify(rec.matchComparison),
      rec.forecastSummary ? JSON.stringify(rec.forecastSummary) : null,
      rec.rawPayload ?? null
    );
    return rec;
  }

  async ingestWeatherFromConfiguredProtocol(
    sampleId: string,
    input: {
      protocol: WeatherStationProtocol;
      endpointUrl?: string;
      csvText?: string;
      rawFrame?: string;
      jsonPayload?: Record<string, any>;
    }
  ): Promise<WeatherObservationRecord> {
    const sample = this.listSamples({ sampleId }).find((s) => s.id === sampleId);
    if (!sample) throw new Error(`Sample ${sampleId} not found`);

    const farm = this.listFarms().find((f) => f.id === sample.farmId);
    const field = this.listFields(sample.farmId).find((f) => f.id === sample.fieldId);
    const crops = this.listCrops();
    const crop = crops.find((c) => c.id === sample.cropId) || crops[0];
    const station = this.resolveNearestStationForLocation({
      fieldGps: field?.gpsCoordinates,
      division: farm?.division,
      district: farm?.district,
      upazila: farm?.upazila,
    });

    let normalized;
    if (input.protocol === 'REST_HTTP') {
      if (input.endpointUrl) {
        const check = validateSafeExternalWeatherUrl(input.endpointUrl);
        if (!check.valid) throw new Error(check.reason || 'Unsafe weather endpoint URL');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7000);
        try {
          const res = await fetch(check.parsedUrl!.toString(), { signal: controller.signal });
          if (!res.ok) throw new Error(`Custom Weather REST HTTP ${res.status}`);
          const json: any = await res.json();
          normalized = parseWeatherStationJsonPayload(json, 'CUSTOM_REST_HTTP');
        } finally {
          clearTimeout(timer);
        }
      } else if (input.jsonPayload) {
        normalized = parseWeatherStationJsonPayload(input.jsonPayload, 'CUSTOM_REST_HTTP');
      } else {
        throw new Error('Provide an external REST URL or JSON telemetry payload.');
      }
    } else if (input.protocol === 'CSV_IMPORT') {
      if (!input.csvText) throw new Error('CSV weather text is required.');
      normalized = parseWeatherCsvText(input.csvText);
    } else if (input.protocol === 'USB_SERIAL' || input.protocol === 'MODBUS') {
      if (!input.rawFrame) throw new Error(`${input.protocol} weather frame is required.`);
      normalized = parseSerialOrModbusStationFrame(input.rawFrame, input.protocol);
    } else if (input.protocol === 'MQTT') {
      if (!input.jsonPayload && !input.rawFrame) throw new Error('MQTT JSON weather payload is required.');
      const parsed = input.jsonPayload || JSON.parse(input.rawFrame!);
      normalized = parseWeatherStationJsonPayload(parsed, 'MQTT_WEATHER_FEED');
    } else {
      return this.syncAndMatchWeatherForSample(sampleId);
    }

    const fieldInput = this.getFieldWeatherInputForSample(sampleId);
    const matchComparison = matchFieldAndStationWeather(fieldInput, normalized.telemetry);
    const forecastSummary = analyzeFavourableAndUpcomingThreats(crop, [], normalized.telemetry);

    const record: WeatherObservationRecord = {
      id: `WX-${Date.now()}`,
      sampleId,
      farmId: sample.farmId,
      fieldId: sample.fieldId,
      stationId: normalized.stationId || station.stationId,
      stationName: normalized.stationName || `${station.stationName} (${input.protocol})`,
      stationDistrict: station.district,
      stationLat: station.lat,
      stationLon: station.lon,
      distanceKm: input.protocol === 'CSV_IMPORT' || input.protocol === 'REST_HTTP' ? station.distanceKm : 0.1,
      matchBasis: station.matchBasis,
      observedAt: normalized.observedAt,
      fetchedAt: new Date().toISOString(),
      source: normalized.telemetry.source,
      observationType: normalized.observationType,
      protocol: input.protocol,
      airTempC: normalized.telemetry.airTempC,
      relativeHumidityPct: normalized.telemetry.relativeHumidityPct,
      dewPointC: normalized.telemetry.dewPointC,
      rainfallCurrentMm: normalized.telemetry.rainfallCurrentMm,
      rainfall24hMm: normalized.telemetry.rainfall24hMm,
      windSpeedKmh: normalized.telemetry.windSpeedKmh,
      windDirectionDeg: normalized.windDirectionDeg,
      surfacePressureHpa: normalized.telemetry.surfacePressureHpa,
      cloudCoverPct: normalized.telemetry.cloudCoverPct,
      solarRadiationWm2: normalized.telemetry.solarRadiationWm2,
      vpdKpa: normalized.telemetry.vpdKpa,
      matchComparison,
      forecastSummary,
      rawPayload: normalized.rawPayload,
    };

    this.db
      .prepare("UPDATE weather_station_configs SET last_synced_at = ?, last_status = 'CONNECTED' WHERE protocol = ?")
      .run(record.fetchedAt, input.protocol);

    return this.saveWeatherObservation(record);
  }

  private getFieldWeatherInputForSample(sampleId: string): {
    fieldAirTempC: number | null;
    fieldRelativeHumidityPct: number | null;
    fieldRainfallMm: number | null;
  } {
    const sample = this.listSamples({ sampleId }).find((s) => s.id === sampleId);
    const readings = this.getSampleReadings(sampleId);
    const latestParam = (param: string): number | null => {
      const r = readings.find((x) => x.parameter === param && x.qualityFlag !== 'MISSING_SENSOR');
      return r?.value ?? null;
    };
    const event = sample
      ? ((this.db.prepare('SELECT rainfall_mm FROM sampling_events WHERE id = ?').get(sample.eventId) as any) || null)
      : null;
    return {
      fieldAirTempC: latestParam('airTempC'),
      fieldRelativeHumidityPct: latestParam('relativeHumidityPct'),
      fieldRainfallMm: event ? event.rainfall_mm : null,
    };
  }

  recomputeSampleWeatherMatch(sampleId: string): WeatherObservationRecord | null {
    const existing = this.getLatestWeatherObservation(sampleId);
    if (!existing) return null;
    const fieldInput = this.getFieldWeatherInputForSample(sampleId);
    const updatedComparison = matchFieldAndStationWeather(fieldInput, {
      source: existing.source,
      airTempC: existing.airTempC,
      relativeHumidityPct: existing.relativeHumidityPct,
      dewPointC: existing.dewPointC,
      rainfallCurrentMm: existing.rainfallCurrentMm,
      rainfall24hMm: existing.rainfall24hMm,
      windSpeedKmh: existing.windSpeedKmh,
      surfacePressureHpa: existing.surfacePressureHpa,
      cloudCoverPct: existing.cloudCoverPct,
      solarRadiationWm2: existing.solarRadiationWm2,
      vpdKpa: existing.vpdKpa,
    });
    this.db.prepare('UPDATE weather_observations SET match_comparison_json = ? WHERE id = ?').run(
      JSON.stringify(updatedComparison),
      existing.id
    );
    return { ...existing, matchComparison: updatedComparison };
  }

  async syncAndMatchWeatherForSample(
    sampleId: string,
    locationOverride?: { division?: string; district?: string; upazila?: string; gpsCoordinates?: string }
  ): Promise<WeatherObservationRecord> {
    const sample = this.listSamples({ sampleId }).find((s) => s.id === sampleId);
    if (!sample) throw new Error(`Sample ${sampleId} not found`);

    const farm = this.listFarms().find((f) => f.id === sample.farmId);
    const field = this.listFields(sample.farmId).find((f) => f.id === sample.fieldId);
    const crops = this.listCrops();
    const crop = crops.find((c) => c.id === sample.cropId) || crops[0];
    const readings = this.getSampleReadings(sampleId);
    const latestParam = (param: string): number | null => {
      const r = readings.find((x) => x.parameter === param && x.qualityFlag !== 'MISSING_SENSOR');
      return r?.value ?? null;
    };

    const hasOverride = Boolean(locationOverride && (locationOverride.district || locationOverride.upazila || locationOverride.gpsCoordinates));
    const station = this.resolveNearestStationForLocation({
      fieldGps: hasOverride ? (locationOverride?.gpsCoordinates || null) : field?.gpsCoordinates,
      division: hasOverride ? locationOverride?.division : farm?.division,
      district: hasOverride ? locationOverride?.district : farm?.district,
      upazila: hasOverride ? locationOverride?.upazila : farm?.upazila,
    });
    const fieldInput = this.getFieldWeatherInputForSample(sampleId);
    const localSensorContext = {
      airTempC: latestParam('airTempC'),
      relativeHumidityPct: latestParam('relativeHumidityPct'),
      soilMoisturePct: latestParam('soilMoisturePct'),
      soilEcDsM: latestParam('soilEcDsM'),
      soilPh: latestParam('soilPh'),
    };

    const fetched = await fetchOpenMeteoStationObservation(station);

    // If offline and we already have a cached station observation for this sample or field, preserve offline cache
    if (fetched.source === 'OFFLINE_UNAVAILABLE') {
      const cached =
        this.getLatestWeatherObservation(sampleId) ||
        (() => {
          const row = this.db
            .prepare(
              `SELECT * FROM weather_observations WHERE field_id = ? AND source != 'OFFLINE_UNAVAILABLE' ORDER BY fetched_at DESC LIMIT 1`
            )
            .get(sample.fieldId) as any;
          return row ? this.rowToWeatherObservation(row) : null;
        })();

      if (cached && cached.source !== 'OFFLINE_UNAVAILABLE') {
        const telemetrySlice = {
          source: 'OFFLINE_CACHED' as const,
          airTempC: cached.airTempC,
          relativeHumidityPct: cached.relativeHumidityPct,
          dewPointC: cached.dewPointC,
          rainfallCurrentMm: cached.rainfallCurrentMm,
          rainfall24hMm: cached.rainfall24hMm,
          windSpeedKmh: cached.windSpeedKmh,
          surfacePressureHpa: cached.surfacePressureHpa,
          cloudCoverPct: cached.cloudCoverPct,
          solarRadiationWm2: cached.solarRadiationWm2,
          vpdKpa: cached.vpdKpa,
        };
        const reMatched = matchFieldAndStationWeather(fieldInput, telemetrySlice);
        const reForecast = analyzeFavourableAndUpcomingThreats(
          crop,
          cached.forecastSummary?.forecast72hHours ?? [],
          telemetrySlice,
          localSensorContext
        );
        const cachedCopy: WeatherObservationRecord = {
          ...cached,
          id: `WX-${Date.now()}`,
          sampleId,
          fetchedAt: new Date().toISOString(),
          source: 'OFFLINE_CACHED',
          matchComparison: reMatched,
          forecastSummary: reForecast,
        };
        return this.saveWeatherObservation(cachedCopy);
      }
    }

    const matchComparison = matchFieldAndStationWeather(fieldInput, fetched.telemetry);
    const forecastSummary = analyzeFavourableAndUpcomingThreats(
      crop,
      fetched.forecast72hHours,
      fetched.telemetry,
      localSensorContext
    );

    const record: WeatherObservationRecord = {
      id: `WX-${Date.now()}`,
      sampleId,
      farmId: sample.farmId,
      fieldId: sample.fieldId,
      stationId: station.stationId,
      stationName: station.stationName,
      stationDistrict: station.district,
      stationLat: station.lat,
      stationLon: station.lon,
      distanceKm: station.distanceKm,
      matchBasis: station.matchBasis,
      observedAt: fetched.observedAt,
      fetchedAt: new Date().toISOString(),
      source: fetched.source,
      airTempC: fetched.telemetry.airTempC,
      relativeHumidityPct: fetched.telemetry.relativeHumidityPct,
      dewPointC: fetched.telemetry.dewPointC,
      rainfallCurrentMm: fetched.telemetry.rainfallCurrentMm,
      rainfall24hMm: fetched.telemetry.rainfall24hMm,
      windSpeedKmh: fetched.telemetry.windSpeedKmh,
      surfacePressureHpa: fetched.telemetry.surfacePressureHpa,
      cloudCoverPct: fetched.telemetry.cloudCoverPct,
      solarRadiationWm2: fetched.telemetry.solarRadiationWm2,
      vpdKpa: fetched.telemetry.vpdKpa,
      matchComparison,
      forecastSummary,
      rawPayload: fetched.rawPayload,
    };

    return this.saveWeatherObservation(record);
  }

  // ---- Run Full Integrated Laptop AI, Validation, Fusion, Differential Diagnosis & IPM Decision Pipeline ----
  runSampleDiagnosticAnalysis(
    sampleId: string,
    mode: 'MANUAL' | 'AUTOMATIC' = 'MANUAL',
    geminiAssistNote: string | null = null
  ): DiagnosticAnalysisRecord {
    const sample = this.listSamples({ sampleId }).find((s) => s.id === sampleId);
    if (!sample) throw new Error(`Sample ${sampleId} not found`);

    const crops = this.listCrops();
    const crop = crops.find((c) => c.id === sample.cropId) || crops[0];
    const field = this.listFields(sample.farmId).find((f) => f.id === sample.fieldId);
    const event = (this.db.prepare('SELECT * FROM sampling_events WHERE id = ?').get(sample.eventId) as any) || null;
    const readings = this.getSampleReadings(sampleId);
    const images = this.getSampleImages(sampleId);
    const models = this.listModels();
    const calibrations = this.listCalibrations();
    const weatherObservation = this.recomputeSampleWeatherMatch(sampleId);
    const verification = this.getLatestVerification(sampleId);
    const knowledgeBase = this.listDiseaseKnowledge();

    // Fetch historical readings on the same field for Temporal Validation & Leaf Wetness Time-Series
    const priorRows = this.db
      .prepare(
        `SELECT sr.* FROM sensor_readings sr
         JOIN samples sm ON sr.sample_id = sm.id
         WHERE sm.field_id = ?
         ORDER BY sr.recorded_at DESC LIMIT 120`
      )
      .all(sample.fieldId) as any[];
    const priorFieldReadings: SensorReading[] = priorRows.map((r) => ({
      id: r.id,
      sampleId: r.sample_id,
      recordedAt: r.recorded_at,
      sensorId: r.sensor_id,
      parameter: r.parameter,
      value: r.value,
      unit: r.unit,
      method: r.method,
      calibrationStatus: r.calibration_status,
      qualityFlag: r.quality_flag,
      rawPayload: r.raw_payload,
    }));

    const leafWetnessSeries = priorFieldReadings.filter((r) => r.sampleId === sampleId && r.parameter === 'leafWetnessPct');

    const latestParam = (param: string): number | null => {
      const r = readings.find((x) => x.parameter === param && x.qualityFlag !== 'MISSING_SENSOR' && x.qualityFlag !== 'OUT_OF_RANGE');
      return r?.value ?? null;
    };

    const spectralRow = readings.find((x) => x.parameter === 'spectral_10ch' && x.rawPayload);
    const spectralChannels: SpectralChannels | null = spectralRow?.rawPayload ? JSON.parse(spectralRow.rawPayload) : null;
    const spadCal = calibrations.find((c) => c.parameter === 'spad_chlorophyll_proxy') ?? null;
    const spectralSummary = analyzeSpectralChannels(spectralChannels, spadCal);

    const thermalRow = readings.find((x) => x.parameter === 'thermal_matrix_32x24' && x.rawPayload);
    const thermalStats: ThermalMatrixStats | null = thermalRow?.rawPayload ? JSON.parse(thermalRow.rawPayload) : null;

    // 1. Multi-Source Data Validation Engine (6 checks without altering raw records)
    const validationSummary = runMultiSourceValidation({
      sample,
      fieldCoordinates: field?.gpsCoordinates || '',
      readings,
      priorFieldReadings,
      images,
      calibrations,
      weatherObservation,
      thermalStats,
      referenceTimeIso: sample.isDemo ? sample.collectedAt : undefined,
    });

    const valLogId = `VAL-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const analysisId = `ANL-${Date.now()}`;
    this.db.prepare(`
      INSERT INTO validation_logs (id, sample_id, analysis_id, validated_at, data_quality_score, auto_gate_passed, gate_block_reason, summary_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      valLogId,
      sampleId,
      analysisId,
      validationSummary.validatedAt,
      validationSummary.dataQualityScore,
      validationSummary.autoDiagnosisGatePassed ? 1 : 0,
      validationSummary.gateBlockReason,
      JSON.stringify(validationSummary)
    );

    if (mode === 'AUTOMATIC' && !validationSummary.autoDiagnosisGatePassed) {
      throw new Error(`AUTO_DIAGNOSIS_BLOCKED: ${validationSummary.gateBlockReason}`);
    }

    // 2. Intelligent Source-Aware Data Fusion (never averages distinct physical contexts)
    const fusionResult = runIntelligentDataFusion({
      readings,
      leafWetnessSeries,
      rainfallEventMm: event ? event.rainfall_mm : null,
      images,
      thermalStats,
      weatherObservation,
      validationSummary,
    });

    const soilAssessment = assessSoilAndEnvironment(
      {
        airTempC: latestParam('airTempC'),
        relativeHumidityPct: latestParam('relativeHumidityPct'),
        soilTempC: latestParam('soilTempC'),
        soilMoisturePct: latestParam('soilMoisturePct'),
        soilPh: latestParam('soilPh'),
        soilEcDsM: latestParam('soilEcDsM'),
        rainfallMm: event ? event.rainfall_mm : null,
      },
      crop
    );

    const latestSegImg = images.find((i) => i.segmentationJson !== null);
    const segmentation = latestSegImg?.segmentationJson ?? null;
    const annotationsCount = images.reduce((sum, img) => sum + img.annotationsJson.length, 0);

    const trainedClassifier = models.find(
      (m) => m.cropId === sample.cropId && m.task === 'CLASSIFICATION' && m.status === 'DEPLOYED_VALIDATED'
    );

    const modelPrediction: ModelPredictionResult = trainedClassifier
      ? {
          modelStatus: 'TRAINED_VALIDATED',
          modelId: trainedClassifier.id,
          modelVersion: trainedClassifier.version,
          predictedDisease: 'UNKNOWN / INCONCLUSIVE',
          diseaseProbabilityPct: null,
          pestDetected: 'MODEL NOT TRAINED',
          pestConfidencePct: null,
          alternativePossibilities: [],
          visibleSymptoms: annotationsCount > 0 ? ['Morphological annotations logged'] : [],
          uncertaintyStatus: 'MODERATE_UNCERTAINTY',
          disclaimer: 'Validated model architecture registered; inference requires local PyTorch weights runtime.',
        }
      : {
          modelStatus: 'MODEL_NOT_TRAINED',
          modelId: 'NONE',
          modelVersion: 'N/A — MODEL NOT TRAINED',
          predictedDisease: 'MODEL NOT TRAINED',
          diseaseProbabilityPct: null,
          pestDetected: 'MODEL NOT TRAINED',
          pestConfidencePct: null,
          alternativePossibilities: crop.majorDiseases.slice(0, 3).map((d) => ({
            label: d,
            note: `Regional reference pathogen for ${crop.name} (not a model prediction).`,
          })),
          visibleSymptoms: images.flatMap((im) => im.annotationsJson.map((a) => `${a.label}${a.note ? `: ${a.note}` : ''}`)),
          uncertaintyStatus: 'HIGH_UNCERTAINTY',
          disclaimer:
            'No trained crop-specific PyTorch/YOLO model is loaded for this crop. Automated disease probability is withheld (MODEL NOT TRAINED) rather than fabricated.',
        };

    const sensorValues = {
      airTempC: latestParam('airTempC'),
      relativeHumidityPct: latestParam('relativeHumidityPct'),
      soilTempC: latestParam('soilTempC'),
      soilMoisturePct: latestParam('soilMoisturePct'),
      soilPh: latestParam('soilPh'),
      soilEcDsM: latestParam('soilEcDsM'),
    };

    const abnormalities = detectCombinedAbnormalities({
      crop,
      modelPrediction,
      segmentation,
      soilAssessment,
      thermalStats,
      spectralSummary,
      weatherObservation,
      images,
      sensorValues,
    });

    const riskAssessment = synthesizeRiskAssessment({
      crop,
      modelPrediction,
      segmentation,
      soilAssessment,
      thermalStats,
      spectralSummary,
      microscopyAnnotationsCount: annotationsCount,
      hasRgbImage: images.some((i) => i.modality === 'RGB_MACRO'),
      hasMicroscopyImage: images.some((i) => i.modality === 'MICROSCOPY'),
      rainfallMm: event ? event.rainfall_mm : null,
      weatherObservation,
    });

    // 3. Biotic + Abiotic Differential Diagnosis Ranking & Inconclusive Gate
    const differentialDiagnosis = generateDifferentialDiagnosis({
      sample,
      crop,
      modelPrediction,
      segmentation,
      soilAssessment,
      thermalStats,
      images,
      fusionResult,
      riskAssessment,
      weatherObservation,
      verification,
      knowledgeBase,
    });

    // 4. Plant Protection Decision Support (8-category IPM + chemical safety gate)
    const decisionSupport = generateProtectionDecisionPlan({
      crop,
      differential: differentialDiagnosis,
      soilAssessment,
      verification,
      knowledgeBase,
    });

    // 5. Field-Level vs Sample-Level Condition Assessment
    const fieldSamples = this.listSamples({ fieldId: sample.fieldId });
    const fieldRiskScores: number[] = [];
    const fieldHealthScores: number[] = [];
    for (const fs of fieldSamples) {
      if (fs.id === sampleId) {
        fieldRiskScores.push(riskAssessment.diseaseRiskScore);
        if (riskAssessment.plantHealthScore !== null) fieldHealthScores.push(riskAssessment.plantHealthScore);
      } else {
        const prevAn = this.getLatestAnalysis(fs.id);
        if (prevAn) {
          fieldRiskScores.push(prevAn.riskAssessment.diseaseRiskScore);
          if (prevAn.riskAssessment.plantHealthScore !== null) fieldHealthScores.push(prevAn.riskAssessment.plantHealthScore);
        }
      }
    }

    const fieldCondition = field
      ? buildFieldConditionAssessment({
          field,
          fieldSamples,
          fieldRiskScores,
          fieldHealthScores,
          latestSoilDetail: `${soilAssessment.overallCondition} (Stress ${soilAssessment.soilStressScore}/100) — ${soilAssessment.salinityStress.status}`,
          weatherObservation,
        })
      : null;

    const record: DiagnosticAnalysisRecord = {
      id: analysisId,
      sampleId,
      analyzedAt: new Date().toISOString(),
      mode,
      modelPrediction,
      segmentation,
      soilAssessment,
      thermalStats,
      spectralSummary,
      weatherObservation,
      abnormalities,
      riskAssessment,
      validationSummary,
      fusionResult,
      differentialDiagnosis,
      decisionSupport,
      fieldCondition,
      geminiAssistNote,
    };

    this.db.prepare(`
      INSERT INTO ai_predictions (
        id, sample_id, analyzed_at, mode, model_prediction_json, segmentation_json,
        soil_assessment_json, thermal_stats_json, spectral_summary_json, weather_observation_json,
        abnormalities_json, risk_assessment_json, validation_summary_json, fusion_result_json,
        differential_diagnosis_json, decision_support_json, field_condition_json, gemini_assist_note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      record.id,
      record.sampleId,
      record.analyzedAt,
      record.mode,
      JSON.stringify(record.modelPrediction),
      record.segmentation ? JSON.stringify(record.segmentation) : null,
      JSON.stringify(record.soilAssessment),
      record.thermalStats ? JSON.stringify(record.thermalStats) : null,
      JSON.stringify(record.spectralSummary),
      record.weatherObservation ? JSON.stringify(record.weatherObservation) : null,
      JSON.stringify(record.abnormalities ?? []),
      JSON.stringify(record.riskAssessment),
      JSON.stringify(record.validationSummary),
      JSON.stringify(record.fusionResult),
      JSON.stringify(record.differentialDiagnosis),
      JSON.stringify(record.decisionSupport),
      record.fieldCondition ? JSON.stringify(record.fieldCondition) : null,
      record.geminiAssistNote
    );

    this.db.prepare(`UPDATE samples SET status = CASE WHEN status != 'VERIFIED' THEN 'ANALYZED' ELSE status END WHERE id = ?`).run(sampleId);
    return record;
  }

  getLatestAnalysis(sampleId: string): DiagnosticAnalysisRecord | null {
    const r = this.db
      .prepare('SELECT * FROM ai_predictions WHERE sample_id = ? ORDER BY analyzed_at DESC LIMIT 1')
      .get(sampleId) as any;
    if (!r) return null;
    return {
      id: r.id,
      sampleId: r.sample_id,
      analyzedAt: r.analyzed_at,
      mode: r.mode,
      modelPrediction: JSON.parse(r.model_prediction_json),
      segmentation: r.segmentation_json ? JSON.parse(r.segmentation_json) : null,
      soilAssessment: JSON.parse(r.soil_assessment_json),
      thermalStats: r.thermal_stats_json ? JSON.parse(r.thermal_stats_json) : null,
      spectralSummary: JSON.parse(r.spectral_summary_json),
      weatherObservation: r.weather_observation_json ? JSON.parse(r.weather_observation_json) : null,
      abnormalities: r.abnormalities_json ? JSON.parse(r.abnormalities_json) : [],
      riskAssessment: JSON.parse(r.risk_assessment_json),
      validationSummary: r.validation_summary_json ? JSON.parse(r.validation_summary_json) : null,
      fusionResult: r.fusion_result_json ? JSON.parse(r.fusion_result_json) : null,
      differentialDiagnosis: r.differential_diagnosis_json ? JSON.parse(r.differential_diagnosis_json) : null,
      decisionSupport: r.decision_support_json ? JSON.parse(r.decision_support_json) : null,
      fieldCondition: r.field_condition_json ? JSON.parse(r.field_condition_json) : null,
      geminiAssistNote: r.gemini_assist_note,
    };
  }

  // ---- Expert Verification ----
  saveExpertVerification(input: Omit<ExpertVerification, 'id' | 'verifiedAt' | 'eligibleForTraining'>): ExpertVerification {
    const id = `VER-${Date.now()}`;
    const verifiedAt = new Date().toISOString();
    const eligibleForTraining = input.status === 'CONFIRMED' || input.status === 'ALTERNATIVE_DIAGNOSIS';
    this.db.prepare(`
      INSERT INTO expert_verifications (
        id, sample_id, analysis_id, status, expert_name, confirmed_diagnosis,
        severity_level, reference_method, notes, verified_at, eligible_for_training
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.sampleId,
      input.analysisId,
      input.status,
      input.expertName,
      input.confirmedDiagnosis,
      input.severityLevel,
      input.referenceMethod,
      input.notes,
      verifiedAt,
      eligibleForTraining ? 1 : 0
    );

    if (eligibleForTraining) {
      this.db.prepare(`UPDATE samples SET status = 'VERIFIED' WHERE id = ?`).run(input.sampleId);
    }

    return {
      ...input,
      id,
      verifiedAt,
      eligibleForTraining,
    };
  }

  getLatestVerification(sampleId: string): ExpertVerification | null {
    const r = this.db
      .prepare('SELECT * FROM expert_verifications WHERE sample_id = ? ORDER BY verified_at DESC LIMIT 1')
      .get(sampleId) as any;
    if (!r) return null;
    return {
      id: r.id,
      sampleId: r.sample_id,
      analysisId: r.analysis_id,
      status: r.status,
      expertName: r.expert_name,
      confirmedDiagnosis: r.confirmed_diagnosis,
      severityLevel: r.severity_level,
      referenceMethod: r.reference_method,
      notes: r.notes,
      verifiedAt: r.verified_at,
      eligibleForTraining: Boolean(r.eligible_for_training),
    };
  }

  // ---- Dashboard Summary & Reports ----
  getDashboardSummary() {
    const farms = this.listFarms();
    const fields = this.listFields();
    const samples = this.listSamples();
    const models = this.listModels();
    const calibrations = this.listCalibrations();

    const analyses = samples.map((s) => ({
      sample: s,
      analysis: this.getLatestAnalysis(s.id),
      verification: this.getLatestVerification(s.id),
    }));

    const analyzed = analyses.filter((x) => x.analysis !== null);
    const highRiskCount = analyzed.filter((x) => (x.analysis!.riskAssessment.diseaseRiskScore ?? 0) >= 60).length;
    const verifiedDetections = analyses.filter((x) => x.verification?.eligibleForTraining).length;

    const avg = (vals: number[]) => (vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null);

    const diseaseRiskIndex = avg(analyzed.map((x) => x.analysis!.riskAssessment.diseaseRiskScore));
    const plantHealthIndex = avg(
      analyzed.map((x) => x.analysis!.riskAssessment.plantHealthScore).filter((v): v is number => v !== null)
    );
    const soilConditionIndex = avg(
      analyzed
        .map((x) => x.analysis!.riskAssessment.soilStressScore)
        .filter((v): v is number => v !== null)
        .map((stress) => Math.max(0, 100 - stress))
    );
    const envStressCount = analyzed.filter((x) => x.analysis!.soilAssessment.diseaseConduciveEnv.conducive).length;
    const environmentalStressIndex = analyzed.length > 0 ? Math.round((envStressCount / analyzed.length) * 100) : null;

    const pestTaggedCount = analyses.filter((x) =>
      this.getSampleImages(x.sample.id).some((im) =>
        im.annotationsJson.some((a) => a.label === 'Insect eggs' || a.label === 'Larvae' || a.label === 'Visible pest structure')
      )
    ).length;

    const anyTrainedModel = models.some((m) => m.status === 'DEPLOYED_VALIDATED');
    const allDemo = samples.length > 0 && samples.every((s) => s.isDemo === 1);
    const dataQualityIndex = avg(
      analyzed
        .map((x) => x.analysis!.validationSummary?.dataQualityScore)
        .filter((v): v is number => typeof v === 'number')
    );
    const weatherStationRows = this.listWeatherStationConfigs();
    const weatherStationConfigured = weatherStationRows.some((w) => w.enabled);
    const latestWeatherSyncCount = (this.db.prepare('SELECT COUNT(*) as cnt FROM weather_observations').get() as { cnt: number }).cnt;

    return {
      totalFarms: farms.length,
      totalFields: fields.length,
      totalSamples: samples.length,
      totalAnalyzed: analyzed.length,
      totalVerifiedDetections: verifiedDetections,
      highRiskSamples: highRiskCount,
      hasTrainedModels: anyTrainedModel,
      isDemonstrationDatasetOnly: allDemo,
      weatherStationConfigured,
      weatherObservationsStored: latestWeatherSyncCount,
      indices: {
        diseaseRiskIndex,
        plantHealthIndex,
        soilConditionIndex,
        pestDetectionIndex: anyTrainedModel ? null : samples.length > 0 ? Math.round((pestTaggedCount / samples.length) * 100) : null,
        pestIndexNote: anyTrainedModel ? 'Trained model active' : 'Morphological annotation proxy (Pest detector MODEL NOT TRAINED)',
        environmentalStressIndex,
        dataQualityIndex,
      },
      recentActivity: analyses.slice(0, 8).map((x) => ({
        sampleId: x.sample.id,
        farmId: x.sample.farmId,
        fieldId: x.sample.fieldId,
        cropName: x.sample.cropName,
        collectedAt: x.sample.collectedAt,
        status: x.sample.status,
        isDemo: x.sample.isDemo === 1,
        riskScore: x.analysis?.riskAssessment.diseaseRiskScore ?? null,
        riskBand: x.analysis?.riskAssessment.diseaseRiskBand ?? null,
        dataQualityScore: x.analysis?.validationSummary?.dataQualityScore ?? null,
        differentialTop: x.analysis?.differentialDiagnosis?.primaryHypothesis ?? null,
        predictedDisease: x.analysis?.modelPrediction.predictedDisease ?? 'NOT_ANALYZED',
        verifiedDiagnosis: x.verification?.confirmedDiagnosis ?? null,
      })),
      calibrationSummary: {
        calibrated: calibrations.filter((c) => c.status === 'CALIBRATED').length,
        total: calibrations.length,
      },
    };
  }

  // ---- Database Backup & Restore ----
  async createBackup(): Promise<{ fileName: string; fullPath: string; sizeBytes: number }> {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `ppsx-backup-${stamp}.sqlite`;
    const fullPath = path.join(this.paths.backupsDir, fileName);
    await backup(this.db, fullPath);
    const stat = fs.statSync(fullPath);
    return { fileName, fullPath, sizeBytes: stat.size };
  }

  listBackups(): Array<{ fileName: string; sizeBytes: number; createdAt: string }> {
    if (!fs.existsSync(this.paths.backupsDir)) return [];
    return fs
      .readdirSync(this.paths.backupsDir)
      .filter((f) => f.endsWith('.sqlite') || f.endsWith('.db'))
      .map((f) => {
        const st = fs.statSync(path.join(this.paths.backupsDir, f));
        return { fileName: f, sizeBytes: st.size, createdAt: st.mtime.toISOString() };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  exportSamplesCsv(): string {
    const samples = this.listSamples();
    const header = [
      'SampleID',
      'FarmID',
      'FieldID',
      'CropCycleID',
      'Crop',
      'GrowthStage',
      'SampleType',
      'CollectedAt',
      'IsDemo',
      'AirTempC',
      'RelativeHumidityPct',
      'SoilTempC',
      'SoilMoisturePct',
      'SoilPh',
      'SoilEcDsM',
      'LeafWetnessPct',
      'DataQualityScore',
      'AbnormalTissuePct',
      'ModelPrediction',
      'DifferentialTopCandidate',
      'DiagnosisStatusLabel',
      'DiseaseRiskScore',
      'DiseaseRiskBand',
      'VerificationStatus',
      'ConfirmedDiagnosis',
    ].join(',');

    const escapeCsv = (val: unknown) => {
      const s = val === null || val === undefined ? '' : String(val);
      return `"${s.replace(/"/g, '""')}"`;
    };

    const lines = samples.map((s) => {
      const readings = this.getSampleReadings(s.id);
      const valOf = (p: string) => readings.find((r) => r.parameter === p)?.value ?? '';
      const an = this.getLatestAnalysis(s.id);
      const ver = this.getLatestVerification(s.id);
      return [
        s.id,
        s.farmId,
        s.fieldId,
        s.cropCycleId,
        s.cropName,
        s.growthStage,
        s.sampleType,
        s.collectedAt,
        s.isDemo ? 'DEMO_DATA' : 'FIELD_DATA',
        valOf('airTempC'),
        valOf('relativeHumidityPct'),
        valOf('soilTempC'),
        valOf('soilMoisturePct'),
        valOf('soilPh'),
        valOf('soilEcDsM'),
        valOf('leafWetnessPct'),
        an?.validationSummary?.dataQualityScore ?? '',
        an?.riskAssessment.abnormalTissuePct ?? '',
        an?.modelPrediction.predictedDisease ?? 'NOT_ANALYZED',
        an?.differentialDiagnosis?.primaryHypothesis ?? '',
        an?.differentialDiagnosis?.diagnosticClassificationLabel ?? '',
        an?.riskAssessment.diseaseRiskScore ?? '',
        an?.riskAssessment.diseaseRiskBand ?? '',
        ver?.status ?? 'PENDING_VERIFICATION',
        ver?.confirmedDiagnosis ?? '',
      ]
        .map(escapeCsv)
        .join(',');
    });

    return [header, ...lines].join('\n');
  }

  close(): void {
    this.db.close();
  }
}
