/**
 * src/components/layout/Navbar.jsx
 * ----------------------------------
 * Top navigation bar with live Socket.io status indicator.
 */
import { useSocket } from "../../context/SocketContext";
import { useAuth } from "../../context/AuthContext";

export default function Navbar({ liveCount }) {
  const { isConnected, clientCount } = useSocket();
  const { user, logout } = useAuth();

  return (
    <header className="h-14 bg-surface-800 border-b border-surface-700 flex items-center justify-between px-4 sm:px-6 shrink-0">
      {/* Brand */}
      <div className="flex items-center gap-3">
        <span className="text-2xl">🕳️</span>
        <div>
          <h1 className="font-bold text-sm text-white leading-none">PotholeAI</h1>
          <p className="text-xs text-slate-500">Road Maintenance Dashboard</p>
        </div>
      </div>

      {/* Centre: live detection counter */}
      {liveCount > 0 && (
        <div className="hidden sm:flex items-center gap-2 bg-red-500/10 border border-red-500/30 px-3 py-1 rounded-full">
          <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse-dot" />
          <span className="text-xs font-semibold text-red-300">{liveCount} new detection{liveCount > 1 ? "s" : ""} this session</span>
        </div>
      )}

      {/* Right: socket status + user */}
      <div className="flex items-center gap-3">
        {/* Socket indicator */}
        <div className="flex items-center gap-1.5 text-xs">
          <span
            className="w-2 h-2 rounded-full transition-colors duration-300"
            style={{ background: isConnected ? "#22c55e" : "#ef4444", boxShadow: isConnected ? "0 0 6px #22c55e" : "none" }}
          />
          <span className="text-slate-400 hidden sm:inline">
            {isConnected ? `Live · ${clientCount} viewer${clientCount !== 1 ? "s" : ""}` : "Connecting…"}
          </span>
        </div>

        {/* User + logout */}
        {user && (
          <div className="flex items-center gap-2">
            <div className="hidden sm:block text-right">
              <p className="text-xs font-medium text-slate-300">{user.name}</p>
              <p className="text-xs text-slate-500 capitalize">{user.role}</p>
            </div>
            <button onClick={logout} className="btn-ghost text-xs px-3 py-1.5">Logout</button>
          </div>
        )}
      </div>
    </header>
  );
}
