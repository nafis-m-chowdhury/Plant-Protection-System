import json
import math
import re
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from weather.bangladesh_locations import resolve_location_coordinates

BANGLADESH_WEATHER_STATIONS: List[Dict[str, Any]] = [
    {"station_id": "41923", "station_name": "Dhaka (Agargaon BMD HQ)", "district": "Dhaka", "lat": 23.7798, "lon": 90.3792, "elevation_m": 9},
    {"station_id": "41883", "station_name": "Bogura BMD Observatory", "district": "Bogura", "lat": 24.8481, "lon": 89.3730, "elevation_m": 20},
    {"station_id": "41933", "station_name": "Cumilla BMD Observatory", "district": "Cumilla", "lat": 23.4330, "lon": 91.1830, "elevation_m": 10},
    {"station_id": "41895", "station_name": "Rajshahi BMD Observatory", "district": "Rajshahi", "lat": 24.3670, "lon": 88.7000, "elevation_m": 20},
    {"station_id": "41891", "station_name": "Sylhet BMD Observatory", "district": "Sylhet", "lat": 24.9000, "lon": 91.8830, "elevation_m": 35},
    {"station_id": "41859", "station_name": "Rangpur BMD Observatory", "district": "Rangpur", "lat": 25.7330, "lon": 89.2330, "elevation_m": 34},
    {"station_id": "41863", "station_name": "Dinajpur BMD Observatory", "district": "Dinajpur", "lat": 25.6500, "lon": 88.6830, "elevation_m": 37},
    {"station_id": "41886", "station_name": "Mymensingh BMD Observatory", "district": "Mymensingh", "lat": 24.7170, "lon": 90.4330, "elevation_m": 19},
    {"station_id": "41947", "station_name": "Khulna BMD Observatory", "district": "Khulna", "lat": 22.7830, "lon": 89.5330, "elevation_m": 4},
    {"station_id": "41936", "station_name": "Jessore BMD Observatory", "district": "Jashore", "lat": 23.1830, "lon": 89.1670, "elevation_m": 7},
    {"station_id": "41950", "station_name": "Barishal BMD Observatory", "district": "Barishal", "lat": 22.7500, "lon": 90.3670, "elevation_m": 4},
    {"station_id": "41978", "station_name": "Chattogram (Patenga BMD)", "district": "Chattogram", "lat": 22.2670, "lon": 91.8170, "elevation_m": 6},
    {"station_id": "41992", "station_name": "Cox's Bazar BMD Observatory", "district": "Cox's Bazar", "lat": 21.4330, "lon": 91.9330, "elevation_m": 4},
    {"station_id": "41960", "station_name": "Patuakhali BMD Observatory", "district": "Patuakhali", "lat": 22.3330, "lon": 90.3330, "elevation_m": 3},
    {"station_id": "41946", "station_name": "Satkhira BMD Observatory", "district": "Satkhira", "lat": 22.7170, "lon": 89.0830, "elevation_m": 6},
    {"station_id": "41907", "station_name": "Ishwardi BMD Observatory", "district": "Pabna", "lat": 24.1330, "lon": 89.0500, "elevation_m": 14},
    {"station_id": "41929", "station_name": "Faridpur BMD Observatory", "district": "Faridpur", "lat": 23.6000, "lon": 89.8500, "elevation_m": 9},
    {"station_id": "41909", "station_name": "Tangail BMD Observatory", "district": "Tangail", "lat": 24.2500, "lon": 89.9330, "elevation_m": 12},
    {"station_id": "41858", "station_name": "Sayedpur BMD Observatory", "district": "Nilphamari", "lat": 25.7500, "lon": 88.9170, "elevation_m": 38},
    {"station_id": "41915", "station_name": "Srimangal BMD Observatory", "district": "Moulvibazar", "lat": 24.3000, "lon": 91.7330, "elevation_m": 23},
    {"station_id": "41941", "station_name": "Chandpur BMD Observatory", "district": "Chandpur", "lat": 23.2670, "lon": 90.7000, "elevation_m": 7},
    {"station_id": "41943", "station_name": "Feni BMD Observatory", "district": "Feni", "lat": 23.0330, "lon": 91.4170, "elevation_m": 8},
    {"station_id": "41951", "station_name": "Bhola BMD Observatory", "district": "Bhola", "lat": 22.6830, "lon": 90.6500, "elevation_m": 5},
    {"station_id": "41984", "station_name": "Khepupara BMD Observatory", "district": "Patuakhali", "lat": 21.9830, "lon": 90.2330, "elevation_m": 3},
    {"station_id": "41958", "station_name": "Mongla BMD Observatory", "district": "Bagerhat", "lat": 22.4670, "lon": 89.6000, "elevation_m": 4},
    {"station_id": "41926", "station_name": "Chuadanga BMD Observatory", "district": "Chuadanga", "lat": 23.6500, "lon": 88.8170, "elevation_m": 12},
    {"station_id": "41939", "station_name": "Madaripur BMD Observatory", "district": "Madaripur", "lat": 23.1670, "lon": 90.1830, "elevation_m": 7},
    {"station_id": "41953", "station_name": "Maijdee Court BMD Observatory", "district": "Noakhali", "lat": 22.8670, "lon": 91.1000, "elevation_m": 6},
    {"station_id": "41966", "station_name": "Rangamati BMD Observatory", "district": "Rangamati", "lat": 22.5330, "lon": 92.2000, "elevation_m": 63},
    {"station_id": "41998", "station_name": "Teknaf BMD Observatory", "district": "Cox's Bazar", "lat": 20.8670, "lon": 92.3000, "elevation_m": 5},
    {"station_id": "41974", "station_name": "Sitakunda BMD Observatory", "district": "Chattogram", "lat": 22.6170, "lon": 91.7000, "elevation_m": 7},
    {"station_id": "41964", "station_name": "Sandwip BMD Observatory", "district": "Chattogram", "lat": 22.4830, "lon": 91.4330, "elevation_m": 4},
    {"station_id": "41963", "station_name": "Hatiya BMD Observatory", "district": "Noakhali", "lat": 22.4330, "lon": 91.1000, "elevation_m": 4},
    {"station_id": "41989", "station_name": "Kutubdia BMD Observatory", "district": "Cox's Bazar", "lat": 21.8170, "lon": 91.8500, "elevation_m": 4},
    {"station_id": "41861", "station_name": "Rajarhat BMD Observatory", "district": "Kurigram", "lat": 25.8000, "lon": 89.5500, "elevation_m": 32},
    {"station_id": "41856", "station_name": "Dimla BMD Observatory", "district": "Nilphamari", "lat": 26.1330, "lon": 88.9330, "elevation_m": 38},
    {"station_id": "41931", "station_name": "Gopalganj BMD Observatory", "district": "Gopalganj", "lat": 23.0050, "lon": 89.8270, "elevation_m": 6},
]


