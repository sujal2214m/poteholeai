/**
 * src/utils/status.js
 * --------------------
 * Single source of truth for status colours, labels, and badge styles.
 * Used by PotholeMap markers, PotholeTable badges, and KPI cards.
 */

export const STATUS_CONFIG = {
  detected:    { label: "Detected",    color: "#ef4444", tw: "bg-red-500/20 text-red-400",      dot: "bg-red-400"    },
  pending:     { label: "Pending",     color: "#f97316", tw: "bg-orange-500/20 text-orange-400", dot: "bg-orange-400" },
  in_progress: { label: "In Progress", color: "#eab308", tw: "bg-yellow-500/20 text-yellow-400", dot: "bg-yellow-400" },
  submitted:   { label: "Submitted",   color: "#3b82f6", tw: "bg-blue-500/20 text-blue-400",    dot: "bg-blue-400"   },
  completed:   { label: "Completed",   color: "#22c55e", tw: "bg-emerald-500/20 text-emerald-400", dot: "bg-emerald-400" },
  rejected:    { label: "Rejected",    color: "#6b7280", tw: "bg-slate-500/20 text-slate-400",   dot: "bg-slate-400"  },
};

export const statusColor = (s) => STATUS_CONFIG[s]?.color ?? "#6b7280";
export const statusTw    = (s) => STATUS_CONFIG[s]?.tw    ?? "bg-slate-500/20 text-slate-400";
export const statusLabel = (s) => STATUS_CONFIG[s]?.label ?? s;

export const severityLabel = (v) => {
  if (v >= 0.75) return { label: "High",   tw: "bg-red-500/20 text-red-400"    };
  if (v >= 0.50) return { label: "Medium", tw: "bg-yellow-500/20 text-yellow-400" };
  return               { label: "Low",    tw: "bg-slate-500/20 text-slate-400" };
};
