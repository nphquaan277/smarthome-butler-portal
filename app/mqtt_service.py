"""Per-home Live MQTT bridge (paho-mqtt), hybrid v9.3 Master-Slave simulator, and WebSocket broadcaster."""

from __future__ import annotations

import asyncio
import json
import math
import random
import time
from typing import Any

import paho.mqtt.client as mqtt
from fastapi import WebSocket

from .db import Database

LED_NAMES = ["OFF", "WHITE", "UV", "3S RGB", "10-COLOR"]
EMPTY_BASE_STATE = {
    "light": None,
    "air": None,
    "airLevel": 0,
    "warmup": 0,
    "vibLevel": 0,
    "vibAlarm": 0,
    "led": 0,
    "ledMode": "OFF",
    "ledCount": 0,
    "bright": 0,
    "mode": "auto",
    "alarm": 0,
    "muted": 0,
    "page": 0,
    "tv": 0,
    "tvCh": 0,
    "tftSynced": 0,
    # Node 2 - Bedroom
    "n2_on": 0,
    "n2_ldr": None,
    "n2_temp": None,
    "n2_hum": None,
    "n2_dark": 0,
    "n2_alert": 0,
    "n2_ring": 0,
    "n2_led1": 0,
    "n2_led1Br": 128,
    "n2_led2": 0,
    "n2_alarmEn": 0,
    # Node 3 - Kitchen Slave
    "n3_on": 0,
    "n3_pir": 0,
    "n3_lux": None,
    "n3_temp": None,
    "n3_hum": None,
    "n3_gas": None,
    "n3_gasAlarm": 0,
    "n3_tempAlarm": 0,
    "n3_fan": 0,
    "n3_fanManual": 0,
    "n3_light": 0,
    "n3_lightMode": "AUTO",
    "n3_gasTest": 0,
    "n3_muted": 0,
    # Node 4 - Front Door Lock
    "n4_on": 0,
    "n4_open": 0,
    "n4_alert": 0,
    "n4_auth": "IDLE",
    "n4_fails": 0,
    "n4_emergency": 0,
    "n4_servoAngle": 0,
}


def _clamp(v: float, a: float, b: float) -> float:
    return min(b, max(a, v))