def parse_gps_coordinates(raw: Optional[str]) -> Optional[Tuple[float, float]]:
    if not raw or not raw.strip():
        return None
    nums = [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", raw)]
    dirs = [d.upper() for d in re.findall(r"[NSEW]", raw, flags=re.IGNORECASE)]
    if len(nums) >= 2:
        lat, lon = nums[0], nums[1]
        if "S" in dirs and lat > 0:
            lat = -lat
        if "W" in dirs and lon > 0:
            lon = -lon
        if -90 <= lat <= 90 and -180 <= lon <= 180:
            return lat, lon
    return None


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2) ** 2
    )
    return round(r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 1)


def _nearest_station_to_lat_lon(lat: float, lon: float, match_basis: str) -> Dict[str, Any]:
    best = min(
        BANGLADESH_WEATHER_STATIONS,
        key=lambda st: haversine_km(lat, lon, st["lat"], st["lon"]),
    )
    dist = haversine_km(lat, lon, best["lat"], best["lon"])
    return {**best, "distance_km": dist, "match_basis": match_basis}


def find_nearest_weather_station(
    gps_coordinates: Optional[str] = None,
    district: Optional[str] = None,
    upazila: Optional[str] = None,
    division: Optional[str] = None,
) -> Dict[str, Any]:
    parsed = parse_gps_coordinates(gps_coordinates)
    if parsed:
        lat, lon = parsed
        return _nearest_station_to_lat_lon(lat, lon, "FIELD_GPS")

    resolved = resolve_location_coordinates(upazila=upazila, district=district, division=division)
    if resolved["lat"] is not None and resolved["lon"] is not None:
        basis = "UPAZILA_COORDS" if resolved["basis"] == "UPAZILA_COORDS" else "DISTRICT_CENTROID"
        return _nearest_station_to_lat_lon(resolved["lat"], resolved["lon"], basis)

    if district and district.strip():
        q = district.strip().lower()
        for st in BANGLADESH_WEATHER_STATIONS:
            if st["district"].lower() == q or q in st["station_name"].lower():
                return {**st, "distance_km": 0.0, "match_basis": "FARM_DISTRICT"}

    return {**BANGLADESH_WEATHER_STATIONS[0], "distance_km": 0.0, "match_basis": "DEFAULT_BANGLADESH_CENTER"}


