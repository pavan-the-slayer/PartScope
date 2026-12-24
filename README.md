<<<<<<< HEAD
# PartsScope — Android Hardware Authenticity & Diagnostic Software

PartsScope is a Windows desktop diagnostic application that connects to Android
smartphones through USB (ADB) to identify potential replacement, counterfeit,
incompatible, or degraded components.

## Architecture: Laptop Dashboard + Phone Test Interface

PartsScope uses a two-device architecture:

- **Laptop** — Central control dashboard (React + Vite + Flask backend)
- **Android Smartphone** — Actual hardware testing device (mobile web interface)

The laptop detects connected Android devices via ADB and pairs with the phone's
browser through a QR code / pairing code. Real-time test communication uses
WebSocket (Flask-SocketIO) so the laptop can send test commands to the phone and
receive measurements back.

## What Gets Tested on the Phone

| Component | Test Method | Where It Runs |
|-----------|-------------|---------------|
| Battery | ADB `dumpsys battery` + `dumpsys batteryproperties` | Laptop (via ADB) |
| Display | ADB `wm size`, `wm density`, `dumpsys display` + fullscreen patterns on phone | Laptop data + Phone patterns |
| Touchscreen | Touch grid with coordinates & timestamps | Phone screen |
| Speaker | Web Audio API tones + microphone recording | Phone speaker + mic |

## Evidence-Based Statuses

PartsScope never claims a component is "counterfeit" or "original" without
sufficient evidence. Statuses used:

- **Verified** — evidence supports the component being as expected.
- **Replacement Suspected** — indicators suggest replacement, not confirmed.
- **Mismatch Detected** — observed values deviate from reference.
- **Degraded** — component functional but worn below expectation.
- **Unable to Verify** — insufficient data to reach a conclusion.

## Quick Start (Windows)

1. Copy `.env.example` to `.env`.
2. Install ADB (Platform-Tools) and add to PATH (see ADB-SETUP.md).
3. Run `.\run-backend.bat` (starts Flask API + WebSocket on port 5000, bound to 0.0.0.0).
4. Run `.\run-frontend.bat` (starts Vite dev server on port 5173, bound to 0.0.0.0).
5. Open http://localhost:5173 on the laptop.
6. Connect an Android phone via USB with USB debugging enabled.
7. On the laptop dashboard, generate a pairing code and open the test URL on the phone's browser (or scan the QR code).
8. Run display, speaker, and touchscreen tests — they execute on the phone and results return to the laptop.

## Network Access

Both the backend (port 5000) and frontend (port 5173) bind to `0.0.0.0` so the
phone can reach them over the local WiFi network. The backend reports its local
IP via `GET /api/network/info`.

## Technology Stack

**Frontend:** React, Vite, TypeScript, Tailwind CSS, Lucide icons, Recharts, Socket.IO client
**Backend:** Python, Flask, Flask-SocketIO, Flask-CORS, python-socketio
**Device comms:** ADB via Python subprocess (predefined read-only commands only)
**Databases:** PostgreSQL (main), SQLite (local cache / offline)
**QR Code:** qrcode[pil]

## Database

Schema in `backend/schema.sql` with migrations in `backend/migrations/`.

### New Tables
- `phone_sessions` — Tracks phone testing sessions paired via QR code / pairing code

## Security

- Predefined ADB commands only — no arbitrary frontend commands.
- Serial numbers hashed; IMEI/passwords/personal files never stored.
- WebSocket CORS restricted to configured origins.
- Phone test interface served over the local network only.

## Disclaimer

PartsScope is a diagnostic aid, not a definitive authenticity tool. ADB alone
and browser-based measurements cannot confirm every replacement component.
Results marked "Replacement Suspected" or "Mismatch Detected" warrant physical
inspection by a qualified technician. Speaker frequency response and touchscreen
latency measured via browser are indicative, not definitive.
=======
# PartScope
>>>>>>> 0d0aafc12512fe898fa0200f4f06d07d6319234f
