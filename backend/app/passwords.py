"""Admin password storage — Argon2id with a server-side pepper.

How a password is stored (the password itself is never saved anywhere):

    stored = Argon2id( HMAC-SHA256(ADMIN_PEPPER, password) )        with a fresh random salt

* Argon2id — the algorithm OWASP and RFC 9106 recommend first for password storage. It is
  deliberately slow and memory-hard (64 MiB, 3 passes, 4 lanes: RFC 9106 "low memory" profile),
  so guessing passwords from a stolen hash costs an attacker a lot of time and hardware.
* Pepper — a secret key that lives only in the server's environment (ADMIN_PEPPER), never in the
  database. Someone who steals a database copy alone cannot even start guessing.
  `admin.pepper_id` records which pepper a hash used, so the pepper can be rotated later.
* Old bcrypt hashes are still accepted, and are upgraded to Argon2id automatically the next time
  that admin signs in successfully. Hashes made with weaker settings are upgraded the same way.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets

import bcrypt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from argon2.profiles import RFC_9106_LOW_MEMORY

from .config import settings

_ph = PasswordHasher.from_parameters(RFC_9106_LOW_MEMORY)
PEPPER_ID = "p1"   # bump (and keep the old key around) if ADMIN_PEPPER is ever rotated
MIN_LENGTH, MAX_LENGTH = 12, 128


class PepperMissing(RuntimeError):
    """A hash needs the pepper but ADMIN_PEPPER isn't configured on this server."""


def _pepper() -> bytes | None:
    p = settings.admin_pepper
    return p.encode() if len(p) >= 32 else None


def _prehash(password: str, peppered: bool) -> str:
    if not peppered:
        return password
    key = _pepper()
    if key is None:
        raise PepperMissing("ADMIN_PEPPER is not set on this server.")
    # HMAC output as hex: fixed length, no NUL bytes, safe to feed to Argon2
    return hmac.new(key, password.encode(), hashlib.sha256).hexdigest()


def hash_password(password: str) -> tuple[str, str | None]:
    """Returns (argon2id_hash, pepper_id). pepper_id is None when no pepper is configured."""
    peppered = _pepper() is not None
    return _ph.hash(_prehash(password, peppered)), (PEPPER_ID if peppered else None)


# Verified against when the email doesn't exist, so a wrong email costs the same time as a
# wrong password (no finding out which emails are admins by timing the response).
_DUMMY = _ph.hash(secrets.token_urlsafe(24))


def verify_password(password: str, stored: str | None, pepper_id: str | None = None) -> tuple[bool, bool]:
    """Returns (ok, needs_upgrade). needs_upgrade means: re-hash and save with the current method."""
    if not stored:
        try:
            _ph.verify(_DUMMY, password)
        except VerificationError:
            pass
        return False, False
    if stored.startswith("$2"):            # legacy bcrypt (no pepper)
        try:
            ok = bcrypt.checkpw(password.encode()[:72], stored.encode())
        except ValueError:
            ok = False
        return ok, ok
    if not stored.startswith("$argon2id$"):
        return False, False
    try:
        _ph.verify(stored, _prehash(password, pepper_id is not None))
    except (VerifyMismatchError, InvalidHashError, VerificationError):
        return False, False
    current_pepper = PEPPER_ID if _pepper() is not None else None
    return True, (_ph.check_needs_rehash(stored) or pepper_id != current_pepper)


def password_problem(password: str, email: str = "") -> str | None:
    """Rules follow NIST SP 800-63B: length matters most; no forced symbol/number recipes."""
    if len(password) < MIN_LENGTH:
        return f"Use at least {MIN_LENGTH} characters — a short phrase of a few words works well."
    if len(password) > MAX_LENGTH:
        return f"Use at most {MAX_LENGTH} characters."
    if len(set(password)) < 5:
        return "That password repeats the same few characters. Choose something less predictable."
    low = password.lower()
    local = email.split("@")[0].lower() if email else ""
    if local and len(local) >= 4 and local in low:
        return "Don't include your email name in the password."
    if low in {"password1234", "noolsaree123", "admin1234567", "qwertyuiop12", "123456789012"}:
        return "That password is too common."
    return None


async def is_breached(password: str) -> bool:
    """Checks the password against known data breaches (Have I Been Pwned) without sending it:
    only the first 5 characters of its SHA-1 hash leave the server (k-anonymity). Fails open."""
    import httpx
    digest = hashlib.sha1(password.encode()).hexdigest().upper()
    head, tail = digest[:5], digest[5:]
    try:
        async with httpx.AsyncClient(timeout=4) as c:
            r = await c.get(f"https://api.pwnedpasswords.com/range/{head}", headers={"Add-Padding": "true"})
        if r.status_code != 200:
            return False
        return any(line.split(":")[0] == tail and not line.endswith(":0") for line in r.text.splitlines())
    except httpx.HTTPError:
        return False
