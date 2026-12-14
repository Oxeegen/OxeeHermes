"""Oxee Hermes .msi: prints the scrypt hash of the administrator's password (OXEEGEN_ADMIN_PASSWORD).

Run by oxeegen-machine-config.ps1 with the app's own Python (``python -I``): the machine file every
user can read gets this hash, never the password. The format and parameters are those of
plugins/dashboard_auth/basic.hash_password, which verifies it at sign-in. The password comes from the
environment, not the command line, so no process listing shows it.
"""

import base64
import hashlib
import os
import secrets
import sys

N, R, P, DKLEN, SALT_BYTES = 2**14, 8, 1, 32, 16


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(SALT_BYTES)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=N, r=R, p=P, dklen=DKLEN, maxmem=0)
    return f"scrypt${N}${R}${P}${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


if __name__ == "__main__":
    password = os.environ.get("OXEEGEN_ADMIN_PASSWORD", "")
    if not password:
        sys.exit("OXEEGEN_ADMIN_PASSWORD is empty")
    print(hash_password(password))
