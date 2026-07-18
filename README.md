# 🌸 Flow Forge

โปรแกรมวาด **ไดอะแกรม Mermaid หลายชนิด** แบบ 2D โทนสี pastel นุ่มตา
พิมพ์โค้ดเอง เลือกเทมเพลต หรือให้ **AI ตัวเล็ก (fine-tune เอง)** ช่วยวาดจาก prompt ภาษาไทย
เรนเดอร์ด้วย **mermaid.js** โดยตรง — รองรับ flowchart, sequence, class, ER, state, mindmap, pie, gantt

[![status](https://img.shields.io/badge/phase-2%20(AI%20model)-e8dcff)](https://github.com/prommin01st-lang/flow-forge)
[![🤗 Model](https://img.shields.io/badge/🤗%20Hugging%20Face-flow--forge--mermaid--th-ffcc4d)](https://huggingface.co/Petanque/flow-forge-mermaid-th)
[![base](https://img.shields.io/badge/base-Qwen2.5--1.5B--Instruct-b39aea)](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct)

> 🤗 **โมเดล fine-tuned อยู่บน Hugging Face:** [`Petanque/flow-forge-mermaid-th`](https://huggingface.co/Petanque/flow-forge-mermaid-th) — LoRA adapter (Thai prompt → Mermaid, 8 ชนิด) วิธีโหลด/ใช้ดูใน model card

## ✨ ความสามารถ

- **8 ชนิดไดอะแกรม** — flowchart · sequence · class · ER · state · mindmap · pie · gantt (mermaid.js เรนเดอร์ให้ทั้งหมด)
- **แก้แบบ text-first** — โค้ด Mermaid คือ single source of truth; พิมพ์แล้วพรีวิว SVG อัปเดตสด (debounce, คง SVG ตัวล่าสุดเมื่อ syntax ผิด + โชว์แถบ error)
- **เทมเพลตต่อชนิด** — กดปุ่มเพื่อเริ่มจากตัวอย่างภาษาไทย ไม่ต้องจำ syntax; ชนิดที่แสดงอยู่ถูกไฮไลต์
- **ผู้ช่วย AI** — อธิบายเป็นภาษาไทย → ได้โค้ด Mermaid; โมเดลเลือกชนิดไดอะแกรมตามคำใบ้ (เช่น "pie chart สัดส่วน…", "sequence การสื่อสาร…") ถ้าไม่มีคำใบ้ = flowchart
- **พรีวิว 2D** — pan (ลาก) / zoom (สกรอลล์) + badge บอกชนิดไดอะแกรม, พื้นหลัง dot-grid พาสเทล

> **AI สร้างได้กี่ชนิด?** โมเดลเทรนบน dataset ที่มีทั้ง 8 ชนิด — flowchart แม่นสุด (ข้อมูลเยอะสุด) ส่วนชนิดอื่นสร้างได้เมื่อ prompt มีคำใบ้ชนิดชัดเจน สำหรับงานที่ต้องเป๊ะ แนะนำเริ่มจากเทมเพลตแล้วแก้โค้ดต่อ

## 🚀 เริ่มใช้งาน

```bash
npm install

./dev.sh           # ⭐ รันทั้ง AI (:8000) + frontend (:5173) พร้อมกัน — Ctrl+C ปิดทั้งคู่
./dev.sh --mock    # รันเฉพาะ frontend (ไม่โหลดโมเดล) — AI จะใช้ MockProvider

npm run dev        # frontend อย่างเดียว → http://localhost:5173
npm run build      # ตรวจ type (tsc -b) + build production
npm run lint       # oxlint
```

`dev.sh` เช็คของให้ก่อนรัน (venv, adapter, พอร์ตว่าง), รอจนโมเดลพร้อมจริงค่อยเปิด frontend,
สตรีม log ทั้งสองฝั่ง (`logs/model.log`, `logs/web.log`) และปิดให้หมดจดในทีเดียว
— ต้องปิดก่อนเทรนโมเดล เพราะตอนเทรนใช้ VRAM เกือบเต็ม 6GB

## 🗂️ สถาปัตยกรรม

```
src/
├── store/docStore.ts      # Zustand — ฟิลด์เดียว `source` (โค้ด Mermaid) = single source of truth
├── templates.ts           # เทมเพลตตั้งต้นต่อชนิด + detectDiagram() (อ่าน header → ชนิด)
├── theme/
│   ├── palette.ts         # แหล่งสี pastel เดียว
│   └── mermaidTheme.ts    # themeVariables พาสเทลของ mermaid + initMermaid() (theme:'base')
├── mermaid/MermaidView.tsx# เรนเดอร์ source → SVG (mermaid.parse → render), pan/zoom, keep-last-good
├── ai/provider.ts         # FlowProvider (seam): FallbackProvider(HttpProvider → MockProvider)
├── ui/                    # AIPanel · TemplateBar · CodePanel (คอลัมน์ควบคุมซ้าย)
└── App.tsx                # เลย์เอาต์: sidebar ควบคุม + พรีวิว MermaidView
```

**หลักการออกแบบสำคัญ**

- **โค้ด Mermaid เป็น single source of truth** ใน `docStore.source` — editor, พรีวิว, และ AI อ่าน/เขียนที่เดียว ไม่มีกราฟกลางแยกอีกชั้น (mermaid.js พาร์สเองหมด)
- **สีมาจากที่เดียว** — `theme/palette.ts` ป้อนทั้ง CSS variables (`index.css`) และ `mermaidTheme.ts` ให้ทุกชนิดไดอะแกรมโทนเดียวกัน
- **AI แยกหลังกำแพง interface** — UI พึ่งพาแค่ `FlowProvider.generate(prompt) → { mermaid }`; `FallbackProvider` ลองโมเดลจริงผ่าน HTTP ก่อน ตกไป mock offline ถ้าเซิร์ฟเวอร์ล่ม
- **gotcha:** `classDiagram` รับ id ที่เป็นละตินเท่านั้น — ใส่ label ไทยใน `[]` เช่น `class Animal["สัตว์"]`; อีก 7 ชนิดรับข้อความไทยตรง ๆ ได้

## 🤖 โมเดล AI (`model/`)

Fine-tune Qwen2.5-1.5B-Instruct (QLoRA 4-bit) แปลง **prompt ภาษาไทย → Mermaid** เสิร์ฟผ่าน HTTP
(`serve.py` → `:8000/generate`) `defaultProvider` ต่อให้อัตโนมัติแล้ว รายละเอียด + วิธีเทรนอยู่ที่
[`model/README.md`](model/README.md)

**โมเดลบน Hugging Face:** [`Petanque/flow-forge-mermaid-th`](https://huggingface.co/Petanque/flow-forge-mermaid-th)
(LoRA adapter — โหลดคู่ base `Qwen/Qwen2.5-1.5B-Instruct`; วิธีใช้ + SYSTEM prompt อยู่ใน [model card](https://huggingface.co/Petanque/flow-forge-mermaid-th) / [`model/MODEL_CARD.md`](model/MODEL_CARD.md))

## 🧩 เทคโนโลยี

React 19 · Vite · TypeScript (strict, `verbatimModuleSyntax` / `erasableSyntaxOnly`) · **mermaid.js** · Zustand
