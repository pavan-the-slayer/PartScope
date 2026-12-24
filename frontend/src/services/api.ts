import {
  Device,
  BatteryInfo,
  DisplayInfo,
  DiagnosticResult,
  DiagnosticSession,
  ReferenceProfile,
  HealthResponse,
  PhonePairingResponse,
  PhoneSessionStatus,
  NetworkInfo,
  PhoneTestResult,
} from "@/types";

const API_BASE = import.meta.env.VITE_API_BASE || "/api";

class ApiClient {
  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
      ...options,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `Request failed (${res.status})` }));
      throw new Error(err.error || `Request failed (${res.status})`);
    }
    return (await res.json()) as T;
  }

  getHealth() { return this.request<HealthResponse>("/health"); }

  getDevices() { return this.request<{ devices: Device[] }>("/devices"); }

  getDeviceInfo(serial: string) {
    return this.request<Device>(`/device/info?serial=${encodeURIComponent(serial)}`);
  }

  getDeviceBattery(serial: string) {
    return this.request<BatteryInfo>(`/device/battery?serial=${encodeURIComponent(serial)}`);
  }

  getDeviceDisplay(serial: string) {
    return this.request<DisplayInfo>(`/device/display?serial=${encodeURIComponent(serial)}`);
  }

  scanDevice(serial: string) {
    return this.request<{ session: any; device: Device }>(
      "/devices/scan",
      { method: "POST", body: JSON.stringify({ serial }) }
    );
  }

  testDisplay(serial: string, observed: any) {
    return this.request<DiagnosticResult>("/test/display", {
      method: "POST",
      body: JSON.stringify({ serial, observed }),
    });
  }

  testSpeaker(serial: string, observed: any) {
    return this.request<DiagnosticResult>("/test/speaker", {
      method: "POST",
      body: JSON.stringify({ serial, observed }),
    });
  }

  getDiagnosticsHistory(serial?: string) {
    const q = serial ? `?serial=${encodeURIComponent(serial)}` : "";
    return this.request<{ sessions: DiagnosticSession[]; results: DiagnosticResult[] }>(
      `/diagnostics/history${q}`
    );
  }

  getDiagnosticsReport(session_id: string) {
    return this.request<any>(`/diagnostics/report?session_id=${encodeURIComponent(session_id)}`);
  }

  getReferenceProfiles() {
    return this.request<{ profiles: ReferenceProfile[] }>("/reference/profiles");
  }

  getNetworkInfo() {
    return this.request<NetworkInfo>("/network/info");
  }

  phonePair(serial: string) {
    return this.request<PhonePairingResponse>("/phone/pair", {
      method: "POST",
      body: JSON.stringify({ serial }),
    });
  }

  phonePairStatus(pairingCode: string) {
    return this.request<PhoneSessionStatus>(`/phone/pair/${encodeURIComponent(pairingCode)}`);
  }

  phoneLaunchBrowser(serial: string, url: string) {
    return this.request<{ success: boolean; output?: string; error?: string }>(
      "/phone/launch-browser",
      { method: "POST", body: JSON.stringify({ serial, url }) }
    );
  }

  phoneSubmitResult(pairingCode: string, component: string, result: any) {
    return this.request<{ status: string }>(`/phone/results/${encodeURIComponent(pairingCode)}`, {
      method: "POST",
      body: JSON.stringify({ pairing_code: pairingCode, component, result }),
    });
  }
}

export const api = new ApiClient();
