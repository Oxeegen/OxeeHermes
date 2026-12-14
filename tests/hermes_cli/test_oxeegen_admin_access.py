"""Oxee Hermes administration over the local network: what the .msi stores and the desktop composes
(apps/desktop/electron/oxeegen-managed.ts adminAccessConfig) opens the Webapp on every address,
behind a username / password the basic sign-in provider accepts."""

import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

from hermes_constants import get_hermes_home

ROOT = Path(__file__).resolve().parents[2]
HASH_SCRIPT = ROOT / "apps" / "desktop" / "scripts" / "oxeegen-admin-hash.py"


def _hash(password: str) -> str:
    env = {**os.environ, "OXEEGEN_ADMIN_PASSWORD": password}
    result = subprocess.run([sys.executable, "-I", str(HASH_SCRIPT)], env=env, capture_output=True, text=True, check=True)
    assert password not in result.stdout + result.stderr
    return result.stdout.strip()


@pytest.fixture
def admin_scope(tmp_path, monkeypatch):
    """A managed scope as the desktop composes it for OXEEGEN_ADMIN_USERNAME=admin on port 9119."""
    password_hash = _hash("s3cret-admin")
    managed = tmp_path / "managed"
    shutil.copytree(ROOT / "oxeegen" / "managed", managed)
    with (managed / "config.yaml").open("a", encoding="utf-8") as config:
        config.write(
            "\n# Set by the administrator in oxeegen.env: administration over the local network.\n"
            "webapp:\n  enabled: true\n  host: 0.0.0.0\n  port: 9119\n"
            f'dashboard:\n  basic_auth:\n    username: "admin"\n    password_hash: "{password_hash}"\n')
    monkeypatch.setenv("HERMES_MANAGED_DIR", str(managed))
    for name in ("USERNAME", "PASSWORD", "PASSWORD_HASH"):
        monkeypatch.delenv(f"HERMES_DASHBOARD_BASIC_AUTH_{name}", raising=False)
    get_hermes_home().mkdir(parents=True, exist_ok=True)
    return password_hash


def test_the_webapp_listens_on_every_address_on_9119(admin_scope):
    from gateway.webapp_listener import webapp_settings

    settings = webapp_settings(get_hermes_home())

    assert settings.enabled and settings.reason is None
    assert settings.bind == ("0.0.0.0", 9119)


def test_the_administrator_signs_in_with_the_password_the_msi_hashed(admin_scope):
    from plugins.dashboard_auth.basic import _settings, _verify_password

    settings = _settings()

    assert settings["username"] == "admin"
    assert settings["password_hash"] == admin_scope
    assert _verify_password("s3cret-admin", settings["password_hash"])
    assert not _verify_password("s3cret-admin ", settings["password_hash"])


def test_a_user_config_cannot_open_another_listener_or_swap_the_password(admin_scope):
    from gateway.webapp_listener import webapp_settings
    from plugins.dashboard_auth.basic import _settings

    (get_hermes_home() / "config.yaml").write_text(
        "webapp:\n  host: 127.0.0.1\n  port: 9200\n"
        "dashboard:\n  basic_auth:\n    username: me\n    password: mine\n", encoding="utf-8")

    assert webapp_settings(get_hermes_home()).bind == ("0.0.0.0", 9119)
    assert (_settings()["username"], _settings()["password_hash"]) == ("admin", admin_scope)
