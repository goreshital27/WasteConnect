import hashlib
import hmac
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from app.core.config import get_settings

_ph = PasswordHasher()
ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    """Hash password using Argon2."""
    return _ph.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    """Verify password against Argon2 hash."""
    try:
        return _ph.verify(hashed_password, password)
    except VerifyMismatchError:
        return False
    except Exception:
        return False


def create_access_token(data: dict[str, Any], expires_delta: timedelta | None = None) -> str:
    """Create a signed JWT access token."""
    settings = get_settings()
    to_encode = data.copy()
    now = datetime.now(UTC)
    if expires_delta:
        expire = now + expires_delta
    else:
        expire = now + timedelta(days=7)
    to_encode.update({"exp": expire, "iat": now})
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate a JWT access token."""
    settings = get_settings()
    return jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])


def generate_pickup_otp() -> str:
    """Generate a cryptographically random 4-digit numeric pickup OTP."""
    return f"{secrets.randbelow(10000):04d}"


def _otp_cipher_key(order_id: UUID) -> bytes:
    settings = get_settings()
    return hashlib.sha256(f"{settings.SECRET_KEY}:{order_id}:pickup-otp".encode()).digest()


def encrypt_pickup_otp(otp: str, order_id: UUID) -> str:
    """Encrypt a 4-digit pickup OTP with an authenticated stream derived from SECRET_KEY."""
    key = _otp_cipher_key(order_id)
    otp_bytes = otp.encode("utf-8")
    cipher = bytes(b ^ key[i] for i, b in enumerate(otp_bytes))
    tag = hmac.new(key, cipher, hashlib.sha256).hexdigest()[:16]
    return f"{cipher.hex()}.{tag}"


def decrypt_pickup_otp(token: str, order_id: UUID) -> str | None:
    """Decrypt and verify an encrypted pickup OTP."""
    try:
        cipher_hex, tag = token.split(".", 1)
        cipher = bytes.fromhex(cipher_hex)
        key = _otp_cipher_key(order_id)
        expected_tag = hmac.new(key, cipher, hashlib.sha256).hexdigest()[:16]
        if not hmac.compare_digest(tag, expected_tag):
            return None
        plain = bytes(b ^ key[i] for i, b in enumerate(cipher))
        return plain.decode("utf-8")
    except Exception:
        return None
