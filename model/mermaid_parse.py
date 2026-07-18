"""
แปลงโค้ด Mermaid → JSON มีโครงสร้าง (machine-readable) สำหรับให้ระบบอื่นเอาไปต่อยอด
โดยไม่ต้องพาร์ส Mermaid เอง.

ใช้ stdlib ล้วน (ไม่พึ่ง torch) → serve.py import ได้แม้ไม่มี ML stack.

สัญญา (contract) ของผลลัพธ์:
    { "type": "<ชนิด>", ...ฟิลด์เฉพาะชนิด... }

ชนิดที่รองรับและโครงสร้าง:
    flowchart : { direction, nodes:[{id,label,shape}], edges:[{from,to,label}] }
    state     : { nodes:[{id,label}], edges:[{from,to,label}] }        # [*] = จุดเริ่ม/จบ
    sequence  : { participants:[{id,label}], messages:[{from,to,text,arrow}] }
    class     : { classes:[{id,label,members:[]}], relations:[{from,to,type}] }
    er        : { entities:[str], relationships:[{left,right,leftCard,rightCard,label}] }
    pie       : { title, slices:[{label,value}] }
    gantt     : { title, sections:[{name, tasks:[{name,id,start,duration}]}] }
    mindmap   : { root:{label, children:[...]} }
    unknown   : { raw }

รัน (self-test): python model/mermaid_parse.py
"""
import re

# --- ตรวจชนิดจาก header (เรียง stateDiagram-v2 ก่อน state) -----------------
_HEADER = [
    (re.compile(r"^(flowchart|graph)\s+(TB|TD|BT|LR|RL)\b", re.I), "flowchart"),
    (re.compile(r"^(flowchart|graph)\b", re.I), "flowchart"),
    (re.compile(r"^sequenceDiagram\b"), "sequence"),
    (re.compile(r"^classDiagram\b"), "class"),
    (re.compile(r"^erDiagram\b"), "er"),
    (re.compile(r"^stateDiagram(-v2)?\b"), "state"),
    (re.compile(r"^mindmap\b"), "mindmap"),
    (re.compile(r"^pie\b"), "pie"),
    (re.compile(r"^gantt\b"), "gantt"),
    (re.compile(r"^journey\b"), "journey"),
]


def detect_type(code: str) -> str:
    for raw in code.split("\n"):
        line = raw.strip()
        if not line or line.startswith("%%"):
            continue
        for rx, name in _HEADER:
            if rx.match(line):
                return name
        return "unknown"
    return "unknown"


def _clean_lines(code: str) -> list[str]:
    """คืนบรรทัดเนื้อหา (ตัด comment %% และบรรทัดว่าง) — ไม่ strip ซ้ายเพื่อคง indent."""
    out = []
    for raw in code.split("\n"):
        line = re.sub(r"%%.*$", "", raw)
        if line.strip():
            out.append(line.rstrip())
    return out


def _unquote(s: str) -> str:
    s = s.strip()
    if len(s) >= 2 and s[0] in "\"'" and s[-1] == s[0]:
        s = s[1:-1]
    return s.strip()


# ---------------------------------------------------------------------------
# flowchart
# ---------------------------------------------------------------------------
_ID = re.compile(r"[A-Za-z0-9_]+")
# รูปทรง (เรียงแบบยาว/เฉพาะเจาะจงก่อน กันชนกับทรงสั้น)
_SHAPES = [
    ("circle", re.compile(r"\(\((?P<l>.*?)\)\)")),
    ("stadium", re.compile(r"\(\[(?P<l>.*?)\]\)")),
    ("subroutine", re.compile(r"\[\[(?P<l>.*?)\]\]")),
    ("cylinder", re.compile(r"\[\((?P<l>.*?)\)\]")),
    ("hexagon", re.compile(r"\{\{(?P<l>.*?)\}\}")),
    ("decision", re.compile(r"\{(?P<l>.*?)\}")),
    ("rounded", re.compile(r"\((?P<l>.*?)\)")),
    ("rect", re.compile(r"\[(?P<l>.*?)\]")),
]
_EDGE = re.compile(
    r"\s*(?P<arrow>-{2,}>|-\.->|\.-\.|={2,}>|-{3,}|={2,})\s*(?:\|(?P<label>[^|]*)\|)?\s*"
)
_DIRECTION = re.compile(r"^(?:flowchart|graph)\s+(TB|TD|BT|LR|RL)\b", re.I)


