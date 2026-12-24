import { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Monitor, RefreshCw, AlertTriangle, Info, Smartphone } from "lucide-react";
import { api } from "@/services/api";
import { SectionHeader, MetricCard } from "@/components/StatusChip";
import { io } from "socket.io-client";
import { useDeviceConnection } from "@/contexts/DeviceContext";

function CheckCircleIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}
    >
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export default function DisplayAnalysis() {
  const navigate = useNavigate();
  const {
    selectedDevice,
    selectedSerial,
    setDisplayApiWorking,
    setConnectionError,
  } = useDeviceConnection();

  // Fall back to URL serial param for backward compatibility
  const urlSerial = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("serial") || "" : "";
  const serial = selectedSerial || urlSerial;

  const [display, setDisplay] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [pairing, setPairing] = useState<any>(null);
  const [phoneStatus, setPhoneStatus] = useState<any>(null);
  const [socket, setSocket] = useState<any>(null);

  useEffect(() => {
    if (!serial) return;
    setLoading(true);
    setError(null);
    api.getDeviceDisplay(serial)
      .then((data) => {
        setDisplay(data);
        setDisplayApiWorking(true);
      })
      .catch((e: any) => {
        setError(e.message || "Failed to load display data");
        setDisplayApiWorking(false);
        setConnectionError(`Display API failed: ${e.message}`);
      })
      .finally(() => setLoading(false));
  }, [serial, setDisplayApiWorking, setConnectionError]);

  useEffect(() => {
    if (!serial) return;
    const wsUrl = "http://127.0.0.1:5000";
    const ws = io(wsUrl, { transports: ["websocket", "polling"] });
    setSocket(ws);

    ws.on("connect", () => {
      if (pairing?.pairing_code) {
        ws.emit("laptop_join", { pairing_code: pairing.pairing_code });
      }
    });

    ws.on("phone_test_result", (data: any) => {
      if (data.pairing_code === pairing?.pairing_code && data.component === "display") {
        setResult(data.result);
      }
    });

    return () => {
      ws.disconnect();
    };
  }, [pairing, serial]);

  const createPairing = async () => {
    if (!serial) return;
    try {
      const res = await api.phonePair(serial);
      setPairing(res);
      if (socket) {
        socket.emit("laptop_join", { pairing_code: res.pairing_code });
      }
    } catch (e: any) {
      setError(e.message || "Failed to create pairing");
    }
  };

  const sendTestToPhone = async () => {
    if (!pairing?.pairing_code || !socket) return;
    try {
      socket.emit("phone_test_command", {
        pairing_code: pairing.pairing_code,
        component: "display",
        test_config: {},
      });
    } catch (e: any) {
      setError(e.message || "Failed to send test command");
    }
  };

  const runTest = async () => {
    if (!serial) return;
    setLoading(true);
    try {
      const observed = {
        refresh_rate: display?.refresh_rate || "UNKNOWN",
        supported_refresh_rates: display?.supported_refresh_rates || [],
        physical_resolution: display?.physical_resolution || "UNKNOWN",
        panel_id: display?.panel_id || "UNKNOWN",
      };
      const res = await api.testDisplay(serial, observed);
      setResult(res);
    } catch (e: any) {
      setError(e.message || "Display test failed");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="scan-ring w-12 h-12 mb-3"></div>
        <p className="text-sm text-slate-400">Loading display data…</p>
      </div>
    );
  }

  return (
    <div className="px-6 py-8">
      <SectionHeader title="Display Analysis" icon={<Monitor className="w-5 h-5" />} />

      {/* Connection diagnostics */}
      {!serial && (
        <div className="glass-panel rounded-xl p-6 mb-6 border border-charcoal-700">
          <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-3">Connection Diagnostics</h3>
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-sm text-slate-400">ADB Status</span>
              <span className="text-sm text-red-400">No device selected</span>
            </div>
            <div className="flex justify-between">
              <span className="text-sm text-slate-400">Display API</span>
              <span className="text-sm text-red-400">Cannot run without device</span>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-3">
            Select a device from the Dashboard to view display information.
          </p>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 rounded-lg bg-red-900/20 border border-red-900/40 text-sm text-red-400">
          {error}
        </div>
      )}

      {!display && serial && (
        <div className="text-center py-20">
          <p className="text-sm text-slate-500">Loading display data for selected device…</p>
        </div>
      )}

      {display && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
            <MetricCard title="Refresh Rate" value={display.refresh_rate || "UNKNOWN"} />
            <MetricCard title="Physical Resolution" value={display.physical_resolution || "UNKNOWN"} />
            <MetricCard title="Density" value={`${display.density || "UNKNOWN"} dpi`} />
            <MetricCard title="Panel ID" value={display.panel_id || "UNKNOWN"} />
          </div>

          {/* Phone Pairing for Display Patterns */}
          <div className="glass-panel rounded-xl p-6 mb-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Phone Display Patterns</h3>
              {!pairing ? (
                <button
                  onClick={createPairing}
                  className="btn-secondary text-xs px-3 py-1.5"
                >
                  <Smartphone className="w-3 h-3 mr-1" />
                  Pair Phone
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${phoneStatus?.status === "active" ? "bg-green-500" : "bg-slate-600"}`}></span>
                  <span className="text-xs text-slate-400">
                    {phoneStatus?.status === "active" ? "Phone connected" : "Waiting for phone…"}
                  </span>
                </div>
              )}
            </div>
            <p className="text-xs text-slate-500 mb-3">
              Fullscreen color patterns display on the phone screen for visual inspection.
            </p>
            {pairing && phoneStatus?.phone_ws_sid && (
              <button
                onClick={sendTestToPhone}
                className="w-full btn-primary mb-3"
              >
                <Monitor className="w-4 h-4 mr-2" />
                Send Display Test to Phone
              </button>
            )}
            {!pairing && (
              <p className="text-xs text-amber-400 mb-3">
                Pair a phone to display fullscreen test patterns on the device screen.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-panel rounded-xl p-6">
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">Display Details</h3>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-400">Physical Resolution</span>
                  <span className="text-white font-mono">{display.physical_resolution || "UNKNOWN"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Logical Resolution</span>
                  <span className="text-white font-mono">{display.logical_resolution || "UNKNOWN"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Density</span>
                  <span className="text-white font-mono">{display.density || "UNKNOWN"} dpi</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Current Refresh Rate</span>
                  <span className="text-white font-mono">{display.refresh_rate || "UNKNOWN"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Supported Rates</span>
                  <span className="text-white font-mono">{JSON.stringify(display.supported_refresh_rates || [])}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Panel ID</span>
                  <span className="text-white font-mono">{display.panel_id || "UNKNOWN"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Touch Controller</span>
                  <span className="text-white font-mono">{display.touch_controller || "UNKNOWN"}</span>
                </div>
              </div>
            </div>

            <div className="glass-panel rounded-xl p-6">
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">ADB Analysis</h3>
              <p className="text-xs text-slate-500 mb-3">
                Compares current refresh rate against manufacturer reference modes. A 60 Hz reading alone is not proof of replacement.
              </p>
              <button
                onClick={runTest}
                disabled={loading}
                className="w-full btn-primary mb-4"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                {loading ? "Analyzing…" : "Run Display Analysis"}
              </button>
              {result && (
                <div className="bg-charcoal-800/50 rounded-lg p-4 border border-charcoal-700">
                  <div className="flex items-start gap-3 mb-3">
                    <div className="mt-1">
                      {result.status === "Verified" && <CheckCircleIcon className="w-5 h-5 text-green-400" />}
                      {result.status === "Mismatch Detected" && <AlertTriangle className="w-5 h-5 text-orange-400" />}
                      {result.status === "Unable to Verify" && <Info className="w-5 h-5 text-slate-400" />}
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Status</p>
                      <span className="text-sm font-bold text-white">{result.status}</span>
                      <span className="text-xs text-slate-500 ml-1">({result.confidence} confidence)</span>
                    </div>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">{result.explanation}</p>
                  <div className="mt-3 space-y-1 text-xs text-slate-400">
                    <div className="flex justify-between"><span>Observed:</span> <span className="text-white">{result.observed_value}</span></div>
                    <div className="flex justify-between"><span>Expected:</span> <span className="text-white">{result.expected_value}</span></div>
                    <div className="flex justify-between"><span>Deviation:</span> <span className="text-white">{result.deviation}</span></div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
