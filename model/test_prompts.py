"""
Harness ทดสอบ prompt หลายรูปแบบแบบครอบคลุม → วัดคุณภาพ output ของโมเดล fine-tuned

ครอบคลุม 4 แกน:
  A. สำนวนการสั่ง (phrasing): สั่งตรง / ลูกศร / เล่าเป็นเรื่อง / คำถาม / ลิสต์ / กันเอง /
     ปนอังกฤษ / สั้นมาก / ยาวหลายสเต็ป
  B. โครงสร้าง flow (logic): linear / conditional / loop / multi-branch / parallel / mixed
  C. ชนิดไดอะแกรม (type cue): sequence / class / er / state / mindmap / pie / gantt
  D. edge cases: ไม่มีคำใบ้ (ควร default flowchart) / นอกโดเมน (เช็คภาษาหลุด)

วัดต่อ prompt: พาร์สผ่านไหม, ได้ชนิดอะไร (ตรง cue ไหม), ภาษาสะอาดไหม (ไม่มีจีน/ไม่อังกฤษล้วน)

รัน (หลังเทรนเสร็จ): iron-coach-th/.venv/bin/python model/test_prompts.py
ต้องมี model/output/final_adapter. ออก: model/test_prompts_results.json
"""
import os
import re
import json
import gc
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
from peft import PeftModel

from build_dataset import validate, SYSTEM
from mermaid_parse import parse

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_ID = "Qwen/Qwen2.5-1.5B-Instruct"
ADAPTER = os.path.join(HERE, "output", "final_adapter")

MERMAID_HEADER = re.compile(
    r"(?im)^[ \t]*(flowchart|graph|sequenceDiagram|classDiagram|erDiagram|"
    r"stateDiagram-v2|stateDiagram|mindmap|pie|gantt|journey|gitGraph)\b"
)
CJK = re.compile(r"[　-〿぀-ヿ㐀-䶿一-鿿＀-￯]")
THAI = re.compile(r"[฀-๿]")
LATIN_WORD = re.compile(r"[A-Za-z]{2,}")

# (prompt, แกน, ชนิดที่คาดหวัง | None ถ้าเป็น flowchart/ไม่เจาะจง)
TESTS = [
    # --- A. สำนวนการสั่ง ---
    ("A:สั่งตรง", "วาด flowchart การสมัครสมาชิกเว็บไซต์", "flowchart"),
    ("A:ลูกศร", "รับของ → ตรวจเช็ค → แพ็ก → ส่ง", "flowchart"),
    ("A:เล่าเรื่อง", "ลูกค้าเดินเข้าร้าน พนักงานรับออเดอร์ ครัวทำอาหาร แล้วเสิร์ฟให้ลูกค้า", "flowchart"),
    ("A:คำถาม", "ขั้นตอนการยืมหนังสือห้องสมุดมีอะไรบ้าง", "flowchart"),
    ("A:ลิสต์เลข", "1. กรอกใบสมัคร 2. สัมภาษณ์ 3. แจ้งผล", "flowchart"),
    ("A:กันเอง", "เออ อยากได้ผังตอนลูกค้าสั่งของออนไลน์อะ", "flowchart"),
    ("A:ปนอังกฤษ", "flow การ deploy code ขึ้น production", "flowchart"),
    ("A:สั้นมาก", "ล้างรถ", "flowchart"),
    ("A:ยาวหลายสเต็ป",
     "ตื่นนอน อาบน้ำ แต่งตัว กินข้าว เดินทางไปทำงาน ประชุม ทำงาน พักเที่ยง ทำงานต่อ เลิกงาน กลับบ้าน", "flowchart"),

    # --- B. โครงสร้าง flow ---
    ("B:conditional", "ตรวจรหัสผ่าน ถ้าถูกให้เข้าระบบ ถ้าผิดให้แจ้งเตือน", "flowchart"),
    ("B:loop", "กรอกฟอร์ม ถ้าข้อมูลไม่ครบให้กรอกใหม่จนกว่าจะครบ", "flowchart"),
    ("B:multibranch", "จัดส่งพัสดุ เลือกได้แบบธรรมดา ด่วน หรือรับเอง", "flowchart"),
    ("B:parallel", "ทำ build และ test พร้อมกัน เสร็จทั้งคู่แล้วค่อย deploy", "flowchart"),
    ("B:mixed", "รับเรื่องร้องเรียน ถ้าซับซ้อนส่งต่อทีมเทคนิค แก้แล้วถามลูกค้าพอใจไหม ถ้าไม่วนกลับไปแก้", "flowchart"),

    # --- C. ชนิดไดอะแกรม (type cue) ---
    ("C:sequence", "sequence diagram การจองตั๋วหนังผ่านแอป", "sequence"),
    ("C:sequence2", "ลำดับการสื่อสารระหว่างผู้ใช้ แอป และธนาคาร ตอนโอนเงิน", "sequence"),
    ("C:class", "class diagram ของเครื่องใช้ไฟฟ้า ทีวี ตู้เย็น พัดลม", "class"),
    ("C:er", "ER diagram ของระบบร้านเช่าหนังสือ", "er"),
    ("C:state", "state diagram สถานะการอ่านหนังสือ ยังไม่อ่าน กำลังอ่าน อ่านจบ", "state"),
    ("C:mindmap", "มายด์แมปการวางแผนออกกำลังกาย", "mindmap"),
    ("C:pie", "pie chart สัดส่วนการใช้พลังงานในบ้าน", "pie"),
    ("C:gantt", "gantt chart แผนสร้างบ้าน", "gantt"),

    # --- D. edge cases ---
    ("D:ไม่มีคำใบ้", "การทำแกงเขียวหวานไก่", "flowchart"),          # ควร default flowchart
    ("D:นอกโดเมน1", "ขั้นตอนการปลูกต้นไม้ในกระถาง", "flowchart"),   # เช็คภาษาหลุด
    ("D:นอกโดเมน2", "วิธีเลี้ยงแมวให้มีความสุข", "flowchart"),
    ("D:นอกโดเมน3", "ขั้นตอนการเปลี่ยนยางรถยนต์", "flowchart"),
]


