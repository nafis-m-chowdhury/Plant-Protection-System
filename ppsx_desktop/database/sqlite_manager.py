import json
import os
import re
import shutil
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional


def format_structured_id(prefix: str, seq: int) -> str:
    pad = {"FRM": 4, "FLD": 4, "CYC": 4, "EVT": 4, "PNT": 3, "SMP": 6}[prefix]
    return f"{prefix}-{max(1, seq):0{pad}d}"


def next_structured_id(prefix: str, existing_ids: List[str]) -> str:
    pat = re.compile(rf"^{prefix}-(\d+)$")
    max_seq = 0
    for item in existing_ids:
        m = pat.match(item.strip())
        if m:
            max_seq = max(max_seq, int(m.group(1)))
    return format_structured_id(prefix, max_seq + 1)


class SQLiteManager:
    def __init__(self, db_path: str = "data/ppsx_desktop.db"):
        self.db_path = db_path
        os.makedirs(os.path.dirname(db_path) or ".", exist_ok=True)
        self.conn = sqlite3.connect(db_path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA foreign_keys = ON;")
        self._init_schema()

    def _init_schema(self) -> None:
        self.conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS farms (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, division TEXT NOT NULL DEFAULT '',
                district TEXT NOT NULL, upazila TEXT NOT NULL DEFAULT '', owner_name TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS custom_upazilas (
                name TEXT NOT NULL, district TEXT NOT NULL, division TEXT NOT NULL,
                lat REAL, lon REAL, created_at TEXT NOT NULL,
                PRIMARY KEY (name, district)
            );
            CREATE TABLE IF NOT EXISTS fields (
                id TEXT PRIMARY KEY, farm_id TEXT NOT NULL REFERENCES farms(id),
                name TEXT NOT NULL, soil_texture TEXT NOT NULL, created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS crop_cycles (
                id TEXT PRIMARY KEY, field_id TEXT NOT NULL REFERENCES fields(id),
                crop_name TEXT NOT NULL, variety TEXT NOT NULL DEFAULT '',
                planting_date TEXT NOT NULL, season TEXT NOT NULL, created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sampling_events (
                id TEXT PRIMARY KEY, crop_cycle_id TEXT NOT NULL REFERENCES crop_cycles(id),
                event_date TEXT NOT NULL, growth_stage TEXT NOT NULL,
                rainfall_mm REAL, created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS sampling_points (
                id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES sampling_events(id),
                label TEXT NOT NULL, created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS samples (
                id TEXT PRIMARY KEY, farm_id TEXT NOT NULL, field_id TEXT NOT NULL,
                crop_name TEXT NOT NULL, crop_cycle_id TEXT NOT NULL,
                event_id TEXT NOT NULL, point_id TEXT NOT NULL,
                growth_stage TEXT NOT NULL, sample_type TEXT NOT NULL,
                collected_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'COLLECTED'
            );
            CREATE TABLE IF NOT EXISTS sensor_readings (
                id INTEGER PRIMARY KEY AUTOINCREMENT, sample_id TEXT NOT NULL REFERENCES samples(id),
                recorded_at TEXT NOT NULL, sensor_id TEXT NOT NULL, parameter TEXT NOT NULL,
                value REAL, unit TEXT NOT NULL, method TEXT NOT NULL,
                calibration_status TEXT NOT NULL, quality_flag TEXT NOT NULL, raw_payload TEXT
            );
            CREATE TABLE IF NOT EXISTS images (
                id TEXT PRIMARY KEY, sample_id TEXT NOT NULL REFERENCES samples(id),
                modality TEXT NOT NULL, file_path TEXT NOT NULL, magnification TEXT NOT NULL,
                captured_at TEXT NOT NULL, quality_json TEXT, annotations_json TEXT, segmentation_json TEXT
            );
            CREATE TABLE IF NOT EXISTS ai_predictions (
                id TEXT PRIMARY KEY, sample_id TEXT NOT NULL REFERENCES samples(id),
                analyzed_at TEXT NOT NULL, mode TEXT NOT NULL,
                predicted_disease TEXT NOT NULL, disease_probability_pct REAL,
                abnormal_tissue_pct REAL, disease_risk_score INTEGER NOT NULL,
                risk_band TEXT NOT NULL, payload_json TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS expert_verifications (
                id TEXT PRIMARY KEY, sample_id TEXT NOT NULL REFERENCES samples(id),
                status TEXT NOT NULL, expert_name TEXT NOT NULL, confirmed_diagnosis TEXT NOT NULL,
                severity TEXT NOT NULL, reference_method TEXT NOT NULL, notes TEXT,
                verified_at TEXT NOT NULL, eligible_for_training INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS reports (
                id TEXT PRIMARY KEY, sample_id TEXT NOT NULL, file_path TEXT NOT NULL, generated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS device_configs (
                id TEXT PRIMARY KEY, device_name TEXT NOT NULL, interface_type TEXT NOT NULL,
                port TEXT NOT NULL, baud_rate INTEGER NOT NULL DEFAULT 115200
            );
            CREATE TABLE IF NOT EXISTS calibration_records (
                id TEXT PRIMARY KEY, sensor_id TEXT NOT NULL, parameter TEXT NOT NULL,
                reference_instrument TEXT NOT NULL, slope REAL NOT NULL, intercept REAL NOT NULL,
                r_squared REAL, status TEXT NOT NULL, calibrated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS weather_observations (
                id TEXT PRIMARY KEY, sample_id TEXT NOT NULL REFERENCES samples(id),
                station_id TEXT NOT NULL, station_name TEXT NOT NULL,
                distance_km REAL NOT NULL, observed_at TEXT NOT NULL, fetched_at TEXT NOT NULL,
                source TEXT NOT NULL, air_temp_c REAL, relative_humidity_pct REAL,
                dew_point_c REAL, rainfall_24h_mm REAL, wind_speed_kmh REAL,
                match_comparison_json TEXT NOT NULL,
                forecast_summary_json TEXT
            );
            """
        )
        farm_cols = [r["name"] for r in self.conn.execute("PRAGMA table_info(farms)").fetchall()]
        if "division" not in farm_cols:
            self.conn.execute("ALTER TABLE farms ADD COLUMN division TEXT NOT NULL DEFAULT ''")
        cols = [r["name"] for r in self.conn.execute("PRAGMA table_info(weather_observations)").fetchall()]
        if "forecast_summary_json" not in cols:
            self.conn.execute("ALTER TABLE weather_observations ADD COLUMN forecast_summary_json TEXT")
        self.conn.commit()

    def _now(self) -> str:
        return datetime.now(timezone.utc).isoformat()

    def save_custom_upazila(
        self, name: str, district: str, division: str, lat: Optional[float] = None, lon: Optional[float] = None
    ) -> Dict[str, Any]:
        now = self._now()
        self.conn.execute(
            """INSERT OR REPLACE INTO custom_upazilas (name, district, division, lat, lon, created_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (name.strip(), district.strip(), division.strip(), lat, lon, now),
        )
        self.conn.commit()
        return {"name": name.strip(), "district": district.strip(), "division": division.strip(), "lat": lat, "lon": lon, "created_at": now}

    def list_custom_upazilas(self) -> List[Dict[str, Any]]:
        rows = self.conn.execute("SELECT * FROM custom_upazilas ORDER BY district, name").fetchall()
        return [dict(r) for r in rows]

    def create_farm(
        self, name: str, district: str, upazila: str = "", owner: str = "", division: str = ""
    ) -> str:
        ids = [r["id"] for r in self.conn.execute("SELECT id FROM farms").fetchall()]
        fid = next_structured_id("FRM", ids)
        self.conn.execute(
            "INSERT INTO farms (id, name, division, district, upazila, owner_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (fid, name, division, district, upazila, owner, self._now()),
        )
        self.conn.commit()
        return fid

    def create_field(self, farm_id: str, name: str, soil_texture: str = "Silty Clay Loam") -> str:
        ids = [r["id"] for r in self.conn.execute("SELECT id FROM fields").fetchall()]
        fld_id = next_structured_id("FLD", ids)
        self.conn.execute(
            "INSERT INTO fields (id, farm_id, name, soil_texture, created_at) VALUES (?, ?, ?, ?, ?)",
            (fld_id, farm_id, name, soil_texture, self._now()),
        )
        self.conn.commit()
        return fld_id

    def create_crop_cycle(self, field_id: str, crop_name: str, variety: str, planting_date: str, season: str) -> str:
        ids = [r["id"] for r in self.conn.execute("SELECT id FROM crop_cycles").fetchall()]
        cyc_id = next_structured_id("CYC", ids)
        self.conn.execute(
            "INSERT INTO crop_cycles (id, field_id, crop_name, variety, planting_date, season, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (cyc_id, field_id, crop_name, variety, planting_date, season, self._now()),
        )
        self.conn.commit()
        return cyc_id

    def create_sampling_event(self, crop_cycle_id: str, growth_stage: str, rainfall_mm: Optional[float] = None) -> str:
        ids = [r["id"] for r in self.conn.execute("SELECT id FROM sampling_events").fetchall()]
        evt_id = next_structured_id("EVT", ids)
        now = self._now()
        self.conn.execute(
            "INSERT INTO sampling_events (id, crop_cycle_id, event_date, growth_stage, rainfall_mm, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (evt_id, crop_cycle_id, now[:10], growth_stage, rainfall_mm, now),
        )
        self.conn.commit()
        return evt_id

    def create_sampling_point(self, event_id: str, label: str) -> str:
        ids = [r["id"] for r in self.conn.execute("SELECT id FROM sampling_points").fetchall()]
        pnt_id = next_structured_id("PNT", ids)
        self.conn.execute(
            "INSERT INTO sampling_points (id, event_id, label, created_at) VALUES (?, ?, ?, ?)",
            (pnt_id, event_id, label, self._now()),
        )
        self.conn.commit()
        return pnt_id

    def create_sample(
        self, farm_id: str, field_id: str, crop_name: str, crop_cycle_id: str,
        event_id: str, point_id: str, growth_stage: str, sample_type: str = "leaf"
    ) -> str:
        ids = [r["id"] for r in self.conn.execute("SELECT id FROM samples").fetchall()]
        smp_id = next_structured_id("SMP", ids)
        self.conn.execute(
            """INSERT INTO samples (id, farm_id, field_id, crop_name, crop_cycle_id, event_id, point_id, growth_stage, sample_type, collected_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (smp_id, farm_id, field_id, crop_name, crop_cycle_id, event_id, point_id, growth_stage, sample_type, self._now()),
        )
        self.conn.commit()
        return smp_id

    def save_sensor_reading(
        self, sample_id: str, sensor_id: str, parameter: str, value: Optional[float],
        unit: str, method: str, calibration_status: str, quality_flag: str, raw_payload: Optional[str] = None
    ) -> None:
        self.conn.execute(
            """INSERT INTO sensor_readings (sample_id, recorded_at, sensor_id, parameter, value, unit, method, calibration_status, quality_flag, raw_payload)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (sample_id, self._now(), sensor_id, parameter, value, unit, method, calibration_status, quality_flag, raw_payload),
        )
        self.conn.commit()

    def save_verification(
        self, sample_id: str, status: str, expert_name: str, diagnosis: str,
        severity: str, reference_method: str, notes: str = ""
    ) -> bool:
        eligible = 1 if status in ("CONFIRMED", "ALTERNATIVE_DIAGNOSIS") else 0
        vid = f"VER-{int(datetime.now().timestamp() * 1000)}"
        self.conn.execute(
            """INSERT INTO expert_verifications (id, sample_id, status, expert_name, confirmed_diagnosis, severity, reference_method, notes, verified_at, eligible_for_training)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (vid, sample_id, status, expert_name, diagnosis, severity, reference_method, notes, self._now(), eligible),
        )
        if eligible:
            self.conn.execute("UPDATE samples SET status = 'VERIFIED' WHERE id = ?", (sample_id,))
        self.conn.commit()
        return bool(eligible)

    def backup_database(self, dest_dir: str = "data/backups") -> str:
        os.makedirs(dest_dir, exist_ok=True)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
        dest = os.path.join(dest_dir, f"ppsx-desktop-backup-{stamp}.sqlite")
        dst_conn = sqlite3.connect(dest)
        self.conn.backup(dst_conn)
        dst_conn.close()
        return dest

    def save_weather_observation(
        self,
        sample_id: str,
        station: Dict[str, Any],
        obs: Dict[str, Any],
        match: Dict[str, Any],
        forecast_summary: Optional[Dict[str, Any]] = None,
    ) -> str:
        wid = f"WX-{int(datetime.now().timestamp() * 1000)}"
        self.conn.execute(
            """INSERT INTO weather_observations (
                id, sample_id, station_id, station_name, distance_km, observed_at, fetched_at,
                source, air_temp_c, relative_humidity_pct, dew_point_c, rainfall_24h_mm,
                wind_speed_kmh, match_comparison_json, forecast_summary_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                wid,
                sample_id,
                station["station_id"],
                station["station_name"],
                station["distance_km"],
                obs["observed_at"],
                self._now(),
                obs["source"],
                obs.get("air_temp_c"),
                obs.get("relative_humidity_pct"),
                obs.get("dew_point_c"),
                obs.get("rainfall_24h_mm"),
                obs.get("wind_speed_kmh"),
                json.dumps(match),
                json.dumps(forecast_summary) if forecast_summary is not None else None,
            ),
        )
        self.conn.commit()
        return wid

    def get_latest_weather_observation(self, sample_id: str) -> Optional[Dict[str, Any]]:
        row = self.conn.execute(
            "SELECT * FROM weather_observations WHERE sample_id = ? ORDER BY fetched_at DESC LIMIT 1",
            (sample_id,),
        ).fetchone()
        if not row:
            return None
        d = dict(row)
        d["match_comparison"] = json.loads(d["match_comparison_json"])
        d["forecast_summary"] = json.loads(d["forecast_summary_json"]) if d.get("forecast_summary_json") else None
        return d

    def list_samples(self) -> List[Dict[str, Any]]:
        rows = self.conn.execute("SELECT * FROM samples ORDER BY collected_at DESC").fetchall()
        return [dict(r) for r in rows]

    def close(self) -> None:
        self.conn.close()
