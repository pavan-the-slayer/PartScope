import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Battery, AlertTriangle, CheckCircle2, HelpCircle, RefreshCw } from "lucide-react";
import { api } from "@/services/api";
import StatusChip, { SectionHeader, MetricCard } from "@/components/StatusChip";
import { useDeviceConnection } from "@/contexts/DeviceContext";

const AGE_PROMPT = "Enter device age in years (used for battery wear analysis)";

export default function BatteryAnalysis() {
  const navigate = useNavigate();
  const {
    selectedDevice,
    selectedSerial,
    setBatteryApiWorking,
    batteryApiWorking,
    setConnectionError,
  } = useDeviceConnection();

  // Fall back to URL serial param for backward compatibility
  const urlSerial = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("serial") || "" : "";
  const serial = selectedSerial || urlSerial;

  const [battery, setBattery] = useState<any>(null);
  const [deviceAge, setDeviceAge] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [analysis, setAnalysis] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!serial) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    api.getDeviceBattery(serial)
      .then((data) => {
        setBattery(data);
        setBatteryApiWorking(true);
      })
      .catch((e: any) => {
        setError(e.message || "Failed to load battery data");
        setBatteryApiWorking(false);
        setConnectionError(`Battery API failed: ${e.message}`);
      })
      .finally(() => setLoading(false));
  }, [serial, setBatteryApiWorking, setConnectionError]);

  const runAnalysis = async () => {
    if (!serial || !battery) return;
    setLoading(true);
    try {
      const reference: any = {};
      if (deviceAge) reference.device_age_years = parseFloat(deviceAge);
      const result = analyzeBattery(battery, reference);
      setAnalysis(result);
    } catch (e: any) {
      setError(e.message || "Analysis failed");
    } finally {
      setLoading(false);
    }
  };

  const analyzeBattery = (b: any, ref: any) => {
    const health = b.health;
    const cycles = b.cycle_count;
    const age = ref.device_age_years;
    const deviations: string[] = [];
    const evidence: string[] = [];
    if (health) evidence.push(`Reported health: ${health}`);
    if (cycles !== undefined && cycles !== "UNKNOWN") evidence.push(`Cycle count: ${cycles}`);
    if (b.temperature_c !== undefined) evidence.push(`Temperature: ${b.temperature_c}°C`);
    if (b.voltage) evidence.push(`Voltage: ${b.voltage}`);
    if (age) evidence.push(`Device age: ${age} years`);

    let status = "Unable to Verify";
    let confidence = "Unknown";
    let explanation = "No battery information available from the device.";

    if (age && health && cycles !== undefined) {
      const hNum = parseFloat(String(health).replace("%", ""));
      const cNum = parseInt(String(cycles), 10);
      if (age >= 3 && hNum >= 98 && cNum <= 2) {
        status = "Replacement Suspected";
        confidence = "Medium";
        deviations.push(`Device ${age} yrs old reports ${hNum}% health & ${cNum} cycles - implausibly low wear.`);
        explanation = "A multi-year-old phone reporting near-100% battery health and near-zero cycles is inconsistent with normal wear. Replacement suspected, not confirmed counterfeit.";
      } else if (age >= 2 && hNum <= 70) {
        status = "Degraded";
        confidence = "Medium";
        deviations.push(`Battery health ${hNum}% is low for a ${age}-year-old device.`);
        explanation = "Battery health is degraded relative to device age. Normal wear or a degraded replacement cell.";
      } else {
        status = "Verified";
        confidence = "Medium";
        explanation = "Battery health and cycle count are consistent with device age. No replacement suspicion.";
      }
    } else if (health || cycles !== undefined) {
      status = "Unable to Verify";
      confidence = "Low";
      explanation = "Insufficient battery history (age / cycle count) to assess authenticity.";
    }

    return {
      component: "battery",
      status,
      confidence,
      observed_value: evidence.join("; ") || "No data",
      expected_value: "Age-consistent health & cycle count",
      deviation: deviations.join("; ") || "None",
      evidence_source: "dumpsys battery + build date",
      explanation,
    };
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="scan-ring w-12 h-12 mb-3"></div>
        <p className="text-sm text-slate-400">Loading battery data…</p>
      </div>
    );
  }

  return (
    <div className="px-6 py-8">
      <SectionHeader title="Battery Analysis" icon={<Battery className="w-5 h-5" />} />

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
              <span className="text-sm text-slate-400">Battery API</span>
              <span className="text-sm text-red-400">Cannot run without device</span>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-3">
            Select a device from the Dashboard to view battery information.
          </p>
        </div>
      )}

      {error && (
        <div className="mb-6 p-4 rounded-lg bg-red-900/20 border border-red-900/40 text-sm text-red-400">
          {error}
        </div>
      )}

      {!battery && serial && (
        <div className="text-center py-20">
          <p className="text-sm text-slate-500">Loading battery data for selected device…</p>
        </div>
      )}

      {battery && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <MetricCard title="Reported Health" value={battery.health && battery.health !== "UNKNOWN" ? battery.health : "Unavailable"} />
            <MetricCard title="Level" value={battery.level_percent !== undefined && battery.level_percent !== null ? `${battery.level_percent}%` : battery.level && battery.level !== "UNKNOWN" ? battery.level : "Unavailable"} />
            <MetricCard title="Temperature" value={battery.temperature_c !== "UNKNOWN" && battery.temperature_c !== undefined ? `${battery.temperature_c}°C` : battery.temperature && battery.temperature !== "UNKNOWN" ? battery.temperature : "Unavailable"} />
            <MetricCard title="Voltage" value={battery.voltage && battery.voltage !== "UNKNOWN" ? battery.voltage : "Unavailable"} />
            <MetricCard title="Cycle Count" value={battery.cycle_count && battery.cycle_count !== "UNKNOWN" ? battery.cycle_count : "Unavailable"} />
            <MetricCard title="Status" value={battery.status && battery.status !== "UNKNOWN" ? battery.status : "Unavailable"} />
          </div>

          <div className="glass-panel rounded-xl p-6 mb-6">
            <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">Age-Adjusted Wear Analysis</h3>
            <div className="flex items-center gap-4 mb-4">
              <label className="label-text">Device Age (years)</label>
              <input
                type="number"
                value={deviceAge}
                onChange={(e) => setDeviceAge(e.target.value)}
                className="input-field w-32"
                placeholder="e.g. 3"
              />
              <button
                onClick={runAnalysis}
                disabled={loading}
                className="btn-primary ml-2"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                Analyze
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              {AGE_PROMPT}. A three-year-old phone reporting 100% health and zero cycles raises replacement suspicion.
            </p>

            {analysis && (
              <div className="bg-charcoal-800/50 rounded-lg p-4 border border-charcoal-700">
                <div className="flex items-start gap-3 mb-3">
                  <div className="mt-1">
                    {analysis.status === "Replacement Suspected" && <AlertTriangle className="w-5 h-5 text-amber-400" />}
                    {analysis.status === "Verified" && <CheckCircle2 className="w-5 h-5 text-green-400" />}
                    {analysis.status === "Degraded" && <AlertTriangle className="w-5 h-5 text-red-400" />}
                    {analysis.status === "Unable to Verify" && <HelpCircle className="w-5 h-5 text-slate-400" />}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Assessment</p>
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-bold text-white">{analysis.status}</span>
                      <span className="text-xs text-slate-500 ml-1">({analysis.confidence} confidence)</span>
                    </div>
                  </div>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Observed:</span>
                    <span className="text-white">{analysis.observed_value}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Expected:</span>
                    <span className="text-white">{analysis.expected_value}</span>
                  </div>
                  {analysis.deviation && analysis.deviation !== "None" && (
                    <div className="flex justify-between">
                      <span className="text-amber-400">Deviation:</span>
                      <span className="text-white">{analysis.deviation}</span>
                    </div>
                  )}
                </div>
                <p className="mt-3 text-sm text-slate-300 leading-relaxed">
                  {analysis.explanation}
                </p>
              </div>
            )}
          </div>

          <div className="mt-6 flex items-center gap-2">
            <button onClick={() => navigate("/display")} className="btn-primary">
              Continue to Display Analysis
            </button>
          </div>
        </>
      )}
    </div>
  );
}
