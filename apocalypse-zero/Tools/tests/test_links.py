#!/usr/bin/env python3
"""Cross-file link check for the C# sources (approximate linker).

Unity is not available in this sandbox, so nothing compiles the project. This
script builds a symbol index from every script and verifies:

  * `Type.Member` accesses resolve to a declared member (static or not),
  * local variables whose type can be inferred do not call missing members,
  * every constructed / `GetComponent<T>` / `DataLoader.Load<T>` type exists.

It is deliberately conservative: anything it cannot infer is skipped, so a
clean run is evidence, not proof. Requires tree-sitter + tree-sitter-c-sharp;
exits 0 with a notice when the parser is missing.
"""
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
SCRIPTS = ROOT / "Assets" / "Scripts"

try:
    from tree_sitter import Language, Parser
    import tree_sitter_c_sharp
    parser = Parser(Language(tree_sitter_c_sharp.language()))
except Exception as e:  # pragma: no cover
    print(f"SKIP: tree-sitter unavailable ({e})")
    sys.exit(0)

ENGINE_TYPES = set("""
Object GameObject Transform Component MonoBehaviour Behaviour Renderer MeshRenderer
MeshFilter Collider BoxCollider SphereCollider CapsuleCollider CharacterController
Rigidbody Camera Light AudioSource AudioClip Material Shader Texture2D Sprite
SpriteRenderer ParticleSystem Debug Mathf Vector2 Vector3 Vector4 Quaternion Color
Color32 Rect Time Random Physics Ray RaycastHit Screen Application Resources
TextAsset JsonUtility Cursor Input KeyCode LayerMask Animator
Canvas CanvasGroup RectTransform EventSystem TextMeshProUGUI TMP_Text TMP_InputField
TMP_FontAsset QualitySettings AudioListener PlayerPrefs SceneManager Scene
AsyncOperation PrimitiveType Space ForceMode LightShadows LightType RenderSettings
ScriptableObject Coroutine WaitForSeconds WaitForEndOfFrame SerializeField Header
Range Tooltip HideInInspector RequireComponent CreateAssetMenu ContextMenu Mesh
MeshCollider LineRenderer TrailRenderer NavMeshAgent NavMeshSurface NavMeshData
NavMeshHit NavMesh UniversalRenderPipelineAsset SpaceAttribute ParticleSystemRenderer
Vector2Int Vector3Int MaterialPropertyBlock Image RawImage Button CanvasScaler GraphicRaycaster EventTrigger Slider Toggle
ScrollRect LayoutElement VerticalLayoutGroup HorizontalLayoutGroup GridLayoutGroup
StandaloneInputModule InputSystemUIInputModule TouchInputModule
""".split())

SYSTEM_TYPES = set("""
String Math Convert DateTime TimeSpan Guid Exception ArgumentException List
Dictionary HashSet Queue Stack StringBuilder Action Func Nullable IEnumerable
IEnumerator IReadOnlyDictionary IReadOnlyList IDisposable Array Enum Type
Path Directory File Stream StreamReader StreamWriter Random Task Int32 Single
""".split())

KNOWN = ENGINE_TYPES | SYSTEM_TYPES
TYPE_PARAMS = {"T", "TKey", "TValue"}
NESTED_OK = {"Entry", "TriggerEvent", "ButtonClickedEvent", "BuildPlayerOptions",
             "EditorBuildSettingsScene", "BuildReport", "PlayerSettings"}

COMPONENT_LOOKUPS = {"AddComponent", "GetComponent", "GetComponents",
                     "GetComponentInChildren", "GetComponentInParent",
                     "GetComponentInChildren<T>", "FindObjectOfType",
                     "FindObjectsOfType", "FindAnyObjectByType", "FindFirstObjectByType",
                     "Load"}

# Members inherited from UnityEngine.Object/MonoBehaviour/Component that our
# index cannot see. Referencing these on a project type is valid.
OBJECT_MEMBERS = set("""
ToString Equals GetHashCode GetType CompareTo HasFlag MemberwiseClone
""".split())

