import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { useDocStore } from '../store/docStore'
import { detectDiagram } from '../templates'
import { parseMermaid } from '../ai/provider'

/**
 * ตัวแก้โค้ด Mermaid (source of truth) + แท็บ JSON ที่แสดงโครงสร้าง machine-readable
 * ของไดอะแกรมปัจจุบัน (ขอจาก serve.py /parse — ตัว parser เดียวกับที่ API ใช้)
 * เพื่อให้เห็นว่า output เอาไปต่อยอดกับระบบอื่นได้ ไม่ใช่แค่โค้ด Mermaid.
 */
export function CodePanel() {
  const source = useDocStore((s) => s.source)
  const setSource = useDocStore((s) => s.setSource)
  const [tab, setTab] = useState<'mermaid' | 'json'>('mermaid')
  const [json, setJson] = useState<string | null>(null)
  const [jsonErr, setJsonErr] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const diagram = detectDiagram(source)
  const lines = source ? source.split('\n').length : 0

  // แท็บ JSON: ขอโครงสร้างจาก /parse (debounce) — parser เดียวกับ backend
  useEffect(() => {
    if (tab !== 'json') return
    let cancelled = false
    const t = setTimeout(async () => {
      try {
        const diag = await parseMermaid(source)
        if (cancelled) return
        setJson(JSON.stringify(diag, null, 2))
        setJsonErr(null)
      } catch {
        if (cancelled) return
        setJsonErr('ต้องรันเซิร์ฟเวอร์โมเดล (serve.py) เพื่อสร้าง JSON — ลอง ./dev.sh')
      }
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [tab, source])

  const copy = async () => {
    const text = tab === 'json' ? (json ?? '') : source
    try {
      await navigator.clipboard?.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1400)
    } catch {
      /* clipboard ไม่พร้อม — ข้าม */
    }
  }

  return (
    <div style={wrap}>
      <div style={head}>
        <div style={tabs}>
          <button
            onClick={() => setTab('mermaid')}
            style={{ ...tabBtn, ...(tab === 'mermaid' ? tabOn : tabOff) }}
          >
            Mermaid
          </button>
          <button
            onClick={() => setTab('json')}
            style={{ ...tabBtn, ...(tab === 'json' ? tabOn : tabOff) }}
          >
            {'{ } JSON'}
          </button>
        </div>
        <span className="pill" style={{ color: 'var(--text-soft)' }}>
          {diagram.icon} {diagram.label}
        </span>
        <button className="ghost" onClick={copy} style={copyBtn}>
          {copied ? '✓ คัดลอกแล้ว' : '📋 คัดลอก'}
        </button>
      </div>

      {tab === 'mermaid' ? (
        <textarea
          value={source}
          onChange={(e) => setSource(e.target.value)}
          spellCheck={false}
          style={editor}
        />
      ) : (
        <div style={{ ...editor, ...jsonBox }}>
          {jsonErr ? (
            <span style={{ color: 'var(--text-soft)' }}>ℹ {jsonErr}</span>
          ) : (
            json ?? '…'
          )}
        </div>
      )}

      <div style={foot}>
        {tab === 'mermaid' ? (
          <span>{lines} บรรทัด · แก้ได้สด</span>
        ) : (
          <span>โครงสร้างสำหรับ API — POST /parse หรือ /generate ก็ได้ค่านี้</span>
        )}
      </div>
    </div>
  )
}

const wrap: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  flex: 1,
  minHeight: 0,
}
const head: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
}
const tabs: CSSProperties = {
  display: 'flex',
  gap: 2,
  padding: 3,
  background: 'var(--accent-soft)',
  borderRadius: 10,
}
const tabBtn: CSSProperties = {
  border: 'none',
  padding: '4px 10px',
  fontSize: 12,
  fontWeight: 800,
  borderRadius: 7,
}
const tabOn: CSSProperties = {
  background: '#fff',
  color: 'var(--accent-strong)',
  boxShadow: 'var(--shadow-sm)',
}
const tabOff: CSSProperties = {
  background: 'transparent',
  color: 'var(--text-soft)',
}
const copyBtn: CSSProperties = {
  marginLeft: 'auto',
  fontSize: 12,
  padding: '5px 9px',
  fontWeight: 700,
}
const editor: CSSProperties = {
  flex: 1,
  minHeight: 160,
  resize: 'none',
  fontFamily: "'JetBrains Mono', 'Fira Code', ui-monospace, monospace",
  fontSize: 12.5,
  lineHeight: 1.6,
  whiteSpace: 'pre',
  overflowWrap: 'normal',
  overflowX: 'auto',
  overflowY: 'auto',
  background: '#fffdff',
  color: '#5b4d66',
  border: '1px solid var(--border)',
  borderRadius: 12,
  padding: '10px 12px',
}
const jsonBox: CSSProperties = {
  margin: 0,
  color: '#4b6b52',
  background: '#fbfefc',
  userSelect: 'text',
  cursor: 'text',
}
const foot: CSSProperties = {
  fontSize: 10.5,
  color: 'var(--text-mute)',
  fontWeight: 600,
}
