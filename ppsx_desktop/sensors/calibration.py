from dataclasses import dataclass
from typing import Optional


@dataclass
class CalibrationCurve:
    sensor_id: str
    parameter: str
    reference_instrument: str
    slope: float
    intercept: float
    r_squared: Optional[float]
    status: str  # CALIBRATED | UNCALIBRATED

    def apply(self, raw_value: float) -> float:
        return self.slope * raw_value + self.intercept
