import json
from dataclasses import dataclass
from typing import Dict, List, Optional

PHYSICAL_BOUNDS = {
    "airTempC": (-10.0, 65.0, "°C", "SHT41-AIR-TEMP"),
    "relativeHumidityPct": (0.0, 100.0, "%", "SHT41-AIR-RH"),
    "soilTempC": (-5.0, 60.0, "°C", "DS18B20-SOIL-TEMP"),
    "soilMoisturePct": (0.0, 100.0, "%", "CAP-MOIST-V2"),
    "soilPh": (2.5, 10.5, "pH", "SOIL-PH-PROBE"),
    "soilEcDsM": (0.0, 20.0, "dS/m", "SOIL-EC-PROBE"),
}


@dataclass
class ParsedEsp32Packet:
    timestamp: Optional[str]
    firmware: Optional[str]
    air_temp_c: Optional[float]
    relative_humidity_pct: Optional[float]
    soil_temp_c: Optional[float]
    soil_moisture_pct: Optional[float]
    soil_ph: Optional[float]
    soil_ec_dsm: Optional[float]
    spectral: Optional[Dict[str, float]]
    quality_flags: Dict[str, str]
    warnings: List[str]


def _num(val) -> Optional[float]:
    if val is None or isinstance(val, bool):
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def parse_esp32_json_line(line: str) -> ParsedEsp32Packet:
    raw = json.loads(line.strip())
    if not isinstance(raw, dict):
        raise ValueError("ESP32 packet must be JSON object")

    sht = raw.get("sht41") or {}
    ds = raw.get("ds18b20") or {}
    soil = raw.get("soil") or {}

    vals = {
        "airTempC": _num(sht.get("t", raw.get("airTempC"))),
        "relativeHumidityPct": _num(sht.get("rh", raw.get("relativeHumidityPct"))),
        "soilTempC": _num(ds.get("t", raw.get("soilTempC"))),
        "soilMoisturePct": _num(soil.get("moist", raw.get("soilMoisturePct"))),
        "soilPh": _num(soil.get("ph", raw.get("soilPh"))),
        "soilEcDsM": _num(soil.get("ec", raw.get("soilEcDsM"))),
    }

    flags: Dict[str, str] = {}
    warnings: List[str] = []
    for k, v in vals.items():
        lo, hi, unit, _ = PHYSICAL_BOUNDS[k]
        if v is None:
            flags[k] = "MISSING_SENSOR"
            warnings.append(f"{k}: DISCONNECTED")
        elif v < lo or v > hi:
            flags[k] = "OUT_OF_RANGE"
            warnings.append(f"{k}: {v} {unit} out of bounds [{lo}, {hi}]")
        else:
            flags[k] = "VALID"

    spec = raw.get("as7341") or raw.get("spectral")
    spectral_clean = None
    if isinstance(spec, dict):
        spectral_clean = {k: float(v) for k, v in spec.items() if _num(v) is not None}

    return ParsedEsp32Packet(
        timestamp=raw.get("ts"),
        firmware=raw.get("fw"),
        air_temp_c=vals["airTempC"],
        relative_humidity_pct=vals["relativeHumidityPct"],
        soil_temp_c=vals["soilTempC"],
        soil_moisture_pct=vals["soilMoisturePct"],
        soil_ph=vals["soilPh"],
        soil_ec_dsm=vals["soilEcDsM"],
        spectral=spectral_clean,
        quality_flags=flags,
        warnings=warnings,
    )


class Esp32SerialClient:
    """Wrapper around pyserial for ESP32-WROOM-32 USB serial acquisition."""

    def __init__(self):
        self.ser = None
        self.port_name: Optional[str] = None

    def connect(self, port: str, baudrate: int = 115200) -> bool:
        import serial  # type: ignore

        self.ser = serial.Serial(port, baudrate=baudrate, timeout=1.5)
        self.port_name = port
        return True

    def disconnect(self) -> None:
        if self.ser is not None:
            self.ser.close()
            self.ser = None
            self.port_name = None

    def read_packet(self) -> Optional[ParsedEsp32Packet]:
        if self.ser is None:
            return None
        line = self.ser.readline().decode("utf-8", errors="replace").strip()
        if not line:
            return None
        return parse_esp32_json_line(line)
