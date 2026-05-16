#include <WiFi.h>
#include <PubSubClient.h>

// ── CONFIG ────────────────────────────────────
const char* WIFI_SSID     = "Wokwi-GUEST";   // WiFi par défaut Wokwi
const char* WIFI_PASSWORD = "";               // pas de mot de passe
const char* MQTT_BROKER   = "broker.emqx.io";
const int   MQTT_PORT     = 1883;
const char* CLIENT_ID     = "ESP32_Wokwi_LED";
const char* TOPIC_CMD     = "led/control";
const char* TOPIC_STATUS  = "led/status";
const int   LED_PIN       = 2;

WiFiClient   wifiClient;
PubSubClient mqttClient(wifiClient);

// ── CALLBACK — Message reçu ───────────────────
void onMessage(char* topic, byte* payload, unsigned int length) {
  String msg = "";
  for (unsigned int i = 0; i < length; i++) msg += (char)payload[i];

  Serial.println("[MQTT] Reçu : " + msg);

  if (msg == "ON") {
    digitalWrite(LED_PIN, HIGH);
    mqttClient.publish(TOPIC_STATUS, "ON");
    Serial.println("[LED] ✅ ALLUMÉE");
  } else if (msg == "OFF") {
    digitalWrite(LED_PIN, LOW);
    mqttClient.publish(TOPIC_STATUS, "OFF");
    Serial.println("[LED] ❌ ÉTEINTE");
  }
}

// ── WIFI ──────────────────────────────────────
void connectWiFi() {
  Serial.print("[WiFi] Connexion...");
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n[WiFi] ✅ Connecté ! IP : " + WiFi.localIP().toString());
}

// ── MQTT ──────────────────────────────────────
void connectMQTT() {
  while (!mqttClient.connected()) {
    Serial.print("[MQTT] Connexion...");
    if (mqttClient.connect(CLIENT_ID)) {
      mqttClient.subscribe(TOPIC_CMD);
      mqttClient.publish(TOPIC_STATUS, "OFF");
      Serial.println(" ✅ Connecté !");
      Serial.println("[MQTT] 📡 Abonné à : " + String(TOPIC_CMD));
    } else {
      Serial.println(" ❌ Échec, retry 3s...");
      delay(3000);
    }
  }
}

// ── SETUP ─────────────────────────────────────
void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  connectWiFi();

  mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
  mqttClient.setCallback(onMessage);

  connectMQTT();

  Serial.println("[System] ✅ Prêt !");
}

// ── LOOP ──────────────────────────────────────
void loop() {
  if (!mqttClient.connected()) connectMQTT();
  mqttClient.loop();
}