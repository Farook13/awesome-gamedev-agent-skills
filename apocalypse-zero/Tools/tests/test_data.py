#!/usr/bin/env python3
"""Validates Assets/Data/*.json against the C# DTOs in DataLoader.cs.

Catches things Unity's JsonUtility silently swallows: unknown/renamed fields,
wrong types, broken cross-references and unreachable recipes.
Runs without Unity:  python3 Tools/tests/test_data.py
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
DATA = ROOT / "Assets" / "Data"
RES = ROOT / "Assets" / "Resources" / "Data"

failures = []
checks = 0


def check(cond, msg):
    global checks
    checks += 1
    if not cond:
        failures.append(msg)


def load(name):
    path = DATA / f"{name}.json"
    check(path.exists(), f"missing data file: {path.relative_to(ROOT)}")
    if not path.exists():
        return {}
    try:
        return json.loads(path.read_text())
    except json.JSONDecodeError as e:
        failures.append(f"{name}.json is not valid JSON: {e}")
        return {}


def verify_schema(name, key, fields):
    """fields: dict field -> expected python type(s); 'list'/'dict' for nested."""
    payload = load(name)
    items = payload.get(key)
    check(isinstance(items, list) and items, f"{name}.json: '{key}' must be a non-empty list")
    if not isinstance(items, list):
        return []
    for i, entry in enumerate(items):
        where = f"{name}.json[{key}][{i}]"
        check(isinstance(entry, dict), f"{where} must be an object")
        if not isinstance(entry, dict):
            continue
        for field, typ in fields.items():
            check(field in entry, f"{where} missing field '{field}'")
            if field not in entry:
                continue
            value = entry[field]
            allowed = typ if isinstance(typ, tuple) else (typ,)
            ok = isinstance(value, allowed) and not isinstance(value, bool)
            check(ok, f"{where}.{field} has wrong type {type(value).__name__} (expected {allowed})")
    return items


def unique_ids(name, entries):
    ids = [e.get("id") for e in entries if isinstance(e, dict)]
    check(all(isinstance(i, str) and i for i in ids), f"{name}.json: every entry needs a non-empty string id")
    dupes = {i for i in ids if ids.count(i) > 1}
    check(not dupes, f"{name}.json: duplicate ids {sorted(dupes)}")


# ---- weapons ----
weapons = verify_schema("weapons", "weapons", {
    "id": str, "displayName": str, "type": str, "damage": (int, float),
    "range": (int, float), "fireRate": (int, float), "magazineSize": int,
    "reserveAmmo": int, "reloadTime": (int, float), "spread": (int, float),
    "pellets": int, "ammoType": str, "maxUpgradeLevel": int,
})
unique_ids("weapons", weapons)
weapon_types = {"hitscan", "melee", "projectile"}
for w in weapons:
    check(w.get("type") in weapon_types, f"weapon {w.get('id')}: unknown type {w.get('type')}")
    check(w.get("damage", 0) > 0, f"weapon {w.get('id')}: damage must be > 0")
    check(w.get("range", 0) > 0, f"weapon {w.get('id')}: range must be > 0")
    check(w.get("fireRate", 0) > 0, f"weapon {w.get('id')}: fireRate must be > 0")
    if w.get("type") != "melee":
        check(w.get("magazineSize", 0) > 0, f"weapon {w.get('id')}: ranged weapons need magazineSize > 0")
        check(w.get("pellets", 0) >= 1, f"weapon {w.get('id')}: pellets must be >= 1")
    if w.get("type") == "melee":
        check(w.get("ammoType") == "none", f"weapon {w.get('id')}: melee must use ammoType 'none'")

# ---- zombies ----
zombies = verify_schema("zombies", "zombies", {
    "id": str, "displayName": str, "health": (int, float), "speed": (int, float),
    "damage": (int, float), "attackRange": (int, float), "sightRange": (int, float),
    "hearingRange": (int, float), "attackCooldown": (int, float),
    "xpReward": int, "scale": (int, float), "tint": str,
})
unique_ids("zombies", zombies)
for z in zombies:
    check(z.get("health", 0) > 0, f"zombie {z.get('id')}: health must be > 0")
    check(z.get("speed", 0) > 0, f"zombie {z.get('id')}: speed must be > 0")
    check(z.get("sightRange", 0) >= z.get("attackRange", 0),
          f"zombie {z.get('id')}: sightRange must be >= attackRange")
    check(z.get("hearingRange", 0) > 0, f"zombie {z.get('id')}: hearingRange must be > 0")
    tint = z.get("tint", "")
    check(isinstance(tint, str) and tint.startswith("#") and len(tint) == 7,
          f"zombie {z.get('id')}: tint must be a #RRGGBB hex color")

# ---- items ----
items = verify_schema("items", "items", {
    "id": str, "displayName": str, "category": str, "maxStack": int,
    "value": int, "description": str,
})
unique_ids("items", items)
item_ids = {i["id"] for i in items}
categories = {"resource", "ammo", "medical", "food", "tool", "material"}
for it in items:
    check(it.get("category") in categories, f"item {it.get('id')}: unknown category {it.get('category')}")
    check(it.get("maxStack", 0) >= 1, f"item {it.get('id')}: maxStack must be >= 1")
    check(it.get("value", -1) >= 0, f"item {it.get('id')}: value must be >= 0")

# ammo referenced by weapons must exist as items
for w in weapons:
    ammo = w.get("ammoType")
    if ammo and ammo != "none":
        check(ammo in item_ids, f"weapon {w.get('id')}: ammoType '{ammo}' is not an item id")

# ---- recipes ----
recipes = verify_schema("recipes", "recipes", {
    "id": str, "displayName": str, "resultItemId": str, "resultCount": int,
    "requiredStation": str, "craftTime": (int, float),
})
unique_ids("recipes", recipes)
for r in recipes:
    rid = r.get("id")
    check(r.get("resultItemId") in item_ids, f"recipe {rid}: resultItemId '{r.get('resultItemId')}' not an item")
    check(r.get("resultCount", 0) >= 1, f"recipe {rid}: resultCount must be >= 1")
    check(r.get("craftTime", 0) > 0, f"recipe {rid}: craftTime must be > 0")
    check(r.get("requiredStation") in {"none", "workbench", "campfire"}, f"recipe {rid}: unknown station")
    ingredients = r.get("ingredients")
    check(isinstance(ingredients, list) and ingredients, f"recipe {rid}: needs at least one ingredient")
    for ing in ingredients or []:
        check(set(ing.keys()) == {"itemId", "count"}, f"recipe {rid}: ingredient must have only itemId+count")
        check(ing.get("itemId") in item_ids, f"recipe {rid}: ingredient '{ing.get('itemId')}' not an item")
        check(isinstance(ing.get("count"), int) and ing.get("count", 0) >= 1,
              f"recipe {rid}: ingredient counts must be integers >= 1")

# --- reachability: every craftable output must be gatherable or craftable ---
raw_items = {i["id"] for i in items if i["category"] == "resource"}
craftables = {r["resultItemId"] for r in recipes}
for r in recipes:
    for ing in r.get("ingredients", []):
        iid = ing["itemId"]
        check(iid in raw_items or iid in craftables or iid in {"bandage"},
              f"recipe {r['id']}: ingredient '{iid}' is neither a raw resource nor craftable")

# ---- districts ----
districts = verify_schema("districts", "districts", {
    "id": str, "displayName": str, "index": int, "center": dict,
    "radius": (int, float), "threatLevel": int, "biome": str,
})
unique_ids("districts", districts)
check(len(districts) == 12, f"districts.json: expected 12 districts, found {len(districts)}")
for d in districts:
    center = d.get("center", {})
    check(set(center.keys()) == {"x", "y"},
          f"district {d.get('id')}: center must be {{x,y}} so Unity's JsonUtility can read Vector2")
    check(all(isinstance(v, (int, float)) for v in center.values()),
          f"district {d.get('id')}: center values must be numbers")
    check(d.get("radius", 0) > 0, f"district {d.get('id')}: radius must be > 0")
    check(1 <= d.get("threatLevel", 0) <= 5, f"district {d.get('id')}: threatLevel must be 1..5")
check(sorted(d["index"] for d in districts) == list(range(12)),
      "districts.json: indexes must be 0..11 without gaps (districts are placed by index)")

# ---- skills ----
skills = verify_schema("skills", "skills", {
    "id": str, "displayName": str, "branch": str, "requiredLevel": int,
    "description": str, "damageBonus": (int, float), "healthBonus": (int, float),
    "speedBonus": (int, float),
})
unique_ids("skills", skills)
for s in skills:
    check(s.get("branch") in {"combat", "survival", "tech"},
          f"skill {s.get('id')}: unknown branch {s.get('branch')}")
    check(s.get("requiredLevel", 0) >= 1, f"skill {s.get('id')}: requiredLevel must be >= 1")
    total = s.get("damageBonus", 0) + s.get("healthBonus", 0) + s.get("speedBonus", 0)
    check(total > 0, f"skill {s.get('id')}: has no effect (all bonuses zero)")

# ---- achievements ----
achievements = verify_schema("achievements", "achievements", {
    "id": str, "displayName": str, "description": str, "trigger": str, "targetValue": int,
})
unique_ids("achievements", achievements)
for a in achievements:
    check(a.get("trigger") in {"kills", "level", "mission", "districts", "days"},
          f"achievement {a.get('id')}: unknown trigger {a.get('trigger')}")
    check(a.get("targetValue", 0) >= 1, f"achievement {a.get('id')}: targetValue must be >= 1")

# ---- vehicles ----
vehicles = verify_schema("vehicles", "vehicles", {
    "id": str, "displayName": str, "maxSpeed": (int, float), "acceleration": (int, float),
    "turnRate": (int, float), "health": (int, float), "seats": int,
})
unique_ids("vehicles", vehicles)
for v in vehicles:
    check(v.get("seats", 0) >= 1, f"vehicle {v.get('id')}: seats must be >= 1")
    check(v.get("health", 0) > 0, f"vehicle {v.get('id')}: health must be > 0")

# ---- Resources mirror (what Resources.Load reads in a build) ----
for name in ("weapons", "zombies", "items", "recipes", "districts", "skills", "achievements", "vehicles"):
    a, b = DATA / f"{name}.json", RES / f"{name}.json"
    check(b.exists(), f"Resources mirror missing: {b.relative_to(ROOT)}")
    if a.exists() and b.exists():
        check(a.read_text() == b.read_text(),
              f"{name}.json differs between Assets/Data and Assets/Resources/Data (builds would use stale data)")

print(f"\n{checks - len(failures)}/{checks} data checks passed")
if failures:
    print(f"\n{len(failures)} FAILURE(S):")
    for f in failures:
        print("  -", f)
    sys.exit(1)
print("OK: game data valid")
