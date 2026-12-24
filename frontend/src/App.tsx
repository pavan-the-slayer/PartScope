import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Dashboard from "@/pages/Dashboard";
import ConnectDevice from "@/pages/ConnectDevice";
import DeviceInformation from "@/pages/DeviceInformation";
import BatteryAnalysis from "@/pages/BatteryAnalysis";
import DisplayAnalysis from "@/pages/DisplayAnalysis";
import TouchscreenTest from "@/pages/TouchscreenTest";
import SpeakerTest from "@/pages/SpeakerTest";
import DiagnosticHistory from "@/pages/DiagnosticHistory";
import ReferenceProfiles from "@/pages/ReferenceProfiles";
import FinalReport from "@/pages/FinalReport";
import { DeviceConnectionProvider } from "@/contexts/DeviceContext";

function App() {
  return (
    <DeviceConnectionProvider>
      <BrowserRouter>
        <Navbar />
        <div className="px-6 py-8">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/connect" element={<ConnectDevice />} />
            <Route path="/device" element={<DeviceInformation />} />
            <Route path="/battery" element={<BatteryAnalysis />} />
            <Route path="/display" element={<DisplayAnalysis />} />
            <Route path="/touchscreen" element={<TouchscreenTest />} />
            <Route path="/speaker" element={<SpeakerTest />} />
            <Route path="/history" element={<DiagnosticHistory />} />
            <Route path="/reference" element={<ReferenceProfiles />} />
            <Route path="/report" element={<FinalReport />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </BrowserRouter>
    </DeviceConnectionProvider>
  );
}

export default App;
