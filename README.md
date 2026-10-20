# Starkers Motorsports — Kart 134 Live GPS Tracker

Combustion go-kart (Yamaha R15 V1, 149.8 cc) · Kari Motor Speedway, Coimbatore
Live position + GPS quality on a desktop dashboard, over 4G, at 1 update/second.

> **STATUS (updated 2026-10-20)**
> Hardware is now **identified and verified**, from photos of the actual board plus the
> Waveshare wiki: **Waveshare ESP32-S3-A7670E-4G**. The design below is built on that
> board — no more provisional pin guesses. Still true: nothing here has been run on the
> kart yet. The dashboard + simulator **have** been run and verified locally; firmware
> compile status is recorded in `docs/TESTING.md`; on-track behaviour is yours to
> validate with the test plan before trusting it at speed.
>
> **Still need from you (small stuff now):** which SIM operator you'll run, whether the
> kart has a 12 V battery fitted/charging, and one bench photo of the DIP switch
> positions if AT commands don't answer (see TESTING.md step 2).

---

## 1. Your actual hardware — and what it already does

Your board is an integrated unit, which is much better news than the separate-modules
assumption this project started with:

| Function | On your board | Notes that matter |
|---|---|---|
| MCU | ESP32-S3 (16 MB flash, PSRAM) | Program via USB-C (CH343 bridge); set DIP switches per wiki |
| Cellular | SIMCom **A7670E-FASE** onboard, Nano SIM | LTE Cat-1 **FDD only: B1/B3/B5/B7/B8/B20** + GSM 900/1800. UART hardwired to ESP32 (RX 17 / TX 18). MQTT + TLS built into its AT stack |
| GPS | **Built into the A7670E** — GPS/BeiDou/GLONASS | The yellow ceramic antenna in your kit photo is the GNSS antenna; the FPC sticker antenna is LTE. 1 Hz fixes via `AT+CGPSINFO` |
| Storage | TF/microSD slot onboard | SDMMC 1-bit: CMD GPIO4, CLK GPIO5, DATA GPIO6 |
| Power | 18650 holder + charger, USB-C, 5 V pin, solar input | MAX17048 fuel gauge (I2C 0x36) reports battery voltage/% to the dashboard. Board power path is designed for the modem's 2 A bursts — the classic "don't power the modem from the ESP32" trap does not apply here |
| Extras (unused) | OV2640 camera, speaker, mic, WS2812 RGB (GPIO38) | Camera/speaker left disconnected. RGB LED is used as a pit-side status light only |

**The one real limitation to plan around: no LTE-TDD.** Much of Jio/Airtel's capacity in
India sits on TDD B40/B41, which this module cannot see. What saves it: Jio also runs FDD
B3+B5, Airtel FDD B1+B3+B8, Vi FDD B1+B3+B8, and all three have FDD coverage in Tamil Nadu —
plus GSM fallback on Airtel/Vi/BSNL. Expect it to work, **verify it at the track with your
SIM before race day** (TESTING.md §4). If a given operator is FDD-thin at Kari, swap SIM
operator, not hardware.

**GPS honesty box:** the internal GNSS is a standard-precision receiver (expect ~2–5 m
typical error outdoors). `AT+CGPSINFO` provides lat/lon/alt/speed/course/time — it does
**not** provide satellite count or HDOP, so the firmware sends those fields as `null` and
the dashboard shows "n/a" rather than an invented quality number. If you later want
satellites/HDOP/5–10 Hz: an external u-blox NEO-M8N/M9N on header GPIO 13/14 is a
supported config switch in the firmware (`GPS_SOURCE 1`), ~₹1,350–3,800. Either way this
is metre-level positioning — great for live location, path and speed traces; not
centimetre racing lines and not a lap timer.

## 2. Architecture

```
   ON THE KART (read-only — no connection to ignition/throttle/brake)
   ┌────────────────────────────────────────────────────────────────┐
   │  Waveshare ESP32-S3-A7670E-4G                                  │
   │   A7670E GNSS ─► ESP32-S3 ─► A7670E LTE ─► MQTT/TLS ──┐        │
   │   (1 Hz fix)      validate, sequence, buffer          │        │
   │                   ├─► onboard TF card (full CSV log)    │        │
   │                   └─► MAX17048 battery V/% in every msg │        │
   │  Power: kart 12 V ─► 3 A fuse ─► TVS ─► 5 V/3 A buck ─► board  │
   │         5 V pin; 18650 onboard = UPS + burst buffer           │
   └───────────────────────────────────────────────────────┼────────┘
                                                           ▼
                        Public MQTT broker, TLS 8883, user/password
                        (HiveMQ Cloud free tier, or Mosquitto on a VPS)
                                                           │
   IN THE PIT (laptop dials OUT to the broker — works behind any NAT/hotspot)
   ┌───────────────────────────────────────────────────────▼────────┐
   │  FastAPI dashboard ─► Leaflet map, LIVE/STALE/OFFLINE status,  │
   │  trail, live table, session record + CSV/JSON export           │
   └────────────────────────────────────────────────────────────────┘
```
Outages: points queue in RAM (300) and always land on the TF card; queued points are
re-sent oldest-first flagged `"live": false`, so history never masquerades as live data.

