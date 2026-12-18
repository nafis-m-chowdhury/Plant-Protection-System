# PPS-X — Plant Protection System X

Offline-first, laptop-centered AI plant disease diagnostic, pest identification, microscopy, multispectral, thermal, and soil assessment platform tailored for crops cultivated in Bangladesh.

## Architecture Overview
- **Laptop Central Intelligence Unit (`server.ts`, `server/db.ts`, `src/core/*`)**: Performs all SQLite storage (`data/ppsx.db`), disk image archiving (`data/images/`), HSV tissue segmentation, soil/environmental reference matching, spectral/thermal computation, risk synthesis, expert verification, and PDF/CSV report generation (`server/pdfReport.ts`).
- **ESP32-WROOM-32 Acquisition Node**: Collects SHT41, DS3231, DS18B20, capacitive soil moisture, soil pH, soil EC, and AS7341 10-channel optical spectral data over USB-CDC Serial (`115200` baud, JSON format specified in `config/ppsx_config.json` and `src/core/esp32Protocol.ts`). No ML inference runs on the ESP32.
- **USB Digital Microscope & MLX90640 Thermal**: Connects directly to the laptop via UVC (`getUserMedia`) or file/matrix import.

## Scientific Integrity Guarantees
1. Disconnected sensors display `DISCONNECTED` — sensor readings are never fabricated.
2. Untrained crop-specific models display `MODEL NOT TRAINED` — probabilities are never invented.
3. Classification confidence is never conflated with colorimetric abnormal tissue area (%).
4. AS7341 spectral channels report optical counts/ratios only; chlorophyll estimation requires an active SPAD calibration curve.
5. Soil EC (dS/m) evaluates salinity stress and is never interpreted as NPK or individual nutrient concentration.
6. Missing rainfall data is flagged (`MISSING_RAINFALL_DATA`) and never treated as `0 mm`.
7. Unverified AI predictions are blocked from ground-truth training splits; dataset splitting groups by Farm/Field ID to prevent leakage.

## Running Locally
```bash
npm install
npm test        # Runs node:test unit suite (src/core/ppsx.test.ts)
npm run dev     # Starts Express + SQLite + Vite on http://localhost:3000
npm run build   # Production build
```
