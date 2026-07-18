import type { CSSProperties, ReactNode } from 'react'
import { useDocStore } from './store/docStore'
import { MermaidView } from './mermaid/MermaidView'
import { AIPanel } from './ui/AIPanel'
import { TemplateBar } from './ui/TemplateBar'
import { CodePanel } from './ui/CodePanel'

/**
 * เลย์เอาต์หลัก: floating panels บนพื้น gradient พาสเทล
 *   ซ้าย  = แผงควบคุมกระจก (แบรนด์ + AI + เทมเพลต + โค้ด)
 *   ขวา   = การ์ดพรีวิว SVG 2D (mermaid.js รองรับทุก diagram type)
 */
export default function App() {
  const source = useDocStore((s) => s.source)

  return (
    <div style={shell}>
      <aside style={sidebar} className="glass">
        <header style={brand}>
          <div style={logoTile}>🌸</div>
          <div style={{ minWidth: 0 }}>
            <div style={brandTitle}>Flow Forge</div>
            <div style={brandSub}>วาดไดอะแกรมหลายชนิด · พาสเทล · ขับด้วย AI</div>
          </div>
        </header>

        <div style={scroll}>
          <Section title="ผู้ช่วย AI" icon="✨" hint="พิมพ์ภาษาไทย แล้วให้โมเดลวาดให้">
            <AIPanel />
          </Section>

          <Section title="เลือกชนิด / เทมเพลต" icon="🎨" hint="กดเพื่อเริ่มจากตัวอย่าง">
            <TemplateBar />
          </Section>

          <Section title="โค้ด Mermaid" icon="⌨️" grow>
            <CodePanel />
          </Section>
        </div>
      </aside>

      <main style={main}>
        <div style={previewCard} className="card">
          <MermaidView source={source} />
        </div>
      </main>
    </div>
  )
}

function Section({
  title,
  icon,
  hint,
  grow,
  children,
}: {
  title: string
  icon: string
  hint?: string
  grow?: boolean
  children: ReactNode
}) {
  return (
    <section style={{ ...sectionBox, ...(grow ? { flex: 1, minHeight: 0 } : null) }}>
      <div style={sectionHead}>
        <span style={sectionIcon}>{icon}</span>
        <span style={sectionTitle}>{title}</span>
        {hint && <span style={sectionHint}>{hint}</span>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', flex: grow ? 1 : undefined, minHeight: 0 }}>
        {children}
      </div>
    </section>
  )
}

const shell: CSSProperties = {
  position: 'fixed',
  inset: 0,
  display: 'flex',
  gap: 14,
  padding: 14,
}
const sidebar: CSSProperties = {
  width: 384,
  flexShrink: 0,
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
}
const brand: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  padding: '16px 18px',
  borderBottom: '1px solid var(--border-soft)',
}
const logoTile: CSSProperties = {
  width: 42,
  height: 42,
  flexShrink: 0,
  display: 'grid',
  placeItems: 'center',
  fontSize: 22,
  borderRadius: 13,
  background: 'var(--accent-grad)',
  boxShadow: '0 8px 18px -8px rgba(150,110,200,0.7)',
}
const brandTitle: CSSProperties = {
  fontWeight: 900,
  fontSize: 19,
  letterSpacing: 0.2,
  background: 'var(--accent-grad-strong)',
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent',
  lineHeight: 1.15,
}
const brandSub: CSSProperties = {
  fontSize: 11.5,
  color: 'var(--text-soft)',
  fontWeight: 600,
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
}
const scroll: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 18,
  padding: 16,
  overflowY: 'auto',
  flex: 1,
  minHeight: 0,
}
const sectionBox: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
}
const sectionHead: CSSProperties = {
  display: 'flex',
  alignItems: 'baseline',
  gap: 7,
}
const sectionIcon: CSSProperties = {
  fontSize: 14,
}
const sectionTitle: CSSProperties = {
  fontWeight: 800,
  fontSize: 13.5,
  color: 'var(--text)',
}
const sectionHint: CSSProperties = {
  fontSize: 11,
  color: 'var(--text-mute)',
  fontWeight: 600,
  marginLeft: 'auto',
}
const main: CSSProperties = {
  flex: 1,
  height: '100%',
  minWidth: 0,
}
const previewCard: CSSProperties = {
  width: '100%',
  height: '100%',
  overflow: 'hidden',
  padding: 0,
}