def _parse_flowchart(lines: list[str]) -> dict:
    direction = "TD"
    m = _DIRECTION.match(lines[0].strip())
    if m:
        direction = m.group(1).upper()

    nodes: dict[str, dict] = {}
    edges: list[dict] = []

    def touch(node_id: str, shape: str | None = None, label: str | None = None):
        n = nodes.setdefault(node_id, {"id": node_id, "label": node_id, "shape": "rect"})
        if label is not None:
            n["label"] = _unquote(label)
        if shape is not None:
            n["shape"] = shape

    for raw in lines[1:]:
        s = raw.strip()
        # ข้ามบรรทัด directive ที่ไม่ใช่โหนด (เช่น classDef/style/subgraph)
        if re.match(r"^(subgraph|end|style|classDef|class|linkStyle|direction)\b", s):
            continue
        pos = 0
        prev_id: str | None = None
        while pos < len(s):
            mid = _ID.match(s, pos)
            if not mid:
                break
            node_id = mid.group(0)
            pos = mid.end()
            # ทรง (ถ้ามี) ต่อท้าย id
            shape = None
            label = None
            for shp, rx in _SHAPES:
                sm = rx.match(s, pos)
                if sm:
                    shape, label, pos = shp, sm.group("l"), sm.end()
                    break
            touch(node_id, shape, label)
            # ลูกศรไปโหนดถัดไป?
            em = _EDGE.match(s, pos)
            if em and prev_id is None:
                edges.append({"from": node_id, "to": None,
                              "label": _unquote(em.group("label") or "") or None})
                prev_id = node_id
                pos = em.end()
            elif em:
                edges[-1]["to"] = node_id
                edges.append({"from": node_id, "to": None,
                              "label": _unquote(em.group("label") or "") or None})
                prev_id = node_id
                pos = em.end()
            else:
                if prev_id is not None and edges and edges[-1]["to"] is None:
                    edges[-1]["to"] = node_id
                prev_id = node_id
                # ถ้าไม่มีลูกศรต่อ ให้หยุดบรรทัดนี้
                if not _EDGE.match(s, pos):
                    break

    edges = [e for e in edges if e["to"] is not None]
    return {"direction": direction, "nodes": list(nodes.values()), "edges": edges}


# ---------------------------------------------------------------------------
# state
# ---------------------------------------------------------------------------
_STATE_EDGE = re.compile(r"^(?P<a>\[\*\]|[^\s:]+)\s*-->\s*(?P<b>\[\*\]|[^\s:]+)\s*(?::\s*(?P<l>.+))?$")


def _parse_state(lines: list[str]) -> dict:
    nodes: dict[str, dict] = {}
    edges: list[dict] = []

    def touch(sid: str):
        if sid != "[*]":
            nodes.setdefault(sid, {"id": sid, "label": sid})

    for raw in lines[1:]:
        s = raw.strip()
        m = _STATE_EDGE.match(s)
        if m:
            a, b = m.group("a"), m.group("b")
            touch(a)
            touch(b)
            edges.append({"from": a, "to": b, "label": (m.group("l") or "").strip() or None})
    return {"nodes": list(nodes.values()), "edges": edges}


# ---------------------------------------------------------------------------
# sequence
# ---------------------------------------------------------------------------
_PARTICIPANT = re.compile(r"^(?:participant|actor)\s+(?P<id>[^\s]+)(?:\s+as\s+(?P<label>.+))?$")
_MESSAGE = re.compile(r"^(?P<a>[^\s:>-]+)\s*(?P<arrow>-{1,2}>>?|-{1,2}x|--?\)|-{1,2}>)\s*(?P<b>[^\s:>-]+)\s*:\s*(?P<text>.+)$")


def _parse_sequence(lines: list[str]) -> dict:
    parts: dict[str, dict] = {}
    messages: list[dict] = []

    def touch(pid: str):
        parts.setdefault(pid, {"id": pid, "label": pid})

    for raw in lines[1:]:
        s = raw.strip()
        p = _PARTICIPANT.match(s)
        if p:
            pid = p.group("id")
            parts[pid] = {"id": pid, "label": (p.group("label") or pid).strip()}
            continue
        m = _MESSAGE.match(s)
        if m:
            touch(m.group("a"))
            touch(m.group("b"))
            messages.append({
                "from": m.group("a"), "to": m.group("b"),
                "text": m.group("text").strip(), "arrow": m.group("arrow"),
            })
    return {"participants": list(parts.values()), "messages": messages}


