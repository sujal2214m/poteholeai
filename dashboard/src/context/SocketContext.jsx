/**
 * src/context/SocketContext.jsx
 * ------------------------------
 * Manages a single persistent Socket.io connection for the whole app.
 *
 * Usage in any component:
 *   const socket = useSocket();
 *   useEffect(() => {
 *     socket?.on("pothole:new", handler);
 *     return () => socket?.off("pothole:new", handler);
 *   }, [socket]);
 */
import { createContext, useContext, useEffect, useState } from "react";
import { io } from "socket.io-client";

const SocketContext = createContext(null);

const BACKEND = import.meta.env.VITE_API_URL || "http://localhost:5000";

export function SocketProvider({ children }) {
  const [socket, setSocket] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [clientCount, setClientCount] = useState(0);

  useEffect(() => {
    const s = io(BACKEND, {
      transports: ["websocket", "polling"],
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });

    s.on("connect",          () => setIsConnected(true));
    s.on("disconnect",       () => setIsConnected(false));
    s.on("stats:clients",    ({ connected }) => setClientCount(connected));

    setSocket(s);
    return () => s.disconnect();
  }, []);

  return (
    <SocketContext.Provider value={{ socket, isConnected, clientCount }}>
      {children}
    </SocketContext.Provider>
  );
}

export const useSocket = () => useContext(SocketContext);
