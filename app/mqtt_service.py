"""Per-home Live MQTT bridge (paho-mqtt), full-home simulator, and WebSocket broadcaster."""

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

LED_NAMES = [
    "OFF",
    "WHITE",
    "UV",
    "CUSTOM",
    "3S RGB",
    "RAINBOW",
    "STATUS",
    "CANDLE",
    "CHASE",
    "SUNRISE",
    "POMODORO",
]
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
    "night": 0,
    "vol": 70,
    "out_temp": None,
    "out_rain": 0,
    "pomodoro": 0,
    "sunriseEn": 0,
    "sunriseTime": "06:30",
    "alarm": 0,
    "muted": 0,
    "page": 0,
    "tv": 0,
    "tvCh": 0,
    "tftSynced": 0,
    # Bedroom
    "n2_on": 0,
    "n2_ldr": None,
    "n2_temp": None,
    "n2_hum": None,
    "n2_dark": 0,
    "n2_alert": 0,
    "n2_ring": 0,
    "n2_led1": 0,
    "n2_led1Br": 50,
    "n2_led2": 0,
    "n2_led2Mode": 0,
    "n2_away": 0,
    "n2_vol": 70,
    "n2_alarmEn": 0,
    "n2_alarmH": 7,
    "n2_alarmM": 0,
    "n2_nightFrom": 22,
    "n2_nightTo": 6,
    "n2_tempMax": 36.0,
    "n2_tempMin": 18.0,
    "n2_humMax": 70.0,
    "n2_humMin": 30.0,
    # Kitchen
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
    # Front Door Lock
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
        self._ema: dict[str, float] = {}
        self._last_ws_broadcast = 0.0
        self._direct_bed_at = 0.0
        self._last_online_ok_at = 0.0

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
        self._ema = {}
        self._last_ws_broadcast = 0.0
        self._direct_bed_at = 0.0
        self._last_online_ok_at = 0.0
        self.conn_mode = mode
        self.db.update_home_connection(self.home_id, mode)

        if mode == "sim":
            self.broker_up = True
            self.board_online = True
            self._init_sim_state()
            self._sim_task = asyncio.create_task(self._sim_loop())
            await self.log_async("ok", "Home Simulation started (Living Room Hub & 3 Connected Rooms).")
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
            for extra in (
                "nhom01/smarthome/phongkhach/state",
                "nhom01/smarthome/phongkhach/online",
                "nhom01/smarthome/phongngu/state",
                "nhom01/smarthome/phongngu/online",
            ):
                self._mqtt_client.subscribe(extra)
                topics.add(extra)
            self.sub_count = len(topics)

    def publish_bedroom_mqtt(self, subtopic: str, value: str) -> bool:
        if self.conn_mode != "live" or not self._mqtt_client or not self.broker_up:
            return False
        topic = f"nhom01/smarthome/phongngu/cmd/{subtopic}"
        try:
            self._mqtt_client.publish(topic, str(value))
            self._log_and_broadcast("cmd", f"CMD [{topic}] -> {value}")
            return True
        except Exception:
            return False

    def _smooth_analog(self, key: str, raw_val: Any, alpha: float = 0.35, deadband: float = 1.5, decimals: int = 0) -> Any:
        if raw_val is None or self.conn_mode != "live":
            return raw_val
        try:
            x = float(raw_val)
            if not math.isfinite(x):
                return None
        except (TypeError, ValueError):
            return raw_val
        if key not in self._ema:
            self._ema[key] = x
        else:
            prev = self._ema[key]
            nxt = prev + alpha * (x - prev)
            if abs(nxt - prev) >= deadband or abs(x - prev) >= deadband * 3.0:
                self._ema[key] = nxt
        val = self._ema[key]
        return round(val, decimals) if decimals > 0 else int(round(val))

    def _maybe_broadcast_live(self, urgent: bool = False) -> None:
        now = time.monotonic()
        if not urgent and (now - self._last_ws_broadcast) < 0.55:
            return
        self._last_ws_broadcast = now
        asyncio.run_coroutine_threadsafe(self.broadcast({"type": "snapshot", **self.status_payload()}), self.loop)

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
                for extra in (
                    "nhom01/smarthome/phongkhach/state",
                    "nhom01/smarthome/phongkhach/online",
                    "nhom01/smarthome/phongngu/state",
                    "nhom01/smarthome/phongngu/online",
                ):
                    cl.subscribe(extra)
                    subs.add(extra)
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
            urgent = False
            parsed_obj: dict[str, Any] | None = None
            base_ingested = False

            if topic == "nhom01/smarthome/phongngu/online":
                is_on = payload == "1"
                if is_on:
                    self._last_online_ok_at = time.monotonic()
                    self.board_online = True
                for m in h_now["macs"]:
                    if str(m.get("id") or "").endswith("mac_bedroom"):
                        tel = self.telemetry_by_mac.setdefault(m["id"], {"data": {}, "updatedAt": 0, "online": True, "packets": 0})
                        tel["online"] = is_on
                if not is_on and (time.monotonic() - self._direct_bed_at) > 3.0:
                    self.base_state["n2_on"] = 0
                matched = True
                urgent = True
            elif topic == "nhom01/smarthome/phongngu/state":
                try:
                    cand = json.loads(payload)
                    if isinstance(cand, dict):
                        urgent = self._ingest_bedroom_state(cand, h_now)
                        matched = True
                except Exception:
                    pass

            for m in h_now["macs"]:
                if m.get("onlineTopic") == topic and topic != "nhom01/smarthome/phongngu/online":
                    tel = self.telemetry_by_mac.setdefault(m["id"], {"data": {}, "updatedAt": 0, "online": True, "packets": 0})
                    is_on = payload == "1"
                    if is_on:
                        self._last_online_ok_at = time.monotonic()
                        tel["online"] = True
                        self.board_online = True
                    elif (time.monotonic() - self._last_online_ok_at) > 3.0:
                        tel["online"] = False
                        if not self.base_state.get("n2_on"):
                            self.board_online = False
                        if topic == "nhom01/smarthome/phongkhach/online":
                            for peer in h_now["macs"]:
                                if peer.get("stateTopic") == "nhom01/smarthome/phongkhach/state":
                                    ptel = self.telemetry_by_mac.setdefault(peer["id"], {"data": {}, "updatedAt": 0, "online": False, "packets": 0})
                                    ptel["online"] = False
                    matched = True
                    urgent = True
                if m.get("stateTopic") == topic and topic != "nhom01/smarthome/phongngu/state":
                    if parsed_obj is None:
                        try:
                            cand = json.loads(payload)
                            if isinstance(cand, dict):
                                parsed_obj = cand
                        except Exception:
                            parsed_obj = None
                    if parsed_obj is not None:
                        if not base_ingested and "light" in parsed_obj and "air" in parsed_obj:
                            urgent = self._ingest_base_state(parsed_obj) or urgent
                            base_ingested = True
                        self._ingest_mac_packet(m, parsed_obj)
                        matched = True
            if not matched and topic == "nhom01/smarthome/phongkhach/state":
                try:
                    cand = json.loads(payload)
                    if isinstance(cand, dict) and "light" in cand and "air" in cand:
                        parsed_obj = cand
                        urgent = self._ingest_base_state(cand)
                        matched = True
                except Exception:
                    pass
            # Fallback: if direct Bedroom MQTT hasn't arrived in 15s, sync mac_bedroom from Master relay
            if (
                topic == "nhom01/smarthome/phongkhach/state"
                and parsed_obj is not None
                and "light" in parsed_obj
                and (time.monotonic() - self._direct_bed_at) >= 15.0
            ):
                now_ms = int(time.time() * 1000)
                for bm in h_now["macs"]:
                    if str(bm.get("id") or "").endswith("mac_bedroom"):
                        btel = self.telemetry_by_mac.setdefault(bm["id"], {"data": {}, "updatedAt": 0, "online": False, "packets": 0})
                        btel["online"] = bool(parsed_obj.get("n2_on"))
                        btel["data"] = {k: v for k, v in parsed_obj.items() if k.startswith("n2_")}
                        btel["updatedAt"] = now_ms
                        btel["packets"] += 1
                        break
            if matched:
                self._maybe_record_history(h_now)
                self._maybe_broadcast_live(urgent=urgent)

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
                direct_fresh = (time.monotonic() - self._direct_bed_at) < 15.0
                if not direct_fresh:
                    tel["online"] = bool(obj.get("n2_on"))
                    room_data = {k: v for k, v in obj.items() if k.startswith("n2_")}
                    tel["data"] = room_data
                else:
                    return
            elif mid.endswith("mac_kitchen"):
                tel["online"] = bool(obj.get("n3_on"))
                room_data = {k: v for k, v in obj.items() if k.startswith("n3_")}
                tel["data"] = room_data
            elif mid.endswith("mac_door"):
                tel["online"] = bool(obj.get("n4_on"))
                room_data = {k: v for k, v in obj.items() if k.startswith("n4_")}
                tel["data"] = room_data
            else:
                tel["online"] = True
                room_data = {k: v for k, v in obj.items() if not k.startswith(("n2_", "n3_", "n4_"))}
                if "page" in room_data or "tv" in room_data:
                    room_data["page"] = self.base_state.get("page")
                    room_data["tv"] = self.base_state.get("tv")
                    room_data["tvCh"] = self.base_state.get("tvCh")
                tel["data"] = room_data
        else:
            tel["data"] = obj
            tel["online"] = True
        tel["updatedAt"] = now_ms
        tel["packets"] += 1
        self.last_state_at = now_ms
        self.has_state = True
        self.board_online = True
        self._last_online_ok_at = time.monotonic()

    def _ingest_bedroom_state(self, obj: dict, home: dict | None = None) -> bool:
        now_ms = int(time.time() * 1000)
        prev_ring = self.base_state.get("n2_ring")
        prev_alert = self.base_state.get("n2_alert")
        prev_l1 = self.base_state.get("n2_led1")
        prev_l2m = self.base_state.get("n2_led2Mode")

        mapping = {
            "temp": "n2_temp", "n2_temp": "n2_temp",
            "hum": "n2_hum", "n2_hum": "n2_hum",
            "ldr": "n2_ldr", "n2_ldr": "n2_ldr",
            "dark": "n2_dark", "n2_dark": "n2_dark",
            "alert": "n2_alert", "n2_alert": "n2_alert",
            "ring": "n2_ring", "n2_ring": "n2_ring",
            "led1": "n2_led1", "n2_led1": "n2_led1",
            "led1Br": "n2_led1Br", "n2_led1Br": "n2_led1Br",
            "led2": "n2_led2", "n2_led2": "n2_led2",
            "led2Mode": "n2_led2Mode", "n2_led2Mode": "n2_led2Mode",
            "away": "n2_away", "n2_away": "n2_away",
            "vol": "n2_vol", "n2_vol": "n2_vol",
            "ae": "n2_alarmEn", "ah": "n2_alarmH", "am": "n2_alarmM",
            "nf": "n2_nightFrom", "nt": "n2_nightTo",
            "tx": "n2_tempMax", "tn": "n2_tempMin",
            "hx": "n2_humMax", "hn": "n2_humMin",
        }
        self.base_state["n2_on"] = 1
        room_data: dict[str, Any] = {"n2_on": 1}
        for src, dst in mapping.items():
            if src in obj:
                val = obj[src]
                if dst == "n2_ldr":
                    val = self._smooth_analog("n2_ldr", val, alpha=0.35, deadband=25, decimals=0)
                self.base_state[dst] = val
                room_data[dst] = val

        self._direct_bed_at = time.monotonic()
        self._last_online_ok_at = self._direct_bed_at
        self.has_state = True
        self.board_online = True
        self.last_state_at = now_ms

        if home:
            for m in home["macs"]:
                if str(m.get("id") or "").endswith("mac_bedroom"):
                    tel = self.telemetry_by_mac.setdefault(m["id"], {"data": {}, "updatedAt": 0, "online": True, "packets": 0})
                    tel["online"] = True
                    tel["data"] = room_data
                    tel["updatedAt"] = now_ms
                    tel["packets"] += 1

        return (
            prev_ring != self.base_state.get("n2_ring")
            or prev_alert != self.base_state.get("n2_alert")
            or prev_l1 != self.base_state.get("n2_led1")
            or prev_l2m != self.base_state.get("n2_led2Mode")
        )

    def _ingest_base_state(self, obj: dict) -> bool:
        prev_urgent_sig = (
            self.base_state.get("alarm"),
            self.base_state.get("muted"),
            self.base_state.get("ledMode"),
            self.base_state.get("mode"),
            self.base_state.get("page"),
            self.base_state.get("tv"),
            self.base_state.get("tvCh"),
            self.base_state.get("n3_gasAlarm"),
            self.base_state.get("n3_tempAlarm"),
            self.base_state.get("n4_open"),
            self.base_state.get("n4_alert"),
        )
        direct_bed_fresh = (time.monotonic() - self._direct_bed_at) < 15.0
        for k in EMPTY_BASE_STATE:
            if k not in obj:
                continue
            if direct_bed_fresh and k.startswith("n2_"):
                continue
            val = obj[k]
            if k == "light":
                val = self._smooth_analog("light", val, alpha=0.35, deadband=1.5, decimals=0)
            elif k == "air":
                val = self._smooth_analog("air", val, alpha=0.35, deadband=1.5, decimals=0)
            elif k == "n2_ldr":
                val = self._smooth_analog("n2_ldr", val, alpha=0.35, deadband=25, decimals=0)
            elif k == "n3_gas":
                val = self._smooth_analog("n3_gas", val, alpha=0.35, deadband=25, decimals=0)
            elif k == "n3_lux":
                val = self._smooth_analog("n3_lux", val, alpha=0.35, deadband=8, decimals=1)
            self.base_state[k] = val

        self.base_state["mode"] = "auto" if str(self.base_state.get("mode", "")).lower() == "auto" else "manual"
        lm = str(self.base_state.get("ledMode") or "OFF").upper()
        if lm == "10-COLOR":
            lm = "RAINBOW"
        elif lm == "CYCLE":
            lm = "3S RGB"
        self.base_state["ledMode"] = lm if lm in LED_NAMES else "OFF"
        self.base_state["night"] = 1 if self.base_state.get("night") else 0
        try:
            self.base_state["vol"] = int(_clamp(int(self.base_state.get("vol") if self.base_state.get("vol") is not None else 70), 0, 100))
        except (TypeError, ValueError):
            self.base_state["vol"] = 70
        raw_rain = obj.get("out_rain", self.base_state.get("out_rain"))
        try:
            rn = int(raw_rain)
            self.base_state["out_rain"] = int(_clamp(rn, 0, 100)) if rn >= 0 else None
        except (TypeError, ValueError):
            self.base_state["out_rain"] = None
        has_tft = ("page" in obj) or ("tv" in obj) or ("tvCh" in obj)
        self.base_state["tftSynced"] = 1 if has_tft else 0
        if has_tft:
            try:
                self.base_state["page"] = int(_clamp(int(self.base_state.get("page") or 0), 0, 4))
            except (TypeError, ValueError):
                self.base_state["page"] = 0
            self.base_state["tv"] = 1 if self.base_state.get("tv") else 0
            try:
                self.base_state["tvCh"] = int(_clamp(int(self.base_state.get("tvCh") or 0), 0, 12))
            except (TypeError, ValueError):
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
        self._last_online_ok_at = time.monotonic()

        new_urgent_sig = (
            self.base_state.get("alarm"),
            self.base_state.get("muted"),
            self.base_state.get("ledMode"),
            self.base_state.get("mode"),
            self.base_state.get("page"),
            self.base_state.get("tv"),
            self.base_state.get("tvCh"),
            self.base_state.get("n3_gasAlarm"),
            self.base_state.get("n3_tempAlarm"),
            self.base_state.get("n4_open"),
            self.base_state.get("n4_alert"),
        )
        return new_urgent_sig != prev_urgent_sig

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
        bed = self.db.get_bedroom_settings(self.home_id)
        self._sim_v = {
            "start": now,
            "autoMode": True,
            "manualLedMode": 1,
            "manualBright": 200,
            "ledColor": "#FFFFFF",
            "nightQuiet": False,
            "volume": 70,
            "pomodoro": 0,
            "sunriseEn": 0,
            "sunriseTime": "06:30",
            "outTemp": 31.4,
            "outRain": 0,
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
                "ldr": 1100.0, "temp": 26.2, "hum": 58.0,
                "dark": 0, "envAlert": 0, "ring": 0,
                "led1": 1 if bed["led1"] else 0,
                "led1Br": int(bed["led1Br"]),
                "led2": 0,
                "led2Mode": int(bed["led2Mode"]),
                "away": 1 if bed["away"] else 0,
                "vol": int(bed["volume"]),
                "alarmEn": 1 if bed["alarmEn"] else 0,
                "alarmH": int(bed["alarmH"]),
                "alarmM": int(bed["alarmM"]),
                "nightFrom": int(bed["nightFrom"]),
                "nightTo": int(bed["nightTo"]),
                "tempMax": float(bed["tempMax"]),
                "tempMin": float(bed["tempMin"]),
                "humMax": float(bed["humMax"]),
                "humMin": float(bed["humMin"]),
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
                raw_br = int(s)
                v["n2"]["led1Br"] = int(_clamp(round(raw_br * 100 / 255) if raw_br > 100 else raw_br, 0, 100))
            except ValueError:
                pass
        elif topic.endswith("/cmd/bed_led2"):
            v["n2"]["led2Mode"] = (v["n2"]["led2Mode"] + 1) % 3 if s == "cycle" else (1 if s in ("1", "on") else (2 if s in ("2", "off") else 0))
            v["n2"]["led2"] = 1 if v["n2"]["led2Mode"] == 1 else (0 if v["n2"]["led2Mode"] == 2 else v["n2"]["dark"])
        elif topic.endswith("/cmd/bed_led2_mode"):
            if s == "cycle":
                v["n2"]["led2Mode"] = (v["n2"]["led2Mode"] + 1) % 3
            elif s in ("0", "auto"):
                v["n2"]["led2Mode"] = 0
            elif s in ("1", "on"):
                v["n2"]["led2Mode"] = 1
            elif s in ("2", "off"):
                v["n2"]["led2Mode"] = 2
            v["n2"]["led2"] = 1 if v["n2"]["led2Mode"] == 1 else (0 if v["n2"]["led2Mode"] == 2 else v["n2"]["dark"])
        elif topic.endswith("/cmd/bed_away"):
            v["n2"]["away"] = 1 if s in ("1", "on", "true", "away") else 0
            if v["n2"]["away"]:
                v["n2"]["led1"] = 0
        elif topic.endswith("/cmd/bed_vol"):
            try:
                v["n2"]["vol"] = int(_clamp(int(s), 0, 100))
            except ValueError:
                pass
        elif topic.endswith("/cmd/bed_alarm"):
            if s == "ring":
                v["n2"]["ring"] = 1
            elif s == "stop":
                v["n2"]["ring"] = 0
            elif s == "toggle_en":
                v["n2"]["alarmEn"] = 0 if v["n2"]["alarmEn"] else 1
        elif topic.endswith("/cmd/mode"):
            v["autoMode"] = s == "auto"
        elif topic.endswith("/cmd/night"):
            if s == "toggle":
                v["nightQuiet"] = not v["nightQuiet"]
            else:
                v["nightQuiet"] = s in ("1", "on", "true")
        elif topic.endswith("/cmd/vol"):
            try:
                v["volume"] = int(_clamp(int(s), 0, 100))
            except ValueError:
                pass
        elif topic.endswith("/cmd/pomodoro"):
            try:
                v["pomodoro"] = int(_clamp(int(s), 0, 120))
            except ValueError:
                v["pomodoro"] = 25 if s in ("on", "start") else 0
            if v["pomodoro"] > 0:
                v["autoMode"] = False
                v["manualLedMode"] = 10
        elif topic.endswith("/cmd/sunrise"):
            if s.startswith("1"):
                v["sunriseEn"] = 1
                parts = payload.strip().split(",")
                if len(parts) > 1 and ":" in parts[1]:
                    v["sunriseTime"] = parts[1][:5]
            else:
                v["sunriseEn"] = 0
        elif topic.endswith("/cmd/led"):
            v["autoMode"] = False
            if s == "toggle":
                v["manualLedMode"] = (v["manualLedMode"] + 1) % len(LED_NAMES)
            else:
                v["manualLedMode"] = 1 if s in ("on", "1") else 0
        elif topic.endswith("/cmd/led_mode"):
            v["autoMode"] = False
            mode_map = {
                "off": 0, "0": 0,
                "white": 1, "1": 1,
                "uv": 2, "2": 2,
                "custom": 3, "3": 3,
                "cycle": 4, "rgb": 4, "3s rgb": 4, "4": 4,
                "rainbow": 5, "10-color": 5, "5": 5,
                "status": 6, "6": 6,
                "candle": 7, "7": 7,
                "chase": 8, "8": 8,
                "sunrise": 9, "9": 9,
                "pomodoro": 10, "10": 10,
            }
            v["manualLedMode"] = mode_map.get(s, 0)
        elif topic.endswith("/cmd/led_bright"):
            try:
                v["manualBright"] = int(_clamp(int(s), 0, 255))
            except ValueError:
                pass
        elif topic.endswith("/cmd/led_color"):
            hx = s.lstrip("#")
            if len(hx) == 6 and all(c in "0123456789abcdef" for c in hx):
                v["ledColor"] = "#" + hx.upper()
                v["autoMode"] = False
                v["manualLedMode"] = 3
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
                        v["tvChannel"] = (v["tvChannel"] + (1 if btn == 2 else 12)) % 13
                elif btn == 1:
                    if v["page"] == 0:
                        v["tvMode"] = True
                    elif v["page"] == 1:
                        v["autoMode"] = not v["autoMode"]
                    elif v["page"] == 2:
                        v["autoMode"] = False
                        v["manualLedMode"] = (v["manualLedMode"] + 1) % len(LED_NAMES)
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
                v["tvChannel"] = (v["tvChannel"] + 12) % 13
            elif s in ("next", "right"):
                v["tvChannel"] = (v["tvChannel"] + 1) % 13
            elif s in ("random", "rand"):
                nxt = random.randint(0, 12)
                if nxt == v["tvChannel"]:
                    nxt = (nxt + 1) % 13
                v["tvChannel"] = nxt
            elif s.startswith("ch"):
                try:
                    v["tvChannel"] = int(_clamp(int(s[2:]) - 1, 0, 12))
                except ValueError:
                    pass
            else:
                try:
                    v["tvChannel"] = int(_clamp(int(s), 0, 12))
                except ValueError:
                    pass
        self._apply_sim_logic(now)

    def sync_bedroom_settings(self, bed: dict) -> None:
        v = self._sim_v
        if not v:
            return
        n2 = v["n2"]
        n2["alarmEn"] = 1 if bed.get("alarmEn") else 0
        n2["alarmH"] = int(bed.get("alarmH", 7))
        n2["alarmM"] = int(bed.get("alarmM", 0))
        n2["nightFrom"] = int(bed.get("nightFrom", 22))
        n2["nightTo"] = int(bed.get("nightTo", 6))
        n2["tempMax"] = float(bed.get("tempMax", 36.0))
        n2["tempMin"] = float(bed.get("tempMin", 18.0))
        n2["humMax"] = float(bed.get("humMax", 70.0))
        n2["humMin"] = float(bed.get("humMin", 30.0))
        n2["vol"] = int(bed.get("volume", 70))
        if "led1" in bed:
            n2["led1"] = 1 if bed["led1"] else 0
        if "led1Br" in bed:
            n2["led1Br"] = int(_clamp(int(bed["led1Br"]), 0, 100))
        if "led2Mode" in bed:
            n2["led2Mode"] = int(_clamp(int(bed["led2Mode"]), 0, 2))
        if "away" in bed:
            n2["away"] = 1 if bed["away"] else 0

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

        # Bedroom LDR: higher ADC value means darker room (phongngu.ino: LDR_TOI=2000, LDR_SANG=700)
        if n2["ldr"] > 2000:
            n2["dark"] = 1
        elif n2["ldr"] < 700:
            n2["dark"] = 0
        if n2["led2Mode"] == 1:
            n2["led2"] = 1
        elif n2["led2Mode"] == 2:
            n2["led2"] = 0
        else:
            n2["led2"] = 1 if n2["dark"] else 0

        if n2["temp"] > n2["tempMax"]:
            n2["envAlert"] = 1
        elif n2["temp"] < n2["tempMin"]:
            n2["envAlert"] = 2
        elif n2["hum"] > n2["humMax"]:
            n2["envAlert"] = 3
        elif n2["hum"] < n2["humMin"]:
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
        target_n2t = 37.2 if sc.get("bedHot") else 26.2
        n2["temp"] += (target_n2t - n2["temp"]) * 0.14 + noise(0.1)
        n2["hum"] += (58.0 - n2["hum"]) * 0.05 + noise(0.4)
        target_ldr = 2650.0 if sc.get("light", 62.0) < 30 else 1100.0
        n2["ldr"] = _clamp(n2["ldr"] + noise(35) + (target_ldr - n2["ldr"]) * 0.12, 0, 4095)
        v["outTemp"] = round(31.4 + math.sin(now * 0.02) * 0.6, 1)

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
            "night": 1 if v["nightQuiet"] else 0,
            "vol": v["volume"],
            "out_temp": v["outTemp"],
            "out_rain": v["outRain"],
            "pomodoro": v["pomodoro"],
            "sunriseEn": v["sunriseEn"],
            "sunriseTime": v["sunriseTime"],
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
            "n2_led2Mode": v["n2"]["led2Mode"],
            "n2_away": v["n2"]["away"],
            "n2_vol": v["n2"]["vol"],
            "n2_alarmEn": v["n2"]["alarmEn"],
            "n2_alarmH": v["n2"]["alarmH"],
            "n2_alarmM": v["n2"]["alarmM"],
            "n2_nightFrom": v["n2"]["nightFrom"],
            "n2_nightTo": v["n2"]["nightTo"],
            "n2_tempMax": v["n2"]["tempMax"],
            "n2_tempMin": v["n2"]["tempMin"],
            "n2_humMax": v["n2"]["humMax"],
            "n2_humMin": v["n2"]["humMin"],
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
