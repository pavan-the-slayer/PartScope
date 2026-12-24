import { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Smartphone, AlertTriangle, Info } from "lucide-react";
import { api } from "@/services/api";
import StatusChip, { SectionHeader } from "@/components/StatusChip";
import { io } from "socket.io-client";
import { useDeviceConnection } from "@/contexts/DeviceContext";

const GRID_SIZE = 8; // 8x8 touch grid

export default function TouchscreenTest() {
  const navigate = useNavigate();
  const {
    selectedDevice,
    selectedSerial,
    setConnectionError,
  } = useDeviceConnection();

  // Fall back to URL serial param for backward compatibility
  const urlSerial = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("serial") || "" : "";
  const serial = selectedSerial || urlSerial;

  const [pairing, setPairing] = useState<any>(null);
  const [phoneStatus, setPhoneStatus] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [socket, setSocket] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(false);
  }, [serial]);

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
      if (data.pairing_code === pairing?.pairing_code && data.component === "touchscreen") {
        setResult(data.result);
      }
    });

    ws.on("phone_connected", (data: any) => {
      setPhoneStatus((prev: any) => ({ ...prev, phone_ws_sid: data?.phone_ws_sid, status: "active" }));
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
      setConnectionError(`Phone pairing failed: ${e.message}`);
    }
  };

  const sendTestToPhone = async () => {
    if (!pairing?.pairing_code || !socket) return;
    try {
      socket.emit("phone_test_command", {
        pairing_code: pairing.pairing_code,
        component: "touchscreen",
        test_config: {},
      });
    } catch (e: any) {
      setError(e.message || "Failed to send test command");
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="scan-ring w-12 h-12 mb-3"></div>
        <p className="text-sm text-slate-400">Loading…</p>
      </div>
    );
  }

  return (
    <div className="px-6 py-8">
      <SectionHeader title="Touchscreen Test" icon={<Smartphone className="w-5 h-5" />} />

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
              <span className="text-sm text-slate-400">Touchscreen Test</span>
              <span className="text-sm text-red-400">Cannot run without device</span>
            </div>
            <div className="flex justify-between">
              <span className="text-sm text-slate-400">Phone Browser</span>
              <span className="text-sm text-red-400">Not paired</span>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-3">
            Select a device from the Dashboard, then pair the phone to run touchscreen tests.
          </p>
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-900/20 border border-red-900/40 text-sm text-red-400">
          {error}
        </div>
      )}

      {!serial && (
        <div className="text-center py-20">
          <p className="text-sm text-slate-500">No device selected.</p>
        </div>
      )}

      {serial && (
        <>
          {/* Phone Pairing */}
          <div className="glass-panel rounded-xl p-6 mb-6">
            <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-3">Phone Connection</h3>
            {!pairing ? (
              <div className="flex items-center justify-center gap-2">
                <button
                  onClick={createPairing}
                  className="btn-primary"
                >
                  <Smartphone className="w-4 h-4 mr-2" />
                  Pair Phone for Touch Test
                </button>
              </div>
            ) : (
              <>
                <div className="mb-3">
                  <p className="text-xs text-slate-400 uppercase tracking-wider">Pairing Code</p>
                  <span className="font-mono text-cyan-400 text-sm">{pairing.pairing_code}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${phoneStatus?.status === "active" ? "bg-green-500" : "bg-slate-600"}`}></span>
                  <span className="text-xs text-slate-400">
                    {phoneStatus?.status === "active" ? "Phone connected - ready for tests" : "Waiting for phone to connect via WebSocket"}
                  </span>
                </div>
                <div className="mt-4">
                  <button
                    onClick={sendTestToPhone}
                    disabled={!phoneStatus?.phone_ws_sid}
                    className="w-full btn-primary"
                  >
                    {phoneStatus?.phone_ws_sid ? "Send Touch Test to Phone" : "Waiting for phone…"}
                  </button>
                  <p className="text-xs text-slate-500 text-center mt-2">
                    Open the test URL on your phone's browser, then tap cells on the phone screen.
                  </p>
                </div>
              </>
            )}
          </div>

          {/* Local fallback (laptop touch grid) */}
          <div className="glass-panel rounded-xl p-6 mb-6">
            <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-3">Local Touch Grid (Fallback)</h3>
            <p className="text-xs text-slate-500 mb-3">
              If phone pairing is unavailable, test touchscreen locally on this laptop.
            </p>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="glass-panel rounded-xl p-6 lg:min-h-[400px] flex flex-col relative">
                <div className="absolute top-4 right-4 text-xs text-slate-500">
                  Laptop fallback - not phone hardware
                </div>
                <div
                  className="w-full max-w-md aspect-square bg-charcoal-800 rounded-lg border border-charcoal-700 relative overflow-hidden grid"
                  style={{
                    gridTemplateColumns: `repeat(${GRID_SIZE}, 1fr)`,
                    gridTemplateRows: `repeat(${GRID_SIZE}, 1fr)`,
                  }}
                >
                  {Array.from({ length: GRID_SIZE * GRID_SIZE }).map((_, i) => (
                    <div
                      key={i}
                      className="border border-charcoal-700/50 bg-charcoal-900/50"
                    />
                  ))}
                </div>
              </div>
              <div className="glass-panel rounded-xl p-6 flex flex-col">
                <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Results</h4>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-sm text-slate-400">Note:</span>
                    <span className="text-sm text-amber-400">Local laptop test - not phone hardware</span>
                  </div>
                </div>
                <button onClick={() => navigate("/connect")} className="mt-4 btn-secondary w-full">
                  Pair Phone First
                </button>
              </div>
            </div>
          </div>

          {result && (
            <div className="glass-panel rounded-xl p-6">
              <div className="flex items-start gap-3 mb-3">
                <div className="mt-1">
                  {result.status === "Verified" && <span className="w-5 h-5 text-green-400">✓</span>}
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
                <div className="flex justify-between"><span>Observed:</span> <span className="text-white truncate max-w-xs">{result.observed_value}</span></div>
                <div className="flex justify-between"><span>Expected:</span> <span className="text-white">{result.expected_value}</span></div>
                <div className="flex justify-between"><span>Deviation:</span> <span className="text-white">{result.deviation}</span></div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
