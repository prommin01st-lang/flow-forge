import { useState } from 'react'
import type { CSSProperties } from 'react'
import { useDocStore } from '../store/docStore'
import { defaultProvider } from '../ai/provider'

/**
 * Prompt ภาษาไทย → โค้ด Mermaid. ผลลัพธ์เขียนลง docStore.source ตรง ๆ
 * แล้ว editor + preview อัปเดตเอง. ใช้ FlowProvider (โมเดลจริงผ่าน HTTP,
 * fallback เป็น mock offline).
 */

// ตัวอย่าง prompt โชว์ว่าโมเดลสลับชนิดไดอะแกรมได้ (กดเพื่อเติมลงช่อง)
const EXAMPLES = [
  { icon: '🔀', text: 'รับออเดอร์ → เช็คสต็อก → ถ้ามีของ ทำอาหาร → เสิร์ฟ → รับเงิน' },
  { icon: '💬', text: 'sequence diagram การสั่งอาหารผ่านแอปเดลิเวอรี' },
  { icon: '🥧', text: 'pie chart สัดส่วนค่าใช้จ่ายรายเดือน' },
  { icon: '🧠', text: 'มายด์แมปวางแผนทริปเที่ยวต่างจังหวัด' },
]

export function AIPanel() {
  const setSource = useDocStore((s) => s.setSource)
  const [prompt, setPrompt] = useState(EXAMPLES[0].text)
  const [busy, setBusy] = useState(false)
  const [via, setVia] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const generate = async () => {
    if (!prompt.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      const { mermaid, via } = await defaultProvider.generate(prompt)
      setVia(via ?? null)
      setSource(mermaid)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const online = via?.includes('http')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={statusRow}>
        <span className="pill">
          <span
            className="dot"
            style={{ background: online ? '#7ccf9e' : '#e0b0cf' }}
          />
          {online ? 'โมเดล fine-tuned' : 'พร้อมใช้งาน'}
        </span>
        {via && (
          <span style={{ fontSize: 11, color: 'var(--text-mute)', fontWeight: 600 }}>
            ล่าสุด: {via}
          </span>
        )}
      </div>

      <textarea
        rows={3}
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') generate()
        }}
        placeholder="อธิบายเป็นภาษาไทย เช่น 'สมัครสมาชิก → ยืนยันอีเมล → เข้าสู่ระบบ' หรือ 'pie chart สัดส่วนยอดขาย'"
      />

      <div style={exampleWrap}>
        {EXAMPLES.map((ex) => (
          <button
            key={ex.text}
            className="chip"
            onClick={() => setPrompt(ex.text)}
            title={ex.text}
            style={exampleChip}
          >
            {ex.icon} {shorten(ex.text)}
          </button>
        ))}
      </div>

      <button className="primary" onClick={generate} disabled={busy} style={cta}>
        {busy ? (
          <>
            <span className="spinner" /> กำลังวาด…
          </>
        ) : (
          <>✨ ให้ AI วาด</>
        )}
      </button>
      <div style={hintRow}>
        กด <kbd style={kbd}>Ctrl</kbd>+<kbd style={kbd}>Enter</kbd> เพื่อวาดเร็ว ๆ
      </div>

      {error && (
        <div style={errBox}>
          ⚠ {error}
        </div>
      )}
    </div>
  )
}

function shorten(s: string): string {
  return s.length > 22 ? s.slice(0, 21) + '…' : s
}

const statusRow: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  justifyContent: 'space-between',
}
const exampleWrap: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 6,
}
const exampleChip: CSSProperties = {
  fontSize: 11.5,
  fontWeight: 700,
  padding: '5px 9px',
  color: 'var(--text-soft)',
}
const cta: CSSProperties = {
  width: '100%',
  padding: '11px 14px',
  fontSize: 14.5,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
}
const hintRow: CSSProperties = {
  fontSize: 11,
  color: 'var(--text-mute)',
  textAlign: 'center',
  fontWeight: 600,
}
const kbd: CSSProperties = {
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: 10.5,
  padding: '1px 5px',
  borderRadius: 6,
  border: '1px solid var(--border)',
  background: '#fff',
  color: 'var(--text-soft)',
}
const errBox: CSSProperties = {
  color: '#a24259',
  fontSize: 12.5,
  fontWeight: 600,
  background: 'var(--danger-bg)',
  border: '1px solid var(--danger-border)',
  borderRadius: 10,
  padding: '8px 10px',
  animation: 'fadeUp 0.2s ease',
}
