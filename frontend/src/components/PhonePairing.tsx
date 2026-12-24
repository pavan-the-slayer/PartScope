import React, { useState, useEffect } from "react";
import { Smartphone, QrCode, Link, ExternalLink, RefreshCw } from "lucide-react";
import {
  PhonePairingResponse,
  PhoneSessionStatus,
} from "@/types";
import { api } from "@/services/api";

interface PhonePairingProps {
  serial: string;
  onPhoneConnected?: () => void;
}

export default function PhonePairing({ serial, onPhoneConnected }: PhonePairingProps) {
  const [pairing, setPairing] = useState<PhonePairingResponse | null>(null);
  const [status, setStatus] = useState<PhoneSessionStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pollInterval, setPollInterval] = useState<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [pollInterval]);

  const createPairing = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.phonePair(serial);
      setPairing(res);
      startPolling(res.pairing_code);
    } catch (e: any) {
      setError(e.message || "Failed to create pairing code");
    } finally {
      setLoading(false);
    }
  };

  const startPolling = (code: string) => {
    if (pollInterval) clearInterval(pollInterval);
    const interval = setInterval(async () => {
      try {
        const res = await api.phonePairStatus(code);
        setStatus(res);
        if (res.status === "active" && res.phone_ws_sid) {
          onPhoneConnected?.();
          if (pollInterval) clearInterval(pollInterval);
        }
      } catch {}
    }, 2000);
    setPollInterval(interval);
  };

  // Generate QR code as SVG
  const generateQRCode = (text: string) => {
    // Simple QR code using a data URI from goqr.me API or generate client-side
    // Using a simple approach: return a data URI for the QR code
    return `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(text)}`;
  };

  useEffect(() => {
    createPairing();
  }, [serial]);

  if (!pairing) {
    return (
      <div className="glass-panel rounded-xl p-6">
        <button
          onClick={createPairing}
          disabled={loading}
          className="w-full btn-primary mb-4"
        >
          <Smartphone className="w-4 h-4 mr-2" />
          {loading ? "Pairing…" : "Generate Phone Pairing Code"}
        </button>
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
    );
  }

  const qrUrl = generateQRCode(pairing.test_url);

  return (
    <div className="glass-panel rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-xs text-slate-400 uppercase tracking-wider">Phone Test Interface</p>
          <h3 className="font-semibold text-white">Pair Android Phone</h3>
        </div>
        <button
          onClick={createPairing}
          disabled={loading}
          className="btn-secondary text-xs px-3 py-1.5"
        >
          <RefreshCw className="w-3 h-3 mr-1" />
          Regenerate
        </button>
      </div>

      {error && <p className="text-sm text-red-400 mb-4">{error}</p>}

      <div className="flex flex-col items-center gap-4 mb-6">
        <div className="bg-charcoal-800 rounded-lg p-4 border border-charcoal-700">
          <img
            src={qrUrl}
            alt="QR Code"
            className="w-48 h-48"
          />
          <p className="text-xs text-slate-400 mt-2">Scan with phone camera</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-cyan-400 bg-charcoal-900/50 px-2 py-1 rounded border border-charcoal-700">
            {pairing.pairing_code}
          </span>
          <button
            onClick={() => navigator.clipboard.writeText(pairing.test_url)}
            className="btn-secondary text-xs px-3 py-1.5"
          >
            <Link className="w-3 h-3 mr-1" /> Copy URL
          </button>
        </div>
        <p className="text-xs text-slate-500 text-center max-w-xs">
          Open this URL on your phone's browser: <br />
          <span className="text-slate-300 font-mono text-[10px]">{pairing.test_url}</span>
        </p>
      </div>

      {status && (
        <div className="bg-charcoal-800/50 rounded-lg p-4 border border-charcoal-700">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-slate-400 uppercase tracking-wider">Connection Status</span>
            <span className="text-xs font-bold">
              {status.status === "active" ? "Phone Connected" : status.status === "pending" ? "Waiting for Phone" : "Disconnected"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${status.status === "active" ? "bg-green-500" : "bg-slate-600"}`}></span>
            <span className="text-xs text-slate-400">
              {status.status === "active" ? "Phone browser is connected and ready for tests" : "Ask someone to open the test URL on the phone"}
            </span>
          </div>
        </div>
      )}

      {!status || status.status !== "active" ? (
        <p className="text-xs text-slate-500 text-center mt-4">
          Waiting for phone to connect via WebSocket…
        </p>
      ) : (
        <button
          onClick={() => onPhoneConnected?.()}
          className="w-full btn-primary mt-4"
        >
          <ExternalLink className="w-4 h-4 mr-2" />
          Open Phone Test Interface
        </button>
      )}
    </div>
  );
}
