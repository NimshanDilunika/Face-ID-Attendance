from fastapi import Header, HTTPException, Depends  # type: ignore
from typing import Any
import base64
import hashlib
import hmac
import json
import time
from app.core.config import settings
from app.db.session import get_db
from app.models.user import User

def _decode_token(token: str) -> dict:
    parts = token.split(".")
    if len(parts) != 3:
        raise ValueError("Malformed token")

    def decode_part(part: str) -> bytes:
        return base64.urlsafe_b64decode(part + "=" * (-len(part) % 4))

    header = json.loads(decode_part(parts[0]))
    payload = json.loads(decode_part(parts[1]))
    if not isinstance(header, dict) or not isinstance(payload, dict):
        raise ValueError("Malformed token")

    algorithms = {"HS256": hashlib.sha256, "HS384": hashlib.sha384, "HS512": hashlib.sha512}
    algorithm = header.get("alg")
    if algorithm != settings.ALGORITHM or algorithm not in algorithms:
        raise ValueError("Unsupported token algorithm")

    signing_input = f"{parts[0]}.{parts[1]}".encode("ascii")
    expected = hmac.new(settings.SECRET_KEY.encode(), signing_input, algorithms[algorithm]).digest()
    if not hmac.compare_digest(expected, decode_part(parts[2])):
        raise ValueError("Invalid token signature")
    if "exp" in payload and float(payload["exp"]) <= time.time():
        raise ValueError("Expired token")
    if "nbf" in payload and float(payload["nbf"]) > time.time():
        raise ValueError("Token is not yet valid")
    return payload


def get_current_user(authorization: str = Header(None), db: Any = Depends(get_db)) -> User:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid authentication token")
    token = authorization.split(" ", 1)[1]
    try:
        payload = _decode_token(token)
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Malformed token")
    except (ValueError, TypeError, KeyError, UnicodeError, OverflowError, json.JSONDecodeError):
        raise HTTPException(status_code=401, detail="Token has expired or is invalid")

    user = db.query(User).filter(User.id == user_id).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=403, detail="User disabled or not found")
    return user