"""Driver authentication helpers — bcrypt password hashing + JWT (Bearer token).

Kept as pure functions (no DB dependency) so they import cleanly. The
get_current_driver dependency lives in server.py where `db` is available.
"""
import os
from datetime import datetime, timezone, timedelta

import bcrypt
import jwt

JWT_SECRET = os.environ.get("JWT_SECRET", "dev-secret")
JWT_ALGO = "HS256"
DRIVER_TOKEN_HOURS = 24 * 7  # drivers stay signed in for a week


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def create_driver_token(driver_id: str, email: str) -> str:
    payload = {
        "sub": driver_id,
        "email": email,
        "role": "driver",
        "exp": datetime.now(timezone.utc) + timedelta(hours=DRIVER_TOKEN_HOURS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


def decode_driver_token(token: str) -> dict:
    """Returns the JWT payload or raises jwt exceptions for the caller to map."""
    payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
    if payload.get("role") != "driver":
        raise jwt.InvalidTokenError("Not a driver token")
    return payload