class HomeRuntime:
    def __init__(self, home_id: str, db: Database, loop: asyncio.AbstractEventLoop) -> None:
        self.home_id = home_id
        self.db = db
        self.loop = loop
        self.clients: set[WebSocket] = set()

        self.conn_mode = "off"  # off | live | sim
        self.broker_up = False
        self.sub_count = 0
        self.board_online: bool | None = None
        self.last_state_at = 0
        self.has_state = False
        self.base_state: dict[str, Any] = dict(EMPTY_BASE_STATE)
        self.telemetry_by_mac: dict[str, dict[str, Any]] = {}

        self._mqtt_client: mqtt.Client | None = None
        self._sim_task: asyncio.Task | None = None
        self._sim_v: dict[str, Any] | None = None
        self._last_db_sample = 0.0

    def status_payload(self) -> dict:
        return {
            "connMode": self.conn_mode,
            "brokerUp": self.broker_up,
            "subCount": self.sub_count,
            "boardOnline": self.board_online,
            "lastStateAt": self.last_state_at,
            "hasState": self.has_state,
            "baseState": self.base_state,
            "telemetryByMac": self.telemetry_by_mac,
        }

    async def broadcast(self, msg: dict) -> None:
        dead: list[WebSocket] = []
        raw = json.dumps(msg)
        for ws in list(self.clients):
            try:
                await ws.send_text(raw)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.clients.discard(ws)

    def _log_and_broadcast(self, level: str, message: str) -> None:
        entry = self.db.append_log(self.home_id, level, message)
        asyncio.run_coroutine_threadsafe(self.broadcast({"type": "log", "entry": entry}), self.loop)

    async def log_async(self, level: str, message: str) -> None:
        entry = self.db.append_log(self.home_id, level, message)
        await self.broadcast({"type": "log", "entry": entry})

    async def stop_all(self) -> None:
        if self._sim_task and not self._sim_task.done():
            self._sim_task.cancel()
            try:
                await self._sim_task
            except asyncio.CancelledError:
                pass
        self._sim_task = None
        self._sim_v = None

        if self._mqtt_client is not None:
            try:
                self._mqtt_client.loop_stop()
                self._mqtt_client.disconnect()
            except Exception:
                pass
            self._mqtt_client = None

        self.broker_up = False
        self.sub_count = 0
        self.board_online = None

    async def set_mode(self, mode: str) -> dict:
        await self.stop_all()
        self.base_state = dict(EMPTY_BASE_STATE)
        self.telemetry_by_mac = {}
        self.has_state = False
        self.last_state_at = 0
        self.conn_mode = mode
        self.db.update_home_connection(self.home_id, mode)

        if mode == "sim":
            self.broker_up = True
            self.board_online = True
            self._init_sim_state()
            self._sim_task = asyncio.create_task(self._sim_loop())
            await self.log_async("ok", "Server-side v9.3 Star Simulation started (Living Room Master M1 + 3 Slaves).")
        elif mode == "live":
            home = self.db.get_home(self.home_id)
            raw_home = self.db.get_home_raw(self.home_id)
            if home and raw_home:
                self._start_mqtt(home, raw_home)
                await self.log_async("sys", f"Connecting MQTT bridge to {home['brokerHost']}:{home['brokerPort']}...")
        else:
            await self.log_async("sys", "Disconnected from residence. Remote controls paused.")

        await self.broadcast({"type": "snapshot", **self.status_payload()})
        return self.status_payload()

    def refresh_mqtt_subscriptions(self) -> None:
        if self.conn_mode == "live" and self._mqtt_client and self.broker_up:
            home = self.db.get_home(self.home_id)
            if not home:
                return
            topics = set()
            for m in home["macs"]:
                if m.get("stateTopic"):
                    self._mqtt_client.subscribe(m["stateTopic"])
                    topics.add(m["stateTopic"])
                if m.get("onlineTopic"):
                    self._mqtt_client.subscribe(m["onlineTopic"])
                    topics.add(m["onlineTopic"])
            self.sub_count = len(topics)

    def _start_mqtt(self, home: dict, raw_home: dict) -> None:
        cid = f"sh-cloud-{self.home_id[-6:]}-{random.randint(1000,9999)}"
        client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=cid)
        if raw_home.get("mqtt_user"):
            client.username_pw_set(raw_home["mqtt_user"], raw_home.get("mqtt_pass", ""))
        if home.get("brokerTls"):
            client.tls_set()

        def on_connect(cl, userdata, flags, rc, properties=None):
            if rc == 0:
                self.broker_up = True
                h_now = self.db.get_home(self.home_id)
                subs = set()
                if h_now:
                    for m in h_now["macs"]:
                        if m.get("stateTopic"):
                            cl.subscribe(m["stateTopic"])
                            subs.add(m["stateTopic"])
                        if m.get("onlineTopic"):
                            cl.subscribe(m["onlineTopic"])
                            subs.add(m["onlineTopic"])
                self.sub_count = len(subs)
                self._log_and_broadcast("ok", f"MQTT connected to {home['brokerHost']}:{home['brokerPort']} ({len(subs)} topic(s)).")
                asyncio.run_coroutine_threadsafe(self.broadcast({"type": "snapshot", **self.status_payload()}), self.loop)
            else:
                self.broker_up = False
                self._log_and_broadcast("warn", f"MQTT connection refused (code {rc}).")

        def on_disconnect(cl, userdata, disconnect_flags, rc, properties=None):
            self.broker_up = False
            asyncio.run_coroutine_threadsafe(self.broadcast({"type": "snapshot", **self.status_payload()}), self.loop)

        def on_message(cl, userdata, msg):
            topic = msg.topic
            payload = msg.payload.decode("utf-8", errors="ignore").strip()
            h_now = self.db.get_home(self.home_id)
            if not h_now:
                return
            matched = False
            parsed_obj: dict[str, Any] | None = None
            base_ingested = False
            for m in h_now["macs"]:
                if m.get("onlineTopic") == topic:
                    tel = self.telemetry_by_mac.setdefault(m["id"], {"data": {}, "updatedAt": 0, "online": True, "packets": 0})
                    is_on = payload == "1"
                    tel["online"] = is_on
                    self.board_online = is_on
                    if not is_on and topic == "nhom01/smarthome/phongkhach/online":
                        for peer in h_now["macs"]:
                            if peer.get("stateTopic") == "nhom01/smarthome/phongkhach/state":
                                ptel = self.telemetry_by_mac.setdefault(peer["id"], {"data": {}, "updatedAt": 0, "online": False, "packets": 0})
                                ptel["online"] = False
                    matched = True
                if m.get("stateTopic") == topic:
                    if parsed_obj is None:
                        try:
                            cand = json.loads(payload)
                            if isinstance(cand, dict):
                                parsed_obj = cand
                        except Exception:
                            parsed_obj = None
                    if parsed_obj is not None:
                        if not base_ingested and "light" in parsed_obj and "air" in parsed_obj:
                            self._ingest_base_state(parsed_obj)
                            base_ingested = True
                        self._ingest_mac_packet(m, parsed_obj)
                        matched = True
            if matched:
                self._maybe_record_history(h_now)
                asyncio.run_coroutine_threadsafe(self.broadcast({"type": "snapshot", **self.status_payload()}), self.loop)

        client.on_connect = on_connect
        client.on_disconnect = on_disconnect
        client.on_message = on_message
        client.connect_async(home["brokerHost"], int(home["brokerPort"]), keepalive=30)
        client.loop_start()
        self._mqtt_client = client

    def _ingest_mac_packet(self, mac_obj: dict, obj: dict) -> None:
        now_ms = int(time.time() * 1000)
        tel = self.telemetry_by_mac.setdefault(mac_obj["id"], {"data": {}, "updatedAt": 0, "online": True, "packets": 0})
        mid = str(mac_obj.get("id") or "")
        if mac_obj.get("stateTopic") == "nhom01/smarthome/phongkhach/state" and "light" in obj:
            if mid.endswith("mac_bedroom"):
                tel["online"] = bool(obj.get("n2_on"))
                room_data = {k: v for k, v in obj.items() if k.startswith("n2_")}
            elif mid.endswith("mac_kitchen"):
                tel["online"] = bool(obj.get("n3_on"))
                room_data = {k: v for k, v in obj.items() if k.startswith("n3_")}
            elif mid.endswith("mac_door"):
                tel["online"] = bool(obj.get("n4_on"))
                room_data = {k: v for k, v in obj.items() if k.startswith("n4_")}
            else:
                tel["online"] = True
                room_data = {k: v for k, v in obj.items() if not k.startswith(("n2_", "n3_", "n4_"))}
            tel["data"] = room_data
        else:
            tel["data"] = obj
            tel["online"] = True
        tel["updatedAt"] = now_ms
        tel["packets"] += 1
        self.last_state_at = now_ms
        self.has_state = True
        self.board_online = True

    def _ingest_base_state(self, obj: dict) -> None:
        for k in EMPTY_BASE_STATE:
            if k in obj:
                self.base_state[k] = obj[k]
        self.base_state["mode"] = "auto" if str(self.base_state.get("mode", "")).lower() == "auto" else "manual"
        lm = self.base_state.get("ledMode")
        self.base_state["ledMode"] = lm if lm in LED_NAMES else "OFF"
        has_tft = ("page" in obj) or ("tv" in obj) or ("tvCh" in obj)
        self.base_state["tftSynced"] = 1 if has_tft else 0
        if has_tft:
            try:
                self.base_state["page"] = int(_clamp(int(self.base_state.get("page") or 0), 0, 4))
            except (TypeError, ValueError):
                self.base_state["page"] = 0
            self.base_state["tv"] = 1 if self.base_state.get("tv") else 0
            try:
                self.base_state["tvCh"] = int(_clamp(int(self.base_state.get("tvCh") or 0), 0, 11))
            except (TypeError, ValueError):
                self.base_state["tvCh"] = 0
        else:
            self.base_state["page"] = 0
            self.base_state["tv"] = 0
            self.base_state["tvCh"] = 0
        if "n4_emergency" not in obj:
            self.base_state["n4_emergency"] = (
                1
                if (
                    self.base_state.get("n4_on")
                    and self.base_state.get("n3_on")
                    and (self.base_state.get("n3_gasAlarm") or self.base_state.get("n3_tempAlarm"))
                )
                else 0
            )
        if "n4_servoAngle" not in obj:
            self.base_state["n4_servoAngle"] = (
                90 if (self.base_state.get("n4_open") or self.base_state.get("n4_emergency")) else 0
            )
        if "n3_lightMode" not in obj:
            self.base_state["n3_lightMode"] = ""
        self.has_state = True
        self.last_state_at = int(time.time() * 1000)

    def _maybe_record_history(self, home: dict) -> None:
        now = time.time()
        if now - self._last_db_sample < 0.95:
            return
        self._last_db_sample = now
        flat: dict[str, float] = {}
        for m in home["macs"]:
            data = (self.telemetry_by_mac.get(m["id"]) or {}).get("data") or {}
            for f in m.get("fields", []):
                if f.get("type") == "number" and f.get("key") in data:
                    try:
                        val = float(data[f["key"]])
                        if math.isfinite(val):
                            flat[f"{m['id']}.{f['key']}"] = round(val, 2)
                    except (TypeError, ValueError):
                        pass
        ts = int(now * 1000)
        self.db.append_sample(self.home_id, ts, self.base_state, flat)

    def ingest_http(self, mac_id: str | None, payload: dict) -> dict:
        home = self.db.get_home(self.home_id)
        if not home:
            return {}
        if mac_id:
            for m in home["macs"]:
                if m["id"] == mac_id:
                    self._ingest_mac_packet(m, payload)
        else:
            for m in home["macs"]:
                self._ingest_mac_packet(m, payload)
        if "light" in payload and "air" in payload:
            self._ingest_base_state(payload)
        self._maybe_record_history(home)
        asyncio.run_coroutine_threadsafe(self.broadcast({"type": "snapshot", **self.status_payload()}), self.loop)
        return self.status_payload()

    # ---------------- Commands & Simulation ----------------
    async def send_command(self, kind: str, value: str, topic: str | None = None, payload: str | None = None) -> dict:
        if self.conn_mode == "off":
            raise RuntimeError("Residence is disconnected.")

        if topic and payload is not None:
            pub_topic, pub_val = topic, str(payload)
        else:
            home = self.db.get_home(self.home_id)
            base = "nhom01/smarthome/phongkhach"
            if home and home.get("macs"):
                st0 = str(home["macs"][0].get("stateTopic") or "")
                if st0.endswith("/state") and len(st0) > 6:
                    base = st0[:-6]
            if kind == "door":
                pub_topic = "nhom01/smarthome/cuara/event"
            elif kind == "gas":
                pub_topic = "nhom01/smarthome/phongbep/gas"
            else:
                pub_topic = f"{base}/cmd/{kind}"
            pub_val = str(value)

        if self.conn_mode == "live":
            if not self._mqtt_client or not self.broker_up:
                raise RuntimeError("MQTT broker not connected yet.")
            self._mqtt_client.publish(pub_topic, pub_val)
            await self.log_async("cmd", f"CMD [{pub_topic}] -> {pub_val}")
        else:
            self._handle_sim_cmd(pub_topic, pub_val)
            await self.log_async("cmd", f"SIM [{pub_topic}] -> {pub_val}")
            await self._sim_publish_once()

        return self.status_payload()

    async def set_scenario(self, scenario: str) -> dict:
        if self.conn_mode != "sim" or not self._sim_v:
            raise RuntimeError("Scenarios are only available in Simulation Mode.")
        v = self._sim_v
        now = time.monotonic()
        sc = v["scen"]
        if scenario == "calm":
            sc.update({"light": 62.0, "air": 20.0, "gas": False, "kitchenHot": False, "bedHot": False, "pir": False})
            v["vibBurstUntil"] = 0.0
            v["customSpikeUntil"] = 0.0
            v["n3"]["gasTest"] = False
            v["n4"]["accessAlert"] = 0
            v["n4"]["doorOpen"] = 0
            v["n4"]["servoAngle"] = 0
            v["n4"]["doorCloseAt"] = 0.0
            v["n4"]["alertClearAt"] = 0.0
            self._handle_sim_cmd("nhom01/smarthome/phongbep/gas", "0")
        elif scenario == "dark":
            sc["light"] = 18.0
        elif scenario == "airWarn":
            sc["air"] = 48.0
        elif scenario == "airDanger":
            sc["air"] = 74.0
        elif scenario == "vib":
            v["vibBurstUntil"] = now + 1.4
        elif scenario in ("guest", "doorUnlock"):
            sc["pir"] = True
            self._handle_sim_cmd("nhom01/smarthome/cuara/event", "open")
        elif scenario == "doorDeny":
            v["n4"]["accessAlert"] = 1
            v["n4"]["authMethod"] = "PIN"
            v["n4"]["failCount"] = min(99, v["n4"]["failCount"] + 1)
            v["n4"]["alertClearAt"] = now + 6.0
            v["remoteDoorAlert"] = True
            v["remoteDoorAt"] = now
            v["muted"] = False
        elif scenario == "gas":
            sc["gas"] = True
            self._handle_sim_cmd("nhom01/smarthome/phongbep/gas", "1")
        elif scenario == "kitchenTemp":
            sc["kitchenHot"] = True
        elif scenario == "bedAlert":
            sc["bedHot"] = True
        elif scenario == "customSpike":
            v["customSpikeUntil"] = now + 12.0

        await self.log_async("sys", f"Simulation scenario: {scenario}")
        await self._sim_publish_once()
        return self.status_payload()

    def _init_sim_state(self) -> None:
        now = time.monotonic()
        self._sim_v = {
            "start": now,
            "autoMode": True,
            "manualLedMode": 1,
            "manualBright": 200,
            "ledColor": "#FFFFFF",
            "muted": False,
            "page": 0,
            "tvMode": False,
            "tvChannel": 0,
            "remoteAlarm": False,
            "remoteAlarmAt": 0.0,
            "remoteDoorAlert": False,
            "remoteDoorAt": 0.0,
            "forceLedActive": False,
            "forceLedUntil": 0.0,
            "badActive": False,
            "badSince": 0.0,
            "airAlarmLatched": False,
            "airLevel": 0,
            "mqReady": False,
            "lightF": 62.0,
            "airF": 20.0,
            "vibLevel": 0,
            "vibAlarm": False,
            "vibAlarmAt": 0.0,
            "vibHoldUntil": 0.0,
            "vibBurstUntil": 0.0,
            "lastVibWin": now,
            "customSpikeUntil": 0.0,
            "customVals": {},
            "n2": {
                "ldr": 2200.0, "temp": 26.2, "hum": 58.0,
                "dark": 0, "envAlert": 0, "ring": 0,
                "led1": 0, "led1Br": 128, "led2": 0, "alarmEn": 0,
            },
            "n3": {
                "pir": 0, "lux": 320.0, "temp": 30.2, "hum": 60.0, "gas": 420.0,
                "gasAlarm": 0, "tempAlarm": 0, "gasTest": False,
                "fan": 0, "fanManual": False,
                "light": 0, "lightMode": "AUTO", "muted": False,
            },
            "n4": {
                "doorOpen": 0, "accessAlert": 0, "authMethod": "IDLE",
                "failCount": 0, "emergency": 0, "servoAngle": 0,
                "doorCloseAt": 0.0, "alertClearAt": 0.0,
            },
            "scen": {"light": 62.0, "air": 20.0, "gas": False, "kitchenHot": False, "bedHot": False, "pir": False},
            "out": {"led": 0, "ledMode": "OFF", "ledCount": 0, "bright": 0, "alarm": 0},
        }

    def _handle_sim_cmd(self, topic: str, payload: str) -> None:
        v = self._sim_v
        if not v:
            return
        s = payload.strip().lower()
        now = time.monotonic()
        if topic == "nhom01/smarthome/cuara/event" and s in ("open", "pin", "rfid", "finger"):
            v["forceLedActive"] = True
            v["forceLedUntil"] = now + 30.0
            v["n4"]["doorOpen"] = 1
            v["n4"]["accessAlert"] = 0
            v["n4"]["authMethod"] = "RFID" if s == "rfid" else ("FINGER" if s == "finger" else "PIN")
            v["n4"]["failCount"] = 0
            v["n4"]["servoAngle"] = 90
            v["n4"]["doorCloseAt"] = now + 6.0
        elif topic.endswith("/cmd/door_unlock"):
            v["forceLedActive"] = True
            v["forceLedUntil"] = now + 30.0
            v["n4"]["doorOpen"] = 1
            v["n4"]["accessAlert"] = 0
            v["n4"]["authMethod"] = s.upper() if s in ("pin", "rfid", "finger") else "PIN"
            v["n4"]["failCount"] = 0
            v["n4"]["servoAngle"] = 90
            v["n4"]["doorCloseAt"] = now + 6.0
        elif topic.endswith("/cmd/door_lock"):
            if not v["n4"]["emergency"]:
                v["n4"]["doorOpen"] = 0
                v["n4"]["servoAngle"] = 0
                v["n4"]["doorCloseAt"] = 0.0
        elif topic.endswith("/cmd/door_deny"):
            v["n4"]["doorOpen"] = 0
            v["n4"]["accessAlert"] = 1
            v["n4"]["authMethod"] = s.upper() if s in ("pin", "rfid", "finger") else "PIN"
            v["n4"]["failCount"] = min(99, v["n4"]["failCount"] + 1)
            v["n4"]["alertClearAt"] = now + 6.0
            v["remoteDoorAlert"] = True
            v["remoteDoorAt"] = now
            v["muted"] = False
        elif topic == "nhom01/smarthome/phongbep/gas":
            if s in ("1", "on", "true"):
                v["remoteAlarm"] = True
                v["remoteAlarmAt"] = now
                v["scen"]["gas"] = True
            else:
                v["remoteAlarm"] = False
                v["scen"]["gas"] = False
                v["n3"]["gasTest"] = False
                if not v["badActive"] and not v["vibAlarm"] and not v["remoteDoorAlert"]:
                    v["muted"] = False
        elif topic.endswith("/cmd/kitchen_fan"):
            v["n3"]["fanManual"] = s in ("1", "on", "true")
        elif topic.endswith("/cmd/kitchen_light"):
            if s in ("auto", "on", "off"):
                v["n3"]["lightMode"] = s.upper()
            elif s == "cycle":
                modes = ["AUTO", "ON", "OFF"]
                v["n3"]["lightMode"] = modes[(modes.index(v["n3"]["lightMode"]) + 1) % 3]
        elif topic.endswith("/cmd/kitchen_gas_test"):
            v["n3"]["gasTest"] = not v["n3"]["gasTest"] if s == "toggle" else s in ("1", "on", "true")
        elif topic.endswith("/cmd/kitchen_mute"):
            v["n3"]["muted"] = s in ("1", "on", "true")
        elif topic.endswith("/cmd/bed_led1"):
            v["n2"]["led1"] = 0 if (v["n2"]["led1"] and s == "toggle") else (1 if s in ("1", "on", "toggle") else 0)
        elif topic.endswith("/cmd/bed_led1_br"):
            try:
                v["n2"]["led1Br"] = int(_clamp(int(s), 0, 255))
            except ValueError:
                pass
        elif topic.endswith("/cmd/bed_led2"):
            v["n2"]["led2"] = 0 if (v["n2"]["led2"] and s == "toggle") else (1 if s in ("1", "on", "toggle") else 0)
        elif topic.endswith("/cmd/bed_alarm"):
            if s == "ring":
                v["n2"]["ring"] = 1
            elif s == "stop":
                v["n2"]["ring"] = 0
            elif s == "toggle_en":
                v["n2"]["alarmEn"] = 0 if v["n2"]["alarmEn"] else 1
        elif topic.endswith("/cmd/mode"):
            v["autoMode"] = s == "auto"
        elif topic.endswith("/cmd/led"):
            v["autoMode"] = False
            if s == "toggle":
                v["manualLedMode"] = (v["manualLedMode"] + 1) % 5
            else:
                v["manualLedMode"] = 1 if s in ("on", "1") else 0
        elif topic.endswith("/cmd/led_mode"):
            v["autoMode"] = False
            v["manualLedMode"] = {"off": 0, "1": 0, "white": 1, "2": 1, "uv": 2, "3": 2, "cycle": 3, "rgb": 3, "4": 3, "rainbow": 4, "5": 4}.get(s, 0)
        elif topic.endswith("/cmd/led_bright"):
            try:
                v["manualBright"] = int(_clamp(int(s), 0, 255))
            except ValueError:
                pass
        elif topic.endswith("/cmd/led_color"):
            hx = s.lstrip("#")
            if len(hx) == 6 and all(c in "0123456789abcdef" for c in hx):
                v["ledColor"] = "#" + hx.upper()
        elif topic.endswith("/cmd/speaker"):
            pass
        elif topic.endswith("/cmd/mute"):
            v["muted"] = s in ("1", "on")
        elif topic.endswith("/cmd/btn"):
            btn = {"left": 0, "0": 0, "ok": 1, "1": 1, "right": 2, "2": 2}.get(s, -1)
            if btn >= 0:
                if v["out"].get("alarm") and not v["muted"]:
                    v["muted"] = True
                elif v["tvMode"]:
                    if btn == 1:
                        v["tvMode"] = False
                    else:
                        v["tvChannel"] = (v["tvChannel"] + (1 if btn == 2 else 11)) % 12
                elif btn == 1:
                    if v["page"] == 0:
                        v["tvMode"] = True
                    elif v["page"] == 1:
                        v["autoMode"] = not v["autoMode"]
                    elif v["page"] == 2:
                        v["autoMode"] = False
                        v["manualLedMode"] = (v["manualLedMode"] + 1) % 5
                    else:
                        v["page"] = 0
                else:
                    v["page"] = (v["page"] + (1 if btn == 2 else 4)) % 5
        elif topic.endswith("/cmd/tft_page") or topic.endswith("/cmd/page"):
            named = {"home": 0, "sensors": 1, "led": 2, "kitchen": 3, "rooms": 4}
            if s in named:
                v["page"] = named[s]
            else:
                try:
                    v["page"] = int(_clamp(int(s), 0, 4))
                except ValueError:
                    pass
            v["tvMode"] = False
        elif topic.endswith("/cmd/tv"):
            if s == "toggle":
                v["tvMode"] = not v["tvMode"]
            else:
                v["tvMode"] = s in ("1", "on", "true")
        elif topic.endswith("/cmd/tv_ch"):
            v["tvMode"] = True
            if s in ("prev", "left", "-1"):
                v["tvChannel"] = (v["tvChannel"] + 11) % 12
            elif s in ("next", "right"):
                v["tvChannel"] = (v["tvChannel"] + 1) % 12
            elif s in ("random", "rand"):
                nxt = random.randint(0, 11)
                if nxt == v["tvChannel"]:
                    nxt = (nxt + 1) % 12
                v["tvChannel"] = nxt
            elif s.startswith("ch"):
                try:
                    v["tvChannel"] = int(_clamp(int(s[2:]) - 1, 0, 11))
                except ValueError:
                    pass
            else:
                try:
                    v["tvChannel"] = int(_clamp(int(s), 0, 11))
                except ValueError:
                    pass
        self._apply_sim_logic(now)

    def _apply_sim_logic(self, now: float) -> None:
        v = self._sim_v
        if not v:
            return
        if v["remoteAlarm"] and now - v["remoteAlarmAt"] >= 60.0:
            v["remoteAlarm"] = False
        if v["remoteDoorAlert"] and now - v["remoteDoorAt"] >= 8.0:
            v["remoteDoorAlert"] = False
        if v["forceLedActive"] and now >= v["forceLedUntil"]:
            v["forceLedActive"] = False
        if not v["mqReady"] and now - v["start"] >= 6.0:
            v["mqReady"] = True

        n2, n3, n4 = v["n2"], v["n3"], v["n4"]
        if n4["doorOpen"] and not n4["emergency"] and n4["doorCloseAt"] > 0 and now >= n4["doorCloseAt"]:
            n4["doorOpen"] = 0
            n4["servoAngle"] = 0
            n4["doorCloseAt"] = 0.0
        if n4["accessAlert"] and n4["alertClearAt"] > 0 and now >= n4["alertClearAt"]:
            n4["accessAlert"] = 0
            n4["alertClearAt"] = 0.0
            v["remoteDoorAlert"] = False

        lp = int(_clamp(round(v["lightF"]), 0, 100))
        ap = int(_clamp(round(v["airF"]), 0, 100))
        if v["mqReady"]:
            if ap > 65:
                v["airLevel"] = 2
            elif v["airLevel"] == 2 and ap <= 60:
                v["airLevel"] = 1
            if v["airLevel"] < 2:
                if ap > 40:
                    v["airLevel"] = 1
                elif ap <= 35:
                    v["airLevel"] = 0
        else:
            v["airLevel"] = 0

        if v["autoMode"]:
            n = int(_clamp(round((100 - lp) * 10 / 100), 0, 10))
            if v["forceLedActive"] and lp < 60:
                n = max(n, 5)
            on = n > 0
            m = 1 if on else 0
            cnt = n
            br = v["manualBright"] if on else 0
        else:
            m = v["manualLedMode"]
            on = m != 0
            cnt = 10 if on else 0
            br = v["manualBright"] if on else 0

        if v["airLevel"] == 2:
            if not v["badActive"]:
                v["badActive"] = True
                v["badSince"] = now
            if not v["airAlarmLatched"] and now - v["badSince"] >= 3.0:
                v["airAlarmLatched"] = True
        else:
            v["badActive"] = False
            v["airAlarmLatched"] = False
            if not v["remoteAlarm"] and not v["vibAlarm"] and not v["remoteDoorAlert"] and v["muted"]:
                v["muted"] = False

        # Cross-room v9.3 cascades (Living Room Master M1 <-> Slaves)
        n3["gasAlarm"] = 1 if (n3["gas"] >= 1600 or n3["gasTest"] or v["scen"]["gas"]) else 0
        n3["tempAlarm"] = 1 if n3["temp"] >= 45.0 else 0
        n3["fan"] = 1 if (n3["gasAlarm"] or n3["temp"] >= 40.0 or n3["fanManual"] or v["airAlarmLatched"]) else 0
        n3["light"] = 1 if (n3["lightMode"] == "ON" or (n3["lightMode"] == "AUTO" and n3["pir"] and n3["lux"] < 1000.0)) else 0

        k_danger = bool(n3["gasAlarm"] or n3["tempAlarm"])
        if k_danger:
            n4["emergency"] = 1
            n4["doorOpen"] = 1
            n4["servoAngle"] = 90
            v["remoteAlarm"] = True
            v["remoteAlarmAt"] = now
        elif n4["emergency"]:
            n4["emergency"] = 0
            n4["doorOpen"] = 0
            n4["servoAngle"] = 0
            v["remoteAlarm"] = False

        n2["dark"] = 1 if n2["ldr"] < 1500 else 0
        if n2["temp"] > 32.0:
            n2["envAlert"] = 1
        elif n2["temp"] < 18.0:
            n2["envAlert"] = 2
        elif n2["hum"] > 70.0:
            n2["envAlert"] = 3
        elif n2["hum"] < 30.0:
            n2["envAlert"] = 4
        else:
            n2["envAlert"] = 0

        v["out"] = {
            "led": 1 if on else 0,
            "ledMode": LED_NAMES[m],
            "ledCount": cnt,
            "bright": br,
            "alarm": 1 if (v["airAlarmLatched"] or v["remoteAlarm"] or v["vibAlarm"] or v["remoteDoorAlert"]) else 0,
        }

    def _sim_tick(self) -> None:
        v = self._sim_v
        if not v:
            return
        now = time.monotonic()
        sc = v["scen"]
        noise = lambda a: (random.random() - 0.5) * a
        v["lightF"] += (_clamp(sc["light"] + noise(3.0), 0, 100) - v["lightF"]) * 0.4
        v["airF"] += (_clamp(sc["air"] + noise(2.5), 0, 100) - v["airF"]) * 0.3

        if v["vibAlarm"] and now - v["vibAlarmAt"] >= 10.0:
            v["vibAlarm"] = False
            if not v["badActive"] and not v["remoteAlarm"] and not v["remoteDoorAlert"] and v["muted"]:
                v["muted"] = False
        if now - v["lastVibWin"] >= 0.5:
            v["lastVibWin"] = now
            cnt = 14 if now < v["vibBurstUntil"] else 0
            if cnt >= 12:
                v["vibLevel"] = 2
                v["vibHoldUntil"] = now + 10.0
                v["vibAlarm"] = True
                v["vibAlarmAt"] = now
                v["muted"] = False
            elif not v["vibAlarm"] and v["vibLevel"] > 0 and now >= v["vibHoldUntil"]:
                v["vibLevel"] = 0

        n2, n3, n4 = v["n2"], v["n3"], v["n4"]
        target_n2t = 35.2 if sc.get("bedHot") else 26.2
        n2["temp"] += (target_n2t - n2["temp"]) * 0.14 + noise(0.1)
        n2["hum"] += (58.0 - n2["hum"]) * 0.05 + noise(0.4)
        n2["ldr"] = _clamp(n2["ldr"] + noise(35) + (2200.0 - n2["ldr"]) * 0.06, 0, 4095)

        target_n3t = 46.5 if sc.get("kitchenHot") else (31.5 if sc["gas"] else 30.2)
        n3["temp"] += (target_n3t - n3["temp"]) * 0.16 + noise(0.1)
        n3["hum"] += (60.0 - n3["hum"]) * 0.05 + noise(0.4)
        n3["lux"] = _clamp(n3["lux"] + (320.0 - n3["lux"]) * 0.06 + noise(10), 0, 2000)
        n3["gas"] += ((2250.0 if sc["gas"] else 420.0) - n3["gas"]) * 0.22 + noise(18)
        n3["pir"] = 1 if (sc["pir"] or random.random() < 0.04) else 0
        self._apply_sim_logic(now)

    async def _sim_publish_once(self) -> None:
        v = self._sim_v
        if not v:
            return
        home = self.db.get_home(self.home_id)
        if not home:
            return
        self._apply_sim_logic(time.monotonic())
        snap = {
            "light": int(_clamp(round(v["lightF"]), 0, 100)),
            "air": int(_clamp(round(v["airF"]), 0, 100)),
            "airLevel": v["airLevel"],
            "warmup": 0 if v["mqReady"] else 1,
            "vibLevel": v["vibLevel"],
            "vibAlarm": 1 if v["vibAlarm"] else 0,
            "led": v["out"]["led"],
            "ledMode": v["out"]["ledMode"],
            "ledCount": v["out"]["ledCount"],
            "bright": v["out"]["bright"],
            "mode": "auto" if v["autoMode"] else "manual",
            "alarm": v["out"]["alarm"],
            "muted": 1 if v["muted"] else 0,
            "page": v["page"],
            "tv": 1 if v["tvMode"] else 0,
            "tvCh": v["tvChannel"],
            "tftSynced": 1,
            "n2_on": 1,
            "n2_ldr": round(v["n2"]["ldr"]),
            "n2_temp": round(v["n2"]["temp"], 1),
            "n2_hum": round(v["n2"]["hum"], 1),
            "n2_dark": v["n2"]["dark"],
            "n2_alert": v["n2"]["envAlert"],
            "n2_ring": v["n2"]["ring"],
            "n2_led1": v["n2"]["led1"],
            "n2_led1Br": v["n2"]["led1Br"],
            "n2_led2": v["n2"]["led2"],
            "n2_alarmEn": v["n2"]["alarmEn"],
            "n3_on": 1,
            "n3_pir": v["n3"]["pir"],
            "n3_lux": round(v["n3"]["lux"], 1),
            "n3_temp": round(v["n3"]["temp"], 1),
            "n3_hum": round(v["n3"]["hum"], 1),
            "n3_gas": round(v["n3"]["gas"]),
            "n3_gasAlarm": v["n3"]["gasAlarm"],
            "n3_tempAlarm": v["n3"]["tempAlarm"],
            "n3_fan": v["n3"]["fan"],
            "n3_fanManual": 1 if v["n3"]["fanManual"] else 0,
            "n3_light": v["n3"]["light"],
            "n3_lightMode": v["n3"]["lightMode"],
            "n3_gasTest": 1 if v["n3"]["gasTest"] else 0,
            "n3_muted": 1 if v["n3"]["muted"] else 0,
            "n4_on": 1,
            "n4_open": v["n4"]["doorOpen"],
            "n4_alert": v["n4"]["accessAlert"],
            "n4_auth": v["n4"]["authMethod"],
            "n4_fails": v["n4"]["failCount"],
            "n4_emergency": v["n4"]["emergency"],
            "n4_servoAngle": v["n4"]["servoAngle"],
        }
        self._ingest_base_state(snap)

        spike = time.monotonic() < v["customSpikeUntil"]
        for mi, m in enumerate(home["macs"]):
            if m.get("stateTopic") == "nhom01/smarthome/phongkhach/state":
                self._ingest_mac_packet(m, snap)
            else:
                payload: dict[str, Any] = {}
                for fi, f in enumerate(m.get("fields", [])):
                    if f.get("type") == "number":
                        fk = f"{m['id']}.{f['key']}"
                        warn = f.get("warn")
                        base_val = float(warn) * (1.25 if spike else 0.65) if warn is not None else 32.0 + (mi + fi) * 7.0
                        prev = v["customVals"].get(fk, base_val)
                        nxt = max(0.0, prev + (base_val - prev) * 0.25 + (random.random() - 0.5) * (max(1.0, base_val) * 0.08))
                        v["customVals"][fk] = round(nxt, 1)
                        payload[f["key"]] = v["customVals"][fk]
                    else:
                        payload[f["key"]] = 1 if spike else 0
                self._ingest_mac_packet(m, payload)

        self._maybe_record_history(home)
        await self.broadcast({"type": "snapshot", **self.status_payload()})

    async def _sim_loop(self) -> None:
        try:
            while self.conn_mode == "sim":
                self._sim_tick()
                await self._sim_publish_once()
                await asyncio.sleep(1.0)
        except asyncio.CancelledError:
            pass


class HomeRuntimeManager:
    def __init__(self, db: Database) -> None:
        self.db = db
        self.runtimes: dict[str, HomeRuntime] = {}
        self.loop: asyncio.AbstractEventLoop | None = None

    def set_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self.loop = loop

    def get(self, home_id: str) -> HomeRuntime:
        assert self.loop is not None
        if home_id not in self.runtimes:
            self.runtimes[home_id] = HomeRuntime(home_id, self.db, self.loop)
        return self.runtimes[home_id]

    async def shutdown(self) -> None:
        for rt in list(self.runtimes.values()):
            await rt.stop_all()
        self.runtimes.clear()
