/**
 * src/pages/WorkerPortal.jsx
 * ---------------------------
 * Mobile-responsive web page for field workers.
 * Works perfectly on a phone browser — no app install needed.
 *
 * Features:
 *   - See all assigned potholes
 *   - Mark as In Progress (one tap)
 *   - Upload repair photo from camera or gallery
 *   - Submit for admin review
 *   - Status updated in real-time via Socket.io
 */
import { useState, useEffect, useRef } from "react";
import api from "../api";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import { statusTw, statusLabel, statusColor } from "../utils/status";

// ── Status action matrix: what can a worker do from each status? ──────────
const WORKER_ACTIONS = {
  pending:     { next: "in_progress", label: "▶ Start Work",        style: "btn-primary" },
  in_progress: { next: null,          label: "📷 Upload Repair Proof", style: "btn-success" },
  submitted:   { next: null,          label: "✅ Awaiting Review",    style: "btn-ghost", disabled: true },
  completed:   { next: null,          label: "✅ Completed",          style: "btn-ghost", disabled: true },
};

// ── Single pothole task card ───────────────────────────────────────────────
function TaskCard({ pothole, onUpdate }) {
  const [uploading, setUploading] = useState(false);
  const [expanded,  setExpanded]  = useState(false);
  const fileRef = useRef(null);

  const action = WORKER_ACTIONS[pothole.status];
  const [lng, lat] = pothole.location?.coordinates ?? [0, 0];

  const handleStart = async () => {
    try {
      const { data } = await api.patch(`/api/potholes/${pothole._id}/status`, {
        status: "in_progress",
        note:   "Worker started the repair",
      });
      onUpdate(data.data);
    } catch (e) {
      alert(e.response?.data?.error || "Failed to update status");
    }
  };

  const handleRepairUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const form = new FormData();
      form.append("image", file);
      const { data } = await api.post(`/api/potholes/${pothole._id}/repair`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      onUpdate(data.data);
    } catch (err) {
      alert(err.response?.data?.error || "Upload failed. Try again.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const openMaps = () => {
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`, "_blank");
  };

  return (
    <div
      className="card border-l-4 transition-all"
      style={{ borderLeftColor: statusColor(pothole.status) }}
    >
      {/* ── Card header ───────────────────────────────────────────── */}
      <div className="flex items-start gap-3" onClick={() => setExpanded((v) => !v)}>
        <img
          src={pothole.detectedImageUrl}
          alt="pothole"
          className="w-16 h-14 object-cover rounded-xl bg-surface-700 shrink-0"
          onError={(e) => { e.target.src = "https://placehold.co/64x56/1e293b/475569?text=🕳️"; }}
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5 flex-wrap">
            <span className={`badge ${statusTw(pothole.status)}`}>
              {statusLabel(pothole.status)}
            </span>
            <span className="text-xs text-slate-500">
              {(pothole.severity * 100).toFixed(0)}% conf
            </span>
          </div>
          <p className="text-sm text-slate-300 font-medium truncate">
            📍 {lat.toFixed(5)}, {lng.toFixed(5)}
          </p>
          <p className="text-xs text-slate-500">
            {pothole.region || "Region unknown"} · {new Date(pothole.detectedAt).toLocaleDateString()}
          </p>
        </div>
        <span className="text-slate-600 text-lg">{expanded ? "▲" : "▼"}</span>
      </div>

      {/* ── Expanded detail ────────────────────────────────────────── */}
      {expanded && (
        <div className="mt-4 space-y-3 animate-fade-in">
          {/* Repair image (if submitted) */}
          {pothole.repairImageUrl && (
            <div>
              <p className="text-xs text-slate-500 mb-1">🔧 Repair Proof Submitted</p>
              <img
                src={pothole.repairImageUrl}
                alt="repair"
                className="w-full h-36 object-cover rounded-xl"
              />
            </div>
          )}

          {/* Navigate button */}
          <button onClick={openMaps} className="btn-ghost w-full justify-center">
            🗺️ Navigate with Google Maps
          </button>

          {/* Action button */}
          {action && !action.disabled && (
            <>
              {pothole.status === "pending" && (
                <button onClick={handleStart} className={`${action.style} w-full justify-center`}>
                  {action.label}
                </button>
              )}

              {pothole.status === "in_progress" && (
                <>
                  {/* Hidden file input — opens camera on mobile */}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    capture="environment"   /* opens rear camera on phones */
                    className="hidden"
                    onChange={handleRepairUpload}
                  />
                  <button
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className={`${action.style} w-full justify-center`}
                  >
                    {uploading
                      ? <span className="flex items-center gap-2">
                          <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          Uploading…
                        </span>
                      : action.label
                    }
                  </button>
                </>
              )}
            </>
          )}

          {/* Disabled states */}
          {action?.disabled && (
            <div className="text-center text-sm text-slate-500 py-2">{action.label}</div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main Worker Portal page ────────────────────────────────────────────────
export default function WorkerPortal() {
  const [tasks,   setTasks]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState(null);
  const { user, logout }      = useAuth();
  const { socket, isConnected } = useSocket();

  const fetchTasks = async () => {
    setError(null);
    try {
      const { data } = await api.get("/api/workers/me/tasks");
      setTasks(data.data);
    } catch (e) {
      setError(e.response?.data?.error || "Failed to load tasks");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchTasks(); }, []);

  // Real-time: update a task if it changes (e.g. admin reassigns or approves)
  useEffect(() => {
    if (!socket) return;
    const onUpdated = (updated) => {
      setTasks((prev) =>
        prev.map((t) => t._id === updated._id ? { ...t, ...updated } : t)
      );
    };
    socket.on("pothole:updated", onUpdated);
    return () => socket.off("pothole:updated", onUpdated);
  }, [socket]);

  const handleUpdate = (updated) => {
    setTasks((prev) => prev.map((t) => t._id === updated._id ? { ...t, ...updated } : t));
  };

  // Split tasks by status for sections
  const active    = tasks.filter((t) => ["pending", "in_progress"].includes(t.status));
  const submitted = tasks.filter((t) => t.status === "submitted");

  return (
    <div className="min-h-screen bg-surface-900 flex flex-col">
      {/* ── Header ──────────────────────────────────────────────────── */}
      <header className="bg-surface-800 border-b border-surface-700 px-4 py-3 flex items-center justify-between sticky top-0 z-10">
        <div>
          <h1 className="font-bold text-white text-sm flex items-center gap-2">
            🔧 Worker Portal
            <span
              className="w-2 h-2 rounded-full"
              style={{ background: isConnected ? "#22c55e" : "#6b7280" }}
              title={isConnected ? "Live" : "Offline"}
            />
          </h1>
          <p className="text-xs text-slate-500">
            {user?.name} · {tasks.length} task{tasks.length !== 1 ? "s" : ""} assigned
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchTasks} className="btn-ghost text-xs px-3 py-1.5">↻ Refresh</button>
          <button onClick={logout}     className="btn-ghost text-xs px-3 py-1.5">Logout</button>
        </div>
      </header>

      {/* ── Body ─────────────────────────────────────────────────────── */}
      <main className="flex-1 p-4 space-y-6 max-w-lg mx-auto w-full">
        {loading && (
          <div className="flex flex-col items-center justify-center py-20 gap-3 text-slate-500">
            <div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin" />
            <p className="text-sm">Loading your tasks…</p>
          </div>
        )}

        {error && (
          <div className="card border border-red-500/30 text-red-300 text-sm">{error}</div>
        )}

        {!loading && tasks.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <span className="text-5xl mb-4">✅</span>
            <p className="font-medium text-slate-400">All clear!</p>
            <p className="text-sm mt-1">No potholes assigned to you right now.</p>
          </div>
        )}

        {/* Active tasks */}
        {active.length > 0 && (
          <section>
            <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
              Active Tasks ({active.length})
            </h2>
            <div className="space-y-3">
              {active.map((p) => (
                <TaskCard key={p._id} pothole={p} onUpdate={handleUpdate} />
              ))}
            </div>
          </section>
        )}

        {/* Submitted (awaiting review) */}
        {submitted.length > 0 && (
          <section>
            <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">
              Awaiting Review ({submitted.length})
            </h2>
            <div className="space-y-3 opacity-70">
              {submitted.map((p) => (
                <TaskCard key={p._id} pothole={p} onUpdate={handleUpdate} />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
