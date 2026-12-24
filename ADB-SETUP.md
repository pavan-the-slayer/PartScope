# PartsScope - ADB Installation Instructions

ADB (Android Debug Bridge) is part of the Android SDK Platform-Tools package.
It is required to use PartsScope — the laptop uses ADB to detect devices,
retrieve battery/display information, and launch the phone's browser to the
test interface.

## Option A: Install via Android Studio (Recommended)

1. Download and install Android Studio: https://developer.android.com/studio
2. Open Android Studio → **SDK Manager** → **SDK Tools**.
3. Check **Android SDK Platform-Tools** and click Apply/Install.
4. Platform-Tools installs to:
   - Windows: `%LOCALAPPDATA%\Android\Sdk\platform-tools\` or
     `%USERPROFILE%\AppData\Local\Android\Sdk\platform-tools\`

## Option B: Standalone Platform-Tools (Command Line Tools)

1. Download "SDK Platform-Tools for Windows" from the Android developer site.
2. Extract the `.zip` to a folder, e.g. `C:\platform-tools\`.
3. The folder should contain `adb.exe`, `fastboot.exe`, etc.

## Add ADB to PATH

Add the platform-tools folder to your system PATH so `adb` is available
everywhere:

**PowerShell (current session):**
```powershell
$env:Path += ";C:\platform-tools"
```

**Persistent (User environment variable):**
```powershell
[System.Environment]::SetEnvironmentVariable(
  "Path",
  [System.Environment]::GetEnvironmentVariable("Path", "User") + ";C:\platform-tools",
  "User"
)
```
Then restart your terminal.

Alternatively, set `ADB_PATH` in `.env` to the full path of `adb.exe`:

```
ADB_PATH=C:\platform-tools\adb.exe
```

## Verify Installation

Open a new terminal and run:

```powershell
adb version
```

You should see output like:
```
Android Debug Bridge version 1.0.41
Version 34.0.0-...
```

## Connect an Android Device

1. On the phone: **Settings → About Phone → tap Build Number 7 times** (enables
   Developer Options).
2. **Settings → System → Developer Options → enable USB Debugging**.
3. Connect the phone via USB. On the phone, tap **Allow** on the RSA key
   authorization dialog.
4. Run:
   ```powershell
   adb devices
   ```
   Your device should appear as `device` (authorized).

## Troubleshooting

- `adb` not recognized: platform-tools is not on PATH (or ADB_PATH not set).
- Device shows `unauthorized`: unlock the phone and accept the USB debugging
  prompt.
- Device shows `offline`: check the USB cable/port and try again.
- Phone cannot reach laptop test URL: ensure both devices are on the same WiFi
  network and the laptop firewall allows ports 5000 and 5173.

## PartsScope ADB Usage

PartsScope only runs predefined read-only ADB commands such as:
- `adb devices -l`
- `adb -s <serial> shell getprop`
- `adb -s <serial> shell dumpsys battery`
- `adb -s <serial> shell dumpsys batteryproperties`
- `adb -s <serial> shell dumpsys display`
- `adb -s <serial> shell wm size`
- `adb -s <serial> shell wm density`
- `adb -s <serial> shell am start -a android.intent.action.VIEW -d <url>` (launch phone browser)

No arbitrary commands are accepted from the frontend. Raw serial numbers are
hashed before display; IMEI is never collected.
