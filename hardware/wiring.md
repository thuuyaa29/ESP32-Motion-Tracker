# Hardware Connections

## Components Used

- ESP32 Development Board
- MPU6050/MPU6500 Motion Sensor
- 128x64 SSD1306 OLED Display
- Breadboard
- Jumper Wires
- USB Cable

## Wiring Connections

| ESP32 | Motion Sensor | OLED |
|-------|---------------|------|
| 3V3   | VCC           | VCC  |
| GND   | GND           | GND  |
| D21   | SDA           | SDA  |
| D22   | SCL           | SCL  |

## Communication Protocol

Both the motion sensor and OLED use I2C communication.

- SDA: GPIO 21
- SCL: GPIO 22
- Motion sensor address: 0x68
- OLED address: 0x3C or 0x3D

## Sensor Compatibility

The motion sensor returned a WHO_AM_I value of 0x70,
indicating an MPU6500-compatible sensor.

Direct register communication is used instead of
the Adafruit MPU6050 library.

## Power Supply

The ESP32 is powered through USB.
Both sensors receive power from the ESP32's 3.3V pin.