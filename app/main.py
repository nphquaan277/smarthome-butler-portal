"""FastAPI application serving REST API, WebSocket live telemetry, and SPA frontend."""

from __future__ import annotations

import asyncio
import ipaddress
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Request, Response, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .auth import SESSION_COOKIE, SESSION_TTL_SEC, create_session_token, hash_password, verify_password, verify_session_token
from .db import Database
from .mqtt_service import HomeRuntimeManager

MAC_RE = re.compile(r"^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$")
USER_RE = re.compile(r"^[a-zA-Z0-9_.-]{3,24}$")

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"

db = Database()
runtime_mgr = HomeRuntimeManager(db)


@asynccontextmanager
async def lifespan(app: FastAPI):
    runtime_mgr.set_loop(asyncio.get_running_loop())
    yield
    await runtime_mgr.shutdown()


app = FastAPI(title="Smart Home Butler Portal", version="2.0.0", lifespan=lifespan)


@app.middleware("http")
async def add_cache_control(request: Request, call_next):
    response = await call_next(request)
    p = request.url.path
    if p == "/" or p.startswith("/static/") or p.startswith("/login") or p.startswith("/homes") or p.startswith("/simulator"):
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
    return response


app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


# ---------------- Schemas ----------------
class RegisterReq(BaseModel):
    displayName: str = Field(default="", max_length=40)
    username: str
    primaryMac: str = Field(default="")
    password: str = Field(min_length=4, max_length=128)
    confirmPassword: str | None = None


class LoginReq(BaseModel):
    username: str
    password: str


