"""
Eval: วัดว่าโมเดล output Mermaid ที่ "พาร์สผ่าน" (ตามกฎ src/mermaid/parse.ts) ได้กี่ %
เทียบ base vs fine-tuned บนชุด prompt ที่ไม่เคยเห็นตอนเทรน

รัน (หลังเทรนเสร็จ): iron-coach-th/.venv/bin/python model/eval.py
"""
import os
import re
import json
import gc
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
from peft import PeftModel

from build_dataset import validate, SYSTEM

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_ID = "Qwen/Qwen2.5-1.5B-Instruct"
ADAPTER = os.path.join(HERE, "output", "final_adapter")

# prompt ทดสอบ — หัวข้อ/โครงสร้างที่ไม่ได้อยู่ใน train ตรง ๆ
# ครึ่งแรก flowchart, ครึ่งหลังคุมชนิดอื่นด้วยคำใบ้ (ทดสอบว่าโมเดลสลับชนิดได้)
TESTS = [
    "ขั้นตอนจองโรงแรมออนไลน์",
    "ระบบยืม-คืนหนังสือห้องสมุด",
    "วิธีทำไข่เจียว",
    "ตรวจว่าเลขที่กรอกเป็นเลขคู่หรือคี่",
    "ขั้นตอนสมัครบัตรเครดิต ถ้ารายได้ไม่ถึงเกณฑ์ให้ปฏิเสธ",
    "กระบวนการเคลมประกันรถ",
    "เลือกขนาดเสื้อ S M หรือ L",
    "รดน้ำต้นไม้ทุกเช้าจนกว่าดินจะชุ่ม",
    "ขั้นตอนรีเซ็ตรหัสผ่านผ่านอีเมล",
    "flow การอนุมัติงบประมาณโครงการ",
    "ทำงานบ้านหลายอย่างพร้อมกันแล้วพัก",
    "ขั้นตอนเช็คอินสนามบิน",
    "วาด sequence diagram การจองตั๋วหนังผ่านแอป",
    "ขอ class diagram ของเครื่องใช้ไฟฟ้า ทีวี ตู้เย็น พัดลม",
    "วาด ER diagram ของระบบร้านเช่าหนังสือ",
    "ขอ state diagram สถานะการอ่านหนังสือ ยังไม่อ่าน กำลังอ่าน อ่านจบ",
    "วาด mindmap วางแผนออกกำลังกาย",
    "ขอ pie chart สัดส่วนการใช้พลังงานในบ้าน",
    "วาด gantt chart แผนสร้างบ้าน",
]

# header ของทุกชนิดไดอะแกรม — ใช้ตัด output ให้เหลือเฉพาะโค้ด Mermaid
MERMAID_HEADER = re.compile(
    r"(?im)^[ \t]*(flowchart|graph|sequenceDiagram|classDiagram|erDiagram|"
    r"stateDiagram-v2|stateDiagram|mindmap|pie|gantt|journey|gitGraph)\b"
)


def extract_mermaid(text: str) -> str:
    """ดึงบล็อก Mermaid ออกจากคำตอบ (รองรับทั้งมี/ไม่มี code fence, ทุกชนิด)."""
    fence = re.search(r"```(?:mermaid)?\s*(.*?)```", text, re.S)
    if fence:
        text = fence.group(1)
    m = MERMAID_HEADER.search(text)
    return text[m.start():].strip() if m else text.strip()


bnb = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                         bnb_4bit_compute_dtype=torch.bfloat16, bnb_4bit_use_double_quant=True)
tok = AutoTokenizer.from_pretrained(MODEL_ID)


def gen(model, prompt: str) -> str:
    msgs = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": prompt}]
    enc = tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt",
                                  return_dict=True).to(model.device)
    with torch.no_grad():
        out = model.generate(**enc, max_new_tokens=256, do_sample=False,
                             pad_token_id=tok.pad_token_id or tok.eos_token_id)
    return tok.decode(out[0][enc["input_ids"].shape[1]:], skip_special_tokens=True).strip()


def eval_model(name: str, adapter: str | None):
    print(f"\n>> โหลด {name} ...")
    model = AutoModelForCausalLM.from_pretrained(MODEL_ID, quantization_config=bnb,
                                                 device_map="auto", dtype=torch.bfloat16)
    if adapter:
        model = PeftModel.from_pretrained(model, adapter)
    model.eval()

    rows, passed = [], 0
    for p in TESTS:
        raw = gen(model, p)
        mmd = extract_mermaid(raw)
        try:
            dtype, count = validate(mmd)
            ok, detail = True, f"{dtype}: {count} หน่วย"
            passed += 1
        except ValueError as ex:
            ok, dtype, detail = False, "-", str(ex)
        rows.append({"prompt": p, "pass": ok, "type": dtype, "detail": detail, "mermaid": mmd, "raw": raw})
        print(f"   [{'✓' if ok else '✗'}] {p[:36]:38s} {detail}")

    del model
    gc.collect()
    torch.cuda.empty_cache()
    return rows, passed


def main() -> None:
    results = {}
    summary = {}
    configs = [("base", None), ("fine-tuned", ADAPTER)]
    for name, adapter in configs:
        if adapter and not os.path.isdir(adapter):
            print(f"(ข้าม {name}: ยังไม่มี adapter ที่ {adapter} — เทรนก่อน)")
            continue
        rows, passed = eval_model(name, adapter)
        results[name] = rows
        summary[name] = passed

    print("\n" + "=" * 60)
    print(f"parse-rate (จาก {len(TESTS)} prompt):")
    for name, passed in summary.items():
        print(f"   {name:12s} {passed}/{len(TESTS)}  ({100 * passed / len(TESTS):.0f}%)")
    print("=" * 60)

    with open(os.path.join(HERE, "eval_results.json"), "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)
    print("บันทึกคำตอบเต็มที่ model/eval_results.json")


if __name__ == "__main__":
    main()
