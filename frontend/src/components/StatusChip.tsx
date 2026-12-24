import { ChevronRight, HelpCircle } from "lucide-react";

interface StatusChipProps {
  status: string;
  size?: "sm" | "md";
}

export default function StatusChip({ status, size = "md" }: StatusChipProps) {
  const key = (status || "unknown").toLowerCase().replace(/\s+/g, "-");
  const className = `status-chip ${size === "sm" ? "px-2 py-0.5" : "px-2.5 py-1"} ${key}`;
  return (
    <span className={className} title={status}>
      {status}
    </span>
  );
}

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
}

export function SectionHeader({ title, subtitle, icon }: SectionHeaderProps) {
  return (
    <div className="mb-6">
      <div className="flex items-center gap-3 mb-2">
        {icon && <span className="w-5 h-5 text-cyan-400">{icon}</span>}
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      </div>
      {subtitle && <p className="text-sm text-slate-400">{subtitle}</p>}
    </div>
  );
}

interface MetricCardProps {
  title: string;
  value: string | number;
  label?: string;
  trend?: "up" | "down" | "neutral";
}

export function MetricCard({ title, value, label, trend }: MetricCardProps) {
  return (
    <div className="glass-panel rounded-xl p-5">
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-bold text-white">{value}</span>
        {label && <span className="text-slate-500 text-sm">{label}</span>}
      </div>
      <p className="text-xs text-slate-500 mt-2">{title}</p>
      {trend && (
        <span className={`text-xs font-medium mt-2 inline-flex items-center gap-1 ${
          trend === "up" ? "text-green-400" : trend === "down" ? "text-red-400" : "text-slate-500"
        }`}>
          <ChevronRight size={12} />
          {trend === "up" ? "Improving" : trend === "down" ? "Declining" : "Stable"}
        </span>
      )}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  subtitle?: string;
  action?: () => void;
  actionLabel?: string;
}

export function EmptyState({ title, subtitle, action, actionLabel }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="w-16 h-16 rounded-full bg-charcoal-800 flex items-center justify-center mb-4 border border-charcoal-700">
        <HelpCircle className="w-8 h-8 text-slate-500" />
      </div>
      <h3 className="text-lg font-medium text-white">{title}</h3>
      {subtitle && <p className="text-sm text-slate-400 mt-2">{subtitle}</p>}
      {action && actionLabel && (
        <button
          onClick={action}
          className="mt-6 btn-primary"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