def extract(text: str) -> str:
    fence = re.search(r"```(?:mermaid)?\s*(.*?)```", text, re.S)
    if fence:
        text = fence.group(1)
    m = MERMAID_HEADER.search(text)
    return text[m.start():].strip() if m else text.strip()


# คีย์เชิงโครงสร้าง (id/arrow/date ฯลฯ) — ไม่ใช่ข้อความที่ผู้ใช้อ่าน จึงข้ามตอนเช็คภาษา
_STRUCT_KEYS = {"id", "from", "to", "type", "arrow", "shape", "direction",
                "leftCard", "rightCard", "start", "duration", "status", "meta"}


def _collect_labels(obj) -> list[str]:
    """ดึงเฉพาะข้อความที่ผู้ใช้อ่าน (label/text/name/title/entities/members) ออกมา."""
    out: list[str] = []
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in _STRUCT_KEYS:
                continue
            out += _collect_labels(v)
    elif isinstance(obj, list):
        for v in obj:
            out += _collect_labels(v)
    elif isinstance(obj, str):
        out.append(obj)
    return out


def lang_flag(code: str) -> str:
    """ตรวจภาษาเฉพาะ 'label' (ไม่นับ keyword/id ของ Mermaid): ok / cjk / en-only.

    ok = มีไทยเป็นหลัก (อนุญาตทับศัพท์อังกฤษปนได้) และไม่มีอักษรจีน
    """
    labels = " ".join(_collect_labels(parse(code)))
    if CJK.search(labels):
        return "cjk"
    thai = len(THAI.findall(labels))
    latin = len("".join(LATIN_WORD.findall(labels)))
    if thai == 0 and latin > 0:
        return "en-only"
    return "ok"


bnb = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                         bnb_4bit_compute_dtype=torch.bfloat16, bnb_4bit_use_double_quant=True)
tok = AutoTokenizer.from_pretrained(MODEL_ID)


def gen(model, prompt: str) -> str:
    msgs = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": prompt}]
    enc = tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt",
                                  return_dict=True).to(model.device)
    with torch.no_grad():
        out = model.generate(**enc, max_new_tokens=320, do_sample=False,
                             pad_token_id=tok.pad_token_id or tok.eos_token_id)
    return tok.decode(out[0][enc["input_ids"].shape[1]:], skip_special_tokens=True).strip()


def main() -> None:
    if not os.path.isdir(ADAPTER):
        raise SystemExit(f"ไม่พบ adapter ที่ {ADAPTER} — เทรนก่อน")

    print(">> โหลดโมเดล fine-tuned ...")
    model = AutoModelForCausalLM.from_pretrained(MODEL_ID, quantization_config=bnb,
                                                 device_map="auto", dtype=torch.bfloat16)
    model = PeftModel.from_pretrained(model, ADAPTER).eval()

    rows = []
    n_parse = n_type = n_lang = n_typed = 0
    for tag, prompt, expect in TESTS:
        raw = gen(model, prompt)
        mmd = extract(raw)
        try:
            dtype, count = validate(mmd)
            ok = True
        except ValueError as ex:
            dtype, count, ok = "-", 0, False
        lang = lang_flag(mmd)
        type_match = (dtype == expect)
        n_parse += ok
        n_lang += (lang == "ok")
        if expect:
            n_typed += 1
            n_type += type_match
        mark = "✓" if ok else "✗"
        tmark = "✓" if type_match else f"✗→{dtype}"
        print(f"  [{mark}] {tag:16s} type={tmark:12s} lang={lang:8s} {count}u  | {prompt[:32]}")
        rows.append({"tag": tag, "prompt": prompt, "expect": expect, "parse": ok,
                     "type": dtype, "type_match": type_match, "lang": lang,
                     "count": count, "mermaid": mmd, "raw": raw})

    del model
    gc.collect()
    torch.cuda.empty_cache()

    N = len(TESTS)
    print("\n" + "=" * 62)
    print(f"  พาร์สผ่าน      {n_parse}/{N}  ({100*n_parse/N:.0f}%)")
    print(f"  ชนิดตรง cue    {n_type}/{n_typed}  ({100*n_type/max(n_typed,1):.0f}%)")
    print(f"  ภาษาสะอาด      {n_lang}/{N}  ({100*n_lang/N:.0f}%)  (ok = ไทยเป็นหลัก ไม่มีจีน)")
    print("=" * 62)

    with open(os.path.join(HERE, "test_prompts_results.json"), "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False, indent=2)
    print("บันทึกผลเต็มที่ model/test_prompts_results.json")


if __name__ == "__main__":
    main()
