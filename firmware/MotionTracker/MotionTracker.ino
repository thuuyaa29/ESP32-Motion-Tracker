#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <WiFi.h>
#include <WebSocketsServer.h>
#include <math.h>

// ==========================================
// WIFI SETTINGS
// ==========================================

const char* ssid = "YOUR_WIFI_NAME";
const char* password = "YOUR_WIFI_PASSWORD";

WebSocketsServer webSocket(81);

bool serverStarted = false;
bool wasConnected = false;

// ==========================================
// OLED AND SENSOR SETTINGS
// ==========================================

#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64

Adafruit_SSD1306 display(
    SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1
);

const int MPU = 0x68;

float roll = 0;
float pitch = 0;

float gyroXOffset = 0;
float gyroYOffset = 0;

unsigned long previousTime;
unsigned long lastDisplay = 0;
unsigned long lastPrint = 0;
unsigned long lastSend = 0;

// ==========================================
// CUBE GEOMETRY
// ==========================================

const float vertices[8][3] = {
    {-1, -1, -1},
    { 1, -1, -1},
    { 1,  1, -1},
    {-1,  1, -1},
    {-1, -1,  1},
    { 1, -1,  1},
    { 1,  1,  1},
    {-1,  1,  1}
};

const int edges[12][2] = {
    {0, 1}, {1, 2}, {2, 3}, {3, 0},
    {4, 5}, {5, 6}, {6, 7}, {7, 4},
    {0, 4}, {1, 5}, {2, 6}, {3, 7}
};

// ==========================================
// SENSOR COMMUNICATION
// ==========================================

bool deviceFound(int address) {
    Wire.beginTransmission(address);
    return Wire.endTransmission() == 0;
}

void writeRegister(uint8_t reg, uint8_t value) {
    Wire.beginTransmission(MPU);
    Wire.write(reg);
    Wire.write(value);
    Wire.endTransmission();
}

int16_t readValue() {
    uint8_t high = Wire.read();
    uint8_t low = Wire.read();

    return (int16_t)((high << 8) | low);
}

bool readSensor(float &ax, float &ay, float &az,
                float &gx, float &gy, float &gz) {

    Wire.beginTransmission(MPU);
    Wire.write(0x3B);

    if (Wire.endTransmission(false) != 0)
        return false;

    if (Wire.requestFrom(MPU, 14) != 14)
        return false;

    ax = readValue() / 16384.0;
    ay = readValue() / 16384.0;
    az = readValue() / 16384.0;

    // Skip temperature
    readValue();

    gx = readValue() / 131.0;
    gy = readValue() / 131.0;
    gz = readValue() / 131.0;

    return true;
}

float wrapAngle(float angle) {

    while (angle > 180) angle -= 360;
    while (angle < -180) angle += 360;

    return angle;
}

// ==========================================
// DRAW THE OLED CUBE
// ==========================================

void drawCube(float rollAngle, float pitchAngle) {

    display.clearDisplay();

    float r = rollAngle * PI / 180.0;
    float p = pitchAngle * PI / 180.0;

    int projected[8][2];

    float viewY = 25.0 * PI / 180.0;
    float viewX = 20.0 * PI / 180.0;

    for (int i = 0; i < 8; i++) {

        float x = vertices[i][0];
        float y = vertices[i][1];
        float z = vertices[i][2];

        // Roll rotation
        float x1 = x * cos(r) - y * sin(r);
        float y1 = x * sin(r) + y * cos(r);

        // Pitch rotation
        float y2 = y1 * cos(p) - z * sin(p);
        float z2 = y1 * sin(p) + z * cos(p);

        // Viewing angle
        float x3 = x1 * cos(viewY)
                 + z2 * sin(viewY);

        float z3 = -x1 * sin(viewY)
                 + z2 * cos(viewY);

        float y3 = y2 * cos(viewX)
                 - z3 * sin(viewX);

        projected[i][0] = 64 + x3 * 16;
        projected[i][1] = 32 - y3 * 16;
    }

    for (int i = 0; i < 12; i++) {

        int a = edges[i][0];
        int b = edges[i][1];

        display.drawLine(
            projected[a][0],
            projected[a][1],
            projected[b][0],
            projected[b][1],
            SSD1306_WHITE
        );
    }

    display.display();
}

// ==========================================
// WEBSOCKET EVENTS
// ==========================================

void webSocketEvent(uint8_t num, WStype_t type,
                    uint8_t* payload, size_t length) {

    if (type == WStype_CONNECTED) {
        Serial.println("Web dashboard connected!");
    }

    if (type == WStype_DISCONNECTED) {
        Serial.println("Web dashboard disconnected!");
    }
}

