# ESP32 Real-Time 3D Motion Tracker

A real-time motion tracking system built using ESP32,
an MPU6500-compatible motion sensor and an OLED display.

The system tracks physical orientation and visualizes
it simultaneously on an OLED display and a wireless
web dashboard.

## Dashboard

![Dashboard](assets/dashboard1.jpeg)

![Orientation Graph](assets/dashboard2.jpeg)

## Hardware Prototype

![Hardware](assets/hardware.jpeg)

## OLED Visualization

![OLED Cube](assets/oled.jpeg)

## Features

- Real-time roll and pitch estimation
- Accelerometer and gyroscope integration
- Gyroscope offset calibration
- Complementary filtering for sensor fusion
- Real-time 3D cube visualization
- OLED wireframe cube rendering
- Wireless communication using WebSockets
- Live orientation graphs
- Simulation and live modes
- Pause and resume controls
- Responsive web dashboard

## System Architecture

```mermaid
graph TD
    A[Motion Sensor] -->|I2C| B[ESP32]
    B --> C[Complementary Filter]
    C --> D[OLED Display]
    C -->|WiFi / WebSocket| E[Web Dashboard]
    E --> F[3D Cube]
    E --> G[Live Graphs]
```

## Hardware Components

- ESP32 Development Board
- MPU6050 / MPU6500-compatible IMU
- SSD1306 128x64 OLED Display
- Breadboard
- Jumper Wires
- USB Cable

## Technologies Used

### Embedded Systems
- Arduino IDE
- C++
- I2C Communication
- Direct Register Programming
- Sensor Fusion

### Web Development
- HTML
- CSS
- JavaScript
- Three.js
- Chart.js
- WebSockets

## Wiring

Refer to the [hardware documentation](hardware/wiring.md).

## Required Arduino Libraries

- Adafruit GFX Library
- Adafruit SSD1306
- WebSockets by Markus Sattler

## Getting Started

1. Connect the hardware according to the wiring documentation.
2. Open MotionTracker.ino in Arduino IDE.
3. Enter your WiFi credentials.
4. Upload the firmware to the ESP32.
5. Keep the motion sensor stationary during calibration.
6. Note the ESP32 IP address from Serial Monitor.
7. Open dashboard/index.html using Live Server.
8. Enter the ESP32 IP address and click Connect.

## Demonstration

[Watch the project demonstration](assets/demo.mp4)

## Limitations

- Tracks roll and pitch, not absolute yaw.
- Accelerometer offsets are not fully calibrated.
- Requires a local WiFi network for live web visualization.

## Future Improvements

- Quaternion-based orientation estimation
- Sensor calibration controls
- Sensor data recording and export
- TinyML-based gesture recognition
- Improved motion tracking accuracy