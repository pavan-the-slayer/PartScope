import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Smartphone, Usb, AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { api } from "@/services/api";
import StatusChip, { SectionHeader, MetricCard } from "@/components/StatusChip";
import { useDeviceConnection } from "@/contexts/DeviceContext";

export default function ConnectDevice() {
  const navigate = useNavigate();
  const {
    devices,
    setDevices,
    selectDevice,
    adbAvailable,
    refreshDevices,
    connectionError,
  } = useDeviceConnection();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const loadDevices = async () => {
    setLoading(true);
    setError(null);
    try {
      await refreshDevices();
    } catch (e: any) {
      setError(e.message || "Failed to load devices");
    } finally {
      setLoading(false);
    }
  };

  const handleScan = async (device: any) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.scanDevice(device.serial_hash);
      setSelected(device.serial_hash);
      selectDevice(device);
      navigate(`/device?serial=${encodeURIComponent(device.serial_hash)}`);
    } catch (e: any) {
      setError(e.message || "Scan failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="px-6 py-8">
      <SectionHeader
        title="Connect Device"
        subtitle="Detect and connect to an Android device via ADB"
        icon={<Usb className="w-5 h-5" />}
      />

      {/* Connection diagnostics */}
      <div className="glass-panel rounded-xl p-6 mb-6 border border-charcoal-700">
        <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-3">ADB Connection Diagnostics</h3>
        <div className="space-y-2">
          <div className="flex justify-between">
            <span className="text-sm text-slate-400">ADB Available</span>
            <span className={`text-sm ${adbAvailable ? "text-green-400" : "text-red-400"}`}>
              {adbAvailable ? "Connected" : "Disconnected"}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-sm text-slate-400">Devices Detected</span>
            <span className="text-sm text-white">{devices.length}</span>
          </div>
          {connectionError && (
            <div className="flex justify-between">
              <span className="text-sm text-slate-400">Last Error</span>
              <span className="text-sm text-red-400 truncate max-w-xs">{connectionError}</span>
            </div>
          )}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <button
            onClick={loadDevices}
            disabled={loading}
            className="btn-secondary text-xs px-3 py-1.5"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Scanning…" : "Refresh Devices"}
          </button>
        </div>
      </div>

      {/* Device list */}
      <div className="glass-panel rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Detected Devices</h3>
        </div>

        {loading && (
          <div className="h-32 flex items-center justify-center">
            <div className="scan-ring w-8 h-8"></div>
          </div>
        )}

        {!loading && devices.length === 0 && (
          <div className="h-32 flex flex-col items-center justify-center text-center">
            <Smartphone className="w-10 h-10 text-slate-600 mb-2" />
            <p className="text-sm text-slate-500">No Android devices detected.</p>
            <p className="text-xs text-slate-500 mt-1">
              Enable USB debugging on your phone and connect via USB. Install ADB (Platform-Tools) first.
            </p>
          </div>
        )}

        {!loading && devices.length > 0 && (
          <div className="space-y-2">
            {devices.map((d) => (
              <div
                key={d.serial_hash}
                onClick={() => handleScan(d)}
                className={`cursor-pointer flex items-center justify-between p-4 rounded-lg border transition-all ${
                  selected === d.serial_hash
                    ? "bg-cyan-600/10 border-cyan-500/50"
                    : "bg-charcoal-800/50 border-charcoal-700 hover:bg-charcoal-700"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-charcoal-700 flex items-center justify-center">
                    <Smartphone className="w-5 h-5 text-cyan-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-white">{d.manufacturer} {d.model}</p>
                    <p className="text-xs text-slate-500 font-mono">{d.serial_hash}</p>
                    <p className="text-xs text-slate-500">Android {d.android_version}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusChip status={d.state === "device" ? "Verified" : "Unable to Verify"} size="sm" />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="mt-4 p-4 rounded-lg bg-red-900/20 border border-red-900/40 text-sm text-red-400">
          <AlertCircle className="w-4 h-4 mr-2" />
          {error}
        </div>
      )}
    </div>
  );
}