## 3. Bill of materials (you already own the expensive line)

| # | Item | Status / approx ₹ |
|---|---|---|
| 1 | Waveshare ESP32-S3-A7670E-4G kit (board, GNSS ceramic antenna, LTE FPC antenna, case, camera, speaker) | **Owned** (≈ ₹4,800 if bought new) |
| 2 | 18650 Li-ion cell, genuine, ≥3000 mAh (e.g. reputable-brand INR18650) | ₹400 |
| 3 | Nano SIM, data plan — Airtel or Jio first choice for TN FDD coverage | ₹300 |
| 4 | TF/microSD card 16–32 GB, Class 10 (if not already in the board) | ₹350 |
| 5 | Buck converter 12 V → 5 V, 3 A (only if powering from kart 12 V) | ₹250 |
| 6 | Inline fuse holder + 3 A fuse, TVS diode SMBJ15A, XT60 + silicone wire | ₹400 |
| 7 | IP65 enclosure + closed-cell foam (the kit's acrylic case is for the bench, not a vibrating kart) | ₹550 |
| 8 | *Optional upgrade:* u-blox NEO-M8N breakout + antenna (sats/HDOP/10 Hz) | ₹1,350 |
| | **New spend to go racing (excl. optional GPS)** | **≈ ₹2,250** |

No-battery kart? Skip items 5–6: run on the 18650 alone (≈ 4–7 W system draw → several
hours per charge; the solar input also accepts a small panel in the paddock) and charge
between sessions via USB-C. The firmware reports battery % so the pit can see it coming.

## 4. Quick start

1. **Broker:** HiveMQ Cloud free cluster (TLS 8883) or `server/docker-compose.yml` on a VPS.
   Create user `kart134`. Same host/user/pass goes in firmware `config.h` and dashboard `.env`.
2. **Dashboard:** `cd dashboard && cp .env.example .env` (edit) `&& pip install -r requirements.txt && uvicorn app:app --port 8000` → `http://localhost:8000`
3. **Prove it without hardware:** `python simulator.py` — moving marker, SIMULATED badge,
   outage at `--dropout` flushes delayed points, export a CSV.
4. **Firmware:** Arduino IDE — Board *ESP32S3 Dev Module*, Flash 16 MB, PSRAM *OPI PSRAM*
   (or PlatformIO `firmware/platformio.ini`). Libraries: **Adafruit NeoPixel**, **TinyGPSPlus**.
   Edit `config.h` (APN + broker), upload, open serial at 115200.
5. **Bench sequence:** `docs/TESTING.md`, in order. GPS outdoors. Don't skip to the track.

## 5. Telemetry (topic `starkers/kart134/telemetry`, QoS 1)

```json
{
  "kart_id": "KART_134", "sequence": 12345,
  "timestamp_utc": "2026-10-20T10:00:00Z",
  "latitude": 11.000000, "longitude": 77.000000,
  "gps_speed_kmh": 42.5, "heading_deg": 180.0,
  "fix_valid": true,
  "satellites": null, "hdop": null,
  "horizontal_accuracy_m": null,
  "gps_update_age_ms": 120, "cellular_signal_dbm": -73,
  "live": true, "uptime_s": 3600, "battery_v": 3.92, "battery_pct": 68
}
```
Illustrative values only. `satellites`/`hdop` are `null` with the internal GNSS because
the receiver doesn't report them (they populate automatically in u-blox mode).
`horizontal_accuracy_m` is always `null` in this design — no receiver in it reports a
true error radius, and this system doesn't fabricate one. `cellular_signal_dbm` is LTE
RSRP from `AT+CESQ` where available, else `null`.

## 6. Safety

Tracker is read-only and silent: no display, no buzzer use (the kit speaker stays
disconnected), status LED faces the pit crew's side. It taps fused 12 V power only —
nothing connected to ignition/kill/throttle/brake circuits. Mount on foam, away from
exhaust, fuel, chain and driver controls. Full SOP: `docs/INSTALLATION.md`.

## 7. Files

| Path | What |
|---|---|
| `docs/WIRING.md` | Every connection on the real board, power design, antenna placement, DIP switches |
| `docs/TESTING.md` | 10-step validation plan, troubleshooting table, sign-off checklist |
| `docs/INSTALLATION.md` | Mounting + pre/during/post-session SOP, track configuration |
| `firmware/kart134_tracker/` | `kart134_tracker.ino` + `config.h` (+ `../platformio.ini`) |
| `dashboard/` | FastAPI + paho-mqtt + Leaflet app, `.env.example`, `simulator.py` |
| `server/` | Mosquitto VPS option: compose file, config, setup notes |
| `sample_data/` | Synthetic sample session (JSON+CSV), labelled synthetic |
