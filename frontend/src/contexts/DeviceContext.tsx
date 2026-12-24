import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import { io, Socket } from "socket.io-client";
import { api } from "@/services/api";

interface DeviceConnectionContextType {
  // ADB connection state
  adbAvailable: boolean;
  setADBAvailable: (available: boolean) => void;

  // Connected devices
  devices: any[];
  setDevices: (devices: any[]) => void;

  // Selected device
  selectedDevice: any | null;
  selectDevice: (device: any | null) => void;
  selectedSerial: string | null;

  // Phone pairing state (separate from ADB)
  phonePaired: boolean;
  pairingCode: string | null;
  phoneTestUrl: string | null;
  phoneWsConnected: boolean;
  setPhonePaired: (paired: boolean, code?: string, url?: string) => void;
  setPhoneWsConnected: (connected: boolean) => void;

  // WebSocket state
  wsConnected: boolean;
  wsUrl: string | null;
  setWsConnected: (connected: boolean, url?: string) => void;
  socket: Socket | null;
  setSocket: (socket: Socket | null) => void;

  // Active diagnostic session
  activeSessionId: string | null;
  setActiveSessionId: (id: string | null) => void;

  // API status flags
  batteryApiWorking: boolean;
  displayApiWorking: boolean;
  setBatteryApiWorking: (working: boolean) => void;
  setDisplayApiWorking: (working: boolean) => void;

  // Error messages
  connectionError: string | null;
  setConnectionError: (msg: string | null) => void;

  // Methods
  refreshDevices: () => Promise<void>;
  fetchHealth: () => Promise<void>;
}

const DeviceConnectionContext = createContext<DeviceConnectionContextType | undefined>(undefined);

export function DeviceConnectionProvider({ children }: { children: ReactNode }) {
  const [adbAvailable, setADBAvailable] = useState(false);
  const [devices, setDevices] = useState<any[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<any | null>(null);
  const [phonePaired, setPhonePairedState] = useState(false);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [phoneTestUrl, setPhoneTestUrl] = useState<string | null>(null);
  const [phoneWsConnected, setPhoneWsConnected] = useState(false);
  const [wsConnected, setWsConnectedState] = useState(false);
  const [wsUrl, setWsUrlState] = useState<string | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [batteryApiWorking, setBatteryApiWorking] = useState(false);
  const [displayApiWorking, setDisplayApiWorking] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [healthFetched, setHealthFetched] = useState(false);

  const selectedSerial = selectedDevice?.serial_hash || null;

  const setPhonePaired = useCallback((paired: boolean, code?: string, url?: string) => {
    setPhonePairedState(paired);
    if (code) setPairingCode(code);
    if (url) setPhoneTestUrl(url);
  }, []);

  const setWsConnected = useCallback((connected: boolean, url?: string) => {
    setWsConnectedState(connected);
    if (url) setWsUrlState(url);
  }, []);

  const refreshDevices = useCallback(async () => {
    try {
      const res = await api.getDevices();
      setDevices(res.devices || []);
      setADBAvailable(true);
      setConnectionError(null);
    } catch (e: any) {
      setADBAvailable(false);
      setConnectionError(e.message || "Failed to detect ADB devices");
      console.error("[DeviceContext] ADB device detection failed:", e);
    }
  }, []);

  const fetchHealth = useCallback(async () => {
    try {
      const res = await api.getHealth();
      setADBAvailable(res.adb_available === true);
      const baseUrl = res.base_url || "http://127.0.0.1:5000";
      setWsUrlState(baseUrl.replace(/^http/, "ws"));
      setConnectionError(null);
    } catch (e: any) {
      setADBAvailable(false);
      setConnectionError(e.message || "Backend not reachable");
      console.error("[DeviceContext] Health check failed:", e);
    } finally {
      setHealthFetched(true);
    }
  }, []);

  // Initial load - restore from sessionStorage if available
  useEffect(() => {
    // Restore selected device from sessionStorage
    try {
      const stored = sessionStorage.getItem("partscope_selected_device");
      if (stored && !selectedDevice) {
        const device = JSON.parse(stored);
        setSelectedDevice(device);
      }
    } catch {}
    refreshDevices();
    fetchHealth();
  }, [refreshDevices, fetchHealth, selectedDevice]);

  // Periodic device refresh (every 10 seconds)
  useEffect(() => {
    const interval = setInterval(refreshDevices, 10000);
    return () => clearInterval(interval);
  }, [refreshDevices]);

  const value: DeviceConnectionContextType = {
    adbAvailable,
    setADBAvailable,
    devices,
    setDevices,
    selectedDevice,
    selectDevice: (device: any | null) => {
      setSelectedDevice(device);
      try {
        if (device) {
          sessionStorage.setItem("partscope_selected_device", JSON.stringify(device));
          sessionStorage.setItem("partscope_selected_serial", device.serial_hash);
        } else {
          sessionStorage.removeItem("partscope_selected_device");
          sessionStorage.removeItem("partscope_selected_serial");
        }
      } catch {}
    },
    selectedSerial,
    phonePaired,
    pairingCode,
    phoneTestUrl,
    phoneWsConnected,
    setPhonePaired,
    setPhoneWsConnected,
    wsConnected,
    wsUrl,
    setWsConnected,
    socket,
    setSocket,
    activeSessionId,
    setActiveSessionId,
    batteryApiWorking,
    displayApiWorking,
    setBatteryApiWorking,
    setDisplayApiWorking,
    connectionError,
    setConnectionError,
    refreshDevices,
    fetchHealth,
  };

  return (
    <DeviceConnectionContext.Provider value={value}>
      {children}
    </DeviceConnectionContext.Provider>
  );
}

export const useDeviceConnection = (): DeviceConnectionContextType => {
  const ctx = useContext(DeviceConnectionContext);
  if (!ctx) {
    throw new Error("useDeviceConnection must be used within DeviceConnectionProvider");
  }
  return ctx;
};
