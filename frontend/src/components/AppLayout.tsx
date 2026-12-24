import { useLocation } from "react-router-dom";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-charcoal-900 text-white">{children}</div>;
}
