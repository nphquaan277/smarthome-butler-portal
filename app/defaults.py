"""Default hardware MAC definitions, 5 pre-seeded accounts, and widget presets matching v9.3 ESP-NOW firmwares (Living Room Master M1 + 3 connected Slaves)."""

DEMO_FIRMWARE_VERSION = "v9.3"
DEMO_PRIMARY_MAC = "02:01:02:03:04:FF"
DEMO_HOME_LOCATION = "Living Room Master (M1) · 4 ESP-NOW Nodes · v9.3 · Live 4-Node Mesh"

DEFAULT_MACS = [
    {
        "id": "mac_living",
        "name": "Living Room Master (Node 1 · LDR + MQ-135 + SW-420 + 3.2\" TFT)",
        "mac": "28:84:85:50:B3:48",
        "stateTopic": "nhom01/smarthome/phongkhach/state",
        "onlineTopic": "nhom01/smarthome/phongkhach/online",
        "cmdTopic": "nhom01/smarthome/phongkhach/cmd",
        "fields": [
            {"key": "light", "label": "Living Room Light", "unit": "%", "type": "number", "warn": None, "danger": None},
            {"key": "air", "label": "MQ-135 Air Quality", "unit": "%", "type": "number", "warn": 40, "danger": 65},
            {"key": "airLevel", "label": "Air Alert Level", "unit": "lv", "type": "number", "warn": 1, "danger": 2},
            {"key": "warmup", "label": "MQ-135 Warmup", "unit": "", "type": "boolean", "warn": None, "danger": None},
            {"key": "vibLevel", "label": "SW-420 Vibration", "unit": "lv", "type": "number", "warn": 1, "danger": 2},
            {"key": "vibAlarm", "label": "Vibration Alarm", "unit": "", "type": "boolean", "warn": 1, "danger": 1},
            {"key": "led", "label": "LED Strip Power", "unit": "", "type": "boolean", "warn": None, "danger": None},
            {"key": "ledMode", "label": "LED Mode", "unit": "", "type": "control", "warn": None, "danger": None},
            {"key": "ledCount", "label": "Active LEDs", "unit": "px", "type": "number", "warn": None, "danger": None},
            {"key": "bright", "label": "LED Brightness", "unit": "", "type": "number", "warn": None, "danger": None},
            {"key": "mode", "label": "Lighting Mode", "unit": "", "type": "control", "warn": None, "danger": None},
            {"key": "page", "label": "TFT Page (0-4)", "unit": "", "type": "number", "warn": None, "danger": None},
            {"key": "tv", "label": "Smart TV Mode", "unit": "", "type": "boolean", "warn": None, "danger": None},
            {"key": "tvCh", "label": "Smart TV Channel", "unit": "", "type": "number", "warn": None, "danger": None},
            {"key": "alarm", "label": "System Alarm", "unit": "", "type": "boolean", "warn": 1, "danger": 1},
            {"key": "muted", "label": "Siren Muted", "unit": "", "type": "boolean", "warn": None, "danger": None},
        ],
    },
    {
        "id": "mac_bedroom",
        "name": "Bedroom Slave (Node 2 · DHT22 + LDR + I2S Alarm)",
        "mac": "9C:96:D5:E9:39:DC",
        "stateTopic": "nhom01/smarthome/phongkhach/state",
        "onlineTopic": "",
        "cmdTopic": "",
        "fields": [
            {"key": "n2_on", "label": "Bedroom Online", "unit": "", "type": "boolean", "warn": None, "danger": None},
            {"key": "n2_temp", "label": "Bedroom Temp", "unit": "°C", "type": "number", "warn": 32, "danger": 36},
            {"key": "n2_hum", "label": "Bedroom Humidity", "unit": "%", "type": "number", "warn": 70, "danger": 85},
            {"key": "n2_ldr", "label": "Bedroom Light ADC", "unit": "", "type": "number", "warn": None, "danger": None},
            {"key": "n2_dark", "label": "Bedroom Dark", "unit": "", "type": "boolean", "warn": None, "danger": None},
            {"key": "n2_alert", "label": "Bedroom Env Alert", "unit": "cd", "type": "number", "warn": 1, "danger": None},
            {"key": "n2_ring", "label": "Alarm Clock Ring", "unit": "", "type": "boolean", "warn": 1, "danger": None},
        ],
    },
    {
        "id": "mac_kitchen",
        "name": "Kitchen Slave (Node 3 · MQ-2 + DHT20 + BH1750 + PIR)",
        "mac": "28:84:85:B5:F7:CC",
        "stateTopic": "nhom01/smarthome/phongkhach/state",
        "onlineTopic": "",
        "cmdTopic": "nhom01/smarthome/phongbep/gas",
        "fields": [
            {"key": "n3_on", "label": "Kitchen Online", "unit": "", "type": "boolean", "warn": None, "danger": None},
            {"key": "n3_temp", "label": "Kitchen Temp", "unit": "°C", "type": "number", "warn": 40, "danger": 45},
            {"key": "n3_hum", "label": "Kitchen Humidity", "unit": "%", "type": "number", "warn": 82, "danger": 92},
            {"key": "n3_lux", "label": "Kitchen Lux", "unit": "lx", "type": "number", "warn": None, "danger": None},
            {"key": "n3_gas", "label": "MQ-2 Gas ADC", "unit": "", "type": "number", "warn": 1400, "danger": 1600},
            {"key": "n3_pir", "label": "Kitchen Motion", "unit": "", "type": "boolean", "warn": 1, "danger": None},
            {"key": "n3_gasAlarm", "label": "Kitchen Gas Alarm", "unit": "", "type": "boolean", "warn": 1, "danger": 1},
            {"key": "n3_tempAlarm", "label": "Kitchen Temp Alarm", "unit": "", "type": "boolean", "warn": 1, "danger": 1},
            {"key": "n3_fan", "label": "Exhaust Fan", "unit": "", "type": "boolean", "warn": None, "danger": None},
            {"key": "n3_light", "label": "Kitchen White LED", "unit": "", "type": "boolean", "warn": None, "danger": None},
        ],
    },
    {
        "id": "mac_door",
        "name": "Front Door Slave (Node 4 · PIN + RFID + AS608 + Servo)",
        "mac": "68:EE:8F:4F:87:50",
        "stateTopic": "nhom01/smarthome/phongkhach/state",
        "onlineTopic": "",
        "cmdTopic": "nhom01/smarthome/cuara/event",
        "fields": [
            {"key": "n4_on", "label": "Front Door Online", "unit": "", "type": "boolean", "warn": None, "danger": None},
            {"key": "n4_open", "label": "Door Open", "unit": "", "type": "boolean", "warn": 1, "danger": None},
            {"key": "n4_alert", "label": "Wrong Key Alert", "unit": "", "type": "boolean", "warn": 1, "danger": 1},
            {"key": "n4_auth", "label": "Last Auth Method", "unit": "", "type": "control", "warn": None, "danger": None},
            {"key": "n4_fails", "label": "Failed Attempts", "unit": "", "type": "number", "warn": 1, "danger": 3},
        ],
    },
]