def fetch_open_meteo_station(station: Dict[str, Any], timeout_sec: float = 6.0) -> Dict[str, Any]:
    url = (
        f"https://api.open-meteo.com/v1/forecast?latitude={station['lat']}&longitude={station['lon']}"
        "&current=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,rain,wind_speed_10m,surface_pressure,cloud_cover,shortwave_radiation,vapour_pressure_deficit"
        "&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,wind_speed_10m,vapour_pressure_deficit&past_days=1&forecast_days=4&timezone=Asia%2FDhaka"
    )
    try:
        with urllib.request.urlopen(url, timeout=timeout_sec) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        cur = payload.get("current", {})
        hourly = payload.get("hourly", {})
        times = hourly.get("time", []) or []
        temps = hourly.get("temperature_2m", []) or []
        rhs = hourly.get("relative_humidity_2m", []) or []
        dews = hourly.get("dew_point_2m", []) or []
        precips = hourly.get("precipitation", []) or []
        winds = hourly.get("wind_speed_10m", []) or []
        vpds = hourly.get("vapour_pressure_deficit", []) or []

        cur_time = str(cur.get("time") or "")
        cur_idx = times.index(cur_time) if cur_time in times else min(24, max(0, len(times) - 1))

        past_vals = [float(v) for v in precips[max(0, cur_idx - 23) : cur_idx + 1] if isinstance(v, (int, float))]
        rain_24h = round(sum(past_vals), 1) if past_vals else None

        forecast_72h: List[Dict[str, Any]] = []
        for i in range(cur_idx, min(len(times), cur_idx + 72)):
            forecast_72h.append(
                {
                    "time": times[i],
                    "temp_c": temps[i] if i < len(temps) else None,
                    "rh_pct": rhs[i] if i < len(rhs) else None,
                    "dew_point_c": dews[i] if i < len(dews) else None,
                    "rain_mm": precips[i] if i < len(precips) else None,
                    "wind_speed_kmh": winds[i] if i < len(winds) else None,
                    "vpd_kpa": vpds[i] if i < len(vpds) else None,
                }
            )

        return {
            "source": "OPEN_METEO_NEAREST_STATION",
            "observed_at": cur.get("time") or datetime.now(timezone.utc).isoformat(),
            "air_temp_c": cur.get("temperature_2m"),
            "relative_humidity_pct": cur.get("relative_humidity_2m"),
            "dew_point_c": cur.get("dew_point_2m"),
            "rainfall_current_mm": cur.get("precipitation"),
            "rainfall_24h_mm": rain_24h,
            "wind_speed_kmh": cur.get("wind_speed_10m"),
            "surface_pressure_hpa": cur.get("surface_pressure"),
            "cloud_cover_pct": cur.get("cloud_cover"),
            "solar_radiation_wm2": cur.get("shortwave_radiation"),
            "vpd_kpa": cur.get("vapour_pressure_deficit"),
            "forecast_72h_hours": forecast_72h,
            "raw_payload": json.dumps(cur),
        }
    except Exception:
        return {
            "source": "OFFLINE_UNAVAILABLE",
            "observed_at": datetime.now(timezone.utc).isoformat(),
            "air_temp_c": None,
            "relative_humidity_pct": None,
            "dew_point_c": None,
            "rainfall_current_mm": None,
            "rainfall_24h_mm": None,
            "wind_speed_kmh": None,
            "surface_pressure_hpa": None,
            "cloud_cover_pct": None,
            "solar_radiation_wm2": None,
            "vpd_kpa": None,
            "forecast_72h_hours": [],
            "raw_payload": None,
        }


