# 🤖 Flow Forge — โมเดล AI (เฟส 2)

เป้าหมาย: fine-tune โมเดลเล็ก ให้แปลง **prompt ภาษาไทย → Mermaid `flowchart`**
แล้วเสิร์ฟผ่าน HTTP ให้หน้าเว็บเรียกใช้ (`HttpProvider` ใน `src/ai/provider.ts`)

> ต่อยอดจากสาย fine-tuning เดิม (ดู `../../iron-coach-th/`) — QLoRA 4-bit บน GPU เล็ก

## 🔌 สัญญา (contract) ที่หน้าเว็บคาดหวัง

`HttpProvider` ยิง `POST <endpoint>` ด้วย body `{"prompt": "<ข้อความ>"}`
และคาดหวัง response `{"mermaid": "flowchart TD ..."}`

ฝั่ง frontend เปลี่ยนไปใช้โมเดลจริงได้ด้วยบรรทัดเดียว:

```ts
// src/ai/provider.ts
export const defaultProvider = new HttpProvider('http://localhost:8000/generate')
```

## 🧭 ขั้นตอน

1. **สร้าง dataset** — คู่ `(prompt ไทย, Mermaid)` รูปแบบ chat เหมือน iron-coach-th
   - เริ่มจาก `dataset/seed.jsonl` (ตัวอย่างมือ) → ขยายด้วยการสังเคราะห์ (แตกหัวข้อ/สลับทิศทาง TD↔LR/เพิ่มเงื่อนไข)
   - เคล็ดคุณภาพจากโปรเจกต์เดิม: **balance หมวด** (linear / เงื่อนไข / วน loop / หลายกิ่ง) อย่าให้หมวดใดมากเกิน
2. **เทรน** — คัดลอกสูตร QLoRA จาก `iron-coach-th/experiments/*/train.py` (bf16, LoRA r=16, SFTTrainer)
   - system prompt: *"คุณเป็นผู้ช่วยแปลงคำอธิบายกระบวนการภาษาไทยเป็นผัง Mermaid flowchart ตอบเป็นโค้ด Mermaid เท่านั้น"*
3. **ประเมิน** — วัดว่า output **พาร์สผ่าน** `src/mermaid/parse.ts` ได้กี่ %  + จำนวนโหนด/เส้นสมเหตุสมผล (rubric แบบ keyword เหมือน eval เดิม)
4. **เสิร์ฟ** — โหลด adapter แล้วเปิด endpoint (`serve.py` เป็นโครงเริ่มต้น)
5. **ต่อ frontend** — สลับ `defaultProvider` เป็น `HttpProvider`

## 📁 ไฟล์

- `dataset/seed.jsonl` — ตัวอย่างเริ่มต้น (chat format: system / user / assistant)
- `serve.py` — โครง HTTP server (stdlib, รันได้ทันทีแบบ echo) — เติมส่วนโหลดโมเดลตรง `TODO`

## ▶️ ลองเสิร์ฟ (ยังเป็น stub)

```bash
python model/serve.py           # ฟังที่ http://localhost:8000/generate
# ทดสอบ:
curl -s localhost:8000/generate -d '{"prompt":"สมัครสมาชิก แล้วยืนยันอีเมล แล้วเข้าสู่ระบบ"}'
```