UNITY_OBJECT_MEMBERS = set("""
transform gameObject name tag enabled hideFlags isActiveAndEnabled
GetComponent GetComponentInChildren GetComponentInParent GetComponents
GetComponentsInChildren GetComponentsInParent TryGetComponent
StartCoroutine StopCoroutine StopAllCoroutines Invoke InvokeRepeating
CancelInvoke CompareTag SendMessage SendMessageUpwards BroadcastMessage
SetActive Destroy DontDestroyOnLoad Instantiate FindObjectOfType FindObjectsOfType
FindAnyObjectByType FindFirstObjectByType useGUILayout runInEditMode
""".split())


def txt(node, data):
    return data[node.start_byte:node.end_byte].decode("utf-8", "replace")


def walk(node):
    yield node
    for child in node.children:
        yield from walk(child)


types = {}        # name -> {"members": set, "statics": set, "types": {member: type}, "base": str, "kind": str}
problems = []
type_refs = []
member_refs = []


def visibility(member_node):
    for c in member_node.children:
        if c.type == "modifier":
            m = txt(c, data)
            if m == "public":
                return "public"
            if m == "protected" or m == "internal":
                return m
    return "private"


def index_type(node, data, rel):
    name_node = node.child_by_field_name("name")
    if name_node is None:
        return None
    tname = txt(name_node, data)
    info = types.setdefault(tname, {"members": set(), "statics": set(), "types": {},
                                    "fields": {}, "vis": {}, "base": "", "kind": node.type})
    info["kind"] = node.type

    bases = node.child_by_field_name("bases")
    if bases is not None:
        info["base"] = txt(bases, data)

    body = node.child_by_field_name("body")
    if body is None:
        return tname

    if node.type == "enum_declaration":
        for child in body.children:
            if child.type == "enum_member_declaration":
                n = child.child_by_field_name("name")
                if n:
                    info["members"].add(txt(n, data))
        return tname

    for child in body.children:
        if child.type == "method_declaration":
            n = child.child_by_field_name("name")
            if n:
                mname = txt(n, data)
                info["members"].add(mname)
                info["vis"][mname] = visibility(child)
                static = any(c.type == "modifier" and txt(c, data) == "static" for c in child.children)
                if static:
                    info["statics"].add(mname)
                ret = child.child_by_field_name("type")
                if ret is not None:
                    ret_text = txt(ret, data)
                    if ret_text not in ("void", "IEnumerator"):
                        info["types"][mname] = ret_text
        elif child.type == "constructor_declaration":
            n = child.child_by_field_name("name")
            if n:
                info["members"].add(txt(n, data))
        elif child.type == "property_declaration":
            n = child.child_by_field_name("name")
            if n:
                pname = txt(n, data)
                info["members"].add(pname)
                info["vis"][pname] = visibility(child)
                if any(c.type == "modifier" and txt(c, data) == "static" for c in child.children):
                    info["statics"].add(pname)
                ptype = child.child_by_field_name("type")
                if ptype is not None:
                    info["types"][pname] = txt(ptype, data)
        elif child.type == "field_declaration":
            static = any(c.type == "modifier" and txt(c, data) == "static" for c in child.children)
            ftype = None
            for c in child.children:
                if c.type in ("variable_declaration", "generic_name", "identifier", "qualified_name"):
                    if c.type == "variable_declaration":
                        decl_type = c.child_by_field_name("type")
                        if decl_type is not None:
                            ftype = txt(decl_type, data)
                        for v in c.children:
                            if v.type == "variable_declarator":
                                n = v.child_by_field_name("name")
                                if n:
                                    fname = txt(n, data)
                                    info["members"].add(fname)
                                    info["vis"][fname] = visibility(child)
                                    if static:
                                        info["statics"].add(fname)
                                    if ftype:
                                        info["types"][fname] = ftype
                                        info["fields"][fname] = strip_type(ftype)
        elif child.type == "event_field_declaration":
            for c in child.children:
                if c.type == "variable_declaration":
                    for v in c.children:
                        if v.type == "variable_declarator":
                            n = v.child_by_field_name("name")
                            if n:
                                info["members"].add(txt(n, data))
        elif child.type in ("class_declaration", "struct_declaration", "enum_declaration",
                            "interface_declaration"):
            nested_name = index_type(child, data, rel)
            if nested_name:
                info["members"].add(nested_name)
    return tname


