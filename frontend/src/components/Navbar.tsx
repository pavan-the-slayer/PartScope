import { Link, useLocation, useNavigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { useDeviceConnection } from "@/contexts/DeviceContext";

const NAV_LINKS: Array<{ path: string; label: string; requiresDevice?: boolean }> = [
  { path: "/", label: "Dashboard" },
  { path: "/connect", label: "Connect Device" },
  { path: "/device", label: "Device Information", requiresDevice: true },
  { path: "/battery", label: "Battery Analysis", requiresDevice: true },
  { path: "/display", label: "Display Analysis", requiresDevice: true },
  { path: "/touchscreen", label: "Touchscreen Test", requiresDevice: true },
  { path: "/speaker", label: "Speaker Test", requiresDevice: true },
  { path: "/history", label: "Diagnostic History" },
  { path: "/reference", label: "Reference Profiles" },
  { path: "/report", label: "Final Report" },
];

export default function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { devices, selectedDevice, adbAvailable, wsConnected, selectDevice } = useDeviceConnection();

  const isActive = (path: string) => location.pathname === path;

  const handleNavClick = (path: string, requiresDevice: boolean | undefined) => {
    if (requiresDevice && !selectedDevice) {
      navigate("/connect");
      return;
    }
    navigate(path);
    // Pass serial as query param for device pages
    if (requiresDevice && selectedDevice?.serial_hash) {
      // The page will read from DeviceContext, not URL params
    }
  };

  return (
    <nav className="sticky top-0 z-40 border-b border-charcoal-800 bg-charcoal-900/90 backdrop-blur">
      <div className="flex items-center justify-between px-6 h-16">
        <Link
          to="/"
          className="flex items-center gap-3 font-bold text-lg tracking-tight"
        >
          <div className="w-8 h-8 rounded-lg bg-cyan-600 flex items-center justify-center text-charcoal-900 font-bold text-xs">
            PS
          </div>
          <span>Parts<span className="text-cyan-400">Scope</span></span>
        </Link>

        <div className="hidden md:flex items-center gap-4 text-sm text-slate-300">
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${adbAvailable ? "bg-green-500" : "bg-red-500"}`}></span>
            <span className="text-xs font-medium uppercase tracking-wider">
              {adbAvailable ? "ADB Connected" : "ADB Disconnected"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${wsConnected ? "bg-green-500" : "bg-slate-600"}`}></span>
            <span className="text-xs font-medium uppercase tracking-wider">WebSocket</span>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between px-6 py-2 border-t border-charcoal-800/50 bg-charcoal-900/80 backdrop-blur-sm">
        <div className="flex items-center gap-4">
          {NAV_LINKS.map((p) => (
            <Link
              key={p.path}
              to={p.path}
              onClick={(e) => {
                if (p.requiresDevice && !selectedDevice) {
                  e.preventDefault();
                  navigate("/connect");
                }
              }}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                isActive(p.path)
                  ? "bg-cyan-600 text-white"
                  : "text-slate-400 hover:text-white hover:bg-charcoal-800"
              } ${p.requiresDevice && !selectedDevice ? "opacity-50 cursor-not-allowed" : ""}`}
              title={p.requiresDevice && !selectedDevice ? "Select a device first" : undefined}
            >
              {p.label}
            </Link>
          ))}
        </div>
        {selectedDevice && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-charcoal-800 border border-charcoal-700">
            <span className="text-[10px] text-slate-400 uppercase tracking-wider truncate max-w-[120px]">
              {selectedDevice.manufacturer} {selectedDevice.model}
            </span>
            <button
              onClick={() => selectDevice(null)}
              className="text-xs text-red-400 hover:text-red-300"
              title="Clear selected device"
            >
              ✕
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
