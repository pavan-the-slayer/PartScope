import { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Smartphone, Cpu, Info, Terminal, Copy } from "lucide-react";
import { api } from "@/services/api";
import StatusChip, { SectionHeader } from "@/components/StatusChip";
import { useDeviceConnection } from "@/contexts/DeviceContext";

export default function DeviceInformation() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const {
    selectedDevice,
    selectedSerial,
    setConnectionError,
  } = useDeviceConnection();

  // Fall back to URL serial param for backward compatibility
  const urlSerial = searchParams.get("serial") || "";
  const serial = selectedSerial || urlSerial;

  const [device, setDevice] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!serial) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    api.getDeviceInfo(serial)
      .then((data) => {
        setDevice(data);
        // Update the selected device with full info from ADB
        // Note: selectDevice is not available here directly, but we use selectedSerial from context
      })
      .catch((e: any) => {
        setError(e.message || "Failed to load device info");
        setConnectionError(`Device info API failed: ${e.message}`);
      })
      .finally(() => setLoading(false));
  }, [serial, setConnectionError]);

  const copy = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="scan-ring w-12 h-12 mb-3"></div>
        <p className="text-sm text-slate-400">Loading device information…</p>
      </div>
    );
  }

  if (!device && !selectedDevice) {
    return (
      <div className="px-6 py-8">
        <SectionHeader title="Device Information" icon={<Smartphone className="w-5 h-5" />} />
        <p className="text-sm text-slate-500">No device selected. <span className="text-cyan-400 underline cursor-pointer" onClick={() => navigate("/connect")}>Connect a device</span>.</p>
      </div>
    );
  }

  // Use ADB-fetched device data if available, fall back to context device
  const displayDevice = device || selectedDevice;

  return (
    <div className="px-6 py-8">
      <SectionHeader title="Device Information" icon={<Smartphone className="w-5 h-5" />} />

      {error && (
        <div className="mb-6 p-4 rounded-lg bg-red-900/20 border border-red-900/40 text-sm text-red-400">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="glass-panel rounded-xl p-6">
          <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">Device Identity</h3>
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded bg-charcoal-800 flex items-center justify-center text-cyan-400 flex-shrink-0 mt-0.5">
                <Cpu className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase tracking-wider">Manufacturer</p>
                <p className="text-sm text-white">{displayDevice?.manufacturer || "Unavailable"}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded bg-charcoal-800 flex items-center justify-center text-cyan-400 flex-shrink-0 mt-0.5">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase tracking-wider">Model</p>
                <p className="text-sm text-white">{displayDevice?.model || "Unavailable"}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded bg-charcoal-800 flex items-center justify-center text-cyan-400 flex-shrink-0 mt-0.5">
                <Info className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase tracking-wider">Android Version</p>
                <p className="text-sm text-white">{displayDevice?.android_version || "Unavailable"}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded bg-charcoal-800 flex items-center justify-center text-cyan-400 flex-shrink-0 mt-0.5">
                <Terminal className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs text-slate-500 uppercase tracking-wider">Build Number</p>
                <p className="text-sm text-white font-mono">{displayDevice?.build_number || "Unavailable"}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="glass-panel rounded-xl p-6">
          <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">Display &amp; Hardware</h3>
          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="text-sm text-slate-400">Physical Resolution</span>
              <span className="text-sm text-white font-mono">{displayDevice?.screen_resolution && displayDevice.screen_resolution !== "UNKNOWN" ? displayDevice.screen_resolution : "Unavailable"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-sm text-slate-400">Logical Resolution</span>
              <span className="text-sm text-white font-mono">{displayDevice?.logical_resolution && displayDevice.logical_resolution !== "UNKNOWN" ? displayDevice.logical_resolution : displayDevice?.screen_resolution && displayDevice.screen_resolution !== "UNKNOWN" ? displayDevice.screen_resolution : "Unavailable"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-sm text-slate-400">Display Density</span>
              <span className="text-sm text-white font-mono">{displayDevice?.screen_density && displayDevice.screen_density !== "UNKNOWN" ? `${displayDevice.screen_density} dpi` : "Unavailable"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-sm text-slate-400">Refresh Rate</span>
              <span className="text-sm text-white font-mono">{displayDevice?.refresh_rate && displayDevice.refresh_rate !== "UNKNOWN" ? displayDevice.refresh_rate : "Unavailable"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-sm text-slate-400">Connection State</span>
              <StatusChip status={displayDevice?.status === "connected" ? "Verified" : "Unable to Verify"} size="sm" />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 glass-panel rounded-xl p-6">
        <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">Privacy Notice</h3>
        <p className="text-sm text-slate-400 leading-relaxed">
          PartsScope never exposes IMEI or raw serial numbers in the interface. The serial shown above
          is a one-way hash used only internally for session tracking. No personal files, passwords, or
          private phone data are collected or uploaded without explicit consent.
        </p>
      </div>

      <div className="mt-6 flex items-center gap-2">
        <button
          onClick={() => copy(serial)}
          className="btn-secondary"
        >
          <Copy className="w-4 h-4 mr-2" /> Copy Serial Hash
        </button>
        <button
          onClick={() => navigate("/battery")}
          className="btn-primary"
        >
          Continue to Battery Analysis
        </button>
      </div>
    </div>
  );
}
