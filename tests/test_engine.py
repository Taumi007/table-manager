import pytest
import voluptuous as vol

from custom_components.table_manager import engine


def res(rid, t, m, p=2, dur=120, d="2030-01-10", st="res"):
    return {"id": rid, "d": d, "m": m, "dur": dur, "p": p, "name": rid, "t": t, "st": st, "tel": "", "w": [], "note": ""}


def test_conflicts():
    cfg = engine.default_config()
    old = [res("a", ["t1"], 1140)]
    assert engine.conflicts(cfg, old, res("b", ["t1", "t2"], 1200)) == ["1"]
    assert engine.conflicts(cfg, old, res("b", ["t1"], 1260)) == []
    assert engine.conflicts(cfg, old, res("a", ["t1"], 1200)) == []  # itself
    assert engine.conflicts(cfg, old, res("b", ["t1"], 1200, st="cancel")) == []
    cfg["buf"] = 15
    assert engine.conflicts(cfg, old, res("b", ["t1"], 1260)) == ["1"]
    late = [res("a", ["t1"], 1380, dur=180)]  # until 02:00 of the next day
    assert engine.conflicts(cfg, late, res("b", ["t1"], 60, d="2030-01-11")) == ["1"]


def test_shared_seats():
    cfg = engine.default_config()
    cfg["tables"][0].update(shape="seats", seats=5)
    old = [res("a", ["t1"], 1140, 3)]
    assert engine.conflicts(cfg, old, res("b", ["t1"], 1140, 2)) == []
    assert engine.conflicts(cfg, old, res("b", ["t1"], 1140, 3)) == ["1"]


@pytest.mark.parametrize("change", [
    lambda c: c["tables"].append({**c["tables"][0]}),
    lambda c: c["tables"][0].update(room="nix"),
    lambda c: c["tables"][0].update(area="nix"),
    lambda c: c["combos"].append({"t": ["t1", "nix"]}),
    lambda c: c["rooms"][0].update(id='"><script>'),
    lambda c: c.update(rooms=[]),
    lambda c: c["tables"][1].update(n="1"),
])
def test_config_invalid(change):
    cfg = engine.default_config()
    change(cfg)
    with pytest.raises(vol.Invalid):
        engine.validate_config(cfg)


def test_config_is_stable():
    cfg = engine.default_config()
    assert engine.validate_config(cfg) == cfg
    assert cfg["prio"] == [["a1", True], ["r1", True]]


@pytest.mark.parametrize(("payload", "number"), [
    ({"caller_number": "+43 660 0000000"}, "+43 660 0000000"),
    ({"event": {"from": {"number": "0660 0000000", "name": "x"}, "to": {"number": "05552 00000"}}}, "0660 0000000"),
    ({"from": "sip:+436600000000@pbx.example", "to": "100200"}, "+436600000000"),
    ({"direction": "outbound", "from": "0660 0000000"}, None),
    ({"to": "0660 0000000", "timestamp": 1893456000, "call_id": "123456789"}, None),
    ({"text": "hallo"}, None),
])
def test_caller(payload, number):
    assert engine.caller_number(payload) == number


def test_caller_field():
    assert engine.caller_number({"a": {"b": "0660 0000000"}}, "a.b") == "0660 0000000"
    assert engine.caller_number({"from": "0660 0000000"}, "a.b") is None


@pytest.mark.parametrize(("payload", "info"), [
    ({"event": "call_started", "call_id": "a"}, ("a", False)),
    ({"event": "call_answered", "call_id": "a"}, ("a", False)),
    ({"event": "call_completed", "call_id": "a"}, ("a", True)),
    ({"event": "call_cancelled", "call_id": "a"}, ("a", True)),
    ({"type": "callEnded"}, (None, True)),
    ({"data": {"status": "pending", "caller_name": "ended"}}, (None, False)),
])
def test_call_info(payload, info):
    assert engine.call_info(payload) == info


@pytest.mark.parametrize(("dialed", "wanted", "match"), [
    ("+4355521234", [], True),
    ("+4355521234", ["05552 1234"], True),
    ("0043 5552 1234", ["+43 5552 1234"], True),
    ("+4355521234", ["+43 5552 1235", "+43 5552 1234"], True),
    ("+4355521235", ["+43 5552 1234"], False),
    ("0002", ["+43 5552 1234"], False),
    ("0002", ["0002"], True),
    ("0002", ["2", "10002"], False),
    ("", ["+43 5552 1234"], False),
])
def test_dialed(dialed, wanted, match):
    payload = {"event": "call_started", "call_id": "4355521234", "caller_number": "+4355521234", "dialed_number": dialed}
    assert engine.dialed_matches(payload, wanted) is match
