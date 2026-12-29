"""The intro's sound: on time with the picture, off when Anna's voice is off, and never in the way of a tap."""
import pathlib, re

SRC = pathlib.Path(__file__).resolve().parents[1] / "frontend" / "src"
SPLASH = (SRC / "components" / "Splash.jsx").read_text(encoding="utf-8")
SOUND = (SRC / "introSound.js").read_text(encoding="utf-8")


def test_every_note_falls_inside_the_intro():
    length = int(re.search(r"DURATION = (\d+)", SPLASH)[1]) / 1000
    times = [float(x) for x in re.findall(r"\{ at: ([\d.]+)", SOUND)]
    assert len(times) > 10 and times == sorted(times) and times[-1] < length


def test_it_starts_by_itself_asks_for_nothing_and_a_muted_app_stays_silent():
    assert "talkOn() ? out() : null" in SPLASH and "ctx.resume()" in SPLASH
    assert "tap for sound" not in SPLASH and "onClick={() => doneRef.current()}" in SPLASH