def match_field_and_station_weather(
    field_air_temp_c: Optional[float],
    field_rh_pct: Optional[float],
    field_rainfall_mm: Optional[float],
    station_obs: Dict[str, Any],
) -> Dict[str, Any]:
    if station_obs.get("source") == "OFFLINE_UNAVAILABLE" or station_obs.get("air_temp_c") is None:
        return {
            "match_status": "STATION_OFFLINE",
            "air_temp_delta_c": None,
            "humidity_delta_pct": None,
            "dew_point_margin_c": None,
            "effective_rainfall_24h_mm": field_rainfall_mm,
            "rainfall_source": "FIELD_GAUGE" if field_rainfall_mm is not None else "MISSING",
            "flags": ["STATION_FEED_UNAVAILABLE"],
            "summary": "Nearest station unreachable offline; using local laptop telemetry only.",
        }

    flags: List[str] = []
    st_t = float(station_obs["air_temp_c"])
    st_rh = float(station_obs["relative_humidity_pct"])
    st_dp = station_obs.get("dew_point_c")
    st_rain24 = station_obs.get("rainfall_24h_mm")
    st_wind = station_obs.get("wind_speed_kmh")

    t_delta = round(field_air_temp_c - st_t, 1) if field_air_temp_c is not None else None
    rh_delta = round(field_rh_pct - st_rh, 1) if field_rh_pct is not None else None
    ref_t = field_air_temp_c if field_air_temp_c is not None else st_t
    dp_margin = round(ref_t - float(st_dp), 1) if st_dp is not None else None

    eff_rain = field_rainfall_mm if field_rainfall_mm is not None else st_rain24
    rain_src = (
        "FIELD_GAUGE"
        if field_rainfall_mm is not None
        else ("NEAREST_WEATHER_STATION" if st_rain24 is not None else "MISSING")
    )

    if field_rainfall_mm is None and st_rain24 is not None:
        flags.append("STATION_RAINFALL_SUPPLEMENTED")
    if dp_margin is not None and dp_margin <= 2.0:
        flags.append("ACTIVE_DEW_CONDENSATION_RISK")
    if st_wind is not None and float(st_wind) >= 15.0:
        flags.append("HIGH_SPORE_DISPERSAL_WIND")

    status = "MATCHED_NOMINAL"
    if t_delta is None and rh_delta is None:
        status = "STATION_ONLY_NO_LOCAL_SHT41"
        flags.append("LOCAL_SHT41_NOT_COLLECTED")
    else:
        if t_delta is not None and abs(t_delta) >= 4.0:
            status = "POSSIBLE_SENSOR_BIAS"
            flags.append("SENSOR_TEMP_DISCREPANCY_CHECK_SHADING")
        elif t_delta is not None and abs(t_delta) >= 2.0:
            status = "MICROCLIMATE_DIVERGENCE"
            flags.append("CANOPY_THERMAL_ELEVATION" if t_delta > 0 else "CANOPY_EVAPORATIVE_COOLING")
        if rh_delta is not None and abs(rh_delta) >= 8.0:
            if status == "MATCHED_NOMINAL":
                status = "MICROCLIMATE_DIVERGENCE"
            flags.append("ELEVATED_CANOPY_HUMIDITY_MICROCLIMATE" if rh_delta > 0 else "DRIER_CANOPY_THAN_STATION")

    return {
        "match_status": status,
        "air_temp_delta_c": t_delta,
        "humidity_delta_pct": rh_delta,
        "dew_point_margin_c": dp_margin,
        "effective_rainfall_24h_mm": eff_rain,
        "rainfall_source": rain_src,
        "flags": flags,
        "summary": f"Matched local laptop telemetry vs station ({status}, ΔT={t_delta}°C, ΔRH={rh_delta}%).",
    }


def _onset_window(idx: int) -> str:
    if idx <= 6:
        return "IMMEDIATE"
    if idx <= 24:
        return "WITHIN_12_24H"
    if idx <= 48:
        return "WITHIN_24_48H"
    return "WITHIN_48_72H"


