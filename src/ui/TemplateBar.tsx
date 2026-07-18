import type { CSSProperties } from 'react'
import { useDocStore } from '../store/docStore'
import { TEMPLATES, detectDiagram } from '../templates'

/**
 * ปุ่มเทมเพลตของแต่ละ diagram type — กดแล้วโหลดตัวอย่างลง editor เพื่อเริ่มแก้ต่อ.
 * เป็นทั้ง "เมนูเลือกชนิด" และจุดเริ่มที่ผู้ใช้ไม่ต้องจำ syntax.
 * ชนิดที่กำลังแสดงอยู่จะถูกไฮไลต์.
 */

// สี dot พาสเทลประจำแต่ละชนิด (ให้ล้อกับธีม mermaid)
const DOT: Record<string, string> = {
  flowchart: '#e79bb4',
  sequence: '#b39aea',
  class: '#84d3ad',
  er: '#8bbdec',
  state: '#8bbdec',
  mindmap: '#e6c66f',
  pie: '#f0ac80',
  gantt: '#84d3ad',
}

export function TemplateBar() {
  const source = useDocStore((s) => s.source)
  const setSource = useDocStore((s) => s.setSource)
  const active = detectDiagram(source).key

  return (
    <div style={grid}>
      {TEMPLATES.map((t) => {
        const isActive = t.key === active
        return (
          <button
            key={t.key}
            className="chip"
            onClick={() => setSource(t.source)}
            title={t.label}
            style={{
              ...chip,
              ...(isActive ? activeChip : null),
            }}
          >
            <span className="dot" style={{ background: DOT[t.key] ?? '#cbb8dd' }} />
            <span style={{ fontSize: 14 }}>{t.icon}</span>
            <span style={label}>{t.label.replace(/\s*\(.*\)/, '')}</span>
          </button>
        )
      })}
    </div>
  )
}

const grid: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '1fr 1fr',
  gap: 7,
}
const chip: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 7,
  padding: '8px 10px',
  fontSize: 12.5,
  fontWeight: 700,
  color: 'var(--text)',
  textAlign: 'left',
}
const activeChip: CSSProperties = {
  borderColor: 'var(--accent)',
  background: 'var(--accent-soft)',
  boxShadow: '0 0 0 3px var(--accent-soft)',
}
const label: CSSProperties = {
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
}
