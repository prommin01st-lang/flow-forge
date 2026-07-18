// สถานะเดียวของแอปหลัง pivot มาใช้ mermaid.js: "source" คือโค้ด Mermaid
// (diagram ชนิดใดก็ได้) เป็น single source of truth — editor, preview, และ AI
// ทั้งหมดอ่าน/เขียนที่นี่.
import { create } from 'zustand'
import { DEFAULT_SOURCE } from '../templates'

interface DocState {
  source: string
  setSource: (s: string) => void
}

export const useDocStore = create<DocState>((set) => ({
  source: DEFAULT_SOURCE,
  setSource: (s) => set({ source: s }),
}))