WHOLE_HOME_WIDGETS = [
    {"uid": "w_relay", "type": "espnow-peers", "title": "ESP-NOW v9.3 Master-Slave Relay (M1 Hub)", "span": 3, "config": {"selfRoom": "all"}},
    {"uid": "w_tv", "type": "tft-log", "title": '3.2" ILI9341 TFT & 12-CH Smart TV Remote', "span": 2, "config": {}},
    {"uid": "w_kp", "type": "living-keypad", "title": "Living Room Master Keypad & Mode", "span": 1, "config": {}},
    {"uid": "w_led", "type": "led-studio", "title": "10-LED RGB Strip Studio (Master N1)", "span": 2, "config": {}},
    {"uid": "w_bed", "type": "bedroom-control", "title": "Bedroom Comfort & Lights (Node 2)", "span": 1, "config": {}},
    {"uid": "w_k", "type": "kitchen-node", "title": "Kitchen Slave Controls (Node 3)", "span": 1, "config": {}},
    {"uid": "w_door", "type": "door-lock", "title": "Front Door Smart Lock (Node 4)", "span": 1, "config": {}},
    {"uid": "w_lg", "type": "living-gauges", "title": "Living Room Sensors", "span": 1, "config": {}},
    {"uid": "w_lc", "type": "living-chart", "title": "Light & Air Quality Trend", "span": 2, "config": {}},
    {"uid": "w_bar", "type": "bar-chart", "title": "Multi-Room Metric Bar Chart", "span": 2, "config": {}},
    {"uid": "w_dn", "type": "donut-chart", "title": "Home Health Donut", "span": 1, "config": {}},
    {"uid": "w_hm", "type": "heatmap", "title": "Sensor Threshold Activity Heatmap", "span": 2, "config": {}},
    {"uid": "w_cc", "type": "climate-chart", "title": "Multi-Room Climate Chart", "span": 1, "config": {}},
    {"uid": "w_sc", "type": "scenes-security", "title": "Scenes & Security Shield", "span": 1, "config": {}},
    {"uid": "w_rj", "type": "raw-json", "title": "Live Raw JSON Stream Monitor", "span": 1, "config": {"macId": "all"}},
]

