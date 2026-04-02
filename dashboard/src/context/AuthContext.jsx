/**
 * src/context/AuthContext.jsx
 * ----------------------------
 * Zero-config AuthContext.
 * Detects if the user is on /worker to provide a dummy worker user,
 * otherwise provides a dummy admin user.
 */
import { createContext, useContext, useState, useEffect } from "react";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);

  // Determine user role based on path dynamically
  useEffect(() => {
    const isWorker = window.location.pathname.startsWith("/worker");
    setUser({
      _id: isWorker ? "worker_123" : "admin_123",
      name: isWorker ? "Demo Worker" : "Demo Admin",
      role: isWorker ? "worker" : "admin"
    });
  }, []);

  const logout = () => {
    window.location.href = "/";
  };

  return (
    <AuthContext.Provider value={{ user, loading: !user, login: () => {}, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);

