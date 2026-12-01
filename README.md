# ESP32S3_Integrated — Wi-Fi + GPS/GNSS + MPU6050 on one ESP32-S3 board

Three hardware tests running at the same time on the Waveshare
ESP32-S3-SIM7670G-4G-EN, each in its own FreeRTOS task, with their
serial output kept line-by-line intact.

| Module | What it does |
|---|---|
| Wi-Fi (`module_wifi.cpp`) | Scans nearby networks, connects to the configured SSID, prints IP / gateway / RSSI every 5 s, auto-reconnects every 10 s when disconnected. |
| GPS / GNSS (`module_gps.cpp`) | Full diagnostic: detects the SIM7670G on UART1, checks AT / SIM / signal, powers the GNSS engine, then polls for a satellite fix and prints latitude, longitude, altitude, date/time and satellites in view. A fix is only reported as WORKING after two consecutive plausible positions. |
| MPU6050 (`module_mpu.cpp`) | Hardware test over I2C: detection, WHO_AM_I, register read-back, live accel / gyro / temperature at 50 Hz with a 500 ms report, tilt/rotation motion tests, and total + dynamic G-force. Accepts `0x68` (MPU6050) and `0x70`–`0x73` (MPU6500/9250/9255 family). |

The three original sketches are **not rewritten**. Each lives unchanged in
its own file inside its own namespace and keeps its own `setup()` and
`loop()`. The integration is only the task wrapper
(`ESP32S3_Integrated.ino`), the module entry points (`modules.h`), and
the serial line multiplexer (`serial_mux.h` / `serial_mux.cpp`).

## How it works

```
ESP32S3_Integrated.ino (setup)
  ├─ serialMuxBegin(115200)          — real Serial started once
  ├─ wifiTask  (core 0, prio 1)     — WifiModule::setup(); loop();
  ├─ gpsTask   (core 0, prio 1)     — GpsModule::setup(); loop();
  ├─ mpuTask   (core 1, prio 1)     — MpuModule::setup(); loop(); + 1 tick yield
  └─ serialFlush task (core 1)      — flushes unfinished lines after 40 ms idle
```

Blocking work in one module (Wi-Fi connect up to 20 s, GPS diagnostic
retries and AT time-outs, `delay()` calls) can never stall another
module's timing — the MPU keeps its 20 ms sampling because it runs on
its own task. All modules print through their own `LineSerial` object
named `Serial` inside their namespace; each line is written to the real
Serial under a mutex, so lines from different modules alternate but
never mix character-by-character.

Serial input goes to the real Serial and is read only by the MPU module
(`r` = reset motion tests, `s` = re-scan the I2C bus and re-initialise).

## Hardware

- **Board:** Waveshare ESP32-S3-SIM7670G-4G-EN (per the sketch headers).
  See "Board identity" below — this is still to be confirmed on hardware.
- **Modem UART:** ESP32 RX = GPIO17, TX = GPIO18, 115200 8N1 (UART1).
  The GPS module also tries swapped pins / other bauds if there is no reply.
- **MPU6050:** VCC → 3.3 V, GND → GND, SDA → GPIO13, SCL → GPIO14,
  100 kHz. AD0 → GND gives address 0x68, AD0 → 3.3 V gives 0x69.
  CAM DIP switch must be OFF — GPIO13/14 are also the camera Y8/Y9 pins.
- **Antennas:** LTE antenna on MAIN, GNSS antenna on GNSS, fitted
  **before** power-on. GNSS needs open sky (window / balcony / outdoors);
  a first fix can take up to ~2 min, and may never happen indoors.
- **DIP switches:** CAM off, HUB on, 4G on, USB off.
- **USB:** USB-C data cable (not charge-only). Serial Monitor at 115200 baud.

## Project structure

```
esp32s3-integrated/
├── README.md
├── platformio.ini
└── ESP32S3_Integrated/
    ├── ESP32S3_Integrated.ino   — task wrapper (enable/disable modules here)
    ├── modules.h                — entry points of the three modules
    ├── module_wifi.cpp          — original wifi.ino, namespaced
    ├── module_gps.cpp           — original gps_gnss.ino, namespaced
    ├── module_mpu.cpp           — original MPU test sketch, namespaced
    ├── serial_mux.h             — LineSerial + serialMuxBegin()
    └── serial_mux.cpp           — mutex, line buffering, flusher task
```

## Build and flash

### PlatformIO

```bash
cd esp32s3-integrated
pio run                 # build
pio run -t upload       # flash (hold BOOT, tap RST if it says "Failed to connect")
pio device monitor -b 115200
```

Verified 2026-12-01: **builds clean** with PlatformIO, Arduino core
3.3.12, board `esp32-s3-devkitc-1` — RAM 14.8% (48,376 / 327,680),
Flash 29.0% (967,712 / 3,342,336).

