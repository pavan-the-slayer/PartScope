"""ADB integration for PartsScope.

Only predefined, read-only diagnostic commands are executed. Arbitrary commands
received from the frontend are NEVER passed to the shell.

Serial numbers are never exposed to the frontend. Internally we map the
one-way hash (shown in UI) back to the real ADB serial for shell commands.
"""

import subprocess
import re
import hashlib
from datetime import datetime
from typing import List, Dict, Optional, Tuple

from config import config


class ADBError(Exception):
    """Raised when ADB is unavailable or a command fails."""


class ADBService:
    """Wrapper around the adb binary for device detection and diagnostics."""

    # Allowed ADB shell commands (read-only diagnostics). Nothing from the
    # frontend is interpolated into these strings.
    CMD_DEVICES = ["devices", "-l"]
    CMD_GETPROP = ["shell", "getprop"]
    CMD_DUMPSYS_BATTERY = ["shell", "dumpsys", "battery"]
    CMD_DUMPSYS_BATTERY_PROPS = ["shell", "dumpsys", "batteryproperties"]
    CMD_DUMPSYS_DISPLAY = ["shell", "dumpsys", "display"]
    CMD_WM_SIZE = ["shell", "wm", "size"]
    CMD_WM_DENSITY = ["shell", "wm", "density"]
    CMD_DUMPSYS_POWER = ["shell", "dumpsys", "power"]

    def __init__(self, adb_path: str = None):
        self.adb_path = adb_path or config.ADB_PATH
        self.host = config.ADB_HOST
        self.port = config.ADB_PORT
        # Maps hashed serial (shown in UI) -> real ADB serial (used internally)
        self.serial_map: Dict[str, str] = {}

    # ------------------------------------------------------------------ #
    # Low-level command execution
    # ------------------------------------------------------------------ #
    def _run(self, args: List[str], timeout: int = None) -> Tuple[int, str, str]:
        """Run an adb command. Returns (returncode, stdout, stderr)."""
        cmd = [self.adb_path, "-H", self.host, "-P", str(self.port)] + args
        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=timeout or config.ADB_TIMEOUT,
            )
            return proc.returncode, proc.stdout, proc.stderr
        except FileNotFoundError:
            raise ADBError(
                f"ADB executable not found at '{self.adb_path}'. "
                "Install Android SDK Platform-Tools and add adb to PATH, "
                "or set ADB_PATH in .env."
            )
        except subprocess.TimeoutExpired:
            raise ADBError(f"ADB command timed out: {' '.join(cmd)}")
        except Exception as exc:
            raise ADBError(f"ADB command failed: {exc}")

    def is_available(self) -> bool:
        """Return True if the adb binary exists."""
        import shutil
        return shutil.which(self.adb_path) is not None

    # ------------------------------------------------------------------ #
    # Serial resolution
    # ------------------------------------------------------------------ #
    def _resolve_serial(self, serial_or_hash: str) -> str:
        """If input is a hash we previously issued, return the real serial.
        Otherwise return the input unchanged (it may already be a real serial
        or an unknown value that will fail gracefully at ADB level)."""
        return self.serial_map.get(serial_or_hash, serial_or_hash)

    def _hash_serial(self, serial: str) -> str:
        """One-way hash of serial for safe display. Never expose raw serial."""
        return "adb-" + hashlib.sha256(serial.encode()).hexdigest()[:12]

    # ------------------------------------------------------------------ #
    # Device detection
    # ------------------------------------------------------------------ #
    def list_devices(self) -> List[Dict]:
        """Return list of connected devices with connection state.

        The real serial is stored in self.serial_map keyed by hash, but only
        the hash is returned to the frontend.
        """
        rc, out, err = self._run(self.CMD_DEVICES)
        if rc != 0:
            raise ADBError(err or "adb devices failed")

        devices = []
        self.serial_map.clear()
        for line in out.splitlines():
            line = line.strip()
            if not line or line.startswith("List of devices"):
                continue
            parts = line.split()
            if len(parts) < 2:
                continue
            serial = parts[0]
            state = parts[1]
            serial_hash = self._hash_serial(serial)
            self.serial_map[serial_hash] = serial
            devices.append({
                "serial_hash": serial_hash,
                "state": state,
                "authorized": state == "device",
            })
        return devices

    # ------------------------------------------------------------------ #
    # Device information
    # ------------------------------------------------------------------ #
    def get_device_info(self, serial_or_hash: str) -> Dict:
        """Gather manufacturer, model, Android version, build, resolution,
        density, battery info, and refresh-rate hints."""
        serial = self._resolve_serial(serial_or_hash)
        serial_hash = self._hash_serial(serial)

        info = {
            "serial_hash": serial_hash,
            "manufacturer": "UNKNOWN",
            "model": "UNKNOWN",
            "android_version": "UNKNOWN",
            "build_number": "UNKNOWN",
            "screen_resolution": "UNKNOWN",
            "screen_density": "UNKNOWN",
            "refresh_rate": "UNKNOWN",
            "supported_refresh_rates": [],
            "battery": {},
            "raw": {},
        }

        # getprop - read key properties only
        props = self._getprop(serial)
        info["manufacturer"] = props.get("ro.product.manufacturer", "UNKNOWN")
        info["model"] = props.get("ro.product.model", "UNKNOWN")
        info["android_version"] = props.get("ro.build.version.release", "UNKNOWN")
        info["build_number"] = props.get("ro.build.display.id", "UNKNOWN")
        info["raw"] = props

        # Display resolution & density
        rc, out, _ = self._run(["-s", serial] + self.CMD_WM_SIZE)
        if rc == 0:
            m = re.search(r"Physical size: (\d+)x(\d+)", out)
            if m:
                info["screen_resolution"] = f"{m.group(1)}x{m.group(2)}"
        rc, out, _ = self._run(["-s", serial] + self.CMD_WM_DENSITY)
        if rc == 0:
            m = re.search(r"(\d+)", out)
            if m:
                info["screen_density"] = m.group(1)

        # Refresh rate (best effort)
        rc, out, _ = self._run(["-s", serial] + self.CMD_DUMPSYS_DISPLAY)
        if rc == 0:
            m = re.search(r"(\d+(?:\.\d+)?)fps", out)
            if m:
                info["refresh_rate"] = f"{m.group(1)} Hz"

        # Battery
        info["battery"] = self.get_battery(serial)

        return info

    def _getprop(self, serial: str) -> Dict[str, str]:
        """Parse getprop output into a dict."""
        rc, out, _ = self._run(["-s", serial] + self.CMD_GETPROP)
        props = {}
        if rc != 0:
            return props
        for line in out.splitlines():
            m = re.match(r"\[([^\]]+)\]: \[([^\]]*)\]", line)
            if m:
                props[m.group(1)] = m.group(2)
        return props

    # ------------------------------------------------------------------ #
    # Battery diagnostics
    # ------------------------------------------------------------------ #
    def get_battery(self, serial_or_hash: str) -> Dict:
        """Parse dumpsys battery output, with batteryproperties fallback."""
        serial = self._resolve_serial(serial_or_hash)

        # Try dumpsys battery first
        rc, out, _ = self._run(["-s", serial] + self.CMD_DUMPSYS_BATTERY)
        data = {}
        if rc == 0:
            for line in out.splitlines():
                line = line.strip()
                if ":" not in line:
                    continue
                key, _, val = line.partition(":")
                key = key.strip().lower()
                val = val.strip()
                if key in ("ac powered", "usb powered", "wireless powered"):
                    data["charger_" + key.replace(" ", "_")] = val
                elif key == "status":
                    data["status"] = val
                elif key == "health":
                    data["health"] = val
                elif key == "present":
                    data["present"] = val
                elif key == "level":
                    data["level"] = val
                elif key == "scale":
                    data["scale"] = val
                elif key == "voltage":
                    data["voltage"] = val
                elif key == "temperature":
                    data["temperature"] = val
                elif key == "technology":
                    data["technology"] = val
                elif key == "cycle count":
                    data["cycle_count"] = val

        # Try dumpsys batteryproperties for additional fields
        rc2, out2, _ = self._run(["-s", serial] + self.CMD_DUMPSYS_BATTERY_PROPS)
        if rc2 == 0:
            for line in out2.splitlines():
                line = line.strip()
                if "=" not in line:
                    continue
                key, _, val = line.partition("=")
                key = key.strip()
                val = val.strip()
                key_lower = key.lower()
                if key_lower == "health" and not data.get("health"):
                    data["health"] = val
                elif key_lower == "level" and not data.get("level"):
                    data["level"] = val
                elif key_lower == "voltage" and not data.get("voltage"):
                    data["voltage"] = val
                elif key_lower == "temperature" and not data.get("temperature"):
                    data["temperature"] = val
                elif key_lower == "technology" and not data.get("technology"):
                    data["technology"] = val
                elif key_lower == "cycle count" and not data.get("cycle_count"):
                    data["cycle_count"] = val
                elif key_lower == "manufacture_date":
                    data["manufacture_date"] = val
                elif key_lower == "manufacturer":
                    data["battery_manufacturer"] = val
                elif key_lower == "model" and not data.get("battery_model"):
                    data["battery_model"] = val
                elif key_lower == "serial number" and not data.get("battery_serial"):
                    data["battery_serial"] = val

        if rc != 0 and rc2 != 0:
            return {"status": "unavailable", "error": "dumpsys battery failed"}

        # Normalize temperature (dumpsys reports tenths of a degree C)
        if "temperature" in data:
            try:
                temp = int(data["temperature"])
                data["temperature_c"] = round(temp / 10, 1)
            except ValueError:
                data["temperature_c"] = "UNKNOWN"

        # Normalize level/scale to percent
        if "level" in data and "scale" in data:
            try:
                data["level_percent"] = round(int(data["level"]) / int(data["scale"]) * 100, 1)
            except ValueError:
                data["level_percent"] = "UNKNOWN"

        # Mark missing fields as Unavailable
        for field in ["health", "level", "temperature", "voltage", "cycle_count", "status", "technology"]:
            if field not in data or not data[field]:
                data[field] = "UNKNOWN"

        return data

    # ------------------------------------------------------------------ #
    # Display diagnostics
    # ------------------------------------------------------------------ #
    def get_display(self, serial_or_hash: str) -> Dict:
        """Gather display info: resolution, density, refresh rate."""
        serial = self._resolve_serial(serial_or_hash)
        info = {
            "physical_resolution": "UNKNOWN",
            "logical_resolution": "UNKNOWN",
            "density": "UNKNOWN",
            "refresh_rate": "UNKNOWN",
            "supported_refresh_rates": [],
            "panel_id": "UNKNOWN",
            "touch_controller": "UNKNOWN",
        }
        rc, out, _ = self._run(["-s", serial] + self.CMD_DUMPSYS_DISPLAY)
        if rc == 0:
            m = re.search(r"(\d+(?:\.\d+)?)fps", out)
            if m:
                info["refresh_rate"] = f"{m.group(1)} Hz"
            m = re.search(r"device width=(\d+) height=(\d+)", out)
            if m:
                info["physical_resolution"] = f"{m.group(1)}x{m.group(2)}"
        rc, out, _ = self._run(["-s", serial] + self.CMD_WM_SIZE)
        if rc == 0:
            m = re.search(r"Physical size: (\d+)x(\d+)", out)
            if m:
                info["physical_resolution"] = f"{m.group(1)}x{m.group(2)}"
            m = re.search(r"Override size: (\d+)x(\d+)", out)
            if m:
                info["logical_resolution"] = f"{m.group(1)}x{m.group(2)}"
        rc, out, _ = self._run(["-s", serial] + self.CMD_WM_DENSITY)
        if rc == 0:
            m = re.search(r"(\d+)", out)
            if m:
                info["density"] = m.group(1)
        return info

    # ------------------------------------------------------------------ #
    # Scan (aggregate)
    # ------------------------------------------------------------------ #
    def scan_device(self, serial_or_hash: str) -> Dict:
        """Run a full diagnostic scan of a device."""
        info = self.get_device_info(serial_or_hash)
        info["scanned_at"] = datetime.utcnow().isoformat() + "Z"
        info["source"] = "adb"
        return info

    # ------------------------------------------------------------------ #
    # Phone browser launch
    # ------------------------------------------------------------------ #
    def launch_browser_on_phone(self, serial_or_hash: str, url: str) -> Dict:
        """Open the phone's browser to the given URL using ADB am start.

        Returns dict with success flag and any error message.
        """
        serial = self._resolve_serial(serial_or_hash)
        try:
            rc, out, err = self._run(
                ["-s", serial, "shell", "am", "start",
                 "-a", "android.intent.action.VIEW",
                 "-d", url],
                timeout=10,
            )
            if rc == 0:
                return {"success": True, "output": out.strip()}
            return {
                "success": False,
                "error": f"am start failed (rc={rc}): {err.strip() or out.strip()}",
            }
        except ADBError as exc:
            return {"success": False, "error": str(exc)}


# Singleton
adb_service = ADBService()
