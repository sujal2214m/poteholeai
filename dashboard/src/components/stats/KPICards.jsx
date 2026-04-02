/**
 * src/components/stats/KPICards.jsx
 * -----------------------------------
 * Animated KPI metric cards in the header.
 */
import { useEffect, useState } from "react";
import api from "../../api";
import { useSocket } from "../../context/SocketContext";

const CARDS = [
  { key: "total",       label: "Total",       icon: "🕳️",  color: "from-violet-600/30 to-violet-900/10 border-violet-500/30" },
  { key: "detected",    label: "Detected",    icon: "🔴",  color: "from-red-600/30 to-red-900/10 border-red-500/30"          },
  { key: "in_progress", label: "In Progress", icon: "🟡",  color: "from-yellow-600/30 to-yellow-900/10 border-yellow-500/30" },
  { key: "completed",   label: "Completed",   icon: "✅",  color: "from-emerald-600/30 to-emerald-900/10 border-emerald-500/30" },
  { key: "todayCount",  label: "Today",       icon: "📅",  color: "from-blue-600/30 to-blue-900/10 border-blue-500/30"       },
  { key: "completionRate", label: "Completion %", icon: "📊", color: "from-cyan-600/30 to-cyan-900/10 border-cyan-500/30"    },
];

function AnimatedNumber({ value }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const duration = 600;
    const from = 0;
    const to = parseFloat(value) || 0;
    const raf = (now) => {
      const t = Math.min((now - start) / duration, 1);
      setDisplay(Math.round(from + (to - from) * t));
      if (t < 1) requestAnimationFrame(raf);
    };
    requestAnimationFrame(raf);
  }, [value]);
  return <span>{display}</span>;
}

export default function KPICards() {
  const [stats,   setStats]   = useState({});
  const [loading, setLoading] = useState(true);
  const { socket } = useSocket();

  const fetchStats = async () => {
    try {
      const { data } = await api.get("/api/stats/overview");
      setStats(data.data);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchStats(); }, []);

  // Refresh stats whenever a pothole changes
  useEffect(() => {
    if (!socket) return;
    const refresh = () => fetchStats();
    socket.on("pothole:new",     refresh);
    socket.on("pothole:updated", refresh);
    return () => { socket.off("pothole:new", refresh); socket.off("pothole:updated", refresh); };
  }, [socket]);

  if (loading) return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {CARDS.map((_, i) => (
        <div key={i} className="card animate-pulse h-24 bg-surface-700" />
      ))}
    </div>
  );

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {CARDS.map((c) => (
        <div key={c.key} className={`card bg-gradient-to-br ${c.color} border animate-fade-in`}>
          <div className="text-2xl mb-1">{c.icon}</div>
          <div className="text-2xl font-extrabold text-white leading-none">
            {c.key === "completionRate"
              ? <span>{stats[c.key] ?? 0}%</span>
              : <AnimatedNumber value={stats[c.key] ?? 0} />
            }
          </div>
          <div className="text-xs text-slate-400 mt-1">{c.label}</div>
        </div>
      ))}
    </div>
  );
}
