"""Default hardware MAC definitions and initial widget layout matching sketch2.ino v8.1."""

DEFAULT_MACS = [
    {
        "id": "mac_living",
        "name": "Living Room Gateway (Node 1)",
        "mac": "28:84:85:50:B3:48",
        "stateTopic": "nhom01/smarthome/phongkhach/state",
        "onlineTopic": "nhom01/smarthome/phongkhach/online",
        "cmdTopic": "nhom01/smarthome/phongkhach/cmd",
        "fields": [
            {"key": "light", "label": "Living Room Light", "unit": "%", "type": "number", "warn": 30, "danger": None},
            {"key": "air", "label": "MQ-135 Air Quality", "unit": "%", "type": "number", "warn": 40, "danger": 65},
            {"key": "vibLevel", "label": "SW-420 Vibration", "unit": "lv", "type": "number", "warn": 1, "danger": 2},
            {"key": "ledCount", "label": "Active LEDs", "unit": "px", "type": "number", "warn": None, "danger": None},
        ],
    },
    {
        "id": "mac_bedroom",
        "name": "Bedroom Sensor (Node 2)",
        "mac": "68:EE:8F:4E:3D:14",
        "stateTopic": "nhom01/smarthome/phongkhach/state",
        "onlineTopic": "",
        "cmdTopic": "",
        "fields": [
            {"key": "n2_temp", "label": "Bedroom Temp", "unit": "°C", "type": "number", "warn": 33, "danger": 38},
            {"key": "n2_hum", "label": "Bedroom Humidity", "unit": "%", "type": "number", "warn": 80, "danger": 90},
            {"key": "n2_ldr", "label": "Bedroom Light ADC", "unit": "", "type": "number", "warn": None, "danger": None},
        ],
    },
    {
        "id": "mac_kitchen",
        "name": "Kitchen Sensor (Node 3)",
        "mac": "28:84:85:B5:F7:CC",
        "stateTopic": "nhom01/smarthome/phongkhach/state",
        "onlineTopic": "",
        "cmdTopic": "nhom01/smarthome/phongbep/gas",
        "fields": [
            {"key": "n3_temp", "label": "Kitchen Temp", "unit": "°C", "type": "number", "warn": 35, "danger": 42},
            {"key": "n3_hum", "label": "Kitchen Humidity", "unit": "%", "type": "number", "warn": 82, "danger": 92},
            {"key": "n3_lux", "label": "Kitchen Lux", "unit": "lx", "type": "number", "warn": None, "danger": None},
            {"key": "n3_gas", "label": "MQ-2 Gas ADC", "unit": "", "type": "number", "warn": 1200, "danger": 1500},
        ],
    },
    {
        "id": "mac_door",
        "name": "Front Door Ultrasonic (Node 4)",
        "mac": "68:EE:8F:4F:87:50",
        "stateTopic": "nhom01/smarthome/phongkhach/state",
        "onlineTopic": "",
        "cmdTopic": "nhom01/smarthome/cuara/event",
        "fields": [
            {"key": "n4_dist", "label": "Door Distance", "unit": "cm", "type": "number", "warn": None, "danger": None},
            {"key": "n4_near", "label": "Visitor Near", "unit": "", "type": "boolean", "warn": 1, "danger": None},
        ],
    },
]

DEFAULT_PRESET_WIDGETS = [
    {"uid": "w1", "type": "living-keypad", "title": "Keypad & Operating Mode", "span": 1, "config": {}},
    {"uid": "w2", "type": "led-studio", "title": "10-LED RGB Strip Studio", "span": 2, "config": {}},
    {"uid": "w3", "type": "living-gauges", "title": "Living Room Sensors", "span": 1, "config": {}},
    {"uid": "w4", "type": "living-chart", "title": "Light & Air Quality Trend", "span": 2, "config": {}},
    {"uid": "w5", "type": "bar-chart", "title": "Multi-Room Metric Bar Chart", "span": 2, "config": {}},
    {"uid": "w6", "type": "donut-chart", "title": "Home Health Donut", "span": 1, "config": {}},
    {"uid": "w7", "type": "heatmap", "title": "Sensor Threshold Activity Heatmap", "span": 2, "config": {}},
    {"uid": "w8", "type": "scenes-security", "title": "Scenes & Security Shield", "span": 1, "config": {}},
    {"uid": "w9", "type": "kitchen-node", "title": "Kitchen Monitor (Node 3)", "span": 1, "config": {}},
    {"uid": "w10", "type": "bedroom-door", "title": "Bedroom & Front Door Radar", "span": 1, "config": {}},
    {"uid": "w11", "type": "climate-chart", "title": "Multi-Room Climate Chart", "span": 1, "config": {}},
    {"uid": "w12", "type": "raw-json", "title": "Live Raw JSON Stream Monitor", "span": 1, "config": {"macId": "all"}},
    {"uid": "w13", "type": "tft-log", "title": '3.2" TFT / Smart TV & Event Log', "span": 2, "config": {}},
]
