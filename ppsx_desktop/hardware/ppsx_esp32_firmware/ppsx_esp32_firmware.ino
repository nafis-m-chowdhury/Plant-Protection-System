/*
 * PPS-X ESP32-WROOM-32 DevKit V1 Sensor Acquisition Firmware
 * Architecture: Acquisition ONLY — zero AI/ML inference on microcontroller.
 * Transport: USB-CDC Serial @ 115200 baud, newline-delimited JSON (PPSX-SERIAL-V1).
 *
 * Sensors:
 * - SHT41 (I2C 0x44): Air Temp (C) & Relative Humidity (%)
 * - DS3231 (I2C 0x68): Real-Time Clock ISO-8601 UTC
 * - DS18B20 (1-Wire GPIO 4): Soil Temperature (C)
 * - Capacitive Soil Moisture (ADC1 GPIO 34)
 * - Soil pH Probe (ADC1 GPIO 35 / RS485 bridge)
 * - Soil EC Probe (ADC1 GPIO 32 / RS485 bridge)
 * - AS7341 10-Channel Multispectral Sensor (I2C 0x39)
 */

#include <Wire.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <Adafruit_SHT4x.h>
#include <Adafruit_AS7341.h>
#include <RTClib.h>

#define ONE_WIRE_BUS 4
#define PIN_MOISTURE 34
#define PIN_PH       35
#define PIN_EC       32
#define LED_ILLUM    25

OneWire oneWire(ONE_WIRE_BUS);
DallasTemperature ds18b20(&oneWire);
Adafruit_SHT4x sht41;
Adafruit_AS7341 as7341;
RTC_DS3231 rtc;

bool hasSht41 = false;
bool hasAs7341 = false;
bool hasRtc = false;

void setup() {
  Serial.begin(115200);
  Wire.begin();
  pinMode(LED_ILLUM, OUTPUT);
  digitalWrite(LED_ILLUM, HIGH); // Controlled illumination

  ds18b20.begin();
  hasSht41 = sht41.begin();
  if (hasSht41) {
    sht41.setPrecision(SHT4X_HIGH_PRECISION);
  }
  hasAs7341 = as7341.begin();
  if (hasAs7341) {
    as7341.setATIME(100);
    as7341.setASTEP(999);
    as7341.setGain(AS7341_GAIN_256X);
  }
  hasRtc = rtc.begin();
}

void loop() {
  char tsBuf[25] = "1970-01-01T00:00:00Z";
  if (hasRtc) {
    DateTime now = rtc.now();
    snprintf(tsBuf, sizeof(tsBuf), "%04d-%02d-%02dT%02d:%02d:%02dZ",
             now.year(), now.month(), now.day(), now.hour(), now.minute(), now.second());
  }

  sensors_event_t humidity, temp;
  String airTStr = "null", rhStr = "null";
  if (hasSht41 && sht41.getEvent(&humidity, &temp)) {
    airTStr = String(temp.temperature, 2);
    rhStr = String(humidity.relative_humidity, 2);
  }

  ds18b20.requestTemperatures();
  float soilT = ds18b20.getTempCByIndex(0);
  String soilTStr = (soilT > -50.0 && soilT < 85.0) ? String(soilT, 2) : "null";

  // Calibrate linear slope/offset against reference laboratory standards before deployment
  int rawMoist = analogRead(PIN_MOISTURE);
  float moistPct = constrain(map(rawMoist, 3200, 1200, 0, 1000) / 10.0, 0.0, 100.0);

  int rawPh = analogRead(PIN_PH);
  float soilPh = 7.0 + ((1650.0 - (rawPh * 3300.0 / 4095.0)) / 180.0);

  int rawEc = analogRead(PIN_EC);
  float soilEc = max(0.0f, (rawEc * 3.3f / 4095.0f) * 2.2f);

  Serial.print("{\"ts\":\"");
  Serial.print(tsBuf);
  Serial.print("\",\"fw\":\"ppsx-esp32-1.2.0\",\"sht41\":{\"t\":");
  Serial.print(airTStr);
  Serial.print(",\"rh\":");
  Serial.print(rhStr);
  Serial.print("},\"ds18b20\":{\"t\":");
  Serial.print(soilTStr);
  Serial.print("},\"soil\":{\"moist\":");
  Serial.print(moistPct, 1);
  Serial.print(",\"ph\":");
  Serial.print(soilPh, 2);
  Serial.print(",\"ec\":");
  Serial.print(soilEc, 2);
  Serial.print("}");

  if (hasAs7341 && as7341.readAllChannels()) {
    Serial.print(",\"as7341\":{\"f1\":");
    Serial.print(as7341.getChannel(AS7341_CHANNEL_415nm_F1));
    Serial.print(",\"f2\":");
    Serial.print(as7341.getChannel(AS7341_CHANNEL_445nm_F2));
    Serial.print(",\"f3\":");
    Serial.print(as7341.getChannel(AS7341_CHANNEL_480nm_F3));
    Serial.print(",\"f4\":");
    Serial.print(as7341.getChannel(AS7341_CHANNEL_515nm_F4));
    Serial.print(",\"f5\":");
    Serial.print(as7341.getChannel(AS7341_CHANNEL_555nm_F5));
    Serial.print(",\"f6\":");
    Serial.print(as7341.getChannel(AS7341_CHANNEL_590nm_F6));
    Serial.print(",\"f7\":");
    Serial.print(as7341.getChannel(AS7341_CHANNEL_630nm_F7));
    Serial.print(",\"f8\":");
    Serial.print(as7341.getChannel(AS7341_CHANNEL_680nm_F8));
    Serial.print(",\"clr\":");
    Serial.print(as7341.getChannel(AS7341_CHANNEL_CLEAR));
    Serial.print(",\"nir\":");
    Serial.print(as7341.getChannel(AS7341_CHANNEL_NIR));
    Serial.print("}");
  }
  Serial.println("}");
  delay(2000);
}