class NewHomeReq(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    location: str = Field(default="", max_length=60)


class FieldDefReq(BaseModel):
    key: str = Field(min_length=1, max_length=40)
    label: str = Field(default="", max_length=60)
    unit: str = Field(default="", max_length=16)
    type: str = Field(default="number")
    warn: float | None = None
    danger: float | None = None


class MacReq(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    mac: str
    stateTopic: str = Field(min_length=1, max_length=160)
    onlineTopic: str = Field(default="", max_length=160)
    cmdTopic: str = Field(default="", max_length=160)
    fields: list[FieldDefReq] = Field(min_length=1)


class WidgetsReq(BaseModel):
    widgets: list[dict[str, Any]]


class ConnectReq(BaseModel):
    mode: str  # live | sim | off
    brokerHost: str | None = None
    brokerPort: int | None = None
    brokerTls: bool | None = None
    mqttUser: str | None = None
    mqttPass: str | None = None


class CommandReq(BaseModel):
    kind: str = ""
    value: str = ""
    topic: str | None = None
    payload: str | None = None


class ScenarioReq(BaseModel):
    scenario: str


class IngestReq(BaseModel):
    macId: str | None = None
    payload: dict[str, Any]


class BedroomSettingsReq(BaseModel):
    node2Url: str = Field(default="http://phongngu.local", max_length=120)
    alarmEn: bool = False
    alarmH: int = Field(default=7, ge=0, le=23)
    alarmM: int = Field(default=0, ge=0, le=59)
    nightFrom: int = Field(default=22, ge=0, le=23)
    nightTo: int = Field(default=6, ge=0, le=23)
    tempMax: float = Field(default=36.0, ge=10.0, le=60.0)
    tempMin: float = Field(default=18.0, ge=0.0, le=50.0)
    humMax: float = Field(default=70.0, ge=10.0, le=100.0)
    humMin: float = Field(default=30.0, ge=0.0, le=95.0)
    volume: int = Field(default=70, ge=0, le=100)
    led1: bool = False
    led1Br: int = Field(default=50, ge=0, le=100)
    led2Mode: int = Field(default=0, ge=0, le=2)
    away: bool = False
    pushToNode2: bool = False


class BedroomCmdReq(BaseModel):
    key: str = Field(min_length=1, max_length=16)
    value: str = Field(default="", max_length=32)
    node2Url: str | None = None


def _validate_node2_url(raw_url: str) -> str:
    url = (raw_url or "http://phongngu.local").strip().rstrip("/")
    if not url.startswith("http://"):
        raise HTTPException(status_code=400, detail="Bedroom speaker URL must start with http://")
    parsed = urllib.parse.urlparse(url)
    host = (parsed.hostname or "").lower()
    if not host:
        raise HTTPException(status_code=400, detail="Invalid Bedroom speaker address.")
    port = parsed.port or 80
    if port != 80 and not (8000 <= port <= 8999):
        raise HTTPException(status_code=400, detail="Only port 80 or 8000-8999 is allowed for the Bedroom speaker.")
    allowed_host = False
    if host.endswith(".local") and re.match(r"^[a-z0-9-]+(\.[a-z0-9-]+)*\.local$", host):
        allowed_host = True
    else:
        try:
            ip = ipaddress.ip_address(host)
            if ip.version == 4 and ip.is_private and not ip.is_link_local and not ip.is_loopback and not ip.is_multicast:
                allowed_host = True
        except ValueError:
            allowed_host = False
    if not allowed_host:
        raise HTTPException(
            status_code=400,
            detail="Only local LAN addresses (192.168.x.x, 10.x.x.x, 172.16-31.x.x) or *.local mDNS names are permitted.",
        )
    return f"http://{host}" if port == 80 else f"http://{host}:{port}"


def _http_get_sync(url: str, timeout: float = 3.0) -> tuple[int, str]:
    req = urllib.request.Request(url, method="GET")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.status, resp.read(2048).decode("utf-8", errors="ignore")


def _http_post_bytes_sync(url: str, payload: bytes, timeout: float = 4.0) -> int:
    req = urllib.request.Request(
        url,
        data=payload,
        method="POST",
        headers={"Content-Type": "application/octet-stream"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.status


# ---------------- Helpers ----------------
def _set_cookie(resp: Response, req: Request, token: str) -> None:
    is_https = req.url.scheme == "https" or req.headers.get("x-forwarded-proto", "").lower() == "https"
    resp.set_cookie(
        key=SESSION_COOKIE,
        value=token,
        max_age=SESSION_TTL_SEC,
        httponly=True,
        samesite="none" if is_https else "lax",
        secure=is_https,
        path="/",
    )


def current_user(req: Request) -> dict:
    tok = req.cookies.get(SESSION_COOKIE, "")
    uid = verify_session_token(tok)
    if not uid:
        raise HTTPException(status_code=401, detail="Not authenticated")
    user = db.get_user_by_id(uid)
    if not user:
        raise HTTPException(status_code=401, detail="Session invalid")
    return user


def owned_home(home_id: str, user: dict) -> dict:
    h = db.get_home(home_id)
    if not h or h["ownerId"] != user["id"]:
        raise HTTPException(status_code=404, detail="Home not found")
    return h


# ---------------- Health ----------------
@app.get("/api/health")
def health():
    return {"status": "ok", "database": "postgresql" if db.is_pg else "sqlite"}


# ---------------- Auth API ----------------
@app.post("/api/auth/register")
def register(body: RegisterReq, req: Request, resp: Response):
    u = body.username.strip()
    mac = body.primaryMac.strip().upper()
    if not USER_RE.match(u):
        raise HTTPException(status_code=400, detail="Username must be 3-24 characters using letters, numbers, dots, or underscores.")
    if body.confirmPassword is not None and body.password != body.confirmPassword:
        raise HTTPException(status_code=400, detail="Passwords do not match.")
    if mac:
        if not MAC_RE.match(mac):
            raise HTTPException(status_code=400, detail="Primary MAC address must follow XX:XX:XX:XX:XX:XX hex format.")
        if db.mac_account_exists(mac):
            raise HTTPException(status_code=409, detail=f"MAC address {mac} is already bound to another account. One account requires one unique MAC.")
    if db.username_exists(u):
        raise HTTPException(status_code=409, detail=f'Username "{u}" is already registered. Each account requires a unique username.')

    user = db.create_user(u, body.displayName, mac, hash_password(body.password))
    _set_cookie(resp, req, create_session_token(user["id"]))
    return {"user": user}


@app.post("/api/auth/login")
def login(body: LoginReq, req: Request, resp: Response):
    row = db.get_user_for_login(body.username)
    if not row or not verify_password(body.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid username or password.")
    user = {
        "id": row["id"],
        "username": row["username"],
        "display_name": row["display_name"],
        "primary_mac": row["primary_mac"],
        "created_at": row["created_at"],
    }
    _set_cookie(resp, req, create_session_token(user["id"]))
    return {"user": user}


@app.post("/api/auth/logout")
def logout(resp: Response):
    resp.delete_cookie(SESSION_COOKIE, path="/")
    return {"ok": True}


@app.get("/api/auth/me")
def me(user: dict = Depends(current_user)):
    return {"user": user}


# ---------------- Homes API ----------------
@app.get("/api/homes")
def list_homes(user: dict = Depends(current_user)):
    homes = db.list_homes_for_user(user["id"])
    for h in homes:
        rt = runtime_mgr.runtimes.get(h["id"])
        h["connMode"] = rt.conn_mode if rt else "off"
    return {"homes": homes}


@app.post("/api/homes")
def create_home(body: NewHomeReq, user: dict = Depends(current_user)):
    home = db.create_blank_home(user["id"], body.name, body.location)
    home["connMode"] = "off"
    return {"home": home}


@app.get("/api/homes/{home_id}")
def get_home_detail(home_id: str, user: dict = Depends(current_user)):
    home = owned_home(home_id, user)
    rt = runtime_mgr.get(home_id)
    home["connMode"] = rt.conn_mode
    return {
        "home": home,
        "runtime": rt.status_payload(),
        "history": db.get_history(home_id, 300),
        "logs": db.get_logs(home_id, 80),
    }


@app.delete("/api/homes/{home_id}")
async def delete_home(home_id: str, user: dict = Depends(current_user)):
    owned_home(home_id, user)
    rt = runtime_mgr.runtimes.pop(home_id, None)
    if rt:
        await rt.stop_all()
    db.delete_home(home_id)
    return {"ok": True}


# ---------------- MAC Devices API ----------------
def _validate_mac_payload(home_id: str, body: MacReq, exclude_id: str | None = None) -> dict:
    mac_u = body.mac.strip().upper()
    if not MAC_RE.match(mac_u):
        raise HTTPException(status_code=400, detail="Invalid MAC address format. Expected XX:XX:XX:XX:XX:XX.")
    if db.mac_exists_in_home(home_id, mac_u, exclude_id=exclude_id):
        raise HTTPException(status_code=409, detail=f"MAC {mac_u} is already declared in this home.")
    topic = body.stateTopic.strip()
    if not topic or any(c in topic for c in ("#", "+", " ")):
        raise HTTPException(status_code=400, detail="Invalid MQTT State Topic (no spaces, # or +).")
    fields = [
        {
            "key": f.key.strip(),
            "label": f.label.strip() or f.key.strip(),
            "unit": f.unit.strip(),
            "type": f.type if f.type in ("number", "boolean", "control") else "number",
            "warn": f.warn,
            "danger": f.danger,
        }
        for f in body.fields
        if f.key.strip()
    ]
    if not fields:
        raise HTTPException(status_code=400, detail="At least one JSON field key is required.")
    return {
        "name": body.name.strip(),
        "mac": mac_u,
        "stateTopic": topic,
        "onlineTopic": body.onlineTopic.strip(),
        "cmdTopic": body.cmdTopic.strip(),
        "fields": fields,
    }


@app.post("/api/homes/{home_id}/macs")
async def add_mac(home_id: str, body: MacReq, user: dict = Depends(current_user)):
    owned_home(home_id, user)
    data = _validate_mac_payload(home_id, body)
    home = db.add_or_update_mac(home_id, None, data)
    rt = runtime_mgr.get(home_id)
    rt.refresh_mqtt_subscriptions()
    await rt.log_async("ok", f'Saved MAC "{data["name"]}" ({data["mac"]}).')
    home["connMode"] = rt.conn_mode
    return {"home": home}


@app.put("/api/homes/{home_id}/macs/{mac_id}")
async def update_mac(home_id: str, mac_id: str, body: MacReq, user: dict = Depends(current_user)):
    owned_home(home_id, user)
    data = _validate_mac_payload(home_id, body, exclude_id=mac_id)
    home = db.add_or_update_mac(home_id, mac_id, data)
    rt = runtime_mgr.get(home_id)
    rt.refresh_mqtt_subscriptions()
    await rt.log_async("ok", f'Updated MAC "{data["name"]}" ({data["mac"]}).')
    home["connMode"] = rt.conn_mode
    return {"home": home}


@app.delete("/api/homes/{home_id}/macs/{mac_id}")
async def delete_mac(home_id: str, mac_id: str, user: dict = Depends(current_user)):
    owned_home(home_id, user)
    home = db.delete_mac(home_id, mac_id)
    rt = runtime_mgr.get(home_id)
    home["connMode"] = rt.conn_mode
    await rt.log_async("sys", "Removed MAC device.")
    return {"home": home}


# ---------------- Widgets API ----------------
@app.put("/api/homes/{home_id}/widgets")
def save_widgets(home_id: str, body: WidgetsReq, user: dict = Depends(current_user)):
    owned_home(home_id, user)
    widgets = db.update_home_widgets(home_id, body.widgets)
    return {"widgets": widgets}


# ---------------- Connection, Commands, Scenarios, Logs ----------------
@app.post("/api/homes/{home_id}/connect")
async def set_connection(home_id: str, body: ConnectReq, user: dict = Depends(current_user)):
    home = owned_home(home_id, user)
    mode = body.mode.lower()
    if mode not in ("live", "sim", "off"):
        raise HTTPException(status_code=400, detail="Invalid connection mode.")
    if mode == "live" and not home["macs"]:
        raise HTTPException(status_code=400, detail="Declare at least one MAC device before connecting live.")

    db.update_home_connection(
        home_id,
        mode,
        broker_host=body.brokerHost.strip() if body.brokerHost else None,
        broker_port=body.brokerPort,
        broker_tls=body.brokerTls,
        mqtt_user=body.mqttUser,
        mqtt_pass=body.mqttPass,
    )
    rt = runtime_mgr.get(home_id)
    payload = await rt.set_mode(mode)
    return {"runtime": payload, "home": db.get_home(home_id)}


@app.post("/api/homes/{home_id}/command")
async def send_command(home_id: str, body: CommandReq, user: dict = Depends(current_user)):
    owned_home(home_id, user)
    rt = runtime_mgr.get(home_id)
    try:
        st = await rt.send_command(body.kind, body.value, body.topic, body.payload)
        return {"runtime": st}
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.post("/api/homes/{home_id}/scenario")
async def run_scenario(home_id: str, body: ScenarioReq, user: dict = Depends(current_user)):
    owned_home(home_id, user)
    rt = runtime_mgr.get(home_id)
    try:
        st = await rt.set_scenario(body.scenario)
        return {"runtime": st}
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.get("/api/homes/{home_id}/telemetry/history")
def telemetry_history(home_id: str, user: dict = Depends(current_user)):
    owned_home(home_id, user)
    return {"history": db.get_history(home_id, 300)}


@app.post("/api/homes/{home_id}/telemetry/ingest")
def telemetry_ingest(home_id: str, body: IngestReq, user: dict = Depends(current_user)):
    owned_home(home_id, user)
    rt = runtime_mgr.get(home_id)
    st = rt.ingest_http(body.macId, body.payload)
    return {"runtime": st}


@app.delete("/api/homes/{home_id}/logs")
def clear_logs(home_id: str, user: dict = Depends(current_user)):
    owned_home(home_id, user)
    db.clear_logs(home_id)
    return {"ok": True}


# ---------------- Bedroom Speaker & Alarm API (Node 2) ----------------
@app.get("/api/homes/{home_id}/bedroom/settings")
def get_bedroom_settings_api(home_id: str, user: dict = Depends(current_user)):
    owned_home(home_id, user)
    return {"settings": db.get_bedroom_settings(home_id)}


@app.put("/api/homes/{home_id}/bedroom/settings")
async def save_bedroom_settings_api(home_id: str, body: BedroomSettingsReq, user: dict = Depends(current_user)):
    owned_home(home_id, user)
    if body.tempMin >= body.tempMax:
        raise HTTPException(status_code=400, detail="Min temperature must be lower than max temperature.")
    if body.humMin >= body.humMax:
        raise HTTPException(status_code=400, detail="Min humidity must be lower than max humidity.")
    clean_url = _validate_node2_url(body.node2Url)
    saved = db.save_bedroom_settings(
        home_id,
        {
            "node2Url": clean_url,
            "alarmEn": body.alarmEn,
            "alarmH": body.alarmH,
            "alarmM": body.alarmM,
            "nightFrom": body.nightFrom,
            "nightTo": body.nightTo,
            "tempMax": body.tempMax,
            "tempMin": body.tempMin,
            "humMax": body.humMax,
            "humMin": body.humMin,
            "volume": body.volume,
            "led1": body.led1,
            "led1Br": body.led1Br,
            "led2Mode": body.led2Mode,
            "away": body.away,
        },
    )
    rt = runtime_mgr.get(home_id)
    mqtt_synced = False
    if rt.conn_mode == "sim":
        rt.sync_bedroom_settings(saved)
        await rt._sim_publish_once()
    elif rt.conn_mode == "live" and rt.broker_up:
        unix_now = int(time.time())
        csv_cfg = ",".join(
            [
                "1" if saved["alarmEn"] else "0",
                str(int(saved["alarmH"])),
                str(int(saved["alarmM"])),
                str(int(saved["nightFrom"])),
                str(int(saved["nightTo"])),
                str(int(round(saved["tempMax"]))),
                str(int(round(saved["tempMin"]))),
                str(int(round(saved["humMax"]))),
                str(int(round(saved["humMin"]))),
            ]
        )
        ok_t = rt.publish_bedroom_mqtt("time", str(unix_now))
        ok_s = rt.publish_bedroom_mqtt("settings", csv_cfg)
        mqtt_synced = bool(ok_t and ok_s)

    synced = False
    err_msg = ""
    if body.pushToNode2:
        unix_now = int(time.time())
        qs = urllib.parse.urlencode(
            {
                "ae": 1 if saved["alarmEn"] else 0,
                "ah": saved["alarmH"],
                "am": saved["alarmM"],
                "nf": saved["nightFrom"],
                "nt": saved["nightTo"],
                "tx": saved["tempMax"],
                "tn": saved["tempMin"],
                "hx": saved["humMax"],
                "hn": saved["humMin"],
            }
        )
        try:
            await asyncio.to_thread(_http_get_sync, f"{clean_url}/t?x={unix_now}", 2.5)
            await asyncio.to_thread(_http_get_sync, f"{clean_url}/s?{qs}", 3.0)
            synced = True
            await rt.log_async("ok", f"Synced Bedroom alarm & comfort thresholds to {clean_url}.")
        except Exception as exc:
            err_msg = (
                f"Cloud server cannot directly reach LAN address {clean_url}; "
                "settings were saved & sent via MQTT instead."
                if mqtt_synced
                else f"Could not reach Bedroom speaker at {clean_url} ({exc}). Settings were saved locally."
            )
            await rt.log_async("warn", err_msg)

    return {"settings": saved, "node2Synced": synced, "mqttSynced": mqtt_synced, "node2Error": err_msg}


@app.post("/api/homes/{home_id}/bedroom/node2/cmd")
async def bedroom_node2_cmd(home_id: str, body: BedroomCmdReq, user: dict = Depends(current_user)):
    owned_home(home_id, user)
    allowed_keys = {"l1", "l2", "away", "home", "br", "vol", "stop"}
    key = body.key.strip().lower()
    if key not in allowed_keys:
        raise HTTPException(status_code=400, detail="Unsupported Bedroom command key.")
    val = body.value.strip()

    saved = db.get_bedroom_settings(home_id)
    updates: dict[str, Any] = {}
    if key == "l1":
        updates["led1"] = val in ("1", "on", "true") if val else (not saved["led1"])
    elif key == "br":
        try:
            updates["led1Br"] = max(0, min(100, int(val)))
        except ValueError:
            pass
    elif key == "l2":
        try:
            updates["led2Mode"] = max(0, min(2, int(val)))
        except ValueError:
            updates["led2Mode"] = (saved["led2Mode"] + 1) % 3
    elif key == "vol":
        try:
            updates["volume"] = max(0, min(100, int(val)))
        except ValueError:
            pass
    elif key == "away":
        updates["away"] = True
        updates["led1"] = False
    elif key == "home":
        updates["away"] = False
    if updates:
        saved = db.save_bedroom_settings(home_id, updates)

    rt = runtime_mgr.get(home_id)
    mqtt_published = False
    if rt.conn_mode == "sim":
        rt.sync_bedroom_settings(saved)
        if key == "stop" and rt._sim_v:
            rt._sim_v["n2"]["ring"] = 0
        await rt._sim_publish_once()
    elif rt.conn_mode == "live" and rt.broker_up:
        mqtt_published = rt.publish_bedroom_mqtt(key, val)

    clean_url = _validate_node2_url(body.node2Url or saved["node2Url"])
    forwarded = False
    err_msg = ""
    if body.node2Url is not None:
        qs = urllib.parse.urlencode({"k": key, "v": val})
        try:
            await asyncio.to_thread(_http_get_sync, f"{clean_url}/c?{qs}", 2.5)
            forwarded = True
        except Exception as exc:
            if not mqtt_published:
                err_msg = f"Bedroom speaker unreachable at {clean_url} ({exc})."
    return {
        "ok": True,
        "settings": saved,
        "forwarded": forwarded,
        "mqttPublished": mqtt_published,
        "node2Error": err_msg,
    }


@app.post("/api/homes/{home_id}/bedroom/node2/audio")
async def bedroom_node2_audio(home_id: str, request: Request, node2Url: str | None = None, user: dict = Depends(current_user)):
    owned_home(home_id, user)
    saved = db.get_bedroom_settings(home_id)
    clean_url = _validate_node2_url(node2Url or saved["node2Url"])
    pcm = await request.body()
    if not pcm:
        raise HTTPException(status_code=400, detail="Empty audio chunk.")
    if len(pcm) > 512 * 1024:
        raise HTTPException(status_code=413, detail="Audio chunk too large (max 512 KB per request).")
    try:
        status = await asyncio.to_thread(_http_post_bytes_sync, f"{clean_url}/a", pcm, 4.0)
        return {"ok": 200 <= status < 300, "bytesSent": len(pcm), "status": status}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Could not stream audio to Bedroom speaker ({clean_url}): {exc}") from exc


# ---------------- WebSocket Live Stream ----------------
@app.websocket("/ws/homes/{home_id}")
async def home_ws(websocket: WebSocket, home_id: str):
    tok = websocket.cookies.get(SESSION_COOKIE, "")
    uid = verify_session_token(tok)
    if not uid:
        await websocket.close(code=4401)
        return
    home = db.get_home(home_id)
    if not home or home["ownerId"] != uid:
        await websocket.close(code=4403)
        return

    await websocket.accept()
    rt = runtime_mgr.get(home_id)
    rt.clients.add(websocket)
    try:
        await websocket.send_json({"type": "snapshot", **rt.status_payload()})
        while True:
            # Keep connection alive; ignore pings/client text
            await websocket.receive_text()
    except WebSocketDisconnect:
        rt.clients.discard(websocket)
    except Exception:
        rt.clients.discard(websocket)


@app.get("/simulator")
def simulator_page():
    return FileResponse(str(STATIC_DIR / "simulator.html"))


# ---------------- SPA Routes ----------------
@app.get("/")
@app.get("/login")
@app.get("/homes")
@app.get("/homes/{home_id}")
def spa_entry():
    return FileResponse(str(STATIC_DIR / "index.html"))
