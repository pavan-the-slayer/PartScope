import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { FileText, ClipboardList, AlertTriangle } from "lucide-react";
import { api } from "@/services/api";
import StatusChip, { SectionHeader } from "@/components/StatusChip";

export default function FinalReport() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get("session_id") || "";
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId) {
      setLoading(false);
      return;
    }
    api.getDiagnosticsReport(sessionId)
      .then(setReport)
      .catch((e: any) => setError(e.message || "Failed to load report"))
      .finally(() => setLoading(false));
  }, [sessionId]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="scan-ring w-12 h-12 mb-3"></div>
        <p className="text-sm text-slate-400">Generating report…</p>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="px-6 py-8">
        <SectionHeader title="Final Diagnostic Report" icon={<FileText className="w-5 h-5" />} />
        <p className="text-sm text-slate-500">No session selected.</p>
      </div>
    );
  }

  const session = report.session;
  const device = report.device;
  const results: any[] = report.results || [];

  const overall =
    results.some((r) => r.status === "Replacement Suspected" || r.status === "Mismatch Detected")
      ? "Replacement Suspected"
      : results.some((r) => r.status === "Degraded")
      ? "Degraded"
      : results.every((r) => r.status === "Verified")
      ? "Verified"
      : "Unable to Verify";

  return (
    <div className="px-6 py-8">
      <SectionHeader title="Final Diagnostic Report" icon={<FileText className="w-5 h-5" />} />

      {error && (
        <div className="mb-6 p-4 rounded-lg bg-red-900/20 border border-red-900/40 text-sm text-red-400">
          {error}
        </div>
      )}

      {/* Report header */}
      <div className="glass-panel rounded-2xl p-6 mb-6 border border-charcoal-800">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wider">Session</p>
            <h2 className="text-lg font-bold text-white font-mono">{session?.session_id || "—"}</h2>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-400 uppercase tracking-wider">Generated</p>
            <p className="text-sm text-white">{new Date(report.generated_at || Date.now()).toLocaleString()}</p>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wider">Device</p>
            <p className="text-sm text-white font-medium">{device?.manufacturer} {device?.model}</p>
            <p className="text-xs text-slate-500 font-mono">{device?.serial_hash}</p>
          </div>
          <div className="flex items-center gap-3">
            <StatusChip status={session?.operating_mode === "demo" ? "Unable to Verify" : "Verified"} size="sm" />
            <StatusChip status={overall} size="sm" />
          </div>
        </div>
      </div>

      {/* Component results */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-panel rounded-xl p-6">
          <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">Component Findings</h3>
          <div className="space-y-3">
            {results.length === 0 ? (
              <p className="text-sm text-slate-500">No component results recorded.</p>
            ) : (
              results.map((r) => (
                <div key={r.result_id} className="flex items-center justify-between p-3 rounded-lg bg-charcoal-800/50 border border-charcoal-700">
                  <div>
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">{r.component}</p>
                    <p className="text-sm text-white">{r.explanation || "No explanation recorded."}</p>
                  </div>
                  <div className="text-right">
                    <StatusChip status={r.status} size="sm" />
                    <p className="text-xs text-slate-500 mt-1">{r.confidence} confidence</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-panel rounded-xl p-6 flex flex-col">
          <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">Summary</h3>
          <div className="mb-4">
            <p className="text-xs text-slate-400 uppercase tracking-wider">Overall Assessment</p>
            <div className="flex items-center gap-2">
              <StatusChip status={overall} />
              <span className="text-sm text-slate-400 ml-2">{results.length} component(s) tested</span>
            </div>
          </div>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">Verified</span>
              <span className="text-green-400">{results.filter((r) => r.status === "Verified").length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Replacement Suspected</span>
              <span className="text-amber-400">{results.filter((r) => r.status === "Replacement Suspected").length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Mismatch Detected</span>
              <span className="text-orange-400">{results.filter((r) => r.status === "Mismatch Detected").length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Unable to Verify</span>
              <span className="text-slate-500">{results.filter((r) => r.status === "Unable to Verify").length}</span>
            </div>
          </div>
          <div className="mt-6 p-4 rounded-lg bg-charcoal-800/30 border border-charcoal-700 text-sm text-slate-400 leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-amber-400 mr-2" />
            PartsScope provides evidence-based indicators only. It does not confirm counterfeit parts. A
            "Replacement Suspected" or "Mismatch Detected" result warrants physical inspection by a qualified
            technician, not a definitive verdict.
          </div>
        </div>
      </div>

      <div className="mt-6 flex items-center gap-3">
        <button className="btn-secondary" onClick={() => window.print()}>
          <ClipboardList className="w-4 h-4 mr-2" /> Print Report
        </button>
      </div>
    </div>
  );
}
