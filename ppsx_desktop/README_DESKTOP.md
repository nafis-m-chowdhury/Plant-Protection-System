# PPS-X Offline Desktop Software (Python 3 + PySide6)

## Installation
```bash
cd ppsx_desktop
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

## Run Desktop Application
```bash
python main.py
```

## Run Offline Unit Tests
```bash
python -m unittest discover -s tests -v
```

## Hardware Setup
1. Flash `hardware/ppsx_esp32_firmware/ppsx_esp32_firmware.ino` onto your **ESP32-WROOM-32 DevKit V1**.
2. Connect the ESP32 via USB serial (115200 baud), USB digital microscope via UVC, and MLX90640 via USB/I2C bridge directly to your laptop.
3. No AI models run on the ESP32; all storage, imaging, risk synthesis, and PDF reporting execute offline on the laptop.