// ==========================================
// SETUP
// ==========================================

void setup() {

    Serial.begin(115200);
    Wire.begin(21, 22);

    // Check motion sensor
    if (!deviceFound(MPU)) {
        Serial.println("Motion sensor not detected!");
        while (true) delay(1000);
    }

    // Detect OLED
    int oledAddress = 0;

    if (deviceFound(0x3C)) {
        oledAddress = 0x3C;
    }
    else if (deviceFound(0x3D)) {
        oledAddress = 0x3D;
    }
    else {
        Serial.println("OLED not detected!");
        while (true) delay(1000);
    }

    if (!display.begin(
        SSD1306_SWITCHCAPVCC,
        oledAddress, false, false
    )) {
        Serial.println("OLED initialization failed!");
        while (true) delay(1000);
    }

    display.clearDisplay();
    display.display();

    // Initialize motion sensor
    writeRegister(0x6B, 0x00);
    writeRegister(0x1B, 0x00);
    writeRegister(0x1C, 0x00);

    delay(1000);

    Serial.println("Calibrating... Keep sensor still!");

    float ax, ay, az, gx, gy, gz;

    int samples = 0;

    // Gyroscope calibration
    for (int i = 0; i < 300; i++) {

        if (readSensor(ax, ay, az, gx, gy, gz)) {

            gyroXOffset += gx;
            gyroYOffset += gy;
            samples++;
        }

        delay(10);
    }

    if (samples == 0) {
        Serial.println("Calibration failed!");
        while (true) delay(1000);
    }

    gyroXOffset /= samples;
    gyroYOffset /= samples;

    while (!readSensor(ax, ay, az, gx, gy, gz)) {
        delay(100);
    }

    roll = atan2(ay, az) * 180.0 / PI;

    pitch = atan2(
        -ax, sqrt(ay * ay + az * az)
    ) * 180.0 / PI;

    Serial.println("Calibration complete!");

    // Connect to WiFi
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    WiFi.begin(ssid, password);

    Serial.println("Connecting to WiFi...");

    previousTime = micros();
}

// ==========================================
// MAIN LOOP
// ==========================================

void loop() {

    // Handle WiFi connection
    bool connected = WiFi.status() == WL_CONNECTED;

    if (connected && !wasConnected) {

        Serial.println("WiFi connected!");

        Serial.print("ESP32 IP Address: ");
        Serial.println(WiFi.localIP());

        if (!serverStarted) {

            webSocket.begin();
            webSocket.onEvent(webSocketEvent);

            serverStarted = true;

            Serial.println("WebSocket server started!");
        }
    }

    if (!connected && wasConnected) {
        Serial.println("WiFi disconnected!");
    }

    wasConnected = connected;

    if (serverStarted && connected) {
        webSocket.loop();
    }

    // Read sensor
    float ax, ay, az, gx, gy, gz;

    if (!readSensor(ax, ay, az, gx, gy, gz)) {
        previousTime = micros();
        delay(10);
        return;
    }

    gx -= gyroXOffset;
    gy -= gyroYOffset;

    unsigned long currentTime = micros();

    float dt =
        (currentTime - previousTime) / 1000000.0;

    previousTime = currentTime;

    // Accelerometer angles
    float accRoll =
        atan2(ay, az) * 180.0 / PI;

    float accPitch =
        atan2(-ax, sqrt(ay * ay + az * az))
        * 180.0 / PI;

    // Complementary filter
    float predictedRoll = wrapAngle(roll + gx * dt);

    roll = wrapAngle(
        predictedRoll +
        0.02 * wrapAngle(accRoll - predictedRoll)
    );

    pitch = 0.98 * (pitch + gy * dt)
          + 0.02 * accPitch;

    // Update OLED cube
    if (millis() - lastDisplay >= 40) {

        lastDisplay = millis();

        drawCube(roll, pitch);
    }

    // Send readings to website
    if (serverStarted && connected &&
        millis() - lastSend >= 40) {

        lastSend = millis();

        char json[100];

        snprintf(
            json, sizeof(json),
            "{\"roll\":%.2f,\"pitch\":%.2f}",
            roll, pitch
        );

        webSocket.broadcastTXT(json);
    }

    // Serial Monitor readings
    if (millis() - lastPrint >= 1000) {

        lastPrint = millis();

        Serial.print("Roll: ");
        Serial.print(roll);

        Serial.print(" | Pitch: ");
        Serial.println(pitch);

        if (connected) {
            Serial.print("IP: ");
            Serial.println(WiFi.localIP());
        }
    }

    delay(10);
}