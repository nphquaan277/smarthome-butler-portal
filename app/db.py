"""Unified SQLite (local) & PostgreSQL (cloud DATABASE_URL) persistence layer."""

from __future__ import annotations

import json
import os
import secrets
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any

from .auth import hash_password
from .defaults import DEFAULT_MACS, SEED_ACCOUNTS

try:
    import psycopg2
    import psycopg2.extras
except ImportError:
    psycopg2 = None


def gen_id(prefix: str) -> str:
    return f"{prefix}_{secrets.token_hex(5)}"


class Database:
    def __init__(self) -> None:
        self.db_url = os.environ.get("DATABASE_URL", "").strip()
        if self.db_url.startswith("postgres://"):
            self.db_url = "postgresql://" + self.db_url[len("postgres://") :]
        self.is_pg = self.db_url.startswith("postgresql://")
        self._lock = threading.Lock()
        self._sqlite_path: Path | None = None

        if self.is_pg:
            if psycopg2 is None:
                raise RuntimeError("DATABASE_URL is PostgreSQL, but psycopg2-binary is not installed.")
        else:
            data_dir = Path(os.environ.get("DATA_DIR", "data"))
            data_dir.mkdir(parents=True, exist_ok=True)
            self._sqlite_path = data_dir / "smarthome.db"

        self.init_schema()
        self.seed_defaults()

    def _connect(self):
        if self.is_pg:
            kwargs: dict[str, Any] = {"connect_timeout": 10}
            lower = self.db_url.lower()
            if "sslmode=" not in lower and "localhost" not in lower and "127.0.0.1" not in lower:
                kwargs["sslmode"] = "require"
            return psycopg2.connect(self.db_url, **kwargs)
        conn = sqlite3.connect(str(self._sqlite_path), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def _sql(self, query: str) -> str:
        return query.replace("?", "%s") if self.is_pg else query

    def execute(self, query: str, params: tuple = (), fetch: str | None = None) -> Any:
        q = self._sql(query)
        with self._lock:
            conn = self._connect()
            try:
                cur = conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) if self.is_pg else conn.cursor()
                cur.execute(q, params)
                res = None
                if fetch == "one":
                    row = cur.fetchone()
                    res = dict(row) if row is not None else None
                elif fetch == "all":
                    res = [dict(r) for r in cur.fetchall()]
                conn.commit()
                return res
            finally:
                conn.close()

    def init_schema(self) -> None:
        stmts = [
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT NOT NULL,
                username_lower TEXT NOT NULL UNIQUE,
                display_name TEXT NOT NULL,
                primary_mac TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                created_at BIGINT NOT NULL
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS homes (
                id TEXT PRIMARY KEY,
                owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                location TEXT NOT NULL,
                broker_host TEXT NOT NULL,
                broker_port INTEGER NOT NULL,
                broker_tls INTEGER NOT NULL DEFAULT 0,
                mqtt_user TEXT NOT NULL DEFAULT '',
                mqtt_pass TEXT NOT NULL DEFAULT '',
                is_blank INTEGER NOT NULL DEFAULT 0,
                conn_mode TEXT NOT NULL DEFAULT 'off',
                widgets_json TEXT NOT NULL DEFAULT '[]',
                created_at BIGINT NOT NULL
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS mac_devices (
                id TEXT PRIMARY KEY,
                home_id TEXT NOT NULL REFERENCES homes(id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                mac TEXT NOT NULL,
                state_topic TEXT NOT NULL,
                online_topic TEXT NOT NULL DEFAULT '',
                cmd_topic TEXT NOT NULL DEFAULT '',
                fields_json TEXT NOT NULL DEFAULT '[]',
                created_at BIGINT NOT NULL,
                UNIQUE (home_id, mac)
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS telemetry_samples (
                id TEXT PRIMARY KEY,
                home_id TEXT NOT NULL REFERENCES homes(id) ON DELETE CASCADE,
                ts BIGINT NOT NULL,
                base_json TEXT NOT NULL,
                flat_json TEXT NOT NULL
            )
            """,
            "CREATE INDEX IF NOT EXISTS idx_tel_home_ts ON telemetry_samples (home_id, ts)",
            """
            CREATE TABLE IF NOT EXISTS event_logs (
                id TEXT PRIMARY KEY,
                home_id TEXT NOT NULL REFERENCES homes(id) ON DELETE CASCADE,
                ts BIGINT NOT NULL,
                level TEXT NOT NULL,
                message TEXT NOT NULL
            )
            """,
            "CREATE INDEX IF NOT EXISTS idx_log_home_ts ON event_logs (home_id, ts)",
            """
            CREATE TABLE IF NOT EXISTS bedroom_settings (
                home_id TEXT PRIMARY KEY REFERENCES homes(id) ON DELETE CASCADE,
                node2_url TEXT NOT NULL DEFAULT 'http://phongngu.local',
                alarm_en INTEGER NOT NULL DEFAULT 0,
                alarm_h INTEGER NOT NULL DEFAULT 7,
                alarm_m INTEGER NOT NULL DEFAULT 0,
                night_from INTEGER NOT NULL DEFAULT 22,
                night_to INTEGER NOT NULL DEFAULT 6,
                temp_max REAL NOT NULL DEFAULT 36.0,
                temp_min REAL NOT NULL DEFAULT 18.0,
                hum_max REAL NOT NULL DEFAULT 70.0,
                hum_min REAL NOT NULL DEFAULT 30.0,
                volume INTEGER NOT NULL DEFAULT 70,
                led1 INTEGER NOT NULL DEFAULT 0,
                led1_br INTEGER NOT NULL DEFAULT 50,
                led2_mode INTEGER NOT NULL DEFAULT 0,
                away INTEGER NOT NULL DEFAULT 0,
                updated_at BIGINT NOT NULL
            )
            """,
        ]
        for s in stmts:
            self.execute(s)

        # Safe migration: allow owner & livingroom to share the real Master ESP32-S3 MAC
        if self.is_pg:
            try:
                self.execute("ALTER TABLE users DROP CONSTRAINT IF EXISTS users_primary_mac_key")
            except Exception:
                pass
        else:
            with self._lock:
                conn = self._connect()
                try:
                    row = conn.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").fetchone()
                    tbl_sql = (row["sql"] if row else "") or ""
                    if "primary_mac TEXT NOT NULL UNIQUE" in tbl_sql:
                        conn.execute("PRAGMA foreign_keys = OFF")
                        conn.execute(
                            """
                            CREATE TABLE users_new (
                                id TEXT PRIMARY KEY,
                                username TEXT NOT NULL,
                                username_lower TEXT NOT NULL UNIQUE,
                                display_name TEXT NOT NULL,
                                primary_mac TEXT NOT NULL,
                                password_hash TEXT NOT NULL,
                                created_at BIGINT NOT NULL
                            )
                            """
                        )
                        conn.execute(
                            "INSERT INTO users_new (id, username, username_lower, display_name, primary_mac, password_hash, created_at) "
                            "SELECT id, username, username_lower, display_name, primary_mac, password_hash, created_at FROM users"
                        )
                        conn.execute("DROP TABLE users")
                        conn.execute("ALTER TABLE users_new RENAME TO users")
                        conn.execute("PRAGMA foreign_keys = ON")
                        conn.commit()
                finally:
                    conn.close()

    def seed_defaults(self) -> None:
        now = int(time.time() * 1000)
        pw_hash = hash_password("smarthome123")

        # Upsert all 5 accounts (owner shares the real Master MAC 28:84:85:50:B3:48 with livingroom)
        for a_idx, acc in enumerate(SEED_ACCOUNTS):
            user = self.execute("SELECT * FROM users WHERE username_lower = ?", (acc["username"].lower(),), fetch="one")
            if not user:
                self.execute(
                    """
                    INSERT INTO users (id, username, username_lower, display_name, primary_mac, password_hash, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        acc["id"],
                        acc["username"],
                        acc["username"].lower(),
                        acc["display_name"],
                        acc["primary_mac"],
                        pw_hash,
                        now + a_idx,
                    ),
                )
                user_id = acc["id"]
            else:
                user_id = user["id"]
                if user.get("primary_mac") != acc["primary_mac"] or user.get("display_name") != acc["display_name"]:
                    self.execute(
                        "UPDATE users SET display_name = ?, primary_mac = ? WHERE id = ?",
                        (acc["display_name"], acc["primary_mac"], user_id),
                    )

            home_id = acc["home_id"]
            existing_home = self.execute("SELECT * FROM homes WHERE id = ?", (home_id,), fetch="one")
            if not existing_home and acc["username"] == "owner":
                existing_home = self.execute(
                    "SELECT * FROM homes WHERE owner_id = ? ORDER BY created_at ASC LIMIT 1",
                    (user_id,),
                    fetch="one",
                )

            if not existing_home:
                self.execute(
                    """
                    INSERT INTO homes (id, owner_id, name, location, broker_host, broker_port, broker_tls, mqtt_user, mqtt_pass, is_blank, conn_mode, widgets_json, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        home_id,
                        user_id,
                        acc["home_name"],
                        acc["home_location"],
                        "broker.hivemq.com",
                        1883,
                        0,
                        "",
                        "",
                        0,
                        "off",
                        json.dumps(acc["widgets"]),
                        now + a_idx,
                    ),
                )
            else:
                home_id = existing_home["id"]
                cur_widgets = json.loads(existing_home.get("widgets_json") or "[]")
                cur_types = {w.get("type") for w in cur_widgets}
                cur_wstr = str(existing_home.get("widgets_json") or "")
                cur_loc = str(existing_home.get("location") or "")
                target_types = {w.get("type") for w in acc["widgets"]}
                needs_preset_upgrade = (
                    not cur_widgets
                    or not target_types.issubset(cur_types)
                    or "bedroom-door" in cur_types
                    or "v9." in cur_loc
                    or "Live 4-Node Mesh" in cur_loc
                    or "Master-Slave" in cur_wstr
                    or "v9." in cur_wstr
                    or "Node 2" in cur_wstr
                    or "Node 3" in cur_wstr
                    or "Node 4" in cur_wstr
                    or "ILI9341" in cur_wstr
                )
                self.execute(
                    "UPDATE homes SET name = ?, location = ?, broker_host = ?, broker_port = ?, widgets_json = ? WHERE id = ?",
                    (
                        acc["home_name"],
                        acc["home_location"],
                        "broker.hivemq.com",
                        1883,
                        json.dumps(acc["widgets"]) if needs_preset_upgrade else existing_home["widgets_json"],
                        home_id,
                    ),
                )

            # Upsert all 4 ESP-NOW MAC devices inside each seeded home (scoped IDs avoid PK collisions)
            for idx, m in enumerate(DEFAULT_MACS):
                scoped_id = m["id"] if acc["username"] == "owner" else f"{acc['username']}_{m['id']}"
                existing_mac = self.execute(
                    "SELECT id FROM mac_devices WHERE home_id = ? AND (id = ? OR mac = ?)",
                    (home_id, scoped_id, m["mac"]),
                    fetch="one",
                )
                if existing_mac:
                    self.execute(
                        """
                        UPDATE mac_devices
                           SET name = ?, mac = ?, state_topic = ?, online_topic = ?, cmd_topic = ?, fields_json = ?, created_at = ?
                         WHERE id = ? AND home_id = ?
                        """,
                        (
                            m["name"],
                            m["mac"],
                            m["stateTopic"],
                            m.get("onlineTopic", ""),
                            m.get("cmdTopic", ""),
                            json.dumps(m["fields"]),
                            now + idx,
                            existing_mac["id"],
                            home_id,
                        ),
                    )
                else:
                    self.execute(
                        """
                        INSERT INTO mac_devices (id, home_id, name, mac, state_topic, online_topic, cmd_topic, fields_json, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            scoped_id,
                            home_id,
                            m["name"],
                            m["mac"],
                            m["stateTopic"],
                            m.get("onlineTopic", ""),
                            m.get("cmdTopic", ""),
                            json.dumps(m["fields"]),
                            now + idx,
                        ),
                    )

    # ---------------- Users ----------------
    def get_user_by_id(self, user_id: str) -> dict | None:
        return self.execute("SELECT id, username, display_name, primary_mac, created_at FROM users WHERE id = ?", (user_id,), fetch="one")

    def get_user_for_login(self, username: str) -> dict | None:
        return self.execute("SELECT * FROM users WHERE username_lower = ?", (username.strip().lower(),), fetch="one")

    def username_exists(self, username: str) -> bool:
        return bool(self.execute("SELECT 1 AS ok FROM users WHERE username_lower = ?", (username.strip().lower(),), fetch="one"))

    def mac_account_exists(self, primary_mac: str) -> bool:
        return bool(self.execute("SELECT 1 AS ok FROM users WHERE primary_mac = ?", (primary_mac.strip().upper(),), fetch="one"))

    def create_user(self, username: str, display_name: str, primary_mac: str, password_hash: str) -> dict:
        now = int(time.time() * 1000)
        uid = gen_id("acc")
        mac_u = primary_mac.strip().upper()
        has_mac = bool(mac_u)
        stored_mac = mac_u if has_mac else f"UNBOUND:{secrets.token_hex(6).upper()}"
        self.execute(
            """
            INSERT INTO users (id, username, username_lower, display_name, primary_mac, password_hash, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (uid, username.strip(), username.strip().lower(), display_name.strip() or username.strip(), stored_mac, password_hash, now),
        )
        slug = "".join(ch for ch in username.lower() if ch.isalnum()) or "home"
        hid = gen_id("home")
        if has_mac:
            starter_widgets = [
                {"uid": gen_id("w"), "type": "bar-chart", "title": "Primary Board Metrics", "span": 2, "config": {}},
                {"uid": gen_id("w"), "type": "donut-chart", "title": "Home Health Donut", "span": 1, "config": {}},
                {"uid": gen_id("w"), "type": "raw-json", "title": "Live Raw JSON Monitor", "span": 2, "config": {"macId": "all"}},
            ]
            self.execute(
                """
                INSERT INTO homes (id, owner_id, name, location, broker_host, broker_port, broker_tls, is_blank, conn_mode, widgets_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (hid, uid, f"{display_name.strip() or username}'s Home", f"Primary MAC {mac_u}", "broker.hivemq.com", 1883, 0, 0, "off", json.dumps(starter_widgets), now),
            )
            starter_fields = [
                {"key": "temp", "label": "Room Temperature", "unit": "°C", "type": "number", "warn": 34, "danger": 40},
                {"key": "humidity", "label": "Humidity", "unit": "%", "type": "number", "warn": 80, "danger": 90},
                {"key": "air_pct", "label": "Air Index", "unit": "%", "type": "number", "warn": 40, "danger": 65},
            ]
            self.execute(
                """
                INSERT INTO mac_devices (id, home_id, name, mac, state_topic, online_topic, cmd_topic, fields_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    gen_id("mac"),
                    hid,
                    "Primary Controller Board",
                    mac_u,
                    f"nhom01/smarthome/{slug}/state",
                    f"nhom01/smarthome/{slug}/online",
                    f"nhom01/smarthome/{slug}/cmd",
                    json.dumps(starter_fields),
                    now,
                ),
            )
        else:
            self.execute(
                """
                INSERT INTO homes (id, owner_id, name, location, broker_host, broker_port, broker_tls, is_blank, conn_mode, widgets_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (hid, uid, f"{display_name.strip() or username}'s Home", "Ready to add your ESP32 boards", "broker.hivemq.com", 1883, 0, 1, "off", "[]", now),
            )
        return self.get_user_by_id(uid)  # type: ignore

    # ---------------- Homes & MACs ----------------
    def _hydrate_home(self, row: dict) -> dict:
        mac_rows = self.execute("SELECT * FROM mac_devices WHERE home_id = ? ORDER BY created_at ASC", (row["id"],), fetch="all")
        macs = [
            {
                "id": m["id"],
                "name": m["name"],
                "mac": m["mac"],
                "stateTopic": m["state_topic"],
                "onlineTopic": m["online_topic"],
                "cmdTopic": m["cmd_topic"],
                "fields": json.loads(m["fields_json"] or "[]"),
            }
            for m in mac_rows
        ]
        return {
            "id": row["id"],
            "ownerId": row["owner_id"],
            "name": row["name"],
            "location": row["location"],
            "brokerHost": row["broker_host"],
            "brokerPort": int(row["broker_port"]),
            "brokerTls": bool(row["broker_tls"]),
            "mqttUser": row["mqtt_user"],
            "isBlank": bool(row["is_blank"]),
            "connMode": row["conn_mode"],
            "widgets": json.loads(row["widgets_json"] or "[]"),
            "macs": macs,
            "createdAt": int(row["created_at"]),
        }

    def list_homes_for_user(self, user_id: str) -> list[dict]:
        rows = self.execute("SELECT * FROM homes WHERE owner_id = ? ORDER BY created_at ASC", (user_id,), fetch="all")
        return [self._hydrate_home(r) for r in rows]

    def get_home(self, home_id: str) -> dict | None:
        row = self.execute("SELECT * FROM homes WHERE id = ?", (home_id,), fetch="one")
        return self._hydrate_home(row) if row else None

    def get_home_raw(self, home_id: str) -> dict | None:
        return self.execute("SELECT * FROM homes WHERE id = ?", (home_id,), fetch="one")

    def create_blank_home(self, owner_id: str, name: str, location: str) -> dict:
        hid = gen_id("home")
        now = int(time.time() * 1000)
        self.execute(
            """
            INSERT INTO homes (id, owner_id, name, location, broker_host, broker_port, broker_tls, is_blank, conn_mode, widgets_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (hid, owner_id, name.strip(), location.strip() or "Blank Custom Residence", "broker.hivemq.com", 1883, 0, 1, "off", "[]", now),
        )
        return self.get_home(hid)  # type: ignore

    def update_home_connection(
        self,
        home_id: str,
        conn_mode: str,
        broker_host: str | None = None,
        broker_port: int | None = None,
        broker_tls: bool | None = None,
        mqtt_user: str | None = None,
        mqtt_pass: str | None = None,
    ) -> None:
        cur = self.execute("SELECT * FROM homes WHERE id = ?", (home_id,), fetch="one")
        if not cur:
            return
        self.execute(
            """
            UPDATE homes
               SET conn_mode = ?, broker_host = ?, broker_port = ?, broker_tls = ?, mqtt_user = ?, mqtt_pass = ?
             WHERE id = ?
            """,
            (
                conn_mode,
                broker_host if broker_host is not None else cur["broker_host"],
                int(broker_port) if broker_port is not None else cur["broker_port"],
                1 if (broker_tls if broker_tls is not None else cur["broker_tls"]) else 0,
                mqtt_user if mqtt_user is not None else cur["mqtt_user"],
                mqtt_pass if mqtt_pass is not None else cur["mqtt_pass"],
                home_id,
            ),
        )

    def update_home_widgets(self, home_id: str, widgets: list[dict]) -> list[dict]:
        self.execute("UPDATE homes SET widgets_json = ? WHERE id = ?", (json.dumps(widgets), home_id))
        return widgets

    def delete_home(self, home_id: str) -> None:
        self.execute("DELETE FROM homes WHERE id = ?", (home_id,))

    def add_or_update_mac(self, home_id: str, mac_id: str | None, data: dict) -> dict:
        now = int(time.time() * 1000)
        mid = mac_id or gen_id("mac")
        mac_u = data["mac"].strip().upper()
        fields_json = json.dumps(data.get("fields", []))
        if mac_id:
            self.execute(
                """
                UPDATE mac_devices
                   SET name = ?, mac = ?, state_topic = ?, online_topic = ?, cmd_topic = ?, fields_json = ?
                 WHERE id = ? AND home_id = ?
                """,
                (data["name"].strip(), mac_u, data["stateTopic"].strip(), data.get("onlineTopic", "").strip(), data.get("cmdTopic", "").strip(), fields_json, mid, home_id),
            )
        else:
            self.execute(
                """
                INSERT INTO mac_devices (id, home_id, name, mac, state_topic, online_topic, cmd_topic, fields_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (mid, home_id, data["name"].strip(), mac_u, data["stateTopic"].strip(), data.get("onlineTopic", "").strip(), data.get("cmdTopic", "").strip(), fields_json, now),
            )
        return self.get_home(home_id)  # type: ignore

    def mac_exists_in_home(self, home_id: str, mac: str, exclude_id: str | None = None) -> bool:
        if exclude_id:
            row = self.execute("SELECT 1 AS ok FROM mac_devices WHERE home_id = ? AND mac = ? AND id != ?", (home_id, mac.upper(), exclude_id), fetch="one")
        else:
            row = self.execute("SELECT 1 AS ok FROM mac_devices WHERE home_id = ? AND mac = ?", (home_id, mac.upper()), fetch="one")
        return bool(row)

    def delete_mac(self, home_id: str, mac_id: str) -> dict:
        self.execute("DELETE FROM mac_devices WHERE id = ? AND home_id = ?", (mac_id, home_id))
        return self.get_home(home_id)  # type: ignore

    # ---------------- Telemetry & Logs ----------------
    def append_sample(self, home_id: str, ts: int, base: dict, flat: dict) -> None:
        self.execute(
            "INSERT INTO telemetry_samples (id, home_id, ts, base_json, flat_json) VALUES (?, ?, ?, ?, ?)",
            (gen_id("smp"), home_id, ts, json.dumps(base), json.dumps(flat)),
        )
        # Keep latest 300 samples
        rows = self.execute("SELECT id FROM telemetry_samples WHERE home_id = ? ORDER BY ts DESC LIMIT -1 OFFSET 300", (home_id,), fetch="all") if not self.is_pg else self.execute(
            "SELECT id FROM telemetry_samples WHERE home_id = ? ORDER BY ts DESC OFFSET 300", (home_id,), fetch="all"
        )
        for r in rows:
            self.execute("DELETE FROM telemetry_samples WHERE id = ?", (r["id"],))

    def get_history(self, home_id: str, limit: int = 300) -> list[dict]:
        rows = self.execute(
            "SELECT ts, base_json, flat_json FROM telemetry_samples WHERE home_id = ? ORDER BY ts DESC LIMIT ?",
            (home_id, limit),
            fetch="all",
        )
        rows.reverse()
        return [{"t": int(r["ts"]), "base": json.loads(r["base_json"]), "flat": json.loads(r["flat_json"])} for r in rows]

    def append_log(self, home_id: str, level: str, message: str) -> dict:
        ts = int(time.time() * 1000)
        self.execute(
            "INSERT INTO event_logs (id, home_id, ts, level, message) VALUES (?, ?, ?, ?, ?)",
            (gen_id("log"), home_id, ts, level, message),
        )
        rows = self.execute("SELECT id FROM event_logs WHERE home_id = ? ORDER BY ts DESC LIMIT -1 OFFSET 100", (home_id,), fetch="all") if not self.is_pg else self.execute(
            "SELECT id FROM event_logs WHERE home_id = ? ORDER BY ts DESC OFFSET 100", (home_id,), fetch="all"
        )
        for r in rows:
            self.execute("DELETE FROM event_logs WHERE id = ?", (r["id"],))
        return {"ts": ts, "level": level, "message": message}

    def get_logs(self, home_id: str, limit: int = 80) -> list[dict]:
        rows = self.execute(
            "SELECT ts, level, message FROM event_logs WHERE home_id = ? ORDER BY ts DESC LIMIT ?",
            (home_id, limit),
            fetch="all",
        )
        return [{"ts": int(r["ts"]), "level": r["level"], "message": r["message"]} for r in rows]

    def clear_logs(self, home_id: str) -> None:
        self.execute("DELETE FROM event_logs WHERE home_id = ?", (home_id,))

    # ---------------- Bedroom Settings (Node 2) ----------------
    def get_bedroom_settings(self, home_id: str) -> dict:
        row = self.execute("SELECT * FROM bedroom_settings WHERE home_id = ?", (home_id,), fetch="one")
        if not row:
            return {
                "homeId": home_id,
                "node2Url": "http://phongngu.local",
                "alarmEn": False,
                "alarmH": 7,
                "alarmM": 0,
                "nightFrom": 22,
                "nightTo": 6,
                "tempMax": 36.0,
                "tempMin": 18.0,
                "humMax": 70.0,
                "humMin": 30.0,
                "volume": 70,
                "led1": False,
                "led1Br": 50,
                "led2Mode": 0,
                "away": False,
            }
        return {
            "homeId": row["home_id"],
            "node2Url": row["node2_url"],
            "alarmEn": bool(row["alarm_en"]),
            "alarmH": int(row["alarm_h"]),
            "alarmM": int(row["alarm_m"]),
            "nightFrom": int(row["night_from"]),
            "nightTo": int(row["night_to"]),
            "tempMax": float(row["temp_max"]),
            "tempMin": float(row["temp_min"]),
            "humMax": float(row["hum_max"]),
            "humMin": float(row["hum_min"]),
            "volume": int(row["volume"]),
            "led1": bool(row["led1"]),
            "led1Br": int(row["led1_br"]),
            "led2Mode": int(row["led2_mode"]),
            "away": bool(row["away"]),
        }

    def save_bedroom_settings(self, home_id: str, data: dict) -> dict:
        cur = self.get_bedroom_settings(home_id)
        merged = {**cur, **{k: v for k, v in data.items() if v is not None}}
        now = int(time.time() * 1000)
        exists = self.execute("SELECT 1 AS ok FROM bedroom_settings WHERE home_id = ?", (home_id,), fetch="one")
        if exists:
            self.execute(
                """
                UPDATE bedroom_settings
                   SET node2_url = ?, alarm_en = ?, alarm_h = ?, alarm_m = ?,
                       night_from = ?, night_to = ?, temp_max = ?, temp_min = ?,
                       hum_max = ?, hum_min = ?, volume = ?, led1 = ?, led1_br = ?,
                       led2_mode = ?, away = ?, updated_at = ?
                 WHERE home_id = ?
                """,
                (
                    str(merged["node2Url"]).strip() or "http://phongngu.local",
                    1 if merged["alarmEn"] else 0,
                    int(merged["alarmH"]),
                    int(merged["alarmM"]),
                    int(merged["nightFrom"]),
                    int(merged["nightTo"]),
                    float(merged["tempMax"]),
                    float(merged["tempMin"]),
                    float(merged["humMax"]),
                    float(merged["humMin"]),
                    int(merged["volume"]),
                    1 if merged["led1"] else 0,
                    int(merged["led1Br"]),
                    int(merged["led2Mode"]),
                    1 if merged["away"] else 0,
                    now,
                    home_id,
                ),
            )
        else:
            self.execute(
                """
                INSERT INTO bedroom_settings (
                    home_id, node2_url, alarm_en, alarm_h, alarm_m,
                    night_from, night_to, temp_max, temp_min, hum_max, hum_min,
                    volume, led1, led1_br, led2_mode, away, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    home_id,
                    str(merged["node2Url"]).strip() or "http://phongngu.local",
                    1 if merged["alarmEn"] else 0,
                    int(merged["alarmH"]),
                    int(merged["alarmM"]),
                    int(merged["nightFrom"]),
                    int(merged["nightTo"]),
                    float(merged["tempMax"]),
                    float(merged["tempMin"]),
                    float(merged["humMax"]),
                    float(merged["humMin"]),
                    int(merged["volume"]),
                    1 if merged["led1"] else 0,
                    int(merged["led1Br"]),
                    int(merged["led2Mode"]),
                    1 if merged["away"] else 0,
                    now,
                ),
            )
        return self.get_bedroom_settings(home_id)
