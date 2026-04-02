/**
 * src/pages/DashboardPage.jsx
 * ----------------------------
 * Main dashboard layout:
 *
 *  ┌──────────────────────────────────────────────┐
 *  │  Navbar                                       │
 *  ├──────────────────────────────────────────────┤
 *  │  KPI Cards (6 metrics)                        │
 *  ├─────────────────────┬────────────────────────┤
 *  │  Map (60% height)   │  Table (scrollable)    │
 *  └─────────────────────┴────────────────────────┘
 *  + Toast notifications (fixed bottom-right)
 *  + Detail modal (when row/marker clicked)
 */
import { useState, useEffect } from "react";
import Navbar         from "../components/layout/Navbar";
import KPICards       from "../components/stats/KPICards";
import PotholeMap     from "../components/map/PotholeMap";
import PotholeTable   from "../components/table/PotholeTable";
import PotholeModal   from "../components/modal/PotholeModal";
import LiveFeed       from "../components/LiveFeed";
import { usePotholes } from "../hooks/usePotholes";

export default function DashboardPage() {
  const { potholes, setPotholes, loading, error, filters, setFilters } = usePotholes();
  const [selected,   setSelected]   = useState(null);  // pothole open in modal
  const [newestId,   setNewestId]   = useState(null);  // for map DROP animation
  const [liveCount,  setLiveCount]  = useState(0);     // for navbar badge

  // Track the most recently added pothole for the map animation
  useEffect(() => {
    if (potholes.length === 0) return;
    const newest = potholes[0];
    setNewestId(newest._id);
    const t = setTimeout(() => setNewestId(null), 3000);
    return () => clearTimeout(t);
  }, [potholes.length]); // eslint-disable-line

  const handleUpdated = (updated) => {
    setPotholes((prev) =>
      prev.map((p) => (p._id === updated._id ? { ...p, ...updated } : p))
    );
    setSelected((prev) => (prev?._id === updated._id ? { ...prev, ...updated } : prev));
  };

  return (
    <div className="flex flex-col h-screen bg-surface-900 overflow-hidden">

      {/* ── Top bar ────────────────────────────────────────────────── */}
      <Navbar liveCount={liveCount} />

      {/* ── Main scrollable area ────────────────────────────────────── */}
      <main className="flex-1 overflow-auto p-4 space-y-4">

        {/* KPI row */}
        <KPICards />

        {/* Error banner */}
        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-2 text-sm text-red-300">
            ⚠️ {error}
          </div>
        )}

        {/* Map + Table  — responsive split */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4" style={{ minHeight: "520px" }}>

          {/* Map — takes full height */}
          <div className="rounded-2xl overflow-hidden h-[400px] lg:h-auto">
            <PotholeMap
              potholes={potholes}
              newestId={newestId}
              onMarkerClick={setSelected}
            />
          </div>

          {/* Table */}
          <div className="h-[400px] lg:h-auto overflow-hidden">
            {loading ? (
              <div className="card h-full flex items-center justify-center">
                <div className="flex flex-col items-center gap-3 text-slate-500">
                  <div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin" />
                  <p className="text-sm">Loading potholes…</p>
                </div>
              </div>
            ) : (
              <PotholeTable
                potholes={potholes}
                filters={filters}
                setFilters={setFilters}
                onRowClick={setSelected}
              />
            )}
          </div>
        </div>

        {/* Legend */}
        <div className="card flex flex-wrap items-center gap-4 py-3">
          <p className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Map Legend</p>
          {[
            ["Detected",    "#ef4444"],
            ["Pending",     "#f97316"],
            ["In Progress", "#eab308"],
            ["Submitted",   "#3b82f6"],
            ["Completed",   "#22c55e"],
            ["Rejected",    "#6b7280"],
          ].map(([label, color]) => (
            <div key={label} className="flex items-center gap-1.5 text-xs text-slate-400">
              <span className="w-3 h-3 rounded-full" style={{ background: color }} />
              {label}
            </div>
          ))}
        </div>

      </main>

      {/* ── Live toast notifications ────────────────────────────────── */}
      <LiveFeed />

      {/* ── Detail modal ───────────────────────────────────────────── */}
      {selected && (
        <PotholeModal
          pothole={selected}
          onClose={() => setSelected(null)}
          onUpdated={handleUpdated}
        />
      )}
    </div>
  );
}
