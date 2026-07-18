// Pastel / soft color system. One source of truth for both the DOM UI
// (via CSS variables in index.css) and the 3D scene (imported here).

import type { ColorKey } from '../types'

/** Node card colors — soft fill + slightly deeper edge/text for contrast. */
export const NODE_COLORS: Record<ColorKey, { fill: string; edge: string; text: string }> = {
  blush: { fill: '#ffd9e3', edge: '#e79bb4', text: '#7a3b52' },
  sky: { fill: '#d6ecff', edge: '#8bbdec', text: '#33587a' },
  mint: { fill: '#d4f5e3', edge: '#84d3ad', text: '#2f6b52' },
  butter: { fill: '#fff1c9', edge: '#e6c66f', text: '#7a6428' },
  lavender: { fill: '#e8dcff', edge: '#b39aea', text: '#523b7a' },
  peach: { fill: '#ffe1cd', edge: '#f0ac80', text: '#7a4a2f' },
}

export const COLOR_KEYS = Object.keys(NODE_COLORS) as ColorKey[]

/** Default color assigned to freshly created / imported nodes, cycled by index. */
export function colorForIndex(i: number): ColorKey {
  return COLOR_KEYS[i % COLOR_KEYS.length]
}

/** Scene colors (backdrop wall, edges, selection highlight). */
export const SCENE = {
  backdrop: '#f7f2fb',
  grid: '#ece3f2',
  edge: '#c9b6d8',
  edgeLabel: '#6b5878',
  selection: '#a98fd6',
  shadow: '#c9b0d8',
}
