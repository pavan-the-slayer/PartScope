"""PartsScope configuration management."""

import os
import socket
from dotenv import load_dotenv

load_dotenv()


def get_local_ip():
    """Detect the laptop's local network IP address for phone access."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-secret-key-change-in-production")
    DEBUG = os.getenv("FLASK_DEBUG", "1") == "1"
    OPERATING_MODE = os.getenv("OPERATING_MODE", "real")  # "demo" or "real"

    # Network - bind to 0.0.0.0 so phone on same WiFi can reach the laptop
    HOST = os.getenv("HOST", "0.0.0.0")
    PORT = int(os.getenv("PORT", "5000"))
    LOCAL_IP = os.getenv("LOCAL_IP", get_local_ip())
    BASE_URL = os.getenv("BASE_URL", f"http://{get_local_ip()}:{PORT}")

    CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()]

    # ADB
    ADB_PATH = os.getenv("ADB_PATH", "adb")
    ADB_HOST = os.getenv("ADB_HOST", "127.0.0.1")
    ADB_PORT = int(os.getenv("ADB_PORT", "5037"))
    ADB_TIMEOUT = int(os.getenv("ADB_TIMEOUT", "15"))

    # Database
    DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./data/partscope.db")
    SQLITE_CACHE_PATH = os.getenv("SQLITE_CACHE_PATH", "./data/cache.db")

    # Security
    ALLOWED_HOSTS = [h.strip() for h in os.getenv("ALLOWED_HOSTS", "*").split(",") if h.strip()]

    # Data sensitivity
    EXPOSE_SERIAL_NUMBERS = False
    EXPOSE_IMEI = False

    # Phone test interface
    PHONE_TEST_PATH = "/phone/test"
    PHONE_PAIRING_CODE_LENGTH = 6


config = Config()