def strip_type(text):
    text = text.strip()
    if text.startswith("global::"):
        text = text[len("global::"):]
    text = text.split("<")[0]
    return text.split(".")[-1]


def resolve_chain(name):
    chain, seen = [name], {name}
    current = name
    for _ in range(5):
        base = types.get(current, {}).get("base", "")
        if not base:
            break
        nxt = strip_type(base.split(",")[0])
        if nxt in seen or nxt not in types:
            break
        chain.append(nxt)
        seen.add(nxt)
        current = nxt
    return chain


def member_visibility(tname, member):
    for t in resolve_chain(tname):
        vis = types.get(t, {}).get("vis", {}).get(member)
        if vis:
            return vis
    return None


def enclosing_type(node, data):
    p = node.parent
    while p is not None:
        if p.type in ("class_declaration", "struct_declaration"):
            n = p.child_by_field_name("name")
            if n is not None:
                return txt(n, data)
        p = p.parent
    return None


def member_type(tname, member):
    for t in resolve_chain(tname):
        mt = types.get(t, {}).get("types", {}).get(member)
        if mt:
            return strip_type(mt)
    return None


# ---------------- pass 1: index ----------------
sources = []
for path in sorted(SCRIPTS.rglob("*.cs")):
    src = path.read_text(encoding="utf-8")
    data = src.encode("utf-8")
    tree = parser.parse(data)
    rel = str(path.relative_to(ROOT))
    sources.append((rel, data, tree))
    for node in walk(tree.root_node):
        if node.type in ("class_declaration", "struct_declaration", "interface_declaration",
                         "enum_declaration"):
            # only top-level (nested types are indexed by their parent)
            parent_ok = True
            p = node.parent
            while p is not None:
                if p.type in ("class_declaration", "struct_declaration", "interface_declaration"):
                    parent_ok = False
                    break
                p = p.parent
            if parent_ok:
                index_type(node, data, rel)


# ---------------- pass 2: usages ----------------
def infer(node, data, locals_):
    """Best-effort static type of an expression, or None."""
    if node is None:
        return None
    if node.type == "identifier":
        name = txt(node, data)
        if name in locals_:
            return locals_[name]
        if name in types:
            return name
        return None
    if node.type == "object_creation_expression":
        t = node.child_by_field_name("type")
        return strip_type(txt(t, data)) if t is not None else None
    if node.type == "cast_expression":
        t = node.child_by_field_name("type")
        return strip_type(txt(t, data)) if t is not None else None
    if node.type == "parenthesized_expression":
        inner = next((c for c in node.children if c.type not in ("(", ")")), None)
        return infer(inner, data, locals_)
    if node.type == "member_access_expression":
        expr = node.child_by_field_name("expression")
        name_node = node.child_by_field_name("name")
        if name_node is None:
            return None
        if name_node.type == "generic_name":
            first = next((c for c in name_node.children if c.type == "identifier"), None)
            member = txt(first, data) if first else None
        else:
            member = txt(name_node, data)
        if expr is None or member is None:
            return None
        owner = infer(expr, data, locals_)
        if owner is None:
            return None
        if member == "Instance" and owner in types:
            return owner
        return member_type(owner, member)
    if node.type == "invocation_expression":
        fn = node.child_by_field_name("function")
        if fn is None:
            return None
        if fn.type == "generic_name":
            # bare generic call such as Load<T>()
            first = next((c for c in fn.children if c.type == "identifier"), None)
            gname = txt(first, data) if first else ""
            if gname == "Load":
                for c in fn.children:
                    if c.type == "type_argument_list":
                        inner = [x for x in c.children if x.type in ("identifier", "qualified_name")]
                        if inner:
                            return strip_type(txt(inner[0], data))
            return None
        if fn.type == "member_access_expression":
            name_node = fn.child_by_field_name("name")
            if name_node is None:
                return None
            if name_node.type == "generic_name":
                first = next((c for c in name_node.children if c.type == "identifier"), None)
                member = txt(first, data) if first else ""
                if member in ("AddComponent", "GetComponent", "GetComponentInChildren",
                              "GetComponentInParent", "FindAnyObjectByType",
                              "FindFirstObjectByType", "FindObjectOfType"):
                    for c in name_node.children:
                        if c.type == "type_argument_list":
                            inner = [x for x in c.children if x.type in ("identifier", "qualified_name")]
                            if inner:
                                return strip_type(txt(inner[0], data))
                return None
            member = txt(name_node, data)
            expr = fn.child_by_field_name("expression")
            owner = infer(expr, data, locals_)
            if owner and member == "GetComponent":
                args = fn.child_by_field_name("arguments")
                if args is not None:
                    for c in args.children:
                        if c.type == "typeof_expression" or c.type == "type_argument_list":
                            inner = [x for x in c.children if x.type in ("identifier", "qualified_name")]
                            if inner:
                                return strip_type(txt(inner[0], data))
            if owner is None:
                if member == "Instance":
                    return None
                return None
            if member == "Load":
                for c in fn.children:
                    if c.type == "type_argument_list":
                        inner = [x for x in c.children if x.type in ("identifier", "qualified_name")]
                        if inner:
                            return strip_type(txt(inner[0], data))
            return member_type(owner, member)
    return None


