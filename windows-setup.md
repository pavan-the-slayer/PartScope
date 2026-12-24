# PartsScope - Windows Setup Instructions

PartsScope is a Windows desktop diagnostic application that connects to Android
phones through ADB to assess hardware authenticity (battery, display,
touchscreen, speaker). The phone runs test patterns locally through its browser.

## Prerequisites

- Windows 10 or 11
- Python 3.10+ (https://www.python.org)
- Node.js 18+ (https://nodejs.org)
- Android SDK Platform-Tools (ADB) — required (see ADB-SETUP.md)

## 1. Clone / Extract

Place the `PartsScope` folder anywhere on your machine, e.g.:

```
C:\PartsScope\
```

## 2. Configure Environment

Copy `.env.example` to `.env` and adjust if needed:

```powershell
Copy-Item .env.example .env
```

Key settings in `.env`:
- `HOST=0.0.0.0` — backend listens on all network interfaces (phone access)
- `PORT=5000` — backend port
- `LOCAL_IP=` — auto-detected if not set
- `BASE_URL=` — auto-detected if not set
- `CORS_ORIGINS=*` — allow phone on same network
- `OPERATING_MODE=real` — use live ADB communication with a connected phone

## 3. Start the Application

Open two PowerShell (or Command Prompt) windows.

**Terminal A — Backend:**

```powershell
cd C:\PartsScope
.\run-backend.bat
```

**Terminal B — Frontend:**

```powershell
cd C:\PartsScope
.\run-frontend.bat
```

Then open your browser to **http://localhost:5173** on the laptop.

## 4. Pair the Phone

1. Enable **Developer Options** and **USB Debugging** on your Android phone.
2. Connect the phone to the PC via USB and authorize the RSA key prompt.
3. On the laptop dashboard, click **Generate Phone Pairing Code**.
4. A QR code and pairing code will appear. On the phone, open Chrome/Edge and
   navigate to the test URL (or scan the QR code).
5. Once the phone connects via WebSocket, you can run display, speaker, and
   touchscreen tests — they execute on the phone and results return to the laptop.

## Project Structure

```
PartsScope/
├── backend/              Flask API + Socket.IO (Python)
│   ├── app.py            Application factory + API + WebSocket
│   ├── adb_service.py    ADB integration (predefined commands only)
│   ├── analysis_engine.py Rule-based diagnostic analysis
│   ├── database.py       SQLite/PostgreSQL layer
│   ├── schema.sql        Database schema (includes phone_sessions table)
│   ├── static/
│   │   └── phone_test.html  Mobile test interface served to phone browser
│   ├── migrations/       Database migrations
│   └── config.py         Configuration
├── frontend/             React + Vite + TypeScript + Tailwind
│   ├── src/
│   │   ├── pages/        Diagnostic pages (Dashboard, Connect, Battery, Display, Touchscreen, Speaker, etc.)
│   │   ├── components/   PhonePairing, StatusChip, Navbar, etc.
│   │   ├── services/api.ts API client
│   │   └── types/
│   ├── dist/             Production build
│   └── package.json
├── run-backend.bat
├── run-frontend.bat
├── requirements.txt
├── .env.example
├── ADB-SETUP.md
├── windows-setup.md
└── README.md
```

## Security Notes

- No arbitrary commands are executed from the frontend.
- IMEI, passwords, and personal files are never collected or stored.
- Serial numbers are hashed before display.
