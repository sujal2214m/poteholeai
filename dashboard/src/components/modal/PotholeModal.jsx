/**
 * src/components/modal/PotholeModal.jsx
 * ----------------------------------------
 * Full-detail slide-over panel for a single pothole.
 * Shows: images, full audit trail, worker assignment, status change.
 */
import { useState, useEffect } from "react";
import api from "../../api";
import { statusTw, statusLabel, statusColor } from "../../utils/status";
import { useAuth } from "../../context/AuthContext";

const STATUSES = ["detected", "pending", "in_progress", "submitted", "completed", "rejected"];

export default function PotholeModal({ pothole, onClose, onUpdated }) {
  const { user } = useAuth();
  const [status,   setStatus]   = useState(pothole.status);
  const [note,     setNote]     = useState("");
  const [workerId, setWorkerId] = useState(pothole.assignedWorker?._id || "");
  const [workers,  setWorkers]  = useState([]);
  const [saving,   setSaving]   = useState(false);
  const [tab,      setTab]      = useState("details");

  const [lng, lat] = pothole.location?.coordinates ?? [0, 0];

  // Fetch worker list once (admin only)
  useEffect(() => {
    if (user?.role !== "admin") return;
    api.get("/api/workers")
      .then(({ data }) => setWorkers(data.data))
      .catch(() => {});
  }, [user]);

  const handleStatusUpdate = async () => {
    setSaving(true);
    try {
      const { data } = await api.patch(`/api/potholes/${pothole._id}/status`, { status, note });
      onUpdated?.(data.data);
      setNote("");
    } catch (e) {
      alert(e.response?.data?.error || "Failed to update status");
    } finally { setSaving(false); }
  };

  const handleAssign = async () => {
    if (!workerId) return;
    setSaving(true);
    try {
      const { data } = await api.patch(`/api/potholes/${pothole._id}/assign`, { workerId });
      onUpdated?.(data.data);
    } catch (e) {
      alert(e.response?.data?.error || "Failed to assign");
    } finally { setSaving(false); }
  };


  return (
    /* ── Backdrop ──────────────────────────────────────────────────── */
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.7)", backdropFilter: "blur(4px)" }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {/* ── Panel ─────────────────────────────────────────────────── */}
      <div className="card w-full max-w-2xl max-h-[90vh] overflow-y-auto animate-slide-in">

        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-bold text-lg text-white">Pothole Details</h2>
            <p className="text-xs text-slate-500 font-mono">{pothole._id}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors text-xl leading-none">✕</button>
        </div>

        {/* Images */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div>
            <p className="text-xs text-slate-500 mb-1 font-medium">📸 DETECTED</p>
            <img
              src={pothole.detectedImageUrl}
              alt="detected"
              className="w-full h-40 object-cover rounded-xl bg-surface-700"
              onError={(e) => { e.target.src = "https://placehold.co/300x160/1e293b/475569?text=No+Image"; }}
            />
          </div>
          <div>
            <p className="text-xs text-slate-500 mb-1 font-medium">🔧 REPAIR PROOF</p>
            {pothole.repairImageUrl
              ? <img src={pothole.repairImageUrl} alt="repair" className="w-full h-40 object-cover rounded-xl bg-surface-700" />
              : <div className="w-full h-40 rounded-xl bg-surface-700 flex items-center justify-center text-slate-600 text-sm">Not submitted yet</div>
            }
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-4 border-b border-surface-700 pb-2">
          {["details", "history"].map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors capitalize ${
                tab === t ? "bg-brand text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {tab === "details" && (
          <>
            {/* Info grid */}
            <div className="grid grid-cols-2 gap-3 mb-4 text-sm">
              {[
                ["Status",      <span className={`badge ${statusTw(pothole.status)}`}>{statusLabel(pothole.status)}</span>],
                ["Severity",    `${(pothole.severity * 100).toFixed(0)}% confidence`],
                ["Region",      pothole.region || "—"],
                ["Coordinates", `${lat.toFixed(5)}, ${lng.toFixed(5)}`],
                ["Detected",    new Date(pothole.detectedAt).toLocaleString()],
                ["Worker",      pothole.assignedWorker?.name || "Unassigned"],
              ].map(([k, v]) => (
                <div key={k} className="bg-surface-700 rounded-xl p-3">
                  <p className="text-xs text-slate-500 mb-0.5">{k}</p>
                  <div className="text-slate-200 font-medium">{v}</div>
                </div>
              ))}
            </div>

            {/* Admin actions */}
            {user?.role === "admin" && (
              <div className="space-y-3 border-t border-surface-700 pt-4">
                <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Admin Actions</p>

                {/* Status change */}
                <div className="flex gap-2">
                  <select className="select flex-1 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
                    {STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
                  </select>
                  <button onClick={handleStatusUpdate} disabled={saving} className="btn-primary whitespace-nowrap">
                    {saving ? "…" : "Update Status"}
                  </button>
                </div>
                <input
                  className="input text-sm"
                  placeholder="Optional note…"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />

                {/* Worker assignment */}
                <div className="flex gap-2">
                  <select
                    className="select flex-1 text-sm"
                    value={workerId}
                    onChange={(e) => setWorkerId(e.target.value)}
                  >
                    <option value="">— Select worker —</option>
                    {workers.map((w) => (
                      <option key={w._id} value={w._id}>
                        {w.name} {w.assignedRegion ? `(${w.assignedRegion})` : ""}
                      </option>
                    ))}
                  </select>
                  <button onClick={handleAssign} disabled={saving || !workerId} className="btn-ghost whitespace-nowrap">
                    Assign
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {tab === "history" && (
          <div className="space-y-2">
            {(pothole.statusHistory || []).length === 0
              ? <p className="text-slate-500 text-sm py-6 text-center">No history yet</p>
              : [...(pothole.statusHistory || [])].reverse().map((h, i) => (
                <div key={i} className="flex gap-3 p-3 bg-surface-700 rounded-xl">
                  <div className="mt-0.5 w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: statusColor(h.status) }} />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`badge text-xs ${statusTw(h.status)}`}>{statusLabel(h.status)}</span>
                      {h.changedBy?.name && <span className="text-xs text-slate-500">by {h.changedBy.name}</span>}
                    </div>
                    {h.note && <p className="text-xs text-slate-400 mt-1">{h.note}</p>}
                    <p className="text-xs text-slate-600 mt-0.5">
                      {h.changedAt ? new Date(h.changedAt).toLocaleString() : ""}
                    </p>
                  </div>
                </div>
              ))
            }
          </div>
        )}
      </div>
    </div>
  );
}
