"""Oxee Hermes speech: the managed config.yaml picks the OpenAI-compatible provider pointed at the
Oxeegen endpoint for speech-to-text and text-to-speech. That pick must count as a selection, or
speech-to-text falls back to the Nous gateway only ("no API key available"), and must carry the
Oxeegen base URL, or the Oxeegen key goes to api.openai.com (HTTP 401)."""

import shutil
from pathlib import Path

import pytest

from hermes_constants import get_hermes_home

ROOT = Path(__file__).resolve().parents[2]
ENDPOINT = "https://oxeegen.example.invalid/v1"


@pytest.fixture
def oxeegen_scope(tmp_path, monkeypatch):
    """The shipped managed scope, with the region endpoint and key the desktop exports."""
    managed = tmp_path / "managed"
    shutil.copytree(ROOT / "oxeegen" / "managed", managed)
    monkeypatch.setenv("HERMES_MANAGED_DIR", str(managed))
    monkeypatch.setenv("OXEEGEN_API_KEY", "oxeegen-test-key")
    monkeypatch.setenv("OXEEGEN_BASE_URL", ENDPOINT)
    monkeypatch.setenv("OXEEGEN_TTS_MODEL", "voxee-tts-pro")
    for name in ("OPENAI_API_KEY", "VOICE_TOOLS_OPENAI_KEY"):
        monkeypatch.delenv(name, raising=False)
    get_hermes_home().mkdir(parents=True, exist_ok=True)


def test_the_managed_speech_provider_counts_as_a_selection(oxeegen_scope):
    from tools.tool_backend_helpers import read_selection

    assert read_selection("stt") == "openai"
    assert read_selection("tts") == "openai"


def test_dictation_sends_the_oxeegen_key_to_the_oxeegen_endpoint(oxeegen_scope):
    from speech.transcription.cloud import _resolve_openai_audio_client_config

    assert _resolve_openai_audio_client_config() == ("oxeegen-test-key", ENDPOINT)


def test_a_user_config_cannot_send_dictation_elsewhere(oxeegen_scope):
    (get_hermes_home() / "config.yaml").write_text("stt:\n  provider: local\n", encoding="utf-8")
    from tools.tool_backend_helpers import read_selection

    # The administrator's managed config.yaml wins over the user's file, as for every managed key.
    assert read_selection("stt") == "openai"
