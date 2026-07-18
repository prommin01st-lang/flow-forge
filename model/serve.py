"""
โครง HTTP server สำหรับเสิร์ฟโมเดล prompt→Mermaid (เฟส 2).

ตอนนี้เป็น *stub* — รันได้ทันทีด้วย Python stdlib (ไม่ต้องลงอะไร) และตอบ Mermaid
แบบ echo เชิงเส้น เพื่อทดสอบว่า frontend (HttpProvider) ต่อได้ก่อนมีโมเดลจริง

เมื่อ fine-tune เสร็จ: เติมส่วน `load_model()` + `generate()` ตรง TODO
(โหลด base + LoRA adapter เหมือน iron-coach-th/eval/run_eval.py)

รัน:  python model/serve.py            # http://localhost:8000/generate
ทดสอบ: curl -s localhost:8000/generate -d '{"prompt":"A แล้ว B แล้ว C"}'
"""
import json
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from mermaid_parse import parse  # แปลง Mermaid → JSON (stdlib ล้วน)

HOST, PORT = "0.0.0.0", 8000

# ต้องตรงกับ SYSTEM ใน build_dataset.py แบบ byte-identical (eval.py import จากที่นั่น)
SYSTEM = (
    "คุณเป็นผู้ช่วยแปลงคำอธิบายภาษาไทยเป็นไดอะแกรม Mermaid "
    "เลือกชนิดไดอะแกรมให้เหมาะกับเนื้อหา "
    "(flowchart, sequenceDiagram, classDiagram, erDiagram, stateDiagram-v2, mindmap, pie, gantt) "
    "ตอบเป็นโค้ด Mermaid เท่านั้น "
    "ข้อความในไดอะแกรมให้ใช้ภาษาไทยเป็นหลัก "
    "ห้ามใช้ภาษาจีนหรือตัวอักษรต่างประเทศอื่น และห้ามแปลข้อความทั้งประโยคเป็นภาษาอังกฤษ "
    "(ใช้คำทับศัพท์อังกฤษเฉพาะศัพท์เทคนิคที่จำเป็น)"
)

# header ของทุกชนิดไดอะแกรมที่รองรับ — ใช้ตัด output ให้เหลือเฉพาะโค้ด Mermaid
MERMAID_HEADER = re.compile(
    r"(?im)^[ \t]*(flowchart|graph|sequenceDiagram|classDiagram|erDiagram|"
    r"stateDiagram-v2|stateDiagram|mindmap|pie|gantt|journey|gitGraph)\b"
)

# อักษรจีน/ญี่ปุ่น/fullwidth — กัน language leakage หลุดใน label (พบมากในชนิด sparse)
CJK = re.compile(r"[　-〿぀-ヿ㐀-䶿一-鿿＀-￯]")
# ย้ำห้ามภาษาต่างประเทศ — ใช้ต่อท้าย prompt ตอน regenerate เมื่อรอบแรกมี CJK หลุด
_RETRY_HINT = " (สำคัญมาก: ใช้ภาษาไทยล้วนในทุก label ห้ามมีอักษรจีนหรือญี่ปุ่นเด็ดขาด)"


def strip_cjk(code: str) -> str:
    """ตัดอักษร CJK ทิ้ง (safety net รอบสุดท้าย). CJK มักติดกับข้อความไทยไม่มีเว้นวรรค
    ตัดแล้วเหลือไทยล้วน — คง indentation ต้นบรรทัดไว้เพื่อไม่ให้ผัง Mermaid พัง."""
    out = []
    for line in code.split("\n"):
        indent = line[: len(line) - len(line.lstrip())]   # เก็บการเยื้องต้นบรรทัดไว้
        body = re.sub(r"[ \t]{2,}", " ", CJK.sub("", line.lstrip()))
        out.append(indent + body)
    return "\n".join(out)

_MODEL = None  # ตั้งเป็นโมเดลจริงใน load_model()


