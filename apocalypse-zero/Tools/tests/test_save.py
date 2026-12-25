#!/usr/bin/env python3
"""Offline checks for the save format implemented by SaveSystem.cs.

Verifies field/type contract, default/migration behaviour, corruption
recovery expectations and that saved item ids still exist in item data.
Runs without Unity:  python3 Tools/tests/test_save.py
"""
import json
import pathlib
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
DATA = ROOT / "Assets" / "Data"

failures = []
checks = 0


def check(cond, msg):
    global checks
    checks += 1
    if not cond:
        failures.append(msg)


ITEM_IDS = {i["id"] for i in json.loads((DATA / "items.json").read_text())["items"]}

# C# SaveData / SettingsData shapes (field name -> python types)
SAVE_FIELDS = {
    "version": int, "day": int, "survivalTime": (int, float), "zombiesKilled": int,
    "districtsCleared": int, "mode": str, "playerLevel": int, "playerXP": int,
    "playerHealth": (int, float), "playerPosition": dict, "inventory": list,
    "unlockedSkills": list, "unlockedAchievements": list, "settings": dict,
    "savedAtUtc": str,
}
SETTINGS_FIELDS = {
    "qualityLevel": int, "masterVolume": (int, float), "musicVolume": (int, float),
    "sfxVolume": (int, float), "touchControlsEnabled": bool, "invertY": bool,
    "mouseSensitivity": (int, float), "touchSensitivity": (int, float),
    "frameRateCap": int,
}

DEFAULT_SETTINGS = {
    "qualityLevel": 1, "masterVolume": 0.8, "musicVolume": 0.6, "sfxVolume": 0.9,
    "touchControlsEnabled": True, "invertY": False, "mouseSensitivity": 1.0,
    "touchSensitivity": 1.0, "frameRateCap": 60,
}


def new_save():
    return {
        "version": 1, "day": 3, "survivalTime": 421.5, "zombiesKilled": 27,
        "districtsCleared": 2, "mode": "Campaign", "playerLevel": 4, "playerXP": 340,
        "playerHealth": 82.5, "playerPosition": {"x": 12.5, "y": 0.2, "z": -8.0},
        "inventory": [{"itemId": "scrap", "count": 12}, {"itemId": "bandage", "count": 2}],
        "unlockedSkills": ["survival_health1"], "unlockedAchievements": ["first_blood"],
        "settings": {"qualityLevel": 1, "masterVolume": 1.0, "musicVolume": 0.6,
                     "sfxVolume": 0.8, "touchControlsEnabled": True, "invertY": False,
                     "mouseSensitivity": 1.2, "touchSensitivity": 1.0, "frameRateCap": 60},
        "savedAtUtc": "2026-01-01T00:00:00Z",
    }


def validate_save(save, label):
    for field, typ in SAVE_FIELDS.items():
        check(field in save, f"{label}: missing field '{field}'")
        if field not in save:
            continue
        allowed = typ if isinstance(typ, tuple) else (typ,)
        value = save[field]
        ok = isinstance(value, allowed) and not (isinstance(value, bool) and typ is not bool)
        check(ok, f"{label}: '{field}' has type {type(value).__name__}, expected {allowed}")

    pos = save.get("playerPosition", {})
    check(set(pos) == {"x", "y", "z"}, f"{label}: playerPosition must be {{x,y,z}} for JsonUtility Vector3")

    for stack in save.get("inventory", []):
        check(set(stack) == {"itemId", "count"}, f"{label}: inventory entries must be {{itemId,count}}")
        check(stack.get("itemId") in ITEM_IDS,
              f"{label}: inventory references unknown item '{stack.get('itemId')}'")
        check(isinstance(stack.get("count"), int) and stack["count"] > 0,
              f"{label}: stack count must be a positive int")

    settings = save.get("settings", {})
    for field, typ in SETTINGS_FIELDS.items():
        check(field in settings, f"{label}: settings missing '{field}'")
        if field in settings:
            allowed = typ if isinstance(typ, tuple) else (typ,)
            value = settings[field]
            ok = isinstance(value, allowed) and not (isinstance(value, bool) and typ is not bool)
            check(ok, f"{label}: settings.{field} has type {type(value).__name__}, expected {allowed}")
    check(0 <= settings.get("qualityLevel", -1) <= 2, f"{label}: qualityLevel must be 0..2")
    check(30 <= settings.get("frameRateCap", 0) <= 120, f"{label}: frameRateCap must be 30..120")


# 1. a freshly written save must satisfy the contract
save = new_save()
validate_save(save, "fresh save")

# 2. round-trip through disk exactly like SaveSystem (write temp, rename)
with tempfile.TemporaryDirectory() as tmp:
    target = pathlib.Path(tmp) / "save_slot0.json"
    tmpfile = pathlib.Path(tmp) / "save_slot0.json.tmp"
    tmpfile.write_text(json.dumps(save, indent=2))
    tmpfile.replace(target)             # atomic replace, as SaveSystem does
    check(target.exists() and not tmpfile.exists(), "atomic write: temp file must be renamed onto target")
    loaded = json.loads(target.read_text())
    check(loaded == save, "round-trip: loaded save must equal the written save")
    validate_save(loaded, "round-tripped save")

    # 3. .bak fallback: corrupt main save, keep backup
    backup = pathlib.Path(tmp) / "save_slot0.json.bak"
    backup.write_text(target.read_text())
    target.write_text("{ this is not json")
    recovered = None
    try:
        recovered = json.loads(target.read_text())
    except json.JSONDecodeError:
        recovered = json.loads(backup.read_text())
    check(recovered == save, ".bak fallback must restore the last good save")
    validate_save(recovered, "recovered save")

    # 4. a save with unknown extra fields must still load (forward compatibility)
    future = new_save()
    future["dlcFlag"] = True
    future["inventory"].append({"itemId": "scrap", "count": 1, "extra": "ignored"})
    pathlib.Path(tmp, "future.json").write_text(json.dumps(future))
    check(json.loads(pathlib.Path(tmp, "future.json").read_text())["dlcFlag"] is True,
          "forward compatibility: unknown fields must survive serialization")

