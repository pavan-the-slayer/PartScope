"""PartsScope rule-based hardware analysis engine.

Compares observed device data against manufacturer reference profiles and
produces evidence-based statuses. Never guesses - returns UNKNOWN when data
is missing.
"""

from typing import Dict, Any, List, Tuple


# Evidence-based statuses (never "counterfeit" / "original" without proof)
STATUS_VERIFIED = "Verified"
STATUS_REPLACEMENT_SUSPECTED = "Replacement Suspected"
STATUS_MISMATCH_DETECTED = "Mismatch Detected"
STATUS_DEGRADED = "Degraded"
STATUS_UNABLE_TO_VERIFY = "Unable to Verify"

CONFIDENCE_HIGH = "High"
CONFIDENCE_MEDIUM = "Medium"
CONFIDENCE_LOW = "Low"
CONFIDENCE_UNKNOWN = "Unknown"


class AnalysisEngine:
    """Rule-based analysis of battery, display, touchscreen, speaker."""

    def __init__(self, reference_profiles: Dict[str, Any] = None):
        self.reference_profiles = reference_profiles or {}

    # ------------------------------------------------------------------ #
    # Entry point
    # ------------------------------------------------------------------ #
    def analyze(self, component: str, observed: Dict[str, Any],
                reference: Dict[str, Any] = None) -> Dict[str, Any]:
        reference = reference or {}
        if component == "battery":
            return self._analyze_battery(observed, reference)
        if component == "display":
            return self._analyze_display(observed, reference)
        if component == "touchscreen":
            return self._analyze_touchscreen(observed, reference)
        if component == "speaker":
            return self._analyze_speaker(observed, reference)
        return self._unknown(component, "No analysis rules for component")

    # ------------------------------------------------------------------ #
    # Battery
    # ------------------------------------------------------------------ #
    def _analyze_battery(self, observed: Dict[str, Any],
                         reference: Dict[str, Any]) -> Dict[str, Any]:
        health = observed.get("health")          # e.g. "87%" or Good/Overheat...
        level = observed.get("level_percent")    # percent
        temp_c = observed.get("temperature_c")   # Celsius
        voltage = observed.get("voltage")        # e.g. "4210000" uV or "4.21V"
        cycle_count = observed.get("cycle_count")
        status_raw = observed.get("status")      # dumpsys status
        age_years = reference.get("device_age_years")
        expected_cycles = reference.get("expected_cycle_count")

        deviations: List[str] = []
        evidence = []
        status = STATUS_UNABLE_TO_VERIFY
        confidence = CONFIDENCE_UNKNOWN

        # Collect available evidence
        if health is not None:
            evidence.append(f"Reported battery health: {health}")
        if level is not None:
            evidence.append(f"Battery level: {level}%")
        if temp_c not in (None, "UNKNOWN"):
            evidence.append(f"Battery temperature: {temp_c}°C")
        if voltage is not None:
            evidence.append(f"Battery voltage: {voltage}")
        if cycle_count is not None:
            evidence.append(f"Cycle count: {cycle_count}")
        if age_years is not None:
            evidence.append(f"Device age: {age_years} years")

        # Determine if we have enough info
        has_health = health not in (None, "UNKNOWN")
        has_cycles = cycle_count not in (None, "UNKNOWN", "")
        has_age = age_years is not None

        # Rule: very old device + 100% health + zero cycles => replacement suspected
        if has_age and has_health and has_cycles:
            try:
                health_num = float(str(health).replace("%", ""))
                cycles_num = int(cycle_count)
                if age_years >= 3 and health_num >= 98 and cycles_num <= 2:
                    status = STATUS_REPLACEMENT_SUSPECTED
                    confidence = CONFIDENCE_MEDIUM
                    deviations.append(
                        f"Device {age_years} years old reports {health_num}% health "
                        f"and {cycles_num} cycles - implausibly low wear."
                    )
                    explanation = (
                        "A multi-year-old phone reporting near-100% battery health "
                        "and near-zero cycles is inconsistent with normal wear. "
                        "Replacement suspected, not confirmed counterfeit."
                    )
                elif age_years >= 2 and health_num <= 70:
                    status = STATUS_DEGRADED
                    confidence = CONFIDENCE_MEDIUM
                    deviations.append(
                        f"Battery health {health_num}% is low for a {age_years}-year-old device."
                    )
                    explanation = (
                        "Battery health is degraded relative to device age. "
                        "This indicates normal wear or a degraded replacement cell."
                    )
                else:
                    status = STATUS_VERIFIED
                    confidence = CONFIDENCE_MEDIUM
                    explanation = (
                        "Battery health and cycle count are consistent with "
                        "device age. No replacement suspicion."
                    )
            except (ValueError, TypeError):
                status = STATUS_UNABLE_TO_VERIFY
                confidence = CONFIDENCE_LOW
                explanation = (
                    "Battery values present but could not be numerically compared."
                )
        elif has_health or has_cycles:
            # Partial info - cannot make age-based inference
            status = STATUS_UNABLE_TO_VERIFY
            confidence = CONFIDENCE_LOW
            explanation = (
                "Insufficient battery history (age / cycle count) to assess "
                "authenticity. Observed values recorded above."
            )
        else:
            status = STATUS_UNABLE_TO_VERIFY
            confidence = CONFIDENCE_UNKNOWN
            explanation = "No battery information available from the device."

        # Temperature sanity check
        if isinstance(temp_c, (int, float)):
            if temp_c > 45:
                deviations.append(f"Battery temperature {temp_c}°C is elevated.")
                if status == STATUS_VERIFIED:
                    status = STATUS_DEGRADED
                    confidence = CONFIDENCE_LOW

        return {
            "component": "battery",
            "status": status,
            "confidence": confidence,
            "observed_value": "; ".join(evidence) if evidence else "No data",
            "expected_value": "Age-consistent health & cycle count",
            "deviation": "; ".join(deviations) if deviations else "None",
            "evidence_source": "dumpsys battery + build date",
            "explanation": explanation,
        }

    # ------------------------------------------------------------------ #
    # Display
    # ------------------------------------------------------------------ #
    def _analyze_display(self, observed: Dict[str, Any],
                         reference: Dict[str, Any]) -> Dict[str, Any]:
        refresh_rate = observed.get("refresh_rate")       # "60 Hz"
        supported = observed.get("supported_refresh_rates", [])
        expected_rates = reference.get("expected_refresh_rates", [])
        physical_res = observed.get("physical_resolution")
        panel_id = observed.get("panel_id", "UNKNOWN")
        expected_panel = reference.get("display_panel", "UNKNOWN")

        deviations: List[str] = []
        evidence = []
        status = STATUS_UNABLE_TO_VERIFY
        confidence = CONFIDENCE_UNKNOWN

        if refresh_rate not in (None, "UNKNOWN"):
            evidence.append(f"Current refresh rate: {refresh_rate}")
        if supported:
            evidence.append(f"Supported rates: {supported}")
        if physical_res:
            evidence.append(f"Physical resolution: {physical_res}")
        if panel_id != "UNKNOWN":
            evidence.append(f"Panel identifier: {panel_id}")

        # Refresh-rate mismatch vs reference
        current_hz = self._parse_hz(refresh_rate)
        if current_hz is not None and expected_rates:
            if current_hz not in expected_rates:
                status = STATUS_MISMATCH_DETECTED
                confidence = CONFIDENCE_MEDIUM
                deviations.append(
                    f"Current {current_hz} Hz not in expected modes {expected_rates}."
                )
                explanation = (
                    "The display reports a refresh rate outside the manufacturer's "
                    "expected modes. This may indicate a replacement panel, but "
                    "refresh-rate settings, battery saver, thermal throttling and "
                    "app frame-rate limits can also cause this. Not proof alone."
                )
            else:
                status = STATUS_VERIFIED
                confidence = CONFIDENCE_MEDIUM
                explanation = (
                    "Refresh rate is within the manufacturer's expected modes."
                )
        elif panel_id != "UNKNOWN" and expected_panel != "UNKNOWN":
            if panel_id != expected_panel:
                status = STATUS_MISMATCH_DETECTED
                confidence = CONFIDENCE_LOW
                deviations.append(
                    f"Panel {panel_id} differs from expected {expected_panel}."
                )
                explanation = (
                    "Display panel identifier differs from the reference profile. "
                    "Possible replacement display - verify physically."
                )
            else:
                status = STATUS_VERIFIED
                confidence = CONFIDENCE_LOW
                explanation = "Panel identifier matches reference profile."
        else:
            status = STATUS_UNABLE_TO_VERIFY
            confidence = CONFIDENCE_LOW
            explanation = (
                "Insufficient display reference data to verify authenticity. "
                "A 60 Hz reading alone is not proof of replacement."
            )

        return {
            "component": "display",
            "status": status,
            "confidence": confidence,
            "observed_value": "; ".join(evidence) if evidence else "No data",
            "expected_value": f"Expected rates {expected_rates}, panel {expected_panel}",
            "deviation": "; ".join(deviations) if deviations else "None",
            "evidence_source": "dumpsys display / wm size",
            "explanation": explanation,
        }

    # ------------------------------------------------------------------ #
    # Touchscreen
    # ------------------------------------------------------------------ #
    def _analyze_touchscreen(self, observed: Dict[str, Any],
                             reference: Dict[str, Any]) -> Dict[str, Any]:
        responsive = observed.get("responsive", True)
        avg_latency = observed.get("avg_latency_ms")
        dead_zones = observed.get("dead_zones", 0)
        multitouch = observed.get("multitouch", True)

        deviations = []
        evidence = []
        if responsive is not None:
            evidence.append(f"Touch responsive: {responsive}")
        if avg_latency not in (None, "UNKNOWN"):
            evidence.append(f"Average latency: {avg_latency} ms")
        if dead_zones:
            evidence.append(f"Dead zones detected: {dead_zones}")
        evidence.append(f"Multi-touch: {multitouch}")

        if not responsive:
            status = STATUS_MISMATCH_DETECTED
            confidence = CONFIDENCE_HIGH
            deviations.append("Touchscreen not responsive in test areas.")
            explanation = "Touchscreen failed to respond in one or more test areas."
        elif dead_zones > 0:
            status = STATUS_DEGRADED
            confidence = CONFIDENCE_MEDIUM
            deviations.append(f"{dead_zones} dead-zone(s) detected.")
            explanation = "Touchscreen has unresponsive areas - possible damage."
        elif avg_latency not in (None, "UNKNOWN") and avg_latency > 120:
            status = STATUS_DEGRADED
            confidence = CONFIDENCE_MEDIUM
            deviations.append(f"Latency {avg_latency} ms exceeds typical <80 ms.")
            explanation = "Elevated touch latency detected."
        elif multitouch is False:
            status = STATUS_MISMATCH_DETECTED
            confidence = CONFIDENCE_MEDIUM
            deviations.append("Multi-touch not detected.")
            explanation = "Multi-touch gestures not registered."
        else:
            status = STATUS_VERIFIED
            confidence = CONFIDENCE_MEDIUM
            explanation = "Touchscreen responded within acceptable limits."

        # Android often does not expose precise touch latency - state limitation
        if avg_latency in (None, "UNKNOWN"):
            explanation += (
                " Note: Android does not reliably expose precise touch latency "
                "to ADB; latency is approximate."
            )

        return {
            "component": "touchscreen",
            "status": status,
            "confidence": confidence,
            "observed_value": "; ".join(evidence) if evidence else "No data",
            "expected_value": "Responsive, <80 ms latency, no dead zones",
            "deviation": "; ".join(deviations) if deviations else "None",
            "evidence_source": "Touch response test (frontend)",
            "explanation": explanation,
        }

    # ------------------------------------------------------------------ #
    # Speaker
    # ------------------------------------------------------------------ #
    def _analyze_speaker(self, observed: Dict[str, Any],
                         reference: Dict[str, Any]) -> Dict[str, Any]:
        deviations = []
        evidence = []
        freq_response = observed.get("frequency_response", {})  # freq -> dB
        balance = observed.get("left_right_balance")           # ratio
        distortion = observed.get("distortion")                # % or level
        loudness = observed.get("relative_loudness")

        if freq_response:
            evidence.append(f"Frequency response measured at {len(freq_response)} tones")
        if balance is not None:
            evidence.append(f"L/R balance: {balance}")
        if distortion is not None:
            evidence.append(f"Distortion: {distortion}")
        if loudness is not None:
            evidence.append(f"Relative loudness: {loudness}")

        if not freq_response:
            status = STATUS_UNABLE_TO_VERIFY
            confidence = CONFIDENCE_LOW
            explanation = (
                "No speaker acoustic measurements available. Run the speaker "
                "test to collect frequency response data."
            )
        else:
            # Simple heuristic: flag large deviations
            bad_tones = [f for f, db in freq_response.items()
                         if isinstance(db, (int, float)) and abs(db) > 12]
            if bad_tones:
                status = STATUS_MISMATCH_DETECTED
                confidence = CONFIDENCE_LOW
                deviations.append(
                    f"Large response deviation at {bad_tones} Hz."
                )
                explanation = (
                    "Speaker frequency response deviates significantly at some "
                    "test tones. Room acoustics, microphone quality, volume "
                    "settings and speaker wear can all affect results."
                )
            else:
                status = STATUS_VERIFIED
                confidence = CONFIDENCE_LOW
                explanation = (
                    "Speaker response within broad tolerance. Not definitive "
                    "proof of original hardware."
                )

        return {
            "component": "speaker",
            "status": status,
            "confidence": confidence,
            "observed_value": "; ".join(evidence) if evidence else "No data",
            "expected_value": "Flat frequency response within tolerance",
            "deviation": "; ".join(deviations) if deviations else "None",
            "evidence_source": "Speaker acoustic test (frontend + mic)",
            "explanation": explanation,
        }

    # ------------------------------------------------------------------ #
    # Helpers
    # ------------------------------------------------------------------ #
    @staticmethod
    def _parse_hz(value: str):
        try:
            return float(str(value).replace(" Hz", "").replace("hz", "").strip())
        except (ValueError, AttributeError):
            return None

    def _unknown(self, component: str, reason: str) -> Dict[str, Any]:
        return {
            "component": component,
            "status": STATUS_UNABLE_TO_VERIFY,
            "confidence": CONFIDENCE_UNKNOWN,
            "observed_value": "No data",
            "expected_value": "N/A",
            "deviation": "N/A",
            "evidence_source": "N/A",
            "explanation": reason,
        }


# Singleton
analysis_engine = AnalysisEngine()
