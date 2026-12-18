import math
from typing import Dict, List, Optional


def compute_thermal_stats(matrix: List[float], ambient_c: Optional[float] = None) -> Dict:
    vals = [float(x) for x in matrix if x is not None and math.isfinite(float(x))]
    if not vals:
        raise ValueError("Thermal matrix is empty")
    mn = min(vals)
    mx = max(vals)
    mean = sum(vals) / len(vals)
    var = sum((x - mean) ** 2 for x in vals) / len(vals)
    std = math.sqrt(var)
    thresh = round(mean + max(1.2, 2.0 * std), 2)
    anomalies = sum(1 for x in vals if x >= thresh)
    return {
        "min_c": round(mn, 2),
        "max_c": round(mx, 2),
        "mean_c": round(mean, 2),
        "std_c": round(std, 2),
        "anomaly_threshold_c": thresh,
        "anomaly_pixels": anomalies,
        "delta_ambient_c": round(mean - ambient_c, 2) if ambient_c is not None else None,
    }