LIVING_WIDGETS = [
    {"uid": "wl_tv", "type": "tft-log", "title": '3.2" ILI9341 TFT & 12-CH Smart TV Remote', "span": 2, "config": {}},
    {"uid": "wl_kp", "type": "living-keypad", "title": "Living Room Master Keypad & Mode", "span": 1, "config": {}},
    {"uid": "wl_led", "type": "led-studio", "title": "10-LED RGB Strip Studio (Master N1)", "span": 2, "config": {}},
    {"uid": "wl_g", "type": "living-gauges", "title": "Living Room Sensors (LDR / MQ-135 / SW-420)", "span": 1, "config": {}},
    {"uid": "wl_peers", "type": "espnow-peers", "title": "3 Slave Rooms Linked to Master M1", "span": 2, "config": {"selfRoom": "livingroom"}},
    {"uid": "wl_raw", "type": "raw-json", "title": "Living Room Master JSON Stream", "span": 1, "config": {"macId": "livingroom_mac_living"}},
    {"uid": "wl_lc", "type": "living-chart", "title": "Light & Air Quality Trend", "span": 2, "config": {}},
]

BEDROOM_WIDGETS = [
    {"uid": "wb_main", "type": "bedroom-control", "title": "Bedroom Comfort, Lights & Alarm (Node 2)", "span": 2, "config": {}},
    {"uid": "wb_peers", "type": "espnow-peers", "title": "Other 3 Rooms (Live via Master M1)", "span": 1, "config": {"selfRoom": "bedroom"}},
    {"uid": "wb_clim", "type": "climate-chart", "title": "Bedroom & Kitchen Climate Chart", "span": 2, "config": {}},
    {"uid": "wb_dn", "type": "donut-chart", "title": "Home Health Donut", "span": 1, "config": {}},
    {"uid": "wb_raw", "type": "raw-json", "title": "Bedroom JSON Stream", "span": 2, "config": {"macId": "bedroom_mac_bedroom"}},
]

