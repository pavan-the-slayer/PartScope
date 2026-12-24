import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Battery,
  Smartphone,
  Monitor,
  Mic,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  HelpCircle,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/services/api";
import StatusChip, { SectionHeader, MetricCard, EmptyState } from "@/components/StatusChip";
import PhonePairing from "@/components/PhonePairing";
import { io } from "socket.io-client";
import { useDeviceConnection } from "@/contexts/DeviceContext";

export default function Dashboard() {
  const navigate = useNavigate();
  const {
    devices,
    setDevices,
    selectedDevice,
    selectDevice,
    adbAvailable,
    wsConnected,
    setWsConnected,
    socket,
    setSocket,
    fetchHealth,
    refreshDevices,
  } = useDeviceConnection();

  const [loading, setLoading] = useState(true);
  const [results, setResults] = useState<any[]>([]);
  const [health, setHealth] = useState<any>(null);
  const [phoneResults, setPhoneResults] = useState<any[]>([]);

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    // Connect to WebSocket for real-time phone results
    const wsUrl = health?.base_url || "http://127.0.0.1:5000";
    const wsUrlWs = wsUrl.replace(/^http/, "ws");
    const ws = io(wsUrlWs, { transports: ["websocket", "polling"] });
    setSocket(ws);
    setWsConnected(true, wsUrlWs);

    ws.on("connect", () => {
      console.log("[WS] Laptop connected");
      setWsConnected(true, wsUrlWs);
    });

    ws.on("disconnect", () => {
      console.log("[WS] Laptop disconnected");
      setWsConnected(false);
    });

    ws.on("phone_test_result", (data: any) => {
      console.log("[WS] Phone result:", data);
      setPhoneResults((prev) => [data, ...prev.slice(0, 9)]);
      setResults((prev) => [...prev, {
        component: data.component,
        status: data.result.status,
        confidence: data.result.confidence,
        observed_value: data.result.observed_value,
        expected_value: data.result.expected_value,
        deviation: data.result.deviation,
        evidence_source: data.result.evidence_source,
        explanation: data.result.explanation,
        recorded_at: data.timestamp,
      }]);
    });

    ws.on("phone_connected", (data: any) => {
      console.log("[WS] Phone connected:", data);
    });

    return () => {
      ws.disconnect();
      setWsConnected(false);
    };
  }, [health, setWsConnected]);

  const load = async () => {
    try {
      setLoading(true);
      const [devRes, histRes, healthRes] = await Promise.all([
        api.getDevices(),
        api.getDiagnosticsHistory(),
        api.getHealth(),
      ]);
      setDevices(devRes.devices || []);
      setResults(histRes.results || []);
      setHealth(healthRes);
      // Auto-select first device if none selected
      if (!selectedDevice && devRes.devices && devRes.devices.length > 0) {
        selectDevice(devRes.devices[0]);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleDeviceClick = (device: any) => {
    selectDevice(device);
    // Store serial in session for pages that might still read URL params
    sessionStorage.setItem("partscope_selected_serial", device.serial_hash);
    sessionStorage.setItem("partscope_selected_device", JSON.stringify(device));
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="scan-ring w-12 h-12 mb-3"></div>
        <p className="text-sm text-slate-400">Loading diagnostic data…</p>
      </div>
    );
  }

  return (
    <div className="px-6 py-8">
      <SectionHeader
        title="Diagnostic Dashboard"
        subtitle="Overview of connected device and latest diagnostic results"
        icon={<Smartphone className="w-5 h-5" />}
      />

      {/* Health / mode banner */}
      <div className="glass-panel rounded-xl p-4 mb-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-cyan-400" />
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wider">Operating Mode</p>
            <p className="font-medium text-white">Real Device Mode</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className={`w-2 h-2 rounded-full ${health?.adb_available ? "bg-green-500" : "bg-slate-600"}`}></span>
          ADB {health?.adb_available ? "available" : "not available"}
        </div>
        {health?.local_ip && (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className={`w-2 h-2 rounded-full ${socket ? "bg-green-500" : "bg-slate-600"}`}></span>
            WebSocket {socket ? "connected" : "disconnected"}
          </div>
        )}
      </div>

      {/* Primary device card */}
      {selectedDevice ? (
        <div className="glass-panel rounded-2xl p-6 mb-6 border-l-4 border-cyan-500">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider">Connected Device</p>
              <h3 className="text-xl font-semibold">{selectedDevice.manufacturer} {selectedDevice.model}</h3>
              <p className="text-sm text-slate-500 font-mono">
                {selectedDevice.serial_hash} &bull; Android {selectedDevice.android_version}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <StatusChip status={selectedDevice.status === "connected" ? "Verified" : "Unable to Verify"} size="sm" />
              <button
                onClick={() => navigate("/device")}
                className="ml-3 btn-secondary"
              >
                View Details
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <MetricCard title="Battery Health" value={selectedDevice.battery_health || "Unavailable"} />
            <MetricCard title="Refresh Rate" value="Active" label={selectedDevice.refresh_rate || "Unavailable"} />
            <MetricCard title="Resolution" value={selectedDevice.screen_resolution || "Unavailable"} />
            <MetricCard title="Density" value={`${selectedDevice.screen_density || "Unavailable"} dpi`} />
          </div>

          {/* Phone Pairing Section */}
          <div className="mt-6">
            <PhonePairing
              serial={selectedDevice.serial_hash}
              onPhoneConnected={() => {
                // Phone pairing is separate from ADB connection
                console.log("[Dashboard] Phone paired via pairing component");
              }}
            />
          </div>
        </div>
      ) : (
        <EmptyState
          title="No device connected"
          subtitle="Connect an Android phone via USB and enable USB debugging."
          actionLabel="Connect Device"
          action={() => navigate("/connect")}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-panel rounded-xl p-5">
          <SectionHeader title="Latest Diagnostic Results" icon={<Monitor className="w-5 h-5" />} />
          {results.length > 0 ? (
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm text-slate-400">{results[0].component}</span>
              <StatusChip status={results[0].status} size="sm" />
            </div>
          ) : (
            <p className="text-sm text-slate-500">No diagnostic results yet.</p>
          )}
        </div>

        <div className="glass-panel rounded-xl p-5 flex flex-col">
          <SectionHeader title="Component Status" icon={<CheckCircle2 className="w-5 h-5" />} />
          <div className="space-y-3">
            {[
              { name: "Battery", icon: Battery, status: selectedDevice?.battery_health ? "Verified" : "Unable to Verify" },
              { name: "Display", icon: Monitor, status: selectedDevice?.screen_resolution ? "Verified" : "Unable to Verify" },
              { name: "Touchscreen", icon: Smartphone, status: "Unable to Verify" },
              { name: "Speaker", icon: Mic, status: "Unable to Verify" },
            ].map((c) => (
              <div key={c.name} className="flex items-center justify-between p-3 rounded-lg bg-charcoal-800/50 border border-charcoal-700">
                <div className="flex items-center gap-3">
                  <c.icon className="w-4 h-4 text-slate-400" />
                  <span className="text-sm">{c.name}</span>
                </div>
                <StatusChip status={c.status} size="sm" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Real-time phone results */}
      {phoneResults.length > 0 && (
        <div className="mt-8 glass-panel rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <SectionHeader title="Phone Test Results (Live)" icon={<Mic className="w-4 h-4" />} />
            <span className="text-xs text-cyan-400">Live from phone</span>
          </div>
          <div className="space-y-2">
            {phoneResults.map((r) => (
              <div key={`${r.component}-${r.timestamp}`} className="flex items-center justify-between p-2 rounded-lg bg-charcoal-800/50 border border-charcoal-700">
                <div>
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{r.component}</p>
                  <p className="text-xs text-white">{r.result.explanation || r.result.observed_value}</p>
                </div>
                <StatusChip status={r.result.status} size="sm" />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-8 flex items-center gap-2 text-xs text-slate-500">
        <RefreshCw className="w-3 h-3" />
        <button onClick={load} className="hover:text-cyan-400 underline underline-offset-2">Refresh</button>
      </div>
    </div>
  );
}
