/**
 * src/socket/socketHandler.js
 * ----------------------------
 * Socket.io real-time event hub.
 *
 * ┌─────────────────────────────────────────────────────────────────┐
 * │  HOW SOCKET.IO WORKS (plain English)                           │
 * │                                                                 │
 * │  Normal HTTP:  client asks → server replies → connection closes │
 * │  Socket.io:    connection stays OPEN → either side can push     │
 * │                a message at any time                            │
 * │                                                                 │
 * │  Think of it like a phone call vs sending letters.              │
 * │  HTTP = letter.  Socket.io = phone call.                        │
 * └─────────────────────────────────────────────────────────────────┘
 *
 * Events this server SENDS to clients:
 *   pothole:new       — vehicle detected a new pothole
 *   pothole:updated   — status / assignment changed
 *   stats:clients     — how many dashboards are currently connected
 *
 * Events this server RECEIVES from clients:
 *   join:region       — client subscribes to a specific region's events
 */

const { Server } = require("socket.io");

let io = null;
let connectedCount = 0;  // track live dashboard connections

// ─────────────────────────────────────────────────────────────────────────
// initSocket
// Called ONCE in server.js immediately after http.createServer().
// ─────────────────────────────────────────────────────────────────────────
const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: "*",            // restrict to your domain in production
      methods: ["GET", "POST"],
    },
    pingInterval: 25_000,     // keep-alive ping every 25 seconds
    pingTimeout:  60_000,     // drop connection if no pong in 60 seconds
  });

  // ── connection event: fires every time a new browser/app connects ────────
  io.on("connection", (socket) => {
    connectedCount++;
    console.log(`🔌  Socket connected    | id=${socket.id} | total=${connectedCount}`);

    // Tell ALL clients how many dashboards are now watching
    io.emit("stats:clients", { connected: connectedCount });

    // ── join:region — client subscribes to a ward-specific room ─────────────
    // Rooms let you broadcast to a subset of clients (e.g. only Ward-A admins)
    socket.on("join:region", ({ region }) => {
      if (typeof region === "string" && region.trim()) {
        socket.join(`region:${region.trim()}`);
        socket.emit("joined", { region: region.trim() }); // confirm to the client
        console.log(`   ↳ ${socket.id} joined room: region:${region}`);
      }
    });

    // ── disconnect ───────────────────────────────────────────────────────────
    socket.on("disconnect", (reason) => {
      connectedCount = Math.max(0, connectedCount - 1);
      console.log(`🔌  Socket disconnected | id=${socket.id} reason=${reason} | total=${connectedCount}`);
      io.emit("stats:clients", { connected: connectedCount });
    });
  });

  return io;
};

// ─────────────────────────────────────────────────────────────────────────
// getIO — returns the singleton, used by controllers to emit events
// ─────────────────────────────────────────────────────────────────────────
const getIO = () => {
  if (!io) throw new Error("Socket.io not initialized. Call initSocket(server) first.");
  return io;
};

// ─────────────────────────────────────────────────────────────────────────
// Named emit helpers
// Controllers import these directly — cleaner than calling getIO() everywhere
// ─────────────────────────────────────────────────────────────────────────

/**
 * emitNewPothole
 * Broadcasts a new pothole to ALL connected clients (global broadcast).
 * Called by potholeController.createPothole() after saving to DB.
 */
const emitNewPothole = (pothole) => {
  const io = getIO();

  // 1. Broadcast to every connected client (all admin dashboards)
  io.emit("pothole:new", pothole);

  // 2. Also broadcast to the region-specific room if region is set
  if (pothole.region && pothole.region !== "unknown") {
    io.to(`region:${pothole.region}`).emit("pothole:new:region", pothole);
  }

  console.log(
    `📡  Emitted pothole:new | id=${pothole._id} | region=${pothole.region} | clients=${connectedCount}`
  );
};

/**
 * emitPotholeUpdated
 * Broadcasts a status/assignment change to ALL connected clients.
 * Called by updateStatus, assignWorker, submitRepair controllers.
 */
const emitPotholeUpdated = (pothole) => {
  getIO().emit("pothole:updated", pothole);
  console.log(
    `📡  Emitted pothole:updated | id=${pothole._id} | status=${pothole.status}`
  );
};

module.exports = { initSocket, getIO, emitNewPothole, emitPotholeUpdated };