KITCHEN_WIDGETS = [
    {"uid": "wk_main", "type": "kitchen-node", "title": "Kitchen Slave Controls (Node 3)", "span": 2, "config": {}},
    {"uid": "wk_peers", "type": "espnow-peers", "title": "Other 3 Rooms (Live via Master M1)", "span": 1, "config": {"selfRoom": "kitchen"}},
    {"uid": "wk_clim", "type": "climate-chart", "title": "Kitchen & Bedroom Climate Trend", "span": 1, "config": {}},
    {"uid": "wk_bar", "type": "bar-chart", "title": "Multi-Room Metric Bar Chart", "span": 2, "config": {}},
    {"uid": "wk_dn", "type": "donut-chart", "title": "Home Health Donut", "span": 1, "config": {}},
    {"uid": "wk_raw", "type": "raw-json", "title": "Kitchen Slave JSON Stream", "span": 2, "config": {"macId": "kitchen_mac_kitchen"}},
]

DOOR_WIDGETS = [
    {"uid": "wd_main", "type": "door-lock", "title": "Front Door Smart Lock (Node 4)", "span": 2, "config": {}},
    {"uid": "wd_peers", "type": "espnow-peers", "title": "Other 3 Rooms (Live via Master M1)", "span": 1, "config": {"selfRoom": "frontdoor"}},
    {"uid": "wd_sec", "type": "scenes-security", "title": "Security Shield & Quick Scenes", "span": 1, "config": {}},
    {"uid": "wd_bar", "type": "bar-chart", "title": "Multi-Room Metric Bar Chart", "span": 2, "config": {}},
    {"uid": "wd_raw", "type": "raw-json", "title": "Front Door JSON Stream", "span": 2, "config": {"macId": "frontdoor_mac_door"}},
]

# Backward-compat alias
DEFAULT_PRESET_WIDGETS = WHOLE_HOME_WIDGETS

SEED_ACCOUNTS = [
    {
        "id": "acc_owner",
        "username": "owner",
        "display_name": "Whole Home (Owner)",
        "primary_mac": "02:01:02:03:04:FF",
        "home_id": "home_owner_main",
        "home_name": "Whole Home Dashboard (All 4 Rooms)",
        "home_location": "Living Room Master (M1) · All 4 ESP-NOW Nodes · v9.3 · Live 4-Node Mesh",
        "widgets": WHOLE_HOME_WIDGETS,
    },
    {
        "id": "acc_livingroom",
        "username": "livingroom",
        "display_name": "Living Room (Master M1)",
        "primary_mac": "28:84:85:50:B3:48",
        "home_id": "home_living_main",
        "home_name": "Living Room · Master Hub (Node 1)",
        "home_location": "Master ESP-NOW Hub · 3.2\" TFT & Relays N2/N3/N4 · v9.3 · Live 4-Node Mesh",
        "widgets": LIVING_WIDGETS,
    },
    {
        "id": "acc_bedroom",
        "username": "bedroom",
        "display_name": "Bedroom (Node 2)",
        "primary_mac": "9C:96:D5:E9:39:DC",
        "home_id": "home_bedroom_main",
        "home_name": "Bedroom · Slave (Node 2)",
        "home_location": "Views M1, N3 & N4 via Master · Web Port 80 · v9.3 · Live 4-Node Mesh",
        "widgets": BEDROOM_WIDGETS,
    },
    {
        "id": "acc_kitchen",
        "username": "kitchen",
        "display_name": "Kitchen (Node 3)",
        "primary_mac": "28:84:85:B5:F7:CC",
        "home_id": "home_kitchen_main",
        "home_name": "Kitchen · Slave (Node 3)",
        "home_location": "Views M1, N2 & N4 via Master · TB RPC Ready · v9.3 · Live 4-Node Mesh",
        "widgets": KITCHEN_WIDGETS,
    },
    {
        "id": "acc_frontdoor",
        "username": "frontdoor",
        "display_name": "Front Door (Node 4)",
        "primary_mac": "68:EE:8F:4F:87:50",
        "home_id": "home_door_main",
        "home_name": "Front Door Lock · Slave (Node 4)",
        "home_location": "Views M1, N2 & N3 via Master · PIN/RFID/AS608 · v9.3 · Live 4-Node Mesh",
        "widgets": DOOR_WIDGETS,
    },
]
