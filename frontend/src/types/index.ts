export type ComponentStatus =
  | "Verified"
  | "Replacement Suspected"
  | "Mismatch Detected"
  | "Degraded"
  | "Unable to Verify";

export type Confidence = "High" | "Medium" | "Low" | "Unknown";

export interface Device {
  serial_hash: string;
  manufacturer: string;
  model: string;
  android_version: string;
  build_number: string;
  screen_resolution: string;
  screen_density: string;
  battery_health?: string;
  battery_level?: string;
  battery_temperature?: string;
  battery_voltage?: string;
  cycle_count?: string;
  status: string;
  first_seen?: string;
  last_seen?: string;
}

export interface BatteryInfo {
  status?: string;
  health?: string;
  level?: string;
  level_percent?: number;
  temperature?: string;
  temperature_c?: number | string;
  voltage?: string;
  cycle_count?: string;
}

export interface DisplayInfo {
  physical_resolution?: string;
  logical_resolution?: string;
  density?: string;
  refresh_rate?: string;
  supported_refresh_rates?: number[];
  panel_id?: string;
  touch_controller?: string;
}

export interface DiagnosticResult {
  result_id?: string;
  session_id?: string;
  component: string;
  status: ComponentStatus;
  confidence: Confidence;
  observed_value?: string;
  expected_value?: string;
  deviation?: string;
  evidence_source?: string;
  explanation?: string;
  recorded_at?: string;
}

export interface DiagnosticSession {
  session_id: string;
  device_serial_hash: string;
  started_at: string;
  completed_at?: string;
  overall_status?: string;
  operating_mode: string;
  notes?: string;
}

export interface ReferenceProfile {
  manufacturer: string;
  model: string;
  display_panel?: string;
  battery_model?: string;
  expected_refresh_rates?: number[];
}

export interface ApiError {
  error: string;
}

export interface HealthResponse {
  status: string;
  operating_mode: string;
  adb_available: boolean;
  local_ip?: string;
  base_url?: string;
}

export interface PhonePairingResponse {
  pairing_code: string;
  test_url: string;
  qr_data: string;
  device_serial_hash: string;
}

export interface PhoneSessionStatus {
  pairing_code: string;
  device_serial_hash: string;
  status: string;
  laptop_ws_sid?: string;
  phone_ws_sid?: string;
  test_url?: string;
  created_at?: string;
  updated_at?: string;
}

export interface NetworkInfo {
  local_ip: string;
  base_url: string;
  phone_test_url: string;
  port: number;
}

export interface PhoneTestResult {
  pairing_code: string;
  component: string;
  result: any;
  timestamp: string;
}