# ---------------------------------------------------------------------------
# class
# ---------------------------------------------------------------------------
_CLASS_DECL = re.compile(r"^class\s+(?P<id>[A-Za-z_]\w*)\s*(?:\[(?P<label>.*?)\])?\s*\{?")
_REL = re.compile(r"^(?P<a>[A-Za-z_]\w*)\s*(?P<rel><\|--|--\|>|\*--|o--|<--|-->|\.\.>|<\.\.|--)\s*(?P<b>[A-Za-z_]\w*)\s*(?::\s*(?P<label>.+))?$")


def _parse_class(lines: list[str]) -> dict:
    classes: dict[str, dict] = {}
    relations: list[dict] = []
    current: str | None = None

    def touch(cid: str, label: str | None = None):
        c = classes.setdefault(cid, {"id": cid, "label": cid, "members": []})
        if label:
            c["label"] = _unquote(label)
        return c

    for raw in lines[1:]:
        s = raw.strip()
        if s == "}":
            current = None
            continue
        d = _CLASS_DECL.match(s)
        if d:
            touch(d.group("id"), d.group("label"))
            current = d.group("id") if s.rstrip().endswith("{") else None
            continue
        r = _REL.match(s)
        if r:
            touch(r.group("a"))
            touch(r.group("b"))
            relations.append({"from": r.group("a"), "to": r.group("b"),
                              "type": r.group("rel"),
                              "label": (r.group("label") or "").strip() or None})
            continue
        if current and s:  # บรรทัดสมาชิกภายใน { }
            classes[current]["members"].append(s)
    return {"classes": list(classes.values()), "relations": relations}


# ---------------------------------------------------------------------------
# er
# ---------------------------------------------------------------------------
_ER = re.compile(r"^(?P<a>[^\s]+)\s+(?P<lc>[|}o{][|}o{]?)(?P<line>--|\.\.)(?P<rc>[|}o{][|}o{]?)\s+(?P<b>[^\s:]+)\s*:\s*(?P<label>.+)$")


def _parse_er(lines: list[str]) -> dict:
    entities: list[str] = []
    rels: list[dict] = []

    def touch(name: str):
        if name not in entities:
            entities.append(name)

    for raw in lines[1:]:
        s = raw.strip()
        m = _ER.match(s)
        if m:
            touch(m.group("a"))
            touch(m.group("b"))
            rels.append({
                "left": m.group("a"), "right": m.group("b"),
                "leftCard": m.group("lc"), "rightCard": m.group("rc"),
                "label": m.group("label").strip(),
            })
    return {"entities": entities, "relationships": rels}


# ---------------------------------------------------------------------------
# pie
# ---------------------------------------------------------------------------
_PIE_SLICE = re.compile(r'^"(?P<label>[^"]+)"\s*:\s*(?P<value>[0-9]+(?:\.[0-9]+)?)\s*$')


def _parse_pie(lines: list[str]) -> dict:
    title = None
    slices = []
    for raw in lines[1:]:
        s = raw.strip()
        if s.lower().startswith("title "):
            title = s[6:].strip()
            continue
        m = _PIE_SLICE.match(s)
        if m:
            slices.append({"label": m.group("label"), "value": float(m.group("value"))})
    return {"title": title, "slices": slices}


# ---------------------------------------------------------------------------
# gantt
# ---------------------------------------------------------------------------
_TASK = re.compile(r"^(?P<name>.+?)\s*:\s*(?P<rest>.+)$")


def _parse_gantt(lines: list[str]) -> dict:
    title = None
    sections: list[dict] = []
    cur = {"name": None, "tasks": []}

    def flush():
        if cur["tasks"] or cur["name"] is not None:
            sections.append({"name": cur["name"], "tasks": list(cur["tasks"])})

    for raw in lines[1:]:
        s = raw.strip()
        low = s.lower()
        if low.startswith("title "):
            title = s[6:].strip()
            continue
        if low.startswith(("dateformat", "axisformat", "excludes", "todaymarker", "tickinterval")):
            continue
        if low.startswith("section "):
            flush()
            cur = {"name": s[8:].strip(), "tasks": []}
            continue
        m = _TASK.match(s)
        if m:
            parts = [p.strip() for p in m.group("rest").split(",")]
            # รูปแบบ: [สถานะ/แท็ก]?, id?, start, duration — เก็บดิบไว้เป็น meta ด้วย
            task = {"name": m.group("name").strip(), "meta": parts}
            # เดา id / start / duration แบบหลวม ๆ
            tokens = parts[:]
            if tokens and re.match(r"^(done|active|crit|milestone)$", tokens[0], re.I):
                task["status"] = tokens.pop(0)
            if len(tokens) >= 3:
                task["id"], task["start"], task["duration"] = tokens[0], tokens[1], tokens[2]
            elif len(tokens) == 2:
                task["start"], task["duration"] = tokens[0], tokens[1]
            cur["tasks"].append(task)
    flush()
    return {"title": title, "sections": sections}


