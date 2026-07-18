// ธีม pastel สำหรับ mermaid.js — ใช้ค่าเดียวกับ palette.ts เพื่อให้ทุก diagram
// (flowchart / sequence / class / ER / state / mindmap / pie / gantt) ออกมาโทน
// เดียวกัน. เรียก initMermaid() ครั้งเดียวตอนแอปเริ่ม.
import mermaid from 'mermaid'
import { NODE_COLORS } from './palette'

const FONT = "'Nunito', 'Noto Sans Thai', 'Segoe UI', system-ui, sans-serif"

/**
 * themeVariables ของ mermaid (theme = 'base' เปิดให้ override ได้ทุกตัว).
 * ดูรายการตัวแปรเต็มที่ mermaid docs — ที่ตั้งไว้คือชุดที่กระทบทุก diagram type.
 */
const themeVariables = {
  // --- ทั่วไป ---
  fontFamily: FONT,
  fontSize: '15px',
  background: '#fdf7fb',
  primaryColor: NODE_COLORS.blush.fill,
  primaryBorderColor: NODE_COLORS.blush.edge,
  primaryTextColor: NODE_COLORS.blush.text,
  secondaryColor: NODE_COLORS.sky.fill,
  secondaryBorderColor: NODE_COLORS.sky.edge,
  secondaryTextColor: NODE_COLORS.sky.text,
  tertiaryColor: NODE_COLORS.mint.fill,
  tertiaryBorderColor: NODE_COLORS.mint.edge,
  tertiaryTextColor: NODE_COLORS.mint.text,
  lineColor: '#b39aea',
  textColor: '#5b4d66',
  mainBkg: NODE_COLORS.blush.fill,
  nodeBorder: NODE_COLORS.blush.edge,
  clusterBkg: '#f4ecfb',
  clusterBorder: '#e2d3f0',
  titleColor: '#5b4d66',
  edgeLabelBackground: '#fffdffdd',

  // --- sequence diagram ---
  actorBkg: NODE_COLORS.lavender.fill,
  actorBorder: NODE_COLORS.lavender.edge,
  actorTextColor: NODE_COLORS.lavender.text,
  actorLineColor: '#cbb8dd',
  signalColor: '#7a6a88',
  signalTextColor: '#5b4d66',
  labelBoxBkgColor: NODE_COLORS.sky.fill,
  labelBoxBorderColor: NODE_COLORS.sky.edge,
  labelTextColor: NODE_COLORS.sky.text,
  loopTextColor: '#5b4d66',
  noteBkgColor: NODE_COLORS.butter.fill,
  noteBorderColor: NODE_COLORS.butter.edge,
  noteTextColor: NODE_COLORS.butter.text,
  activationBkgColor: NODE_COLORS.peach.fill,
  activationBorderColor: NODE_COLORS.peach.edge,

  // --- state diagram ---
  labelColor: '#5b4d66',

  // --- pie chart (6 สี pastel วนลูป) ---
  pie1: NODE_COLORS.blush.fill,
  pie2: NODE_COLORS.sky.fill,
  pie3: NODE_COLORS.mint.fill,
  pie4: NODE_COLORS.butter.fill,
  pie5: NODE_COLORS.lavender.fill,
  pie6: NODE_COLORS.peach.fill,
  pieStrokeColor: '#ffffff',
  pieStrokeWidth: '2px',
  pieOuterStrokeColor: '#e6d9ee',
  pieTitleTextColor: '#5b4d66',
  pieSectionTextColor: '#5b4d66',

  // --- gantt ---
  taskBkgColor: NODE_COLORS.sky.fill,
  taskBorderColor: NODE_COLORS.sky.edge,
  taskTextColor: NODE_COLORS.sky.text,
  taskTextDarkColor: '#5b4d66',
  taskTextOutsideColor: '#5b4d66',
  activeTaskBkgColor: NODE_COLORS.lavender.fill,
  activeTaskBorderColor: NODE_COLORS.lavender.edge,
  doneTaskBkgColor: NODE_COLORS.mint.fill,
  doneTaskBorderColor: NODE_COLORS.mint.edge,
  gridColor: '#e6d9ee',
  sectionBkgColor: '#faf5ff',
  altSectionBkgColor: '#fdf7fb',
}

let started = false

/** ตั้งค่า mermaid ครั้งเดียว (idempotent). */
export function initMermaid(): void {
  if (started) return
  started = true
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    themeVariables,
    flowchart: { curve: 'basis', htmlLabels: true, padding: 14 },
    mindmap: { padding: 14 },
    gantt: {
      // useMaxWidth:false = เรนเดอร์ขนาดจริง (ไม่ถูกบีบให้พอดี container) → อ่านง่ายขึ้น
      // แล้วปล่อยให้ pan/zoom ของ MermaidView จัดการส่วนที่ล้น
      useMaxWidth: false,
      barHeight: 32,
      barGap: 8,
      topPadding: 46,
      leftPadding: 100,
      gridLineStartPadding: 32,
      fontSize: 14,
      sectionFontSize: 15,
      numberSectionStyles: 4,
    },
  })
}
