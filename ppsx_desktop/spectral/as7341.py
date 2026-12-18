from typing import Dict, Optional


def analyze_as7341_channels(
    channels: Optional[Dict[str, float]],
    spad_slope: Optional[float] = None,
    spad_intercept: Optional[float] = None,
    spad_calibrated: bool = False,
) -> Dict:
    if not channels:
        return {
            "has_data": False,
            "spad_calibrated": False,
            "estimated_spad": None,
            "green_red_ratio": None,
            "nir_red_edge_ratio": None,
            "note": "AS7341 sensor DISCONNECTED.",
        }

    f5 = float(channels.get("f5", 0.0))
    f8 = float(channels.get("f8", 0.0))
    nir = float(channels.get("nir", 0.0))

    green_red = round(f5 / f8, 3) if f8 > 0 else None
    nir_red = round(nir / f8, 3) if f8 > 0 else None

    est_spad = None
    note = "Reported strictly as AS7341 optical spectral counts. Chlorophyll estimation disabled until calibrated against a SPAD meter."
    if spad_calibrated and spad_slope is not None and spad_intercept is not None and nir_red is not None:
        est_spad = round(max(0.0, min(80.0, spad_slope * nir_red + spad_intercept)), 1)
        note = f"SPAD-equivalent index ({est_spad}) derived from active SPAD calibration curve."

    return {
        "has_data": True,
        "spad_calibrated": spad_calibrated,
        "estimated_spad": est_spad,
        "green_red_ratio": green_red,
        "nir_red_edge_ratio": nir_red,
        "note": note,
    }