# ---------------------------------------------------------------------------
# mindmap (indent-based tree)
# ---------------------------------------------------------------------------
_MM_LABEL = re.compile(r"^(?P<label>.+?)(?:\(\((?P<round>.*?)\)\)|\[(?P<sq>.*?)\]|\((?P<par>.*?)\))?\s*$")


def _mm_clean(text: str) -> str:
    t = text.strip()
    m = re.match(r"^(.*?)(?:\(\((.*?)\)\)|\[(.*?)\]|\((.*?)\))\s*$", t)
    if m:
        inner = m.group(2) or m.group(3) or m.group(4)
        if inner is not None:
            return inner.strip()
    return t


def _parse_mindmap(lines: list[str]) -> dict:
    # ใช้ระดับ indent สร้าง tree
    body = lines[1:]
    root = None
    stack: list[tuple[int, dict]] = []
    for raw in body:
        indent = len(raw) - len(raw.lstrip(" "))
        label = _mm_clean(raw)
        if not label:
            continue
        node = {"label": label, "children": []}
        if root is None:
            root = node
            stack = [(indent, node)]
            continue
        while stack and indent <= stack[-1][0]:
            stack.pop()
        if stack:
            stack[-1][1]["children"].append(node)
        stack.append((indent, node))
    return {"root": root or {"label": "", "children": []}}


# ---------------------------------------------------------------------------
# dispatcher
# ---------------------------------------------------------------------------
_PARSERS = {
    "flowchart": _parse_flowchart,
    "state": _parse_state,
    "sequence": _parse_sequence,
    "class": _parse_class,
    "er": _parse_er,
    "pie": _parse_pie,
    "gantt": _parse_gantt,
    "mindmap": _parse_mindmap,
}


def parse(code: str) -> dict:
    """แปลงโค้ด Mermaid → dict มีโครงสร้าง (พร้อม field 'type')."""
    dtype = detect_type(code)
    lines = _clean_lines(code)
    if not lines or dtype not in _PARSERS:
        return {"type": dtype, "raw": code.strip()}
    try:
        result = _PARSERS[dtype](lines)
    except Exception as e:  # กันพัง — คืน raw แทนที่จะโยน
        return {"type": dtype, "raw": code.strip(), "error": str(e)}
    result["type"] = dtype
    return result


# ---------------------------------------------------------------------------
if __name__ == "__main__":
    import json

    SAMPLES = {
        "flowchart": 'flowchart TD\n    A(("เริ่ม")) --> B("รับออเดอร์")\n    B --> C{"มีของ?"}\n    C -->|มี| D("ทำอาหาร")\n    C -->|ไม่มี| E("แจ้งลูกค้า")',
        "sequence": "sequenceDiagram\n    participant C as ลูกค้า\n    participant A as แอป\n    C->>A: สั่งอาหาร\n    A-->>C: ยืนยัน",
        "class": 'classDiagram\n    class Animal["สัตว์"] {\n      +ชื่อ\n      +กิน()\n    }\n    Animal <|-- Dog',
        "er": "erDiagram\n    ลูกค้า ||--o{ ออเดอร์ : สั่ง",
        "state": "stateDiagram-v2\n    [*] --> รอ\n    รอ --> เสร็จ: จ่ายเงิน\n    เสร็จ --> [*]",
        "pie": 'pie showData\n    title ยอดขาย\n    "อาหาร" : 45\n    "ดื่ม" : 55',
        "gantt": "gantt\n    title แผน\n    dateFormat YYYY-MM-DD\n    section ทำ\n    งาน A :a1, 2024-01-01, 7d",
        "mindmap": "mindmap\n  root((แผน))\n    เดินทาง\n      ตั๋ว\n    ที่พัก",
    }
    for name, code in SAMPLES.items():
        out = parse(code)
        print(f"\n=== {name} → type={out['type']} ===")
        print(json.dumps(out, ensure_ascii=False, indent=2))
