/**
 * src/hooks/usePotholes.js
 * -------------------------
 * Custom hook that owns the pothole list state.
 * Handles: initial fetch, real-time socket updates, filters.
 */
import { useState, useEffect, useCallback } from "react";
import api from "../api";
import { useSocket } from "../context/SocketContext";

export function usePotholes() {
  const [potholes, setPotholes] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState(null);
  const [filters,  setFilters]  = useState({ status: "", region: "", severity: "" });
  const { socket } = useSocket();

  // ── Fetch from backend ────────────────────────────────────────────────
  const fetchPotholes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {};
      if (filters.status)   params.status   = filters.status;
      if (filters.region)   params.region   = filters.region;
      if (filters.severity) params.severity = filters.severity;

      const { data } = await api.get("/api/potholes", { params: { ...params, limit: 200 } });
      setPotholes(data.data);
    } catch (e) {
      setError(e.response?.data?.error || e.message);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => { fetchPotholes(); }, [fetchPotholes]);

  // ── Real-time: new pothole ────────────────────────────────────────────
  useEffect(() => {
    if (!socket) return;

    const onNew = (pothole) => {
      setPotholes((prev) => {
        // Don't duplicate if already present
        if (prev.some((p) => p._id === pothole._id)) return prev;
        return [pothole, ...prev];
      });
    };

    const onUpdated = (updated) => {
      setPotholes((prev) =>
        prev.map((p) => (p._id === updated._id ? { ...p, ...updated } : p))
      );
    };

    socket.on("pothole:new",     onNew);
    socket.on("pothole:updated", onUpdated);
    return () => {
      socket.off("pothole:new",     onNew);
      socket.off("pothole:updated", onUpdated);
    };
  }, [socket]);

  return { potholes, setPotholes, loading, error, filters, setFilters, refetch: fetchPotholes };
}