def load_model():
    """โหลด base + LoRA adapter → คืน callable(prompt)->mermaid.

    ถ้ายังไม่มี adapter (ยังไม่ได้เทรน) หรือ import ไม่ได้ → คืน None แล้ว fall back
    ไปที่ mock_generate. เมื่อเทรนเสร็จ (model/output/final_adapter) จะใช้โมเดลจริงเอง.
    """
    import os

    if os.environ.get("FF_FORCE_MOCK"):  # บังคับ mock (เทสต์ endpoint โดยไม่โหลดโมเดล/ไม่กิน VRAM)
        print(">> FF_FORCE_MOCK — ใช้ mock แทนโมเดลจริง")
        return None

    here = os.path.dirname(os.path.abspath(__file__))
    adapter = os.path.join(here, "output", "final_adapter")
    if not os.path.isdir(adapter):
        return None
    try:
        import re
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
        from peft import PeftModel
    except ImportError:
        print(">> ไม่พบ torch/transformers — ใช้ mock แทน (รันใน venv ที่มี stack เทรน)")
        return None

    model_id = "Qwen/Qwen2.5-1.5B-Instruct"
    bnb = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                             bnb_4bit_compute_dtype=torch.bfloat16, bnb_4bit_use_double_quant=True)
    tok = AutoTokenizer.from_pretrained(model_id)
    model = AutoModelForCausalLM.from_pretrained(model_id, quantization_config=bnb,
                                                 device_map="auto", dtype=torch.bfloat16)
    model = PeftModel.from_pretrained(model, adapter).eval()

    def _extract(text: str) -> str:
        fence = re.search(r"```(?:mermaid)?\s*(.*?)```", text, re.S)
        if fence:
            text = fence.group(1)
        m = MERMAID_HEADER.search(text)
        return text[m.start():].strip() if m else text.strip()

    def _run(prompt: str) -> str:
        msgs = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": prompt}]
        enc = tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt",
                                      return_dict=True).to(model.device)
        with torch.no_grad():
            out = model.generate(**enc, max_new_tokens=256, do_sample=False,
                                 pad_token_id=tok.pad_token_id or tok.eos_token_id)
        text = tok.decode(out[0][enc["input_ids"].shape[1]:], skip_special_tokens=True)
        return _extract(text)

    def generate_fn(prompt: str) -> str:
        # CJK guard: language leakage tail (พบมากใน sequence/mindmap) — โครงสร้างถูก
        # แต่มีอักษรจีน/ญี่ปุ่นหลุดใน label ไม่กี่ตัว
        code = _run(prompt)
        if CJK.search(code):
            code = _run(prompt + _RETRY_HINT)   # 1) regenerate พร้อมย้ำห้ามภาษาต่างประเทศ
        if CJK.search(code):
            code = strip_cjk(code)              # 2) ยังหลุด → ตัด CJK ทิ้ง (คงโครงสร้างไทยไว้)
        return code

    return generate_fn


def mock_generate(prompt: str) -> str:
    """Fallback แบบ offline: แตก prompt เป็นสเต็ปแล้วต่อเป็น flow เชิงเส้น."""
    steps = [
        re.sub(r"^\s*\d+[.)]\s*", "", s).strip()
        for s in re.split(r"\n|->|→|,|;|แล้ว|จากนั้น|ต่อด้วย", prompt)
    ]
    steps = [s for s in steps if s][:12]
    lines = ["flowchart TD"]
    if not steps:
        return "flowchart TD\n    A((\"เริ่ม\")) --> B(\"...\")"
    for i, label in enumerate(steps):
        shape = f'(("{label}"))' if i == 0 else f'("{label}")'
        if i == 0:
            lines.append(f"    N{i}{shape}")
        else:
            lines.append(f"    N{i - 1} --> N{i}{shape}")
    return "\n".join(lines)


def generate(prompt: str) -> str:
    if _MODEL is not None:
        return _MODEL(prompt)
    return mock_generate(prompt)


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):  # CORS preflight
        self._send(204, {})

    def do_POST(self):
        path = self.path.rstrip("/") or "/generate"
        if path not in ("/generate", "/parse"):
            self._send(404, {"error": "not found"})
            return
        try:
            n = int(self.headers.get("Content-Length", 0))
            data = json.loads(self.rfile.read(n) or b"{}")
        except Exception as e:
            self._send(400, {"error": f"bad request: {e}"})
            return

        if path == "/parse":
            # ระบบอื่นที่มีโค้ด Mermaid อยู่แล้ว → ขอ JSON โครงสร้างตรง ๆ
            code = str(data.get("mermaid") or data.get("source") or "")
            self._send(200, {"diagram": parse(code)})
            return

        # /generate: prompt → โค้ด Mermaid + JSON โครงสร้าง (เผื่อระบบอื่นเอาไปต่อยอด)
        prompt = str(data.get("prompt", "")).strip()
        code = generate(prompt)
        self._send(200, {"mermaid": code, "diagram": parse(code)})

    def log_message(self, *args):  # keep console quiet
        pass


if __name__ == "__main__":
    _MODEL = load_model()
    kind = "โมเดลจริง" if _MODEL else "mock (stub)"
    print(f">> Flow Forge model server [{kind}] → http://{HOST}:{PORT}")
    print(f"   POST /generate {{prompt}}  → {{mermaid, diagram}}")
    print(f"   POST /parse    {{mermaid}} → {{diagram}}")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
