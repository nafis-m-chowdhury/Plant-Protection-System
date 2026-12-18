from typing import Any, Dict, Optional
from ai_models.model_registry import run_crop_model_inference
from database.sqlite_manager import SQLiteManager
from risk_engine.risk_synthesizer import synthesize_risk
from soil.soil_engine import BANGLADESH_CROP_DEFAULTS, assess_soil_and_environment
from spectral.as7341 import analyze_as7341_channels
from weather.bmd_weather import (
    analyze_favourable_and_upcoming_threats,
    detect_combined_abnormalities,
    fetch_open_meteo_station,
    find_nearest_weather_station,
    match_field_and_station_weather,
)


def collect_and_match_weather_for_sample(
    db: SQLiteManager,
    sample_id: str,
    air_temp_c: Optional[float],
    rh_pct: Optional[float],
    rainfall_mm: Optional[float],
    gps_coordinates: Optional[str] = None,
    district: Optional[str] = None,
    upazila: Optional[str] = None,
    division: Optional[str] = None,
    station_obs_override: Optional[Dict[str, Any]] = None,
    crop_name: Optional[str] = None,
    moisture_pct: Optional[float] = None,
) -> Dict[str, Any]:
    effective_gps = gps_coordinates
    if not effective_gps and upazila and district:
        saved_custom = [
            c
            for c in db.list_custom_upazilas()
            if c["district"].lower() == district.strip().lower()
            and c["name"].lower() == upazila.strip().lower()
            and c.get("lat") is not None
            and c.get("lon") is not None
        ]
        if saved_custom:
            effective_gps = f"{saved_custom[0]['lat']}, {saved_custom[0]['lon']}"
    station = find_nearest_weather_station(effective_gps, district, upazila, division)
    obs = station_obs_override if station_obs_override is not None else fetch_open_meteo_station(station)

    if obs.get("source") == "OFFLINE_UNAVAILABLE":
        cached = db.get_latest_weather_observation(sample_id)
        if cached and cached.get("source") != "OFFLINE_UNAVAILABLE":
            cached_fs = cached.get("forecast_summary") or {}
            obs = {
                "source": "OFFLINE_CACHED",
                "observed_at": cached["observed_at"],
                "air_temp_c": cached["air_temp_c"],
                "relative_humidity_pct": cached["relative_humidity_pct"],
                "dew_point_c": cached["dew_point_c"],
                "rainfall_24h_mm": cached["rainfall_24h_mm"],
                "wind_speed_kmh": cached["wind_speed_kmh"],
                "forecast_72h_hours": cached_fs.get("forecast_72h_hours", []),
            }

    crop = BANGLADESH_CROP_DEFAULTS.get(crop_name or "") or list(BANGLADESH_CROP_DEFAULTS.values())[0]
    match = match_field_and_station_weather(air_temp_c, rh_pct, rainfall_mm, obs)
    forecast_summary = analyze_favourable_and_upcoming_threats(
        crop,
        obs.get("forecast_72h_hours", []),
        obs,
        air_temp_c=air_temp_c,
        rh_pct=rh_pct,
        moisture_pct=moisture_pct,
    )
    db.save_weather_observation(sample_id, station, obs, match, forecast_summary)
    return {
        "station": station,
        "observation": obs,
        "match_comparison": match,
        "forecast_summary": forecast_summary,
    }


def run_offline_diagnostic_pipeline(
    db: SQLiteManager,
    sample_id: str,
    crop_name: str,
    air_temp_c: Optional[float],
    rh_pct: Optional[float],
    soil_temp_c: Optional[float],
    moisture_pct: Optional[float],
    soil_ph: Optional[float],
    soil_ec_dsm: Optional[float],
    rainfall_mm: Optional[float],
    abnormal_tissue_pct: Optional[float] = None,
    spectral_channels: Optional[Dict[str, float]] = None,
    gps_coordinates: Optional[str] = None,
    district: Optional[str] = None,
    upazila: Optional[str] = None,
    division: Optional[str] = None,
    auto_collect_weather: bool = True,
    station_obs_override: Optional[Dict[str, Any]] = None,
) -> Dict:
    weather_bundle = None
    if auto_collect_weather:
        weather_bundle = collect_and_match_weather_for_sample(
            db,
            sample_id,
            air_temp_c,
            rh_pct,
            rainfall_mm,
            gps_coordinates=gps_coordinates,
            district=district,
            upazila=upazila,
            division=division,
            station_obs_override=station_obs_override,
            crop_name=crop_name,
            moisture_pct=moisture_pct,
        )

    crop = BANGLADESH_CROP_DEFAULTS.get(crop_name) or list(BANGLADESH_CROP_DEFAULTS.values())[0]
    soil = assess_soil_and_environment(
        crop, air_temp_c, rh_pct, soil_temp_c, moisture_pct, soil_ph, soil_ec_dsm, rainfall_mm
    )
    spectral = analyze_as7341_channels(spectral_channels)
    model_pred = run_crop_model_inference(crop_name)

    missing = list(soil["missing_warnings"])
    if (
        weather_bundle
        and weather_bundle["match_comparison"]["rainfall_source"] == "NEAREST_WEATHER_STATION"
    ):
        missing = [w for w in missing if "MISSING_RAINFALL_DATA" not in w]

    if model_pred.status == "MODEL_NOT_TRAINED":
        missing.append("Crop-specific ML model weights not trained (MODEL NOT TRAINED).")
    if not spectral["spad_calibrated"]:
        missing.append("AS7341 SPAD chlorophyll calibration missing.")

    risk = synthesize_risk(
        disease_probability_pct=model_pred.disease_probability_pct,
        pest_confidence_pct=model_pred.pest_confidence_pct,
        abnormal_tissue_pct=abnormal_tissue_pct,
        soil_stress_score=soil["soil_stress_score"],
        conducive_env=soil["disease_conducive_env"],
        missing_items=missing,
    )
    abnormalities = detect_combined_abnormalities(
        crop=crop,
        model_pred=model_pred.__dict__,
        soil=soil,
        spectral=spectral,
        abnormal_tissue_pct=abnormal_tissue_pct,
        air_temp_c=air_temp_c,
        rh_pct=rh_pct,
        moisture_pct=moisture_pct,
        soil_ph=soil_ph,
        soil_ec_dsm=soil_ec_dsm,
        weather_bundle=weather_bundle,
    )
    return {
        "sample_id": sample_id,
        "model_prediction": model_pred.__dict__,
        "soil_assessment": soil,
        "spectral_summary": spectral,
        "weather_match": weather_bundle,
        "abnormalities": abnormalities,
        "risk_assessment": risk,
    }

