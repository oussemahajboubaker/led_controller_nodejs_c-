const express    = require("express");
const http       = require("http");
const { Server } = require("socket.io");
const mqtt       = require("mqtt");
const cors       = require("cors");

// ── CONFIG ────────────────────────────────────────────────────────
const MQTT_BROKER   = "mqtt://broker.emqx.io";
const MQTT_PORT     = 1883;
const TOPIC_CONTROL = "led/control";
const TOPIC_STATUS  = "led/status";
const HTTP_PORT     = 3000;

// ── SETUP EXPRESS + SOCKET.IO ─────────────────────────────────────
const app    = express();
const server = http.createServer(app);
const io     = new Server(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json());

let ledState = "OFF";

// ── CONNEXION MQTT ────────────────────────────────────────────────
const mqttClient = mqtt.connect(MQTT_BROKER, {
  port:            MQTT_PORT,
  clientId:        `backend_${Math.random().toString(16).slice(2, 8)}`,
  clean:           true,
  connectTimeout:  5000,
  reconnectPeriod: 3000,
});

mqttClient.on("connect", () => {
  console.log("[MQTT] ✅ Connecté à", MQTT_BROKER);
  mqttClient.subscribe(TOPIC_STATUS, (err) => {
    if (err) console.error("[MQTT] ❌ Abonnement échoué:", err.message);
    else     console.log("[MQTT] 📡 Abonné à:", TOPIC_STATUS);
  });
});

mqttClient.on("message", (topic, message) => {
  const payload = message.toString();
  if (topic === TOPIC_STATUS && ["ON", "OFF"].includes(payload)) {
    ledState = payload;
    console.log("[LED] 💡 Statut ESP32:", ledState);
    io.emit("led_status", { state: ledState });
  }
});

mqttClient.on("error",     (err) => console.error("[MQTT] ❌ Erreur:", err.message));
mqttClient.on("reconnect", ()    => console.log("[MQTT] 🔄 Reconnexion..."));
mqttClient.on("offline",   ()    => console.log("[MQTT] ⚠️  Hors ligne"));

// ── REST API ──────────────────────────────────────────────────────

// GET — état actuel
app.get("/api/led/status", (req, res) => {
  res.json({ state: ledState, broker: mqttClient.connected });
});

// POST — commande ON/OFF
app.post("/api/led/control", (req, res) => {
  const { action } = req.body;
  const command = action?.toUpperCase();

  if (!["ON", "OFF"].includes(command))
    return res.status(400).json({ success: false, message: "Utilisez ON ou OFF" });

  if (!mqttClient.connected)
    return res.status(503).json({ success: false, message: "Broker MQTT déconnecté" });

  mqttClient.publish(TOPIC_CONTROL, command, { qos: 1 }, (err) => {
    if (err) return res.status(500).json({ success: false, message: "Erreur MQTT" });

    ledState = command;
    console.log("[LED] 📤 Commande envoyée:", command);
    io.emit("led_status", { state: ledState });
    res.json({ success: true, state: ledState });
  });
});

// ── SOCKET.IO ─────────────────────────────────────────────────────
io.on("connection", (socket) => {
  console.log("[Socket.io] 🔌 Client connecté:", socket.id);
  socket.emit("led_status", { state: ledState });
  socket.on("disconnect", () => console.log("[Socket.io] 🔌 Déconnecté:", socket.id));
});

// ── DÉMARRAGE ─────────────────────────────────────────────────────
server.listen(HTTP_PORT, () => {
  console.log("\n========================================");
  console.log(`🚀 Serveur     : http://localhost:${HTTP_PORT}`);
  console.log(`📡 Broker MQTT : ${MQTT_BROKER}:${MQTT_PORT}`);
  console.log(`📤 Topic cmd   : ${TOPIC_CONTROL}`);
  console.log(`📥 Topic status: ${TOPIC_STATUS}`);
  console.log("========================================\n");
});

process.on("SIGINT", () => {
  mqttClient.end();
  server.close(() => { console.log("[Server] Arrêté."); process.exit(0); });
});