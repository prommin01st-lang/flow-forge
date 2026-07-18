import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import mermaid from 'mermaid'
import { initMermaid } from '../theme/mermaidTheme'
import { detectDiagram } from '../templates'

initMermaid()

let renderSeq = 0

interface Props {
  source: string
}

/**
 * เรนเดอร์โค้ด Mermaid (diagram ชนิดใดก็ได้) เป็น SVG 2D แล้ววางลง DOM.
 * - debounce เล็กน้อยกันเรนเดอร์ถี่ตอนพิมพ์
 * - ถ้า syntax ผิด: คง SVG อันล่าสุดที่ถูกไว้ + โชว์แถบ error (ไม่จอเปล่า)
 * - รองรับ pan (ลาก) / zoom (สกรอลล์) ด้วย CSS transform
 */
export function MermaidView({ source }: Props) {
  const stageRef = useRef<HTMLDivElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [scale, setScale] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null)
  const scaleRef = useRef(1)
  const prevType = useRef('')

  useEffect(() => {
    scaleRef.current = scale
  }, [scale])

  // ย่อ/ขยายให้ไดอะแกรมพอดีจอ (สูงสุด 100%) แล้วรีเซ็ต pan
  const fitToView = useCallback(() => {
    const svgEl = hostRef.current?.querySelector('svg')
    const stageEl = stageRef.current
    if (!svgEl || !stageEl) {
      setScale(1)
      setPan({ x: 0, y: 0 })
      return
    }
    const rect = svgEl.getBoundingClientRect()
    const natW = rect.width / (scaleRef.current || 1)
    const natH = rect.height / (scaleRef.current || 1)
    const availW = stageEl.clientWidth - 56
    const availH = stageEl.clientHeight - 56
    const fit = Math.min(1, availW / natW, availH / natH)
    setScale(Math.max(0.3, Number.isFinite(fit) ? fit : 1))
    setPan({ x: 0, y: 0 })
  }, [])

  useEffect(() => {
    let cancelled = false
    const t = setTimeout(async () => {
      const code = source.trim()
      if (!code) {
        setError(null)
        if (hostRef.current) hostRef.current.innerHTML = ''
        return
      }
      const id = `mmd-${++renderSeq}`
      try {
        await mermaid.parse(code) // โยน error ถ้า syntax ผิด (ไม่ทิ้ง node ค้าง)
        const { svg } = await mermaid.render(id, code)
        if (cancelled) return
        if (hostRef.current) hostRef.current.innerHTML = svg
        setError(null)
        // auto-fit เฉพาะตอน "เปลี่ยนชนิด" diagram — ไม่รบกวนซูมที่ผู้ใช้ตั้งเองระหว่างพิมพ์แก้
        const type = detectDiagram(code).key
        if (type !== prevType.current) {
          prevType.current = type
          requestAnimationFrame(fitToView)
        }
      } catch (e) {
        if (cancelled) return
        setError(e instanceof Error ? e.message : String(e))
        document.getElementById(id)?.remove() // เก็บกวาด node error ที่ mermaid แปะไว้
      }
    }, 180)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [source, fitToView])

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault()
    setScale((s) => Math.min(3, Math.max(0.3, s - e.deltaY * 0.0015)))
  }
  const onPointerDown = (e: React.PointerEvent) => {
    ;(e.target as Element).setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return
    setPan({
      x: drag.current.px + (e.clientX - drag.current.x),
      y: drag.current.py + (e.clientY - drag.current.y),
    })
  }
  const onPointerUp = () => {
    drag.current = null
  }
  const empty = !source.trim()
  const diagram = detectDiagram(source)

  return (
    <div style={stage} onWheel={onWheel} ref={stageRef}>
      <div style={typeBadge} className="glass">
        <span style={{ fontSize: 14 }}>{diagram.icon}</span>
        <span>{diagram.label}</span>
      </div>

      <div
        style={{ ...canvas, cursor: drag.current ? 'grabbing' : 'grab' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        <div
          ref={hostRef}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
            transformOrigin: 'center center',
            transition: drag.current ? 'none' : 'transform 0.08s ease',
          }}
        />
        {empty && (
          <div style={emptyState}>
            <div style={{ fontSize: 40 }}>🎨</div>
            <div style={{ fontWeight: 800, fontSize: 15 }}>ยังไม่มีไดอะแกรม</div>
            <div style={{ fontSize: 13, color: 'var(--text-soft)' }}>
              พิมพ์โค้ด เลือกเทมเพลต หรือให้ AI วาดให้ทางซ้าย
            </div>
          </div>
        )}
      </div>

      <div style={zoomBar} className="glass">
        <button className="ghost" onClick={() => setScale((s) => Math.min(3, s + 0.2))} style={zBtn}>
          ＋
        </button>
        <span style={zoomVal}>{Math.round(scale * 100)}%</span>
        <button className="ghost" onClick={() => setScale((s) => Math.max(0.3, s - 0.2))} style={zBtn}>
          －
        </button>
        <span style={zDivider} />
        <button className="ghost" onClick={fitToView} style={{ ...zBtn, width: 'auto', padding: '0 10px' }}>
          ⟳ พอดีจอ
        </button>
      </div>

      {error && !empty && (
        <div style={errBar} className="glass">
          <b style={{ color: '#a24259' }}>⚠ Syntax ยังไม่ถูก</b>
          <span style={{ color: 'var(--text-soft)' }}> — {firstLine(error)}</span>
        </div>
      )}
    </div>
  )
}

function firstLine(s: string): string {
  return s.split('\n')[0].slice(0, 180)
}

const stage: CSSProperties = {
  position: 'relative',
  width: '100%',
  height: '100%',
  overflow: 'hidden',
  background:
    'radial-gradient(circle at 1px 1px, #ece3f2 1px, transparent 0) 0 0 / 24px 24px, ' +
    'radial-gradient(900px 500px at 100% 0%, #fbeefb 0%, transparent 60%), #fdf9fd',
}
const canvas: CSSProperties = {
  position: 'relative',
  width: '100%',
  height: '100%',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  touchAction: 'none',
  userSelect: 'none',
}
const typeBadge: CSSProperties = {
  position: 'absolute',
  left: 14,
  top: 14,
  zIndex: 2,
  display: 'flex',
  alignItems: 'center',
  gap: 7,
  padding: '7px 13px',
  fontSize: 13,
  fontWeight: 800,
  color: 'var(--text)',
  borderRadius: 999,
}
const emptyState: CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  textAlign: 'center',
  pointerEvents: 'none',
  animation: 'fadeUp 0.3s ease',
}
const zoomBar: CSSProperties = {
  position: 'absolute',
  right: 14,
  bottom: 14,
  zIndex: 2,
  display: 'flex',
  gap: 4,
  alignItems: 'center',
  padding: '5px 7px',
  borderRadius: 14,
}
const zBtn: CSSProperties = {
  width: 30,
  height: 30,
  padding: 0,
  display: 'grid',
  placeItems: 'center',
  fontSize: 15,
  borderRadius: 9,
}
const zoomVal: CSSProperties = {
  fontSize: 12,
  fontWeight: 800,
  color: 'var(--text-soft)',
  minWidth: 40,
  textAlign: 'center',
}
const zDivider: CSSProperties = {
  width: 1,
  height: 18,
  background: 'var(--border)',
  margin: '0 2px',
}
const errBar: CSSProperties = {
  position: 'absolute',
  left: 14,
  bottom: 14,
  right: 150,
  zIndex: 2,
  padding: '9px 13px',
  fontSize: 13,
  borderRadius: 12,
  lineHeight: 1.4,
  animation: 'fadeUp 0.2s ease',
}