def check(file_rel, data, tree):
    for method in walk(tree.root_node):
        if method.type not in ("method_declaration", "local_function_statement"):
            continue
        body = method.child_by_field_name("body")
        if body is None:
            continue
        caller = enclosing_type(method, data)
        locals_ = {}
        # fields of the enclosing component behave like locals in method bodies
        if caller and caller in types:
            locals_.update(types[caller].get("fields", {}))

        # collect parameter types
        params = method.child_by_field_name("parameters")
        if params is not None:
            for p in params.children:
                if p.type == "parameter":
                    ptype = p.child_by_field_name("type")
                    pname = p.child_by_field_name("name")
                    if ptype is not None and pname is not None:
                        locals_[txt(pname, data)] = strip_type(txt(ptype, data))

        for node in walk(body):
            # local declarations (explicit or `var`)
            if node.type == "local_declaration_statement":
                for decl in node.children:
                    if decl.type != "variable_declaration":
                        continue
                    dnode = decl.child_by_field_name("type")
                    declared = txt(dnode, data) if dnode is not None else None
                    for v in decl.children:
                        if v.type == "variable_declarator":
                            vname = v.child_by_field_name("name")
                            if vname is None:
                                continue
                            name = txt(vname, data)
                            if declared and declared != "var":
                                locals_[name] = strip_type(declared)
                            else:
                                init = None
                                seen_assign = False
                                for c in v.children:
                                    if c.type == "=":
                                        seen_assign = True
                                        continue
                                    if not seen_assign:
                                        continue
                                    if c.type in ("invocation_expression", "member_access_expression",
                                                  "object_creation_expression", "identifier",
                                                  "cast_expression", "parenthesized_expression",
                                                  "conditional_expression", "binary_expression"):
                                        init = c
                                        break
                                t = infer(init, data, locals_)
                                if t:
                                    locals_[name] = t

            # foreach over a collection of project zombies etc.
            elif node.type == "foreach_statement":
                vars_ = [c for c in node.children if c.type == "identifier"]
                if len(vars_) >= 2:
                    vname = txt(vars_[0], data)
                    coll = infer(vars_[1], data, locals_)
                    if coll:
                        locals_[vname] = coll

            # argument-type sanity for `Type.Member` accesses
            elif node.type == "member_access_expression":
                expr = node.child_by_field_name("expression")
                name_node = node.child_by_field_name("name")
                if expr is None or name_node is None:
                    continue
                line = node.start_point[0] + 1
                member = (txt(name_node, data).split("<")[0])
                if expr.type == "identifier":
                    owner_name = txt(expr, data)
                    if owner_name in types:
                        member_refs.append((file_rel, line, owner_name, member, caller))
                elif expr.type == "member_access_expression":
                    inner_expr = expr.child_by_field_name("expression")
                    inner_name = expr.child_by_field_name("name")
                    if (inner_expr is not None and inner_name is not None
                            and inner_expr.type == "identifier"
                            and txt(inner_name, data) == "Instance"):
                        owner_name = txt(inner_expr, data)
                        if owner_name in types:
                            member_refs.append((file_rel, line, owner_name, member, caller))
        # body-local member access on inferred locals
        for node in walk(body):
            if node.type != "member_access_expression":
                continue
            expr = node.child_by_field_name("expression")
            name_node = node.child_by_field_name("name")
            if expr is None or name_node is None or expr.type != "identifier":
                continue
            owner_name = txt(expr, data)
            owner_type = locals_.get(owner_name)
            if not owner_type or owner_type not in types:
                continue
            member = txt(name_node, data).split("<")[0]
            if member in UNITY_OBJECT_MEMBERS or member in OBJECT_MEMBERS:
                continue
            if any(member in types[t]["members"] for t in resolve_chain(owner_type)):
                vis = member_visibility(owner_type, member)
                if vis and vis != "public" and caller != owner_type:
                    problems.append(f"{file_rel}:{node.start_point[0] + 1}: "
                                    f"'{owner_name}.{member}' is {vis} on {owner_type}, "
                                    f"accessed from {caller or 'outside'}")
                continue
            problems.append(f"{file_rel}:{node.start_point[0] + 1}: "
                            f"'{owner_name}.{member}' — {owner_type} has no member '{member}'")