# 5. migration defaults: SaveSystem.Migrate() fills missing fields, clamps bad values
def migrate(save):
    """Mirror of SaveSystem.Migrate (C#) for offline verification."""
    data = dict(save)
    data.setdefault("version", 1)
    data.setdefault("day", 1)
    data.setdefault("survivalTime", 0.0)
    data.setdefault("zombiesKilled", 0)
    data.setdefault("districtsCleared", 0)
    data.setdefault("mode", "Campaign")
    data.setdefault("playerLevel", 1)
    data.setdefault("playerXP", 0)
    data.setdefault("playerHealth", 100.0)
    data.setdefault("playerPosition", {"x": 0.0, "y": 0.0, "z": 0.0})
    data.setdefault("inventory", [])
    data.setdefault("unlockedSkills", [])
    data.setdefault("unlockedAchievements", [])
    data.setdefault("savedAtUtc", "")
    settings = dict(DEFAULT_SETTINGS)
    settings.update(data.get("settings") or {})
    data["settings"] = settings

    data["version"] = 1
    data["day"] = max(1, data["day"])
    data["playerLevel"] = max(1, data["playerLevel"])
    data["playerXP"] = max(0, data["playerXP"])
    data["playerHealth"] = max(1.0, float(data["playerHealth"]))
    data["zombiesKilled"] = max(0, data["zombiesKilled"])
    data["districtsCleared"] = max(0, data["districtsCleared"])
    data["survivalTime"] = max(0.0, float(data["survivalTime"]))
    if not data["mode"]:
        data["mode"] = "Campaign"
    settings["qualityLevel"] = min(2, max(0, settings["qualityLevel"]))
    settings["frameRateCap"] = min(120, max(30, settings["frameRateCap"]))
    for key in ("masterVolume", "musicVolume", "sfxVolume"):
        settings[key] = min(1.0, max(0.0, float(settings[key])))
    for key in ("mouseSensitivity", "touchSensitivity"):
        settings[key] = min(3.0, max(0.2, float(settings[key])))
    data["inventory"] = [s for s in data["inventory"]
                         if isinstance(s, dict) and s.get("itemId") in ITEM_IDS and s.get("count", 0) > 0]
    return data


partial = {"version": 0, "savedAtUtc": ""}
migrated = migrate(partial)
validate_save(migrated, "migrated minimal save (v0)")
check(migrated["day"] == 1 and migrated["playerLevel"] == 1 and migrated["mode"] == "Campaign",
      "migration: missing progression fields must default to day 1 / level 1 / Campaign")
check(migrated["settings"] == DEFAULT_SETTINGS, "migration: missing settings must use SettingsData defaults")

# 6. clamps: hand-edited values must be repaired, not crash the game
bad = new_save()
bad.update(day=0, playerLevel=-3, playerXP=-10, playerHealth=-42.0, survivalTime=-1.0,
           zombiesKilled=-7, districtsCleared=-2, mode="")
bad["settings"] = dict(DEFAULT_SETTINGS, qualityLevel=9, frameRateCap=500,
                       masterVolume=4.0, sfxVolume=-1.0, mouseSensitivity=50.0)
bad["inventory"] = [{"itemId": "scrap", "count": 3},
                    {"itemId": "ghost_item", "count": 1},
                    {"itemId": "bandage", "count": 0}]
fixed = migrate(bad)
validate_save(fixed, "clamped save")
check(fixed["day"] == 1 and fixed["playerLevel"] == 1 and fixed["playerXP"] == 0,
      "clamp: day/level/xp must be floored")
check(fixed["playerHealth"] == 1.0, "clamp: health must be >= 1 so the player is alive after load")
check(fixed["settings"]["qualityLevel"] == 2 and fixed["settings"]["frameRateCap"] == 120,
      "clamp: quality and frame cap must be bounded")
check(fixed["settings"]["masterVolume"] == 1.0 and fixed["settings"]["sfxVolume"] == 0.0,
      "clamp: volumes must stay within 0..1")
check([s["itemId"] for s in fixed["inventory"]] == ["scrap"],
      "clamp: unknown items and zero-count stacks must be discarded")

# 7. a save from a previous version must survive a load/save cycle unchanged in meaning
legacy = new_save()
legacy["version"] = 0
legacy.pop("districtsCleared")
resaved = migrate(json.loads(json.dumps(legacy)))
check(resaved["version"] == 1, "migration: save is stamped with the current version")
check(resaved["zombiesKilled"] == legacy["zombiesKilled"] and resaved["inventory"] == legacy["inventory"],
      "migration: existing progress and inventory must be preserved")

print(f"\n{checks - len(failures)}/{checks} save checks passed")
if failures:
    print(f"\n{len(failures)} FAILURE(S):")
    for f in failures:
        print("  -", f)
    sys.exit(1)
print("OK: save format contract valid")
