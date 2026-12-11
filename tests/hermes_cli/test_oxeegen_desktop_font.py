"""The baseline chat font: a new profile reads in Noto Sans (bundled with the desktop app); blank still means the theme's face."""

from hermes_constants import get_hermes_home


def _write_user_config(body: str) -> None:
    home = get_hermes_home()
    home.mkdir(parents=True, exist_ok=True)
    (home / "config.yaml").write_text(body, encoding="utf-8")


def test_a_new_profile_reads_chat_in_noto_sans():
    from hermes_cli.config import load_config

    _write_user_config("agent:\n  max_turns: 40\n")

    assert load_config()["desktop"]["font_family"] == "Noto Sans"


def test_a_cleared_chat_font_keeps_the_theme_face():
    from hermes_cli.config import load_config

    _write_user_config('desktop:\n  font_family: ""\n')

    assert load_config()["desktop"]["font_family"] == ""
