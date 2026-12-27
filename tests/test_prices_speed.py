"""Prices must arrive even when the outside map service hangs (found live on 27 December 2026)."""
import time
import prices as M


def row(d, state="Tamil Nadu", modal=2000):
    return {"state": state, "district": d, "market": f"{d} APMC", "commodity": "Tomato", "variety": "Deshi", "arrival_date": "27/12/2026", "min_price": 1500, "max_price": 2500, "modal_price": modal}


def test_a_hanging_map_service_does_not_block_prices(monkeypatch):
    monkeypatch.setattr(M, "_geo", {})
    monkeypatch.setattr(M, "GEO_BUDGET", 0.3)
    monkeypatch.setattr(M, "_locate", lambda *a: time.sleep(1.5))
    rows = [row(f"Newtown {i}") for i in range(40)] + [row("Coimbatore")]
    t = time.time()
    r = M.prices("tomato", "Tamil Nadu", "", 11.02, 76.96, fetch=lambda *a: rows)
    assert time.time() - t < 1.2 and r["found"] and r["count"] == 41
    assert r["best"]["district"] == "Coimbatore" and r["best"]["km"] < 60      # known from our own table


def test_a_failed_lookup_is_asked_again(monkeypatch):
    monkeypatch.setattr(M, "_geo", {})
    monkeypatch.setattr(M.urllib.request, "urlopen", lambda *a, **k: (_ for _ in ()).throw(TimeoutError()))
    assert M._locate("Nowhere", "Kerala") is None and not M._geo