### Arduino IDE 2

1. Boards Manager: install "esp32 by Espressif Systems" (3.3.x).
2. Open `ESP32S3_Integrated/ESP32S3_Integrated.ino` (the folder name
   must match the `.ino` filename).
3. Tools: Board "ESP32S3 Dev Module", Flash 16 MB, PSRAM "OPI PSRAM",
   USB CDC On Boot Disabled, CPU 240 MHz.
4. Upload, then Serial Monitor at 115200 baud.

## Configuration

In `ESP32S3_Integrated.ino`:

```cpp
#define ENABLE_WIFI_MODULE  1   // 1 = run, 0 = skip
#define ENABLE_GPS_MODULE   1
#define ENABLE_MPU_MODULE   1
#define TASK_STACK_BYTES    8192
```

Wi-Fi credentials are in `module_wifi.cpp` (`WIFI_SSID` /
`WIFI_PASSWORD`). **They are hardcoded as uploaded — move them to a
git-ignored secrets file before sharing this project.** Do not commit
real credentials.

## What you should see (Serial Monitor, 115200)

1. Wi-Fi scan results, then `WI-FI CONNECTION SUCCESS` with the ESP32's
   IP address, then a status block every 5 s.
2. `GNSS DIAGNOSTIC START`, steps 1–5 (`[PASS]` each), then
   `GPS STATUS: WAITING FOR SATELLITE FIX` until a fix, then
   `GPS STATUS: WORKING` with latitude / longitude / altitude /
   date / time and a Google Maps link.
3. MPU report every 500 ms: accelerometer, gyroscope, temperature,
   motion-test status, G-force and dynamic G-force.

If a module fails, its own `[FAIL]` lines say which step and why —
see Troubleshooting.

## Serial commands (type in the Serial Monitor)

| Key | Action (MPU module) |
|---|---|
| `r` | Reset the tilt / rotation motion tests. |
| `s` | Re-scan the I2C bus and re-initialise the sensor. |

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Upload: `Failed to connect` | Hold BOOT, tap RST, release BOOT, upload again. |
| No serial port | Charge-only USB-C cable; HUB DIP switch off; USB switch routed to the modem. |
| GPS step 1 FAIL, zero bytes | Modem unpowered: 4G DIP switch off, or modem still booting — wait and retry. |
| GPS step 1 FAIL, unreadable bytes | Baud mismatch (the module retries other bauds/pins automatically). |
| `AT+CPIN?` not READY | SIM not seated / not activated. GPS itself does not need a SIM. |
| GPS stuck on WAITING FOR FIX | GNSS antenna missing/loose or indoors — move outdoors, allow 2 min. `GPS STATUS: FAILED - no fix after 10 minutes` means the receiver answers but never got a position; it keeps retrying. |
| MPU not detected at 0x68/0x69 | SDA/SCL swapped or unconnected, no 3.3 V, CAM DIP switch on (13/14 are camera pins). |
| MPU `WHO_AM_I` is `0x70` | Expected — that is an MPU6500, which this module accepts (0x68/0x70/0x71/0x73). Any other value is a real failure. |
| MPU data FROZEN warning | Output registers identical for > 2 s while I2C still answers — sensor fault, not a wiring fault. |
| Stack canary panic on boot | A task overflowed its 8 KB stack — raise `TASK_STACK_BYTES` to 12288. |

## Known issues (inherited, not introduced by the integration)

- **Wi-Fi disconnect/restored messages print only on the first cycle.**
  The `static` flags guarding them in `monitorWiFi()` are never reset,
  so after the first dropout/reconnect the warnings go silent.
  Reconnection itself still works.
- **Wi-Fi credentials are hardcoded** in `module_wifi.cpp` (see above).
- **Lines longer than 640 bytes** are split by the serial mux
  (`LineSerial::CAP`); normal module output is well under this.

## Board identity — unresolved, please confirm

The sketch headers name the board SIM7670G-EN, but board photos from
October 2026 identified the hardware as an A7670E-FASE. It is not yet
known whether this is the same physical board under a new name or a
second board. **When you run this sketch, the GPS module prints the
modem's `ATI` / `AT+CGMM` lines — that output settles it:**
`SIM7670G-MNGV` means a real SIM7670G, `A7670E-FASE` means the October
board. The answer matters: Jio's B40 band, for example, works on a real
SIM7670G but not on the A7670E, so the SIM-operator choice depends on it.

## What this is not

A telemetry system. This sketch is diagnostics only — it prints test
results to the Serial Monitor and sends nothing anywhere. The live
tracker firmware + dashboard + backend built for the SIM7670G board
live separately in `~/workspace/starkers-sim7670g/` (MQTT/HTTP telemetry
at 1 Hz, SQLite + WebSocket dashboard). That project treats the board
as a SIM7670G, which is a working assumption until the `ATI` output
above confirms it.
