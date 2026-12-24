import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Clock, History } from "lucide-react";
import { api } from "@/services/api";
import StatusChip, { SectionHeader } from "@/components/StatusChip";

export default function DiagnosticHistory() {
  const [searchParams] = useSearchParams();
  const serial = searchParams.get("serial") || "";
  const [sessions, setSessions] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getDiagnosticsHistory(serial || undefined)
      .then((res: { sessions: any[]; results: any[] }) => {
        setSessions(res.sessions);
        setResults(res.results);
      })
      .catch((e: any) => setError(e.message || "Failed to load history"))
      .finally(() => setLoading(false));
  }, [serial]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="scan-ring w-12 h-12 mb-3"></div>
        <p className="text-sm text-slate-400">Loading history…</p>
      </div>
    );
  }

  const sessionResults = (sid: string) => results.filter((r) => r.session_id === sid);

  return (
    <div className="px-6 py-8">
      <SectionHeader title="Diagnostic History" icon={<History className="w-5 h-5" />} />

      {error && (
        <div className="mb-6 p-4 rounded-lg bg-red-900/20 border border-red-900/40 text-sm text-red-400">
          {error}
        </div>
      )}

      {sessions.length === 0 ? (
        <div className="text-center py-20">
          <Clock className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <p className="text-sm text-slate-500">No diagnostic sessions found.</p>
        </div>
      ) : (
        <div className="glass-panel rounded-xl overflow-hidden border border-charcoal-800">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-charcoal-800 bg-charcoal-800/50">
                <th className="px-4 py-3 text-slate-400 font-medium uppercase tracking-wider">Session</th>
                <th className="px-4 py-3 text-slate-400 font-medium uppercase tracking-wider">Device</th>
                <th className="px-4 py-3 text-slate-400 font-medium uppercase tracking-wider">Started</th>
                <th className="px-4 py-3 text-slate-400 font-medium uppercase tracking-wider">Status</th>
                <th className="px-4 py-3 text-slate-400 font-medium uppercase tracking-wider">Mode</th>
                <th className="px-4 py-3 text-slate-400 font-medium uppercase tracking-wider text-right">Results</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => {
                const sResults = sessionResults(s.session_id);
                const statuses = sResults.map((r) => r.status);
                const overall =
                  statuses.includes("Mismatch Detected") || statuses.includes("Replacement Suspected")
                    ? "Replacement Suspected"
                    : statuses.includes("Degraded")
                    ? "Degraded"
                    : statuses.every((st) => st === "Verified")
                    ? "Verified"
                    : "Unable to Verify";
                return (
                  <tr
                    key={s.session_id}
                    className="border-b border-charcoal-800 hover:bg-charcoal-800/30 transition-colors group cursor-pointer"
                    onClick={() => {
                      // Navigate handled by viewing report via session
                    }}
                  >
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs text-slate-300">{s.session_id}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-white">{s.device_serial_hash}</td>
                    <td className="px-4 py-3 text-sm text-slate-400">{new Date(s.started_at).toLocaleString()}</td>
                    <td className="px-4 py-3"><StatusChip status={overall} size="sm" /></td>
                    <td className="px-4 py-3 text-sm text-slate-400">{s.operating_mode}</td>
                    <td className="px-4 py-3 text-sm text-right text-slate-300">{sResults.length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-8 glass-panel rounded-xl p-6">
        <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-4">Latest Results Detail</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-charcoal-800">
                <th className="px-4 py-2 text-slate-400 font-medium uppercase tracking-wider">Component</th>
                <th className="px-4 py-2 text-slate-400 font-medium uppercase tracking-wider">Status</th>
                <th className="px-4 py-2 text-slate-400 font-medium uppercase tracking-wider">Confidence</th>
                <th className="px-4 py-2 text-slate-400 font-medium uppercase tracking-wider">Deviation</th>
              </tr>
            </thead>
            <tbody>
              {results.slice(0, 20).map((r) => (
                <tr key={r.result_id} className="border-b border-charcoal-800/50">
                  <td className="px-4 py-2 text-sm text-white">{r.component}</td>
                  <td className="px-4 py-2"><StatusChip status={r.status} size="sm" /></td>
                  <td className="px-4 py-2 text-sm text-slate-400">{r.confidence}</td>
                  <td className="px-4 py-2 text-sm text-slate-400 truncate max-w-xs">{r.deviation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
