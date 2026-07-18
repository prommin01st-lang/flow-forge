// เทมเพลตตั้งต้นของแต่ละ diagram type (เนื้อหาภาษาไทย) — ใช้เป็นปุ่มเริ่มต้น
// ให้ผู้ใช้กดแล้วแก้ต่อ หรือให้ AI สร้างทับ. ทุกอันเป็น Mermaid syntax ที่ mermaid.js
// เรนเดอร์ได้ทันที.

export interface DiagramTemplate {
  key: string
  label: string
  icon: string
  source: string
}

export const TEMPLATES: DiagramTemplate[] = [
  {
    key: 'flowchart',
    label: 'ผังงาน (Flowchart)',
    icon: '🔀',
    source: `flowchart TD
    A(("เริ่มต้น")) --> B("รับคำสั่งซื้อ")
    B --> C{"มีสินค้าในสต็อก?"}
    C -->|มี| D("จัดของ & แพ็ก")
    C -->|ไม่มี| E("แจ้งลูกค้า / รอของ")
    D --> F("จัดส่ง")
    F --> G(("เสร็จสิ้น"))`,
  },
  {
    key: 'sequence',
    label: 'ลำดับเวลา (Sequence)',
    icon: '💬',
    source: `sequenceDiagram
    participant C as ลูกค้า
    participant A as แอป
    participant S as เซิร์ฟเวอร์
    C->>A: กดสั่งอาหาร
    A->>S: ส่งคำสั่งซื้อ
    S-->>A: ยืนยันออเดอร์
    A-->>C: แสดงสถานะ
    Note over C,S: สั่งสำเร็จ`,
  },
  {
    key: 'class',
    label: 'คลาส (Class)',
    icon: '🧩',
    source: `classDiagram
    class Animal["สัตว์"] {
      +ชื่อ
      +กินอาหาร()
    }
    class Dog["หมา"] {
      +เห่า()
    }
    class Cat["แมว"] {
      +ร้องเหมียว()
    }
    Animal <|-- Dog
    Animal <|-- Cat`,
  },
  {
    key: 'er',
    label: 'ความสัมพันธ์ข้อมูล (ER)',
    icon: '🗄️',
    source: `erDiagram
    ลูกค้า ||--o{ คำสั่งซื้อ : มี
    คำสั่งซื้อ ||--|{ รายการสินค้า : ประกอบด้วย
    สินค้า ||--o{ รายการสินค้า : อยู่ใน`,
  },
  {
    key: 'state',
    label: 'สถานะ (State)',
    icon: '🔵',
    source: `stateDiagram-v2
    [*] --> รอชำระเงิน
    รอชำระเงิน --> ชำระแล้ว: จ่ายเงิน
    ชำระแล้ว --> กำลังจัดส่ง
    กำลังจัดส่ง --> ส่งสำเร็จ
    ส่งสำเร็จ --> [*]`,
  },
  {
    key: 'mindmap',
    label: 'มายด์แมป (Mindmap)',
    icon: '🧠',
    source: `mindmap
  root((วางแผนทริป))
    การเดินทาง
      จองตั๋วเครื่องบิน
      เช่ารถ
    ที่พัก
      โรงแรม
      โฮสเทล
    กิจกรรม
      ทะเล
      ภูเขา`,
  },
  {
    key: 'pie',
    label: 'แผนภูมิวงกลม (Pie)',
    icon: '🥧',
    source: `pie showData
    title สัดส่วนยอดขายร้าน
    "อาหาร" : 45
    "เครื่องดื่ม" : 30
    "ของหวาน" : 25`,
  },
  {
    key: 'gantt',
    label: 'ไทม์ไลน์ (Gantt)',
    icon: '📅',
    source: `gantt
    title แผนงานโปรเจกต์
    dateFormat YYYY-MM-DD
    section ออกแบบ
    ออกแบบ UI :a1, 2024-01-01, 7d
    section พัฒนา
    เขียนโค้ด :a2, after a1, 14d
    ทดสอบ :a3, after a2, 5d`,
  },
]

export const DEFAULT_SOURCE = TEMPLATES[0].source

// ── ตรวจชนิดไดอะแกรมจากโค้ด (ไว้โชว์ badge บน preview / code panel) ──
interface DiagramMeta {
  key: string
  label: string
  icon: string
}

// header keyword (เรียงให้ stateDiagram-v2 มาก่อน state) → meta
const TYPE_BY_HEADER: { re: RegExp; meta: DiagramMeta }[] = [
  { re: /^(flowchart|graph)\b/i, meta: { key: 'flowchart', label: 'Flowchart', icon: '🔀' } },
  { re: /^sequenceDiagram\b/i, meta: { key: 'sequence', label: 'Sequence', icon: '💬' } },
  { re: /^classDiagram\b/i, meta: { key: 'class', label: 'Class', icon: '🧩' } },
  { re: /^erDiagram\b/i, meta: { key: 'er', label: 'ER', icon: '🗄️' } },
  { re: /^stateDiagram(-v2)?\b/i, meta: { key: 'state', label: 'State', icon: '🔵' } },
  { re: /^mindmap\b/i, meta: { key: 'mindmap', label: 'Mindmap', icon: '🧠' } },
  { re: /^pie\b/i, meta: { key: 'pie', label: 'Pie', icon: '🥧' } },
  { re: /^gantt\b/i, meta: { key: 'gantt', label: 'Gantt', icon: '📅' } },
  { re: /^journey\b/i, meta: { key: 'journey', label: 'Journey', icon: '🚶' } },
]

const UNKNOWN: DiagramMeta = { key: 'unknown', label: 'ไดอะแกรม', icon: '✏️' }

/** อ่านบรรทัด header แรกของโค้ด Mermaid แล้วบอกว่าเป็น diagram ชนิดใด. */
export function detectDiagram(source: string): DiagramMeta {
  for (const raw of source.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('%%')) continue
    for (const { re, meta } of TYPE_BY_HEADER) if (re.test(line)) return meta
    return UNKNOWN
  }
  return UNKNOWN
}