def analyze_favourable_and_upcoming_threats(
    crop: Any,
    forecast_72h_hours: List[Dict[str, Any]],
    station_obs: Dict[str, Any],
    air_temp_c: Optional[float] = None,
    rh_pct: Optional[float] = None,
    moisture_pct: Optional[float] = None,
) -> Dict[str, Any]:
    if station_obs.get("source") == "OFFLINE_UNAVAILABLE" and not forecast_72h_hours:
        return {
            "overall_condition_status": "STATION_OFFLINE",
            "favourable_indicators": [],
            "unfavourable_stressors": ["Nearest weather station offline; 72h forecast trace unavailable."],
            "forecast_72h_hours": [],
            "upcoming_threats": [],
            "summary": "Weather station offline; connect laptop to sync upcoming 72h threat forecast.",
        }

    favourable: List[str] = []
    stressors: List[str] = []
    eff_temp = air_temp_c if air_temp_c is not None else station_obs.get("air_temp_c")
    eff_rh = rh_pct if rh_pct is not None else station_obs.get("relative_humidity_pct")

    if eff_temp is not None:
        if crop.air_temp_min <= eff_temp <= crop.air_temp_max:
            favourable.append(f"Air temperature ({eff_temp}°C) is within {crop.name} optimal range ({crop.air_temp_min}-{crop.air_temp_max}°C).")
        else:
            stressors.append(f"Air temperature ({eff_temp}°C) is outside {crop.name} optimal envelope ({crop.air_temp_min}-{crop.air_temp_max}°C).")

    if eff_rh is not None:
        if eff_rh < crop.rh_conducive_pct:
            favourable.append(f"Relative humidity ({eff_rh}%) is below foliar sporulation threshold (< {crop.rh_conducive_pct}%).")
        else:
            stressors.append(f"Relative humidity ({eff_rh}%) meets/exceeds disease-conducive threshold (>= {crop.rh_conducive_pct}%).")

    if moisture_pct is not None:
        if crop.moisture_min <= moisture_pct <= crop.moisture_max:
            favourable.append(f"Root-zone soil moisture ({moisture_pct}%) is favourable for {crop.name}.")
        else:
            stressors.append(f"Root-zone soil moisture ({moisture_pct}%) is outside {crop.moisture_min}-{crop.moisture_max}% target.")

    wetness_hours: List[Tuple[int, Dict[str, Any]]] = []
    rain_hours: List[Tuple[int, Dict[str, Any]]] = []
    heat_hours: List[Tuple[int, Dict[str, Any]]] = []
    cold_hours: List[Tuple[int, Dict[str, Any]]] = []

    for idx, h in enumerate(forecast_72h_hours):
        t = h.get("temp_c")
        rh = h.get("rh_pct")
        dp = h.get("dew_point_c")
        rain = h.get("rain_mm") or 0.0
        vpd = h.get("vpd_kpa") or 0.0
        spread = (t - dp) if (t is not None and dp is not None) else None

        if t is not None and 12 <= t <= 32 and ((rh is not None and rh >= crop.rh_conducive_pct) or (spread is not None and spread <= 2.0)):
            wetness_hours.append((idx, h))
        if rain >= 0.5:
            rain_hours.append((idx, h))
        if (t is not None and t > crop.air_temp_max + 1.5) or vpd >= 2.2:
            heat_hours.append((idx, h))
        if t is not None and t < crop.air_temp_min - 1.0:
            cold_hours.append((idx, h))

    threats: List[Dict[str, Any]] = []
    if len(wetness_hours) >= 3:
        first_idx, first_h = wetness_hours[0]
        sev = "Very High" if len(wetness_hours) >= 18 else ("High" if len(wetness_hours) >= 10 else "Moderate")
        threats.append(
            {
                "id": "THREAT-LEAF-WETNESS",
                "title": "Upcoming Fungal / Oomycete Sporulation & Leaf-Wetness Threat",
                "category": "LEAF_WETNESS",
                "onset_window": _onset_window(first_idx),
                "severity": sev,
                "conducive_hours": len(wetness_hours),
                "peak_hour_iso": first_h.get("time"),
                "trigger_summary": f"Forecast predicts {len(wetness_hours)}h over next 72h with RH >= {crop.rh_conducive_pct}% or dew margin <= 2°C.",
                "recommended_action": "Scout lower canopy leaves early morning and avoid late-evening overhead irrigation.",
            }
        )

    total_rain = round(sum((h.get("rain_mm") or 0.0) for h in forecast_72h_hours), 1)
    if total_rain >= 5.0 or len(rain_hours) >= 3:
        first_idx = rain_hours[0][0] if rain_hours else 24
        sev = "Very High" if total_rain >= 25.0 else ("High" if total_rain >= 12.0 else "Moderate")
        threats.append(
            {
                "id": "THREAT-RAIN-SPLASH",
                "title": "Upcoming Rain-Splash Dispersal & Waterlogging Threat",
                "category": "RAIN_SPLASH",
                "onset_window": _onset_window(first_idx),
                "severity": sev,
                "conducive_hours": len(rain_hours),
                "peak_hour_iso": rain_hours[0][1].get("time") if rain_hours else None,
                "trigger_summary": f"Forecast predicts {total_rain} mm rainfall across {len(rain_hours)} wet hour(s) in next 72h.",
                "recommended_action": "Clear drainage furrows and check leaf margins for bacterial blight/rot spread post-rain.",
            }
        )

    if len(heat_hours) >= 4:
        first_idx, first_h = heat_hours[0]
        threats.append(
            {
                "id": "THREAT-HEAT-VPD",
                "title": "Upcoming Heat & High VPD Stress Window",
                "category": "HEAT_VPD_STRESS",
                "onset_window": _onset_window(first_idx),
                "severity": "High" if len(heat_hours) >= 12 else "Moderate",
                "conducive_hours": len(heat_hours),
                "peak_hour_iso": first_h.get("time"),
                "trigger_summary": f"{len(heat_hours)}h exceed {crop.air_temp_max}°C or VPD >= 2.2 kPa.",
                "recommended_action": "Inspect midday MLX90640 leaf thermal delta and schedule morning irrigation.",
            }
        )

    if len(cold_hours) >= 4:
        first_idx, first_h = cold_hours[0]
        threats.append(
            {
                "id": "THREAT-COLD-CHILL",
                "title": "Upcoming Cold Night / Chilling Injury Window",
                "category": "COLD_STRESS",
                "onset_window": _onset_window(first_idx),
                "severity": "High" if len(cold_hours) >= 14 else "Moderate",
                "conducive_hours": len(cold_hours),
                "peak_hour_iso": first_h.get("time"),
                "trigger_summary": f"{len(cold_hours)}h fall below {crop.air_temp_min}°C crop minimum.",
                "recommended_action": "Protect seedlings and check dawn dew wetness.",
            }
        )

    status = "FAVOURABLE_LOW_THREAT"
    if any(t["severity"] in ("Very High", "High") for t in threats):
        status = "HIGH_THREAT_IMMINENT"
    elif threats:
        status = "CONDUCIVE_WATCH"
    elif len(stressors) >= 2:
        status = "STRESS_ALERT"

    summary = (
        f"Detected {len(threats)} upcoming 72h threat(s) for {crop.name}: "
        + "; ".join(f"{t['title']} ({t['onset_window']})" for t in threats)
        if threats
        else f"Current & 72h forecast station conditions look broadly favourable for {crop.name}."
    )

    return {
        "overall_condition_status": status,
        "favourable_indicators": favourable,
        "unfavourable_stressors": stressors,
        "forecast_72h_hours": forecast_72h_hours,
        "upcoming_threats": threats,
        "summary": summary,
    }


