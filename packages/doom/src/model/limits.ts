import type { Write } from "./doom.js"

export const products = ["deck", "page", "motion"] as const
export type Product = (typeof products)[number]

export const limits = {
  decks: null,
  slides: 50,
  bytes: 70_000_000,
  deckBytes: 10_000_000,
  media: 10_000_000,
  svgBytes: 1_000_000,
  svgElements: 10_000,
  pixels: 40_000_000,
  valueBytes: 8_000,
  paragraphs: 200,
  spans: 400,
  depth: 32,
  elements: 5_000,
  body: 1_000_000,
  form: 16_384,
  batch: 500,
  notify: 8_000,
  name: 200,
  delete: 100,
  clientName: 200,
  address: 2_000,
  row: 65_536,
  bound: 64,
  undoDays: 7,
} as const

const outsideAscii = /[^\u0000-\u007f]/

export function bytesOf(value: string): number {
  if (!outsideAscii.test(value)) return value.length
  let size = 0
  for (let at = 0; at < value.length; at += 1) {
    const code = value.charCodeAt(at)
    if (code <= 0x7f) size += 1
    else if (code <= 0x7ff) size += 2
    else if (code >= 0xd800 && code <= 0xdbff && at + 1 < value.length) {
      const next = value.charCodeAt(at + 1)
      if (next >= 0xdc00 && next <= 0xdfff) {
        size += 4
        at += 1
      } else size += 3
    } else size += 3
  }
  return size
}

const pieceBytes = limits.body / 4

export function firstPiece(writes: readonly Write[]): readonly Write[] {
  const byNode = new Map<string, Write[]>()
  for (const write of writes) byNode.set(write.node, [...(byNode.get(write.node) ?? []), write])
  const piece: Write[] = []
  let bytes = 0
  for (const own of byNode.values()) {
    const size = bytesOf(JSON.stringify(own))
    if (piece.length > 0 && bytes + size > pieceBytes) break
    piece.push(...own)
    bytes += size
  }
  return piece
}
