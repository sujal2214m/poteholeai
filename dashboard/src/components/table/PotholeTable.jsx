/**
 * src/components/table/PotholeTable.jsx
 * ----------------------------------------
 * Tabular view of potholes with inline filter controls.
 */
import { statusTw, statusLabel, severityLabel } from "../../utils/status";

const STATUSES = ["", "detected", "pending", "in_progress", "submitted", "completed", "rejected"];

export default function PotholeTable({ potholes, filters, setFilters, onRowClick }) {
  return (
    <div className="card flex flex-col h-full">
      {/* ── Header + filters ──────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="font-semibold text-slate-200">
          Potholes
          <span className="ml-2 text-xs font-normal text-slate-500">({potholes.length})</span>
        </h2>

        <div className="flex gap-2 flex-wrap">
          <select
            className="select w-36 text-xs"
            value={filters.status}
            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s || "All statuses"}</option>
            ))}
          </select>

          <select
            className="select w-32 text-xs"
            value={filters.severity}
            onChange={(e) => setFilters((f) => ({ ...f, severity: e.target.value }))}
          >
            <option value="">All severity</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>
      </div>

      {/* ── Table ─────────────────────────────────────────────────── */}
      <div className="overflow-auto flex-1 -mx-1">
        {potholes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-slate-500">
            <span className="text-4xl mb-3">🕳️</span>
            <p className="font-medium">No potholes found</p>
            <p className="text-sm mt-1">Adjust filters or run the vehicle simulation</p>
          </div>
        ) : (
          <table className="w-full min-w-[640px]">
            <thead className="bg-surface-700/50 sticky top-0">
              <tr>
                {["Image", "Status", "Severity", "Region", "Confidence", "Detected", "Worker"].map((h) => (
                  <th key={h} className="table-header">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {potholes.map((p) => {
                const [lng, lat] = p.location?.coordinates ?? [0, 0];
                const sev = severityLabel(p.severity);
                return (
                  <tr
                    key={p._id}
                    className="table-row animate-slide-in"
                    onClick={() => onRowClick?.(p)}
                  >
                    <td className="table-cell">
                      <img
                        src={p.detectedImageUrl}
                        alt="pothole"
                        className="w-14 h-10 object-cover rounded-lg bg-surface-700"
                        onError={(e) => { e.target.src = "https://placehold.co/56x40/1e293b/475569?text=NA"; }}
                      />
                    </td>
                    <td className="table-cell">
                      <span className={`badge ${statusTw(p.status)}`}>
                        {statusLabel(p.status)}
                      </span>
                    </td>
                    <td className="table-cell">
                      <span className={`badge ${sev.tw}`}>{sev.label}</span>
                    </td>
                    <td className="table-cell text-slate-400">{p.region || "—"}</td>
                    <td className="table-cell font-mono text-brand">
                      {(p.severity * 100).toFixed(0)}%
                    </td>
                    <td className="table-cell text-slate-400 text-xs">
                      {new Date(p.detectedAt).toLocaleString()}
                    </td>
                    <td className="table-cell text-slate-400 text-xs">
                      {p.assignedWorker?.name || <span className="text-slate-600">Unassigned</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
