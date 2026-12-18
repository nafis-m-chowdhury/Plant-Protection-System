import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from backend.pipeline import run_offline_diagnostic_pipeline
from database.sqlite_manager import SQLiteManager, next_structured_id
from datasets.dataset_splitter import group_split_by_field
from hardware.esp32_serial import parse_esp32_json_line
from spectral.as7341 import analyze_as7341_channels
from thermal.mlx90640 import compute_thermal_stats


class TestPpsxDesktop(unittest.TestCase):
    def test_structured_ids(self):
        self.assertEqual(next_structured_id("FRM", []), "FRM-0001")
        self.assertEqual(next_structured_id("SMP", ["SMP-000001"]), "SMP-000002")

    def test_esp32_parsing_and_missing_sensor(self):
        pkt = parse_esp32_json_line(json.dumps({"sht41": {"t": 26.2, "rh": 88.5}, "soil": {"moist": 70.0, "ph": 6.1}}))
        self.assertEqual(pkt.air_temp_c, 26.2)
        self.assertEqual(pkt.quality_flags["soilEcDsM"], "MISSING_SENSOR")

    def test_spad_gating(self):
        res = analyze_as7341_channels({"f5": 1200, "f8": 600, "nir": 2400}, spad_calibrated=False)
        self.assertIsNone(res["estimated_spad"])
        res_cal = analyze_as7341_channels({"f5": 1200, "f8": 600, "nir": 2400}, spad_slope=10.0, spad_intercept=4.0, spad_calibrated=True)
        self.assertEqual(res_cal["estimated_spad"], 44.0)

    def test_thermal_stats(self):
        stats = compute_thermal_stats([25.0] * 760 + [31.5] * 8, ambient_c=26.0)
        self.assertEqual(stats["anomaly_pixels"], 8)

    def test_sqlite_pipeline_and_dataset_split(self):
        with tempfile.TemporaryDirectory() as tmp:
            db = SQLiteManager(os.path.join(tmp, "test.db"))
            frm = db.create_farm("Barind Farm", "Rajshahi")
            fld1 = db.create_field(frm, "Plot A")
            fld2 = db.create_field(frm, "Plot B")
            cyc = db.create_crop_cycle(fld1, "Rice (Boro - BRRI dhan28/29)", "BRRI-28", "2026-11-20", "Boro")
            evt = db.create_sampling_event(cyc, "Tillering", rainfall_mm=None)
            pnt = db.create_sampling_point(evt, "Center")
            smp1 = db.create_sample(frm, fld1, "Rice (Boro - BRRI dhan28/29)", cyc, evt, pnt, "Tillering")
            smp2 = db.create_sample(frm, fld2, "Rice (Boro - BRRI dhan28/29)", cyc, evt, pnt, "Tillering")

            res = run_offline_diagnostic_pipeline(
                db,
                smp1,
                "Rice (Boro - BRRI dhan28/29)",
                25.0,
                88.0,
                23.0,
                74.0,
                6.1,
                3.3,
                None,
                abnormal_tissue_pct=18.0,
                district="Rajshahi",
                station_obs_override={
                    "source": "OPEN_METEO_NEAREST_STATION",
                    "observed_at": "2026-12-17T06:00",
                    "air_temp_c": 22.5,
                    "relative_humidity_pct": 76.0,
                    "dew_point_c": 23.4,
                    "rainfall_24h_mm": 6.5,
                    "wind_speed_kmh": 8.0,
                    "forecast_72h_hours": [
                        {
                            "time": f"2026-12-17T{i:02d}:00",
                            "temp_c": 24.0,
                            "rh_pct": 90.0,
                            "dew_point_c": 23.2,
                            "rain_mm": 1.2 if i < 6 else 0.0,
                            "wind_speed_kmh": 9.0,
                            "vpd_kpa": 0.3,
                        }
                        for i in range(16)
                    ],
                },
            )
            self.assertEqual(res["model_prediction"]["predicted_disease"], "MODEL NOT TRAINED")
            self.assertIsNone(res["risk_assessment"]["disease_probability_pct"])
            self.assertEqual(res["weather_match"]["station"]["station_id"], "41895")
            self.assertEqual(res["weather_match"]["match_comparison"]["rainfall_source"], "NEAREST_WEATHER_STATION")
            self.assertEqual(res["weather_match"]["forecast_summary"]["overall_condition_status"], "HIGH_THREAT_IMMINENT")
            self.assertTrue(len(res["weather_match"]["forecast_summary"]["upcoming_threats"]) >= 1)
            self.assertTrue(any(a["source"] == "DEVICE_SENSOR" for a in res["abnormalities"]))
            self.assertTrue(any(a["source"] == "UPCOMING_FORECAST" for a in res["abnormalities"]))
            saved_wx = db.get_latest_weather_observation(smp1)
            self.assertIsNotNone(saved_wx)
            self.assertEqual(saved_wx["station_id"], "41895")
            self.assertIsNotNone(saved_wx["forecast_summary"])

            eligible = db.save_verification(smp1, "CONFIRMED", "Dr. Karim", "Rice Blast", "Moderate", "Microscopy")
            self.assertTrue(eligible)
            eligible2 = db.save_verification(smp2, "CONFIRMED", "Dr. Karim", "Rice Blast", "Mild", "Microscopy")
            self.assertTrue(eligible2)

            splits = group_split_by_field(db.list_samples())
            total = len(splits["train"]) + len(splits["val"]) + len(splits["test"])
            self.assertEqual(total, 2)

            bkp = db.backup_database(os.path.join(tmp, "backups"))
            self.assertTrue(os.path.exists(bkp))
            db.close()

    def test_bangladesh_divisions_districts_and_upazila_station_resolution(self):
        from weather.bangladesh_locations import BANGLADESH_DIVISIONS, BANGLADESH_DISTRICTS
        from weather.bmd_weather import find_nearest_weather_station

        self.assertEqual(len(BANGLADESH_DIVISIONS), 8)
        self.assertEqual(len(BANGLADESH_DISTRICTS), 64)

        teknaf = find_nearest_weather_station(district="Cox's Bazar", upazila="Teknaf", division="Chattogram")
        self.assertEqual(teknaf["station_id"], "41998")
        self.assertEqual(teknaf["match_basis"], "UPAZILA_COORDS")

        sreemangal = find_nearest_weather_station(district="Moulvibazar", upazila="Sreemangal", division="Sylhet")
        self.assertEqual(sreemangal["station_id"], "41915")

        bogura_sherpur = find_nearest_weather_station(district="Bogura", upazila="Sherpur", division="Rajshahi")
        self.assertEqual(bogura_sherpur["station_id"], "41883")


if __name__ == "__main__":
    unittest.main()
