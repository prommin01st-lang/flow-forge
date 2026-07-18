// AI provider seam. โมเดล fine-tune (prompt ภาษาไทย → โค้ด Mermaid) ต่อผ่าน HTTP.
// หลัง pivot มาใช้ mermaid.js เรนเดอร์ ผลลัพธ์เป็น "ข้อความ Mermaid" ล้วน ๆ
// (diagram ชนิดใดก็ได้) — ไม่ต้องพาร์สเป็นกราฟเองอีกต่อไป.

export interface GenerateResult {
  /** โค้ด Mermaid ที่ได้ (เอาไปใส่ editor + ให้ mermaid.js เรนเดอร์). */
  mermaid: string
  /** ชื่อ provider ที่ตอบจริง (บอกว่า fallback ไป mock หรือเปล่า). */
  via?: string
  /** JSON โครงสร้าง (nodes/edges ฯลฯ) จาก serve.py เผื่อระบบอื่นเอาไปต่อยอด. */
  diagram?: unknown
}

export interface FlowProvider {
  readonly name: string
  generate(prompt: string): Promise<GenerateResult>
}

/**
 * Offline stand-in: แตก prompt เป็นสเต็ปแล้วต่อเป็น flowchart เชิงเส้น
 * ใช้ได้เสมอแม้ไม่มีเซิร์ฟเวอร์โมเดล.
 */
export class MockProvider implements FlowProvider {
  readonly name = 'mock (offline)'

  async generate(prompt: string): Promise<GenerateResult> {
    const steps = prompt
      .split(/\n|->|→|,|;|แล้ว|จากนั้น|ต่อด้วย/)
      .map((s) => s.replace(/^\s*\d+[.)]\s*/, '').trim())
      .filter(Boolean)
      .slice(0, 12)

    const lines = ['flowchart TD']
    if (steps.length === 0) {
      lines.push('    A(("เริ่ม")) --> B("...")')
    } else {
      steps.forEach((label, i) => {
        const shape = i === 0 ? `(("${label}"))` : `("${label}")`
        if (i === 0) lines.push(`    N${i}${shape}`)
        else lines.push(`    N${i - 1} --> N${i}${shape}`)
      })
    }
    return { mermaid: lines.join('\n'), via: this.name }
  }
}

/** ต่อกับเซิร์ฟเวอร์โมเดลจริง (model/serve.py) — POST {prompt} → {mermaid}. */
export class HttpProvider implements FlowProvider {
  readonly name = 'fine-tuned (http)'
  private endpoint: string
  constructor(endpoint: string) {
    this.endpoint = endpoint
  }

  async generate(prompt: string): Promise<GenerateResult> {
    const res = await fetch(this.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    })
    if (!res.ok) throw new Error(`provider ${this.endpoint} → HTTP ${res.status}`)
    const data = (await res.json()) as { mermaid: string; diagram?: unknown }
    return { mermaid: data.mermaid, via: this.name, diagram: data.diagram }
  }
}

const HEADER =
  /^\s*(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(-v2)?|erDiagram|mindmap|pie|gantt|journey|gitGraph)\b/im

/**
 * ลอง `primary` (โมเดลจริงผ่าน HTTP) ก่อน ถ้าเซิร์ฟเวอร์ไม่ขึ้นหรือคำตอบว่าง/
 * ไม่มี header ที่รู้จัก ค่อย fallback ไป `backup` (mock) — แอปใช้ได้เสมอ.
 */
export class FallbackProvider implements FlowProvider {
  readonly name = 'fine-tuned (auto)'
  private primary: FlowProvider
  private backup: FlowProvider
  constructor(primary: FlowProvider, backup: FlowProvider) {
    this.primary = primary
    this.backup = backup
  }

  async generate(prompt: string): Promise<GenerateResult> {
    try {
      const r = await this.primary.generate(prompt)
      if (!HEADER.test(r.mermaid || '')) throw new Error('คำตอบไม่ใช่ Mermaid ที่รู้จัก')
      return { ...r, via: r.via ?? this.primary.name }
    } catch (e) {
      const r = await this.backup.generate(prompt)
      const why = e instanceof Error ? e.message : String(e)
      return { ...r, via: `${this.backup.name} (${this.primary.name} ล้มเหลว: ${why})` }
    }
  }
}

/** endpoint ของโมเดลจริง — override ได้ด้วย VITE_MODEL_ENDPOINT ตอน build/dev. */
const MODEL_ENDPOINT =
  import.meta.env.VITE_MODEL_ENDPOINT ?? 'http://localhost:8000/generate'

/** endpoint /parse (mermaid → JSON) — อนุมานจาก MODEL_ENDPOINT (…/generate → …/parse). */
const PARSE_ENDPOINT = MODEL_ENDPOINT.replace(/\/generate\/?$/, '/parse')

/**
 * ขอ JSON โครงสร้างของโค้ด Mermaid ใด ๆ จาก serve.py (ใช้ parser ตัวเดียวกับ backend)
 * โยน error ถ้าเซิร์ฟเวอร์ไม่ขึ้น — ตัวเรียกไปแสดงคำแนะนำเอง.
 */
export async function parseMermaid(source: string): Promise<unknown> {
  const res = await fetch(PARSE_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mermaid: source }),
  })
  if (!res.ok) throw new Error(`parse ${PARSE_ENDPOINT} → HTTP ${res.status}`)
  const data = (await res.json()) as { diagram?: unknown }
  return data.diagram
}

export const defaultProvider: FlowProvider = new FallbackProvider(
  new HttpProvider(MODEL_ENDPOINT),
  new MockProvider(),
)
