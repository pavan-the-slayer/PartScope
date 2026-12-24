import { useState, useEffect } from "react";
import { Database, Info } from "lucide-react";
import { api } from "@/services/api";
import StatusChip, { SectionHeader } from "@/components/StatusChip";

export default function ReferenceProfiles() {
  const [profiles, setProfiles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getReferenceProfiles()
      .then((res) => {
        setProfiles(res.profiles);
      })
      .catch((e: any) => setError(e.message || "Failed to load reference profiles"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="scan-ring w-12 h-12 mb-3"></div>
        <p className="text-sm text-slate-400">Loading reference profiles…</p>
      </div>
    );
  }

  return (
    <div className="px-6 py-8">
      <SectionHeader title="Manufacturer Reference Profiles" icon={<Database className="w-5 h-5" />} />

      {error && (
        <div className="mb-6 p-4 rounded-lg bg-red-900/20 border border-red-900/40 text-sm text-red-400">
          {error}
        </div>
      )}

      <div className="mb-6 text-xs text-slate-500">
        Reference profiles store expected component specifications per device model. Used by the analysis engine to
        flag deviations. Populate this table with real OEM data from your service documentation.
      </div>

      <div className="glass-panel rounded-xl overflow-hidden border border-charcoal-800">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-charcoal-800 bg-charcoal-800/50">
              <th className="px-4 py-3 text-slate-400 font-medium uppercase tracking-wider">Manufacturer</th>
              <th className="px-4 py-3 text-slate-400 font-medium uppercase tracking-wider">Model</th>
              <th className="px-4 py-3 text-slate-400 font-medium uppercase tracking-wider">Display Panel</th>
              <th className="px-4 py-3 text-slate-400 font-medium uppercase tracking-wider">Battery Model</th>
              <th className="px-4 py-3 text-slate-400 font-medium uppercase tracking-wider text-center">Expected Refresh Rates</th>
            </tr>
          </thead>
          <tbody>
            {profiles.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                  No reference profiles available.
                </td>
              </tr>
            ) : (
              profiles.map((p) => (
                <tr key={`${p.manufacturer}-${p.model}`} className="border-b border-charcoal-800/50 hover:bg-charcoal-800/30">
                  <td className="px-4 py-3 text-sm text-white">{p.manufacturer}</td>
                  <td className="px-4 py-3 text-sm text-white font-mono">{p.model}</td>
                  <td className="px-4 py-3 text-sm text-slate-300 font-mono">{p.display_panel || "UNKNOWN"}</td>
                  <td className="px-4 py-3 text-sm text-slate-300 font-mono">{p.battery_model || "UNKNOWN"}</td>
                  <td className="px-4 py-3 text-sm text-center text-slate-300 font-mono">
                    {(p.expected_refresh_rates || []).join(", ")} Hz
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-8 p-4 rounded-lg bg-charcoal-800/30 border border-charcoal-700 text-sm">
        <Info className="w-4 h-4 text-slate-500 mr-2 mt-0.5" />
        <p className="text-slate-400 leading-relaxed">
          In production, these profiles would be sourced from official OEM documentation and verified service manuals.
          PartsScope never invents manufacturer records; where data is unavailable the engine returns UNKNOWN.
        </p>
      </div>
    </div>
  );
}
