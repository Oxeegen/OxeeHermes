"""The shipped Oxeegen managed scope: Oxeegen is the default model, not a pin; voice routes to the chosen region."""

from pathlib import Path

import pytest

from hermes_constants import get_hermes_home

MANAGED_DIR = Path(__file__).resolve().parents[2] / "oxeegen" / "managed"


@pytest.fixture
def oxeegen_managed(monkeypatch):
    monkeypatch.setenv("HERMES_MANAGED_DIR", str(MANAGED_DIR))
    monkeypatch.setenv("OXEEGEN_API_KEY", "sk-oxeegen-test")
    monkeypatch.setenv("OXEEGEN_BASE_URL", "https://us.api.oxeegen.com/v1")
    # What the provider plugin derives from the US region (test_oxeegen_profile.py).
    monkeypatch.setenv("OXEEGEN_TTS_MODEL", "voxee-tts-mini")
    monkeypatch.setenv("OXEEGEN_TTS_VOICE", "af_heart")


def _write_user_config(body: str) -> None:
    home = get_hermes_home()
    home.mkdir(parents=True, exist_ok=True)
    (home / "config.yaml").write_text(body, encoding="utf-8")


def test_a_profile_that_never_chose_a_model_runs_on_oxeegen(oxeegen_managed):
    from hermes_cli.config import load_config
    from hermes_cli.managed_scope import invalidate_managed_cache

    invalidate_managed_cache()

    _write_user_config("agent:\n  max_turns: 40\n")

    assert load_config()["model"] == {"provider": "oxeegen", "default": "Oxee-max"}


def test_the_gateway_stamps_new_sessions_with_the_oxeegen_model(oxeegen_managed):
    # A session policy without a model is refused on restore (storage_unavailable).
    from gateway.run import _resolve_gateway_model
    from hermes_cli.config_effective import load_user_config_effective
    from hermes_cli.managed_scope import invalidate_managed_cache

    invalidate_managed_cache()
    _write_user_config("agent:\n  max_turns: 40\n")

    assert load_user_config_effective()["model"] == {"provider": "oxeegen", "default": "Oxee-max"}
    assert _resolve_gateway_model() == "Oxee-max"

    _write_user_config("model:\n  provider: openrouter\n  default: openai/gpt-5\n")
    assert load_user_config_effective()["model"] == {"provider": "openrouter", "default": "openai/gpt-5"}


def test_the_users_provider_fallbacks_and_custom_endpoints_win(oxeegen_managed):
    from hermes_cli.config import load_config
    from hermes_cli.provider_allowlist import allowed_providers

    _write_user_config(
        "model:\n  provider: openrouter\n  default: openai/gpt-5\n"
        "fallback_providers: [{provider: deepseek, model: deepseek-v4-pro}]\n"
        "custom_providers: [{name: lab, base_url: 'http://127.0.0.1:8080/v1'}]\n"
    )

    cfg = load_config()

    assert cfg["model"]["provider"] == "openrouter"
    assert cfg["model"]["default"] == "openai/gpt-5"
    assert cfg["fallback_providers"] == [{"provider": "deepseek", "model": "deepseek-v4-pro"}]
    assert [p["name"] for p in cfg["custom_providers"]] == ["lab"]
    assert allowed_providers(cfg) is None


def test_voice_uses_the_oxeegen_key_and_region(oxeegen_managed):
    from hermes_cli.config import load_config

    _write_user_config("tts:\n  provider: elevenlabs\n")

    cfg = load_config()

    for section in ("stt", "tts"):
        assert cfg[section]["provider"] == "openai"
        assert cfg[section]["openai"]["api_key"] == "sk-oxeegen-test"
        assert cfg[section]["openai"]["base_url"] == "https://us.api.oxeegen.com/v1"


def test_voice_stays_chained_with_live_recognition_on(oxeegen_managed):
    """Settings > Voice hides these switches, so a stale user value must not survive."""
    from hermes_cli.config import load_config

    _write_user_config(
        "voice:\n  voice_chat_mode: gpt-live\n"
        "stt:\n  enabled: false\n  streaming: false\n  openai:\n    streaming_model: gpt-realtime\n"
    )

    cfg = load_config()

    assert cfg["voice"]["voice_chat_mode"] == "chained"
    assert cfg["stt"]["enabled"] is True
    assert cfg["stt"]["streaming"] is True
    assert cfg["stt"]["openai"]["model"] == "voxee-stt"
    assert cfg["stt"]["openai"]["streaming_model"] == "voxee-stt-realtime"


def test_the_tts_model_is_the_regions_and_the_voice_defaults_to_the_regions(oxeegen_managed):
    """The managed scope pins the region's TTS model, not the voice: Settings > Voice > Speech offers
    the region's voices and the user's pick wins."""
    from hermes_cli.config import load_config

    _write_user_config("tts:\n  openai:\n    model: tts-1\n")

    cfg = load_config()

    assert cfg["tts"]["openai"]["model"] == "voxee-tts-mini"
    assert cfg["tts"]["openai"]["voice"] == "af_heart"

    _write_user_config("tts:\n  openai:\n    voice: am_michael\n")

    assert load_config()["tts"]["openai"]["voice"] == "am_michael"


def test_each_regions_default_voice_is_one_of_its_voices():
    import json

    regions = json.loads((MANAGED_DIR.parents[1] / "plugins/model-providers/oxeegen/oxeegen.json").read_text("utf-8"))["regions"]

    for region in regions.values():
        assert region["voice"]["tts_voice"] in {v["id"] for v in region["voice"]["tts_voices"]}


def test_shipped_managed_scope_is_generated_from_oxeegen_json():
    """Editing oxeegen.json without re-running oxeegen/scripts/gen-managed.py leaves the app on stale values."""
    import importlib.util
    import json

    root = MANAGED_DIR.parents[1]
    spec = importlib.util.spec_from_file_location("gen_managed", root / "oxeegen" / "scripts" / "gen-managed.py")
    gen = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(gen)
    source = json.loads((root / "plugins/model-providers/oxeegen/oxeegen.json").read_text(encoding="utf-8"))

    assert (MANAGED_DIR / "config.yaml").read_text(encoding="utf-8") == gen.render(source)
    assert (MANAGED_DIR / "defaults.yaml").read_text(encoding="utf-8") == gen.render_defaults(source)


def test_oxeegen_models_think_at_max_unless_the_user_picks_a_level(oxeegen_managed):
    from hermes_cli.config import load_config
    from hermes_constants import resolve_reasoning_config

    _write_user_config("model:\n  provider: oxeegen\n  default: Oxee-max\n")
    assert resolve_reasoning_config(load_config())["effort"] == "max"

    _write_user_config("model:\n  provider: oxeegen\n  default: Oxee-max\nagent:\n  reasoning_effort: low\n")
    assert resolve_reasoning_config(load_config())["effort"] == "low"


def test_no_nous_guest_identity_or_free_trial(oxeegen_managed):
    """Oxee Hermes never mints a Nous guest, so the Nous free trial and its Sign in never show."""
    from hermes_cli import anon_auth

    _write_user_config("nous:\n  guest: true\n")

    assert anon_auth.guest_allowed() is False
    assert anon_auth.free_inference_active({"auth_method": anon_auth.ANON_AUTH_METHOD,
                                            anon_auth.WELCOME_CLAIM_FLAG: True}) is False
