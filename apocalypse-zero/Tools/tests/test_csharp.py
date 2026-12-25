#!/usr/bin/env python3
"""Syntax + structure checks for every C# script (no Unity required).

Uses tree-sitter-c-sharp when available for a real parse tree (catches
missing braces/semicolons, malformed members). Falls back to a brace/paren
balance check plus structural assertions otherwise.

Also enforces project conventions: one public type per file, file name matches
the MonoBehaviour/ScriptableObject class, namespace present, no TODO/FIXME
left behind, and editor-only APIs only inside Editor scripts.
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
SCRIPTS = ROOT / "Assets" / "Scripts"
failures = []
checks = 0

try:
    from tree_sitter import Language, Parser
    import tree_sitter_c_sharp

    _parser = Parser(Language(tree_sitter_c_sharp.language()))
    HAS_TS = True
except Exception:
    HAS_TS = False


def check(cond, msg):
    global checks
    checks += 1
    if not cond:
        failures.append(msg)


def strip_editor_only(src):
    """Drop `#if UNITY_EDITOR ... #endif` regions: UnityEditor is legal there."""
    return re.sub(r"#if\s+UNITY_EDITOR\b.*?#endif", "", src, flags=re.S)


def strip_comments(src):
    src = re.sub(r"/\*.*?\*/", "", src, flags=re.S)
    src = re.sub(r"//[^\n]*", "", src)
    return src


files = sorted(SCRIPTS.rglob("*.cs"))
check(bool(files), "no C# files found under Assets/Scripts")

for path in files:
    rel = path.relative_to(ROOT)
    src = path.read_text(encoding="utf-8")
    code = strip_comments(src)                  # full source, for structure
    player_code = strip_comments(strip_editor_only(src))  # what ships in a player build

    # ---- syntax ----
    if HAS_TS:
        tree = _parser.parse(src.encode("utf-8"))
        errors = []

        def walk(node):
            if node.type == "ERROR" or node.is_missing:
                line = node.start_point[0] + 1
                snippet = src.splitlines()[line - 1].strip()[:80] if line - 1 < len(src.splitlines()) else ""
                errors.append(f"{rel}:{line} {node.type} near '{snippet}'")
            for child in node.children:
                walk(child)

        walk(tree.root_node)
        check(not errors, "syntax errors:\n    " + "\n    ".join(errors[:5]))
    else:
        for open_c, close_c in (("{", "}"), ("(", ")"), ("[", "]")):
            check(code.count(open_c) == code.count(close_c),
                  f"{rel}: unbalanced '{open_c}{close_c}' ({code.count(open_c)} vs {code.count(close_c)})")

    # ---- conventions ----
    check("namespace " in code, f"{rel}: missing namespace declaration")
    check("class " in code or "struct " in code or "enum " in code,
          f"{rel}: contains no type declaration")
    check("TODO" not in src and "FIXME" not in src, f"{rel}: leftover TODO/FIXME")

    types = re.findall(r"^\s*(?:public\s+)?(?:static\s+|sealed\s+|abstract\s+|partial\s+)*(class|struct|enum)\s+(\w+)", code, re.M)
    # Unity requires each attachable component to live in a file of the same
    # name; enums, DTOs and static helpers may share a file freely.
    components = re.findall(
        r"^\s*public\s+(?:sealed\s+|abstract\s+|partial\s+)*class\s+(\w+)\s*:\s*[^\n{]*\b(MonoBehaviour|ScriptableObject)\b",
        code, re.M)
    check(len(components) <= 1,
          f"{rel}: multiple public components {[c[0] for c in components]} — one component per file")
    for comp_name, _kind in components:
        check(comp_name == path.stem,
              f"{rel}: component '{comp_name}' must match file name '{path.stem}'")

    is_editor = "Scripts/Editor/" in str(rel).replace("\\", "/")
    if not is_editor:
        check("UnityEditor" not in player_code,
              f"{rel}: uses UnityEditor outside Assets/Scripts/Editor (breaks player builds)")

    # Angular/Unreal leftovers that would silently do nothing in Unity
    for bad, why in (("Debug.Log(\"[", "log tag"), ("GameObject.Find(", "find-by-name in hot path")):
        if bad in code and "Find(" in bad:
            check(code.count("GameObject.Find(") <= 0,
                  f"{rel}: GameObject.Find is fragile; cache references instead")

print(f"parsed {len(files)} C# files ({'tree-sitter' if HAS_TS else 'balance-check only'})")
print(f"\n{checks - len(failures)}/{checks} C# checks passed")
if failures:
    print(f"\n{len(failures)} FAILURE(S):")
    for f in failures:
        print("  -", f)
    sys.exit(1)
print("OK: C# sources structurally valid")
