from dataclasses import dataclass
from typing import Dict, List, Optional


@dataclass
class CropThresholds:
    name: str
    ph_min: float
    ph_max: float
    ec_optimal_max: float
    ec_high_salinity: float
    moisture_min: float
    moisture_max: float
    soil_temp_min: float
    soil_temp_max: float
    air_temp_min: float
    air_temp_max: float
    rh_conducive_pct: float


BANGLADESH_CROP_DEFAULTS: Dict[str, CropThresholds] = {
    "Rice (Boro - BRRI dhan28/29)": CropThresholds("Rice (Boro)", 5.5, 6.8, 2.0, 3.0, 65.0, 95.0, 18.0, 32.0, 20.0, 34.0, 85.0),
    "Tomato (BARI Tomato-14)": CropThresholds("Tomato", 5.8, 6.8, 2.5, 3.5, 50.0, 75.0, 16.0, 28.0, 18.0, 30.0, 80.0),
    "Potato (Diamant)": CropThresholds("Potato", 5.2, 6.4, 1.7, 2.5, 55.0, 78.0, 14.0, 24.0, 15.0, 26.0, 82.0),
    "Brinjal (BARI Begun-8)": CropThresholds("Brinjal", 5.5, 6.8, 1.8, 2.8, 50.0, 75.0, 18.0, 30.0, 20.0, 34.0, 80.0),
}


def assess_soil_and_environment(
    crop: CropThresholds,
    air_temp_c: Optional[float],
    rh_pct: Optional[float],
    soil_temp_c: Optional[float],
    moisture_pct: Optional[float],
    soil_ph: Optional[float],
    soil_ec_dsm: Optional[float],
    rainfall_mm: Optional[float],
) -> Dict:
    warnings: List[str] = []
    if rainfall_mm is None:
        warnings.append("MISSING_RAINFALL_DATA: Rainfall unrecorded (never assumed to be 0 mm).")

    severities: List[int] = []
    if moisture_pct is None:
        warnings.append("Soil moisture missing.")
        moisture_status = "NOT_MEASURED"
    elif moisture_pct < crop.moisture_min:
        moisture_status = "MOISTURE_DEFICIT"
        severities.append(min(100, int(30 + (crop.moisture_min - moisture_pct) * 2.5)))
    elif moisture_pct > crop.moisture_max:
        moisture_status = "EXCESS_MOISTURE"
        severities.append(min(100, int(30 + (moisture_pct - crop.moisture_max) * 3.0)))
    else:
        moisture_status = "OPTIMAL"
        severities.append(5)

    if soil_ec_dsm is None:
        warnings.append("Soil EC missing.")
        salinity_status = "NOT_MEASURED"
    elif soil_ec_dsm >= crop.ec_high_salinity:
        salinity_status = "HIGH_SALINITY_STRESS"
        severities.append(min(100, int(65 + (soil_ec_dsm - crop.ec_high_salinity) * 18)))
    elif soil_ec_dsm > crop.ec_optimal_max:
        salinity_status = "MODERATE_SALINITY"
        severities.append(42)
    else:
        salinity_status = "LOW_SALINITY_NORMAL"
        severities.append(5)

    if soil_ph is None:
        warnings.append("Soil pH missing.")
        ph_status = "NOT_MEASURED"
    elif soil_ph < crop.ph_min:
        ph_status = "ACIDIC_LIMITATION"
        severities.append(min(100, int(30 + (crop.ph_min - soil_ph) * 35)))
    elif soil_ph > crop.ph_max:
        ph_status = "ALKALINE_LIMITATION"
        severities.append(min(100, int(30 + (soil_ph - crop.ph_max) * 35)))
    else:
        ph_status = "OPTIMAL"
        severities.append(5)

    conducive = rh_pct is not None and rh_pct >= crop.rh_conducive_pct
    stress_score = int(max(severities) * 0.6 + (sum(severities) / len(severities)) * 0.4) if severities else 0

    return {
        "soil_stress_score": stress_score,
        "moisture_status": moisture_status,
        "salinity_status": salinity_status,
        "ph_status": ph_status,
        "disease_conducive_env": conducive,
        "missing_warnings": warnings,
        "ec_disclaimer": "Bulk Soil EC (dS/m) reflects soluble ion salinity only; it does NOT measure N, P, or K concentrations.",
    }
