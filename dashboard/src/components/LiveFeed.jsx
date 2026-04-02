/**
 * src/components/LiveFeed.jsx
 * ----------------------------
 * Slide-in toast notifications for new real-time pothole detections.
 * Appears bottom-right, auto-dismisses after 6 seconds.
 */
import { useState, useEffect } from "react";
import { useSocket } from "../context/SocketContext";
import { statusColor } from "../utils/status";

export default function LiveFeed() {
  const [toasts, setToasts] = useState([]);
  const { socket } = useSocket();

  useEffect(() => {
    if (!socket) return;

    const onNew = (pothole) => {
      const id = pothole._id;
      setToasts((prev) => [{ pothole, id }, ...prev.slice(0, 4)]); // keep max 5

      // Auto-dismiss after 6s
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 6000);
    };

    socket.on("pothole:new", onNew);
    return () => socket.off("pothole:new", onNew);
  }, [socket]);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col gap-2 w-72">
      {toasts.map(({ pothole, id }) => {
        const [lng, lat] = pothole.location?.coordinates ?? [0, 0];
        return (
          <div
            key={id}
            className="card animate-slide-in border-l-4 shadow-2xl flex items-start gap-3 p-3"
            style={{ borderLeftColor: statusColor(pothole.status) }}
          >
            <img
              src={pothole.detectedImageUrl}
              alt="new pothole"
              className="w-14 h-12 object-cover rounded-lg bg-surface-700 shrink-0"
              onError={(e) => { e.target.src = "https://placehold.co/56x48/1e293b/475569?text=🕳️"; }}
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-red-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse-dot inline-block" />
                New Pothole Detected!
              </p>
              <p className="text-xs text-slate-300 mt-0.5 truncate">
                📍 {lat.toFixed(5)}, {lng.toFixed(5)}
              </p>
              <p className="text-xs text-slate-500">
                Confidence: {(pothole.severity * 100).toFixed(0)}% · {pothole.region || "unknown region"}
              </p>
            </div>
            <button
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== id))}
              className="text-slate-600 hover:text-slate-300 text-lg leading-none shrink-0"
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
