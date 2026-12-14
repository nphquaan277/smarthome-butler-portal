"""Password hashing and signed HTTP-only session cookies."""

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from pathlib import Path

SESSION_COOKIE = "sh_session"
SESSION_TTL_SEC = 60 * 60 * 24 * 14  # 14 days


def _load_secret() -> bytes:
    env = os.environ.get("SECRET_KEY", "").strip()
    if env:
        return env.encode("utf-8")
    data_dir = Path(os.environ.get("DATA_DIR", "data"))
    data_dir.mkdir(parents=True, exist_ok=True)
    secret_file = data_dir / ".secret_key"
    if secret_file.exists():
        return secret_file.read_text(encoding="utf-8").strip().encode("utf-8")
    key = secrets.token_hex(32)
    secret_file.write_text(key, encoding="utf-8")
    return key.encode("utf-8")


SECRET_KEY = _load_secret()


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
    return base64.b64encode(salt).decode("ascii") + "$" + base64.b64encode(dk).decode("ascii")


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_b64, dk_b64 = stored.split("$", 1)
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(dk_b64)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def _b64e(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64d(s: str) -> bytes:
    pad = "=" * (-len(s) % 4)
    return base64.urlsafe_b64decode((s + pad).encode("ascii"))


def create_session_token(user_id: str) -> str:
    payload = json.dumps({"uid": user_id, "exp": int(time.time()) + SESSION_TTL_SEC}, separators=(",", ":")).encode("utf-8")
    p_b64 = _b64e(payload)
    sig = hmac.new(SECRET_KEY, p_b64.encode("ascii"), hashlib.sha256).digest()
    return f"{p_b64}.{_b64e(sig)}"


def verify_session_token(token: str) -> str | None:
    if not token or "." not in token:
        return None
    try:
        p_b64, s_b64 = token.split(".", 1)
        expected_sig = hmac.new(SECRET_KEY, p_b64.encode("ascii"), hashlib.sha256).digest()
        if not hmac.compare_digest(_b64d(s_b64), expected_sig):
            return None
        payload = json.loads(_b64d(p_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload.get("uid")
    except Exception:
        return None
