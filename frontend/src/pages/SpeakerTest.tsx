import { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Mic, Volume2, AlertTriangle, Info } from "lucide-react";
import { api } from "@/services/api";
import StatusChip, { SectionHeader } from "@/components/StatusChip";
import { io } from "socket.io-client";
import { useDeviceConnection } from "@/contexts/DeviceContext";

const FREQUENCIES = [100, 250, 500, 1000, 2000, 5000, 10000];

export default function SpeakerTest() {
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
  const [freqResults, setFreqResults] = useState<Record<number, number>>({});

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
      if (data.pairing_code === pairing?.pairing_code && data.component === "speaker") {
        setResult(data.result);
        if (data.result.frequency_response) {
          setFreqResults(data.result.frequency_response);
        }
      }
    });

    ws.on("phone_connected", (data: any) => {
      setPhoneStatus((prev: any) => ({ ...prev, status: "active" }));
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
        component: "speaker",
        test_config: { frequencies: FREQUENCIES },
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
      <SectionHeader title="Speaker Test" icon={<Mic className="w-5 h-5" />} />
      <span className="text-xs text-slate-500">Acoustic frequency sweep via phone</span>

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
              <span className="text-sm text-slate-400">Speaker Test</span>
              <span className="text-sm text-red-400">Cannot run without device</span>
            </div>
            <div className="flex justify-between">
              <span className="text-sm text-slate-400">Phone Browser</span>
              <span className="text-sm text-red-400">Not paired</span>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-3">
            Select a device from the Dashboard, then pair the phone to run speaker tests.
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
                  <Mic className="w-4 h-4 mr-2" />
                  Pair Phone for Speaker Test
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
                    {phoneStatus?.phone_ws_sid ? "Send Speaker Test to Phone" : "Waiting for phone…"}
                  </button>
                  <p className="text-xs text-slate-500 text-center mt-2">
                    The phone will play test tones through its speaker and record with its microphone.
                  </p>
                </div>
              </>
            )}
          </div>

          {/* Frequency Response Graph (from phone results) */}
          {Object.keys(freqResults).length > 0 && (
            <div className="glass-panel rounded-xl p-6 mb-6">
              <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-3">Frequency Response (Phone)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-4 lg:grid-cols-7 gap-2 mb-4">
                {FREQUENCIES.map((f) => {
                  const db = freqResults[f];
                  const height = db !== undefined ? Math.max(10, Math.min(120, 60 + db * 4)) : 10;
                  return (
                    <div key={f} className="flex flex-col items-center gap-1">
                      <div
                        className="w-full bg-cyan-600/30 rounded-t-lg"
                        style={{ height: `${height}px`, width: "100%" }}
                      ></div>
                      <span className="text-[10px] text-slate-500">{f}</span>
                      <span className="text-[10px] text-slate-400">{db !== undefined ? db + " dB" : "—"}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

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
                <div className="flex justify-between"><span>Observed:</span> <span className="text-white">{result.observed_value}</span></div>
                <div className="flex justify-between"><span>Deviation:</span> <span className="text-white">{result.deviation}</span></div>
              </div>
            </div>
          )}

          {/* Local fallback info */}
          <div className="mt-6 text-xs text-slate-500 leading-relaxed">
            ⚠ Speaker test runs on the phone using Web Audio API. Results are indicative only - room acoustics,
            microphone quality, volume settings, and speaker wear affect measurements. Not definitive proof
            of speaker authenticity.
          </div>
        </>
      )}
    </div>
  );
}