# method-body analysis: inferred locals must not call missing members
for rel, data, tree in sources:
    check(rel, data, tree)

# second pass: type references (constructed / component lookups)
for rel, data, tree in sources:
    for node in walk(tree.root_node):
        line = node.start_point[0] + 1
        if node.type == "object_creation_expression":
            tnode = node.child_by_field_name("type")
            if tnode is None:
                continue
            simple = strip_type(txt(tnode, data))
            if simple and simple[0].isupper() and simple not in types \
                    and simple not in KNOWN and simple not in TYPE_PARAMS and simple not in NESTED_OK:
                type_refs.append((rel, line, simple, "constructed"))
        elif node.type == "generic_name":
            first = next((c for c in node.children if c.type == "identifier"), None)
            gname = txt(first, data) if first else ""
            if gname in COMPONENT_LOOKUPS:
                for c in node.children:
                    if c.type == "type_argument_list":
                        for t in c.children:
                            if t.type in ("identifier", "qualified_name", "generic_name"):
                                simple = strip_type(txt(t, data))
                                if simple not in types and simple not in KNOWN \
                                        and simple not in TYPE_PARAMS:
                                    type_refs.append((rel, line, simple, f"{gname}<T>"))

for rel, line, name, why in type_refs:
    problems.append(f"{rel}:{line}: unknown type '{name}' ({why})")

for rel, line, owner, member, caller in member_refs:
    if member in OBJECT_MEMBERS or member in UNITY_OBJECT_MEMBERS:
        continue
    if not any(member in types[t]["members"] for t in resolve_chain(owner)):
        problems.append(f"{rel}:{line}: '{owner}.{member}' — {owner} has no member '{member}'")
        continue
    vis = member_visibility(owner, member)
    if vis and vis != "public" and caller != owner:
        problems.append(f"{rel}:{line}: '{owner}.{member}' is {vis} but accessed from {caller or 'outside'}")

uniq = sorted(set(problems))
print(f"indexed {len(types)} types; verified {len(member_refs)} static accesses, "
      f"{len(type_refs)} type references")
if uniq:
    print(f"\n{len(uniq)} unresolved reference(s):")
    for p in uniq:
        print("  -", p)
    sys.exit(1)
print("OK: all cross-file references resolve")
