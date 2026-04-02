/**
 * src/api/index.js
 * ----------------
 * Centralised Axios client for zero-config mode.
 */
import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000",
  timeout: 15_000,
});

// Since we removed login, we tell the backend who we are via header
api.interceptors.request.use((config) => {
  const isWorker = window.location.pathname.startsWith("/worker");
  config.headers["x-demo-role"] = isWorker ? "worker" : "admin";
  return config;
});

export default api;