def detect_combined_abnormalities(
    crop: Any,
    model_pred: Dict[str, Any],
    soil: Dict[str, Any],
    spectral: Dict[str, Any],
    abnormal_tissue_pct: Optional[float],
    air_temp_c: Optional[float],
    rh_pct: Optional[float],
    moisture_pct: Optional[float],
    soil_ph: Optional[float],
    soil_ec_dsm: Optional[float],
    weather_bundle: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    items: List[Dict[str, Any]] = []

    if model_pred.get("status") == "MODEL_NOT_TRAINED":
        items.append(
            {
                "source": "DEVICE_MODEL",
                "source_label": "Device AI Model",
                "title": f"Crop Classifier Weights Not Loaded ({crop.name})",
                "severity": "Info",
                "measured_value": "MODEL NOT TRAINED",
                "detail": "Disease probability withheld until expert-verified weights are trained.",
            }
        )
    if abnormal_tissue_pct is not None and abnormal_tissue_pct >= 3.0:
        items.append(
            {
                "source": "OPTICAL_THERMAL",
                "source_label": "Device Camera / HSV Segmentation",
                "title": "Abnormal Leaf Tissue (Chlorosis + Necrosis)",
                "severity": "Critical" if abnormal_tissue_pct >= 25 else ("High" if abnormal_tissue_pct >= 12 else "Moderate"),
                "measured_value": f"{abnormal_tissue_pct}% abnormal area",
                "detail": "Measured via colorimetric HSV segmentation.",
            }
        )
    if spectral.get("green_red_ratio") is not None and spectral["green_red_ratio"] < 1.25:
        items.append(
            {
                "source": "DEVICE_SENSOR",
                "source_label": "AS7341 Multispectral Sensor",
                "title": "Reduced Green/Red Reflectance Ratio (555/680nm)",
                "severity": "High" if spectral["green_red_ratio"] < 1.0 else "Moderate",
                "measured_value": f"555/680nm = {spectral['green_red_ratio']}",
                "detail": "Lower ratio indicates declining chlorophyll reflectance.",
            }
        )
    if soil["moisture_status"] not in ("OPTIMAL", "NOT_MEASURED"):
        items.append(
            {
                "source": "DEVICE_SENSOR",
                "source_label": "ESP32 Soil Moisture",
                "title": f"Soil Moisture Abnormality ({soil['moisture_status']})",
                "severity": "Moderate",
                "measured_value": f"{moisture_pct}%",
                "detail": f"Expected {crop.moisture_min}-{crop.moisture_max}%.",
            }
        )
    if soil["salinity_status"] not in ("LOW_SALINITY_NORMAL", "NOT_MEASURED"):
        items.append(
            {
                "source": "DEVICE_SENSOR",
                "source_label": "ESP32 Soil EC Probe",
                "title": f"Soil Salinity Stress ({soil['salinity_status']})",
                "severity": "Critical" if soil["salinity_status"] == "HIGH_SALINITY_STRESS" else "Moderate",
                "measured_value": f"{soil_ec_dsm} dS/m",
                "detail": soil["ec_disclaimer"],
            }
        )
    if soil["ph_status"] not in ("OPTIMAL", "NOT_MEASURED"):
        items.append(
            {
                "source": "DEVICE_SENSOR",
                "source_label": "ESP32 Soil pH Probe",
                "title": f"Soil pH Limitation ({soil['ph_status']})",
                "severity": "Moderate",
                "measured_value": f"{soil_ph} pH",
                "detail": f"Expected {crop.ph_min}-{crop.ph_max} pH.",
            }
        )
    if soil["disease_conducive_env"]:
        items.append(
            {
                "source": "DEVICE_SENSOR",
                "source_label": "ESP32 SHT41 Microclimate",
                "title": "Disease-Conducive Canopy Humidity on Device",
                "severity": "High",
                "measured_value": f"{rh_pct}% RH (Air {air_temp_c}°C)",
                "detail": f"Exceeds >= {crop.rh_conducive_pct}% conducive threshold.",
            }
        )

    if weather_bundle:
        mc = weather_bundle["match_comparison"]
        st = weather_bundle["station"]
        if mc["match_status"] in ("MICROCLIMATE_DIVERGENCE", "POSSIBLE_SENSOR_BIAS"):
            items.append(
                {
                    "source": "WEATHER_STATION",
                    "source_label": f"BMD Station {st['station_id']}",
                    "title": f"Microclimate Divergence vs Station ({mc['match_status']})",
                    "severity": "High" if mc["match_status"] == "POSSIBLE_SENSOR_BIAS" else "Moderate",
                    "measured_value": f"ΔT {mc['air_temp_delta_c']}°C · ΔRH {mc['humidity_delta_pct']}%",
                    "detail": mc["summary"],
                }
            )
        if "ACTIVE_DEW_CONDENSATION_RISK" in mc.get("flags", []):
            items.append(
                {
                    "source": "WEATHER_STATION",
                    "source_label": f"BMD Station {st['station_id']}",
                    "title": "Active Dew Condensation / Leaf-Wetness Risk",
                    "severity": "High",
                    "measured_value": f"Dew margin {mc['dew_point_margin_c']}°C",
                    "detail": "Station dew-point spread <= 2.0°C promotes foliar infection.",
                }
            )
        fs = weather_bundle.get("forecast_summary") or {}
        for th in fs.get("upcoming_threats", []):
            items.append(
                {
                    "source": "UPCOMING_FORECAST",
                    "source_label": f"72h Forecast ({st['station_name']})",
                    "title": f"{th['title']} [{th['onset_window']}]",
                    "severity": "Critical" if th["severity"] == "Very High" else th["severity"],
                    "measured_value": f"{th['conducive_hours']}h window",
                    "detail": th["trigger_summary"] + " " + th["recommended_action"],
                }
            )

    return items

