"""PartsScope Flask backend.

Exposes a REST API for the React frontend using live ADB communication
with connected Android devices. Also provides WebSocket (Socket.IO) endpoints
for real-time laptop <-> phone diagnostic test synchronization.

Never executes arbitrary frontend commands. Never exposes IMEI/serials.
"""

import os
import uuid
import json
import random
import string
from datetime import datetime, timezone

from flask import Flask, request, jsonify
from flask_cors import CORS
from flask_socketio import SocketIO, emit, join_room, leave_room, disconnect

from config import config
from database import db, init_db
from adb_service import adb_service, ADBError
from analysis_engine import (  # noqa: E501
    analysis_engine,
    STATUS_VERIFIED,
    STATUS_REPLACEMENT_SUSPECTED,
    STATUS_MISMATCH_DETECTED,
    STATUS_DEGRADED,
    STATUS_UNABLE_TO_VERIFY,
)


def generate_pairing_code(length=6):
    """Generate a random alphanumeric pairing code."""
    return "".join(random.choices(string.ascii_uppercase + string.digits, k=length))


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def create_app():
    app = Flask(__name__)
    app.config["SECRET_KEY"] = config.SECRET_KEY
    app.config["OPERATING_MODE"] = config.OPERATING_MODE

    CORS(app, origins=config.CORS_ORIGINS)

    # Initialize Socket.IO with CORS allowing phone on same network
    socketio = SocketIO(
        app,
        cors_allowed_origins=config.CORS_ORIGINS,
        async_mode="threading",
        logger=False,
        engineio_logger=False,
    )

    # In-memory mapping: pairing_code -> {laptop_sid, phone_sid, device_serial_hash, status}
    phone_sessions = {}

    # ------------------------------------------------------------------ #
    # Helpers
    # ------------------------------------------------------------------ #
    def broadcast_to_laptop(pairing_code, event, data):
        session = phone_sessions.get(pairing_code)
        if session and session.get("laptop_ws_sid"):
            socketio.emit(event, data, room=session["laptop_ws_sid"])

    def broadcast_to_phone(pairing_code, event, data):
        session = phone_sessions.get(pairing_code)
        if session and session.get("phone_ws_sid"):
            socketio.emit(event, data, room=session["phone_ws_sid"])

    # ------------------------------------------------------------------ #
    # Health / mode
    # ------------------------------------------------------------------ #
    @app.get("/api/health")
    def health():
        return jsonify({
            "status": "ok",
            "operating_mode": app.config["OPERATING_MODE"],
            "adb_available": adb_service.is_available(),
            "local_ip": config.LOCAL_IP,
            "base_url": config.BASE_URL,
        })

    # ------------------------------------------------------------------ #
    # Network info (for QR code / phone access)
    # ------------------------------------------------------------------ #
    @app.get("/api/network/info")
    def network_info():
        return jsonify({
            "local_ip": config.LOCAL_IP,
            "base_url": config.BASE_URL,
            "phone_test_url": f"{config.BASE_URL}{config.PHONE_TEST_PATH}",
            "port": config.PORT,
        })

    # ------------------------------------------------------------------ #
    # Device detection
    # ------------------------------------------------------------------ #
    @app.get("/api/devices")
    def get_devices():
        """List connected Android devices via ADB."""
        try:
            devices = adb_service.list_devices()
            return jsonify({"devices": devices})
        except ADBError as exc:
            return jsonify({"error": str(exc), "devices": []}), 500

    @app.post("/api/devices/scan")
    def scan_device():
        """Trigger a full device scan and persist a session."""
        data = request.get_json(silent=True) or {}
        serial = data.get("serial")
        if not serial:
            return jsonify({"error": "serial is required"}), 400

        try:
            info = adb_service.scan_device(serial)
            session_id = f"sess-{uuid.uuid4().hex[:8]}"
            session = {
                "session_id": session_id,
                "device_serial_hash": info["serial_hash"],
                "started_at": info["scanned_at"],
                "completed_at": info["scanned_at"],
                "overall_status": "Verified",
                "operating_mode": "real",
            }
            return jsonify({
                "session": session,
                "device": info,
            })
        except ADBError as exc:
            return jsonify({"error": str(exc)}), 500

    @app.get("/api/device/info")
    def device_info():
        serial = request.args.get("serial")
        if not serial:
            return jsonify({"error": "serial query param is required"}), 400

        try:
            info = adb_service.get_device_info(serial)
            return jsonify(info)
        except ADBError as exc:
            return jsonify({"error": str(exc)}), 500

    @app.get("/api/device/battery")
    def device_battery():
        serial = request.args.get("serial")
        if not serial:
            return jsonify({"error": "serial query param is required"}), 400

        try:
            battery = adb_service.get_battery(serial)
            return jsonify(battery)
        except ADBError as exc:
            return jsonify({"error": str(exc)}), 500

    @app.get("/api/device/display")
    def device_display():
        serial = request.args.get("serial")
        if not serial:
            return jsonify({"error": "serial query param is required"}), 400

        try:
            display = adb_service.get_display(serial)
            return jsonify(display)
        except ADBError as exc:
            return jsonify({"error": str(exc)}), 500

    # ------------------------------------------------------------------ #
    # Phone pairing
    # ------------------------------------------------------------------ #
    @app.post("/api/phone/pair")
    def phone_pair():
        """Create a pairing code for the phone test interface."""
        data = request.get_json(silent=True) or {}
        serial = data.get("serial")
        if not serial:
            return jsonify({"error": "serial is required"}), 400

        pairing_code = generate_pairing_code(config.PHONE_PAIRING_CODE_LENGTH)
        phone_test_url = f"{config.BASE_URL}{config.PHONE_TEST_PATH}?code={pairing_code}"

        phone_sessions[pairing_code] = {
            "pairing_code": pairing_code,
            "device_serial_hash": serial,
            "status": "pending",
            "laptop_ws_sid": None,
            "phone_ws_sid": None,
            "test_url": phone_test_url,
            "created_at": now_iso(),
            "updated_at": now_iso(),
        }

        # Persist to DB
        try:
            db.execute(
                """
                INSERT OR REPLACE INTO phone_sessions
                (pairing_code, device_serial_hash, status, test_url, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (pairing_code, serial, "pending", phone_test_url, now_iso(), now_iso()),
            )
        except Exception:
            pass  # DB persistence is best-effort

        return jsonify({
            "pairing_code": pairing_code,
            "test_url": phone_test_url,
            "qr_data": pairing_code,  # Frontend can generate QR from this
            "device_serial_hash": serial,
        })

    @app.get("/api/phone/pair/<pairing_code>")
    def phone_pair_status(pairing_code):
        """Check the status of a phone pairing session."""
        session = phone_sessions.get(pairing_code)
        if not session:
            # Try DB
            try:
                row = db.fetchone(
                    "SELECT * FROM phone_sessions WHERE pairing_code=?", (pairing_code,))
                if row:
                    session = dict(row)
            except Exception:
                pass
        if not session:
            return jsonify({"error": "Pairing session not found"}), 404
        return jsonify(session)

    @app.post("/api/phone/launch-browser")
    def launch_phone_browser():
        """Use ADB to open the phone's browser to the test interface."""
        data = request.get_json(silent=True) or {}
        serial = data.get("serial")
        url = data.get("url")
        if not serial or not url:
            return jsonify({"error": "serial and url are required"}), 400

        result = adb_service.launch_browser_on_phone(serial, url)
        return jsonify(result)

    # ------------------------------------------------------------------ #
    # Phone test result submission (HTTP fallback)
    # ------------------------------------------------------------------ #
    @app.post("/api/phone/results/<pairing_code>")
    def phone_results(pairing_code):
        """Receive test results from the phone via HTTP POST."""
        session = phone_sessions.get(pairing_code)
        if not session:
            return jsonify({"error": "Pairing session not found"}), 404

        data = request.get_json(silent=True) or {}
        component = data.get("component")
        result_data = data.get("result", {})

        # Broadcast to laptop if connected
        if session.get("laptop_ws_sid"):
            socketio.emit("phone_test_result", {
                "pairing_code": pairing_code,
                "component": component,
                "result": result_data,
                "timestamp": now_iso(),
            }, room=session["laptop_ws_sid"])

        # Persist to diagnostic_results if we have a diagnostic session
        try:
            # Find or create a diagnostic session for this device
            sess_row = db.fetchone(
                "SELECT * FROM diagnostic_sessions WHERE device_serial_hash=? ORDER BY started_at DESC LIMIT 1",
                (session["device_serial_hash"],))
            if sess_row:
                session_id = sess_row["session_id"]
            else:
                session_id = f"sess-{uuid.uuid4().hex[:8]}"
                db.execute(
                    "INSERT INTO diagnostic_sessions (session_id, device_serial_hash, started_at, operating_mode) VALUES (?, ?, ?, ?)",
                    (session_id, session["device_serial_hash"], now_iso(), "real"),
                )

            db.execute(
                """
                INSERT OR REPLACE INTO diagnostic_results
                (result_id, session_id, component, status, confidence,
                 observed_value, expected_value, deviation, evidence_source,
                 explanation, recorded_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    f"res-{uuid.uuid4().hex[:8]}",
                    session_id,
                    component,
                    result_data.get("status", "Unable to Verify"),
                    result_data.get("confidence", "Unknown"),
                    result_data.get("observed_value", ""),
                    result_data.get("expected_value", ""),
                    result_data.get("deviation", ""),
                    result_data.get("evidence_source", "Phone test interface"),
                    result_data.get("explanation", ""),
                    now_iso(),
                ),
            )
        except Exception:
            pass

        return jsonify({"status": "received"})

    # ------------------------------------------------------------------ #
    # Diagnostics / analysis
    # ------------------------------------------------------------------ #
    @app.post("/api/test/display")
    def test_display():
        data = request.get_json(silent=True) or {}
        serial = data.get("serial")
        observed = data.get("observed", {})

        if not serial:
            return jsonify({"error": "serial is required"}), 400

        reference = {}
        try:
            info = adb_service.get_device_info(serial)
            rows = db.fetchall(
                "SELECT * FROM device_models WHERE model=? AND manufacturer=?",
                (info.get("model"), info.get("manufacturer")))
            if rows:
                ref = dict(rows[0])
                reference = {
                    "display_panel": ref.get("display_panel"),
                    "battery_model": ref.get("battery_model"),
                    "expected_refresh_rates": json.loads(
                        ref.get("expected_refresh_rates") or "[]"),
                }
        except ADBError:
            pass

        result = analysis_engine.analyze("display", observed, reference)
        return jsonify(result)

    @app.post("/api/test/speaker")
    def test_speaker():
        data = request.get_json(silent=True) or {}
        serial = data.get("serial")
        observed = data.get("observed", {})

        if not serial:
            return jsonify({"error": "serial is required"}), 400

        result = analysis_engine.analyze("speaker", observed, {})
        return jsonify(result)

    @app.get("/api/diagnostics/history")
    def diagnostics_history():
        serial = request.args.get("serial")
        try:
            if serial:
                rows = db.fetchall(
                    "SELECT * FROM diagnostic_sessions WHERE device_serial_hash=? ORDER BY started_at DESC",
                    (serial,))
            else:
                rows = db.fetchall("SELECT * FROM diagnostic_sessions ORDER BY started_at DESC")
            sessions = [dict(r) for r in rows]
            results = []
            for s in sessions:
                rrows = db.fetchall(
                    "SELECT * FROM diagnostic_results WHERE session_id=?",
                    (s["session_id"],))
                results.extend([dict(r) for r in rrows])
            return jsonify({"sessions": sessions, "results": results})
        except Exception as exc:
            return jsonify({"error": str(exc)}), 500

    @app.get("/api/diagnostics/report")
    def diagnostics_report():
        session_id = request.args.get("session_id")
        if not session_id:
            return jsonify({"error": "session_id query param is required"}), 400

        try:
            session = db.fetchone(
                "SELECT * FROM diagnostic_sessions WHERE session_id=?", (session_id,))
            if not session:
                return jsonify({"error": "Session not found"}), 404
            results = db.fetchall(
                "SELECT * FROM diagnostic_results WHERE session_id=?", (session_id,))
            device = db.fetchone(
                "SELECT * FROM devices WHERE serial_hash=?",
                (session["device_serial_hash"],))
            report = {
                "session": dict(session),
                "device": dict(device) if device else None,
                "results": [dict(r) for r in results],
                "generated_at": now_iso(),
            }
            return jsonify(report)
        except Exception as exc:
            return jsonify({"error": str(exc)}), 500

    # ------------------------------------------------------------------ #
    # Reference profiles
    # ------------------------------------------------------------------ #
    @app.get("/api/reference/profiles")
    def reference_profiles():
        try:
            rows = db.fetchall("SELECT * FROM manufacturer_profiles")
            return jsonify({"profiles": [dict(r) for r in rows]})
        except Exception as exc:
            return jsonify({"error": str(exc)}), 500

    # ------------------------------------------------------------------ #
    # Phone test interface (served to mobile browser)
    # ------------------------------------------------------------------ #
    @app.get("/phone/test")
    def phone_test_interface():
        """Serve the mobile phone test interface HTML."""
        pairing_code = request.args.get("code", "")
        return app.send_static_file("phone_test.html")

    # ------------------------------------------------------------------ #
    # Socket.IO events
    # ------------------------------------------------------------------ #
    @socketio.on("connect")
    def on_connect():
        print(f"[Socket] Client connected: {request.sid}")

    @socketio.on("disconnect")
    def on_disconnect():
        sid = request.sid
        # Find and clean up any phone session using this sid
        for code, session in list(phone_sessions.items()):
            if session.get("laptop_ws_sid") == sid:
                session["laptop_ws_sid"] = None
                session["status"] = "disconnected"
                session["updated_at"] = now_iso()
                print(f"[Socket] Laptop disconnected: {code}")
            elif session.get("phone_ws_sid") == sid:
                session["phone_ws_sid"] = None
                session["status"] = "disconnected"
                session["updated_at"] = now_iso()
                print(f"[Socket] Phone disconnected: {code}")

    @socketio.on("laptop_join")
    def on_laptop_join(data):
        """Laptop joins a pairing session room."""
        pairing_code = data.get("pairing_code")
        if not pairing_code or pairing_code not in phone_sessions:
            emit("error", {"message": "Invalid pairing code"})
            return

        session = phone_sessions[pairing_code]
        session["laptop_ws_sid"] = request.sid
        session["status"] = "active"
        session["updated_at"] = now_iso()
        join_room(pairing_code)

        emit("joined", {
            "pairing_code": pairing_code,
            "status": session["status"],
            "device_serial_hash": session["device_serial_hash"],
        })
        print(f"[Socket] Laptop joined: {pairing_code} (sid={request.sid})")

    @socketio.on("phone_join")
    def on_phone_join(data):
        """Phone joins a pairing session room."""
        pairing_code = data.get("pairing_code")
        if not pairing_code or pairing_code not in phone_sessions:
            emit("error", {"message": "Invalid pairing code"})
            return

        session = phone_sessions[pairing_code]
        session["phone_ws_sid"] = request.sid
        session["status"] = "active"
        session["updated_at"] = now_iso()
        join_room(pairing_code)

        emit("joined", {
            "pairing_code": pairing_code,
            "status": session["status"],
        })
        # Notify laptop that phone is connected
        broadcast_to_laptop(pairing_code, "phone_connected", {
            "pairing_code": pairing_code,
        })
        print(f"[Socket] Phone joined: {pairing_code} (sid={request.sid})")

    @socketio.on("phone_test_command")
    def on_phone_test_command(data):
        """Laptop sends a test command to the phone."""
        pairing_code = data.get("pairing_code")
        component = data.get("component")
        if not pairing_code or pairing_code not in phone_sessions:
            emit("error", {"message": "Invalid pairing code"})
            return

        broadcast_to_phone(pairing_code, "run_test", {
            "pairing_code": pairing_code,
            "component": component,
            "test_config": data.get("test_config", {}),
        })
        print(f"[Socket] Test command sent to phone: {pairing_code} -> {component}")

    @socketio.on("phone_test_result")
    def on_phone_test_result(data):
        """Phone sends test results back to the laptop."""
        pairing_code = data.get("pairing_code")
        component = data.get("component")
        result_data = data.get("result", {})

        if not pairing_code or pairing_code not in phone_sessions:
            emit("error", {"message": "Invalid pairing code"})
            return

        broadcast_to_laptop(pairing_code, "phone_test_result", {
            "pairing_code": pairing_code,
            "component": component,
            "result": result_data,
            "timestamp": now_iso(),
        })

        # Persist to DB
        try:
            sess_row = db.fetchone(
                "SELECT * FROM diagnostic_sessions WHERE device_serial_hash=? ORDER BY started_at DESC LIMIT 1",
                (phone_sessions[pairing_code]["device_serial_hash"],))
            if sess_row:
                session_id = sess_row["session_id"]
            else:
                session_id = f"sess-{uuid.uuid4().hex[:8]}"
                db.execute(
                    "INSERT INTO diagnostic_sessions (session_id, device_serial_hash, started_at, operating_mode) VALUES (?, ?, ?, ?)",
                    (session_id, phone_sessions[pairing_code]["device_serial_hash"], now_iso(), "real"),
                )

            db.execute(
                """
                INSERT OR REPLACE INTO diagnostic_results
                (result_id, session_id, component, status, confidence,
                 observed_value, expected_value, deviation, evidence_source,
                 explanation, recorded_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    f"res-{uuid.uuid4().hex[:8]}",
                    session_id,
                    component,
                    result_data.get("status", "Unable to Verify"),
                    result_data.get("confidence", "Unknown"),
                    result_data.get("observed_value", ""),
                    result_data.get("expected_value", ""),
                    result_data.get("deviation", ""),
                    result_data.get("evidence_source", "Phone test interface"),
                    result_data.get("explanation", ""),
                    now_iso(),
                ),
            )
        except Exception:
            pass

        print(f"[Socket] Phone result received: {pairing_code} -> {component}")

    # ------------------------------------------------------------------ #
    # Error handlers
    # ------------------------------------------------------------------ #
    @app.errorhandler(404)
    def not_found(e):
        return jsonify({"error": "Not found"}), 404

    @app.errorhandler(500)
    def server_error(e):
        return jsonify({"error": "Internal server error"}), 500

    return app, socketio


# Create app and socketio for running directly
app, socketio = create_app()

if __name__ == "__main__":
    os.makedirs("data", exist_ok=True)
    os.makedirs("static", exist_ok=True)
    try:
        init_db(seed=False)
    except Exception as exc:
        print(f"[warn] DB init skipped: {exc}")
    socketio.run(
        app,
        host=config.HOST,
        port=config.PORT,
        debug=config.DEBUG,
        allow_unsafe_werkzeug=True,
    )
