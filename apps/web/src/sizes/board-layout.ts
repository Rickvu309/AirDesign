import type { PlaceId, Size } from "./ad-places"

export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Tile = { readonly key: string; readonly place: PlaceId | "first" | undefined; readonly size: Size }

export const boardWidth = 1000
const gap = { across: 28, down: 52 }
const tallestRow = 430

const rows: readonly (readonly (PlaceId | "first")[])[] = [
  ["story", "feed", "first"],
  ["tall", "narrow", "square", "box"],
  ["wide", "zalo"],
  ["strip", "phone"],
]

const ratioOf = ({ w, h }: Size) => w / h
const across = (tiles: readonly Tile[], height: number) =>
  tiles.reduce((sum, { size }) => sum + ratioOf(size) * height, (tiles.length - 1) * gap.across)

export function boardLayout(tiles: readonly Tile[]): {
  readonly boxes: ReadonlyMap<string, Box>
  readonly size: Size
} {
  const others = tiles.filter(({ place }) => place === undefined)
  const shown = [
    ...rows.map((row) => row.flatMap((place) => tiles.filter((tile) => tile.place === place))),
    ...Array.from({ length: Math.ceil(others.length / 4) }, (_, at) => others.slice(at * 4, at * 4 + 4)),
  ].filter((row) => row.length > 0)
  const boxes = new Map<string, Box>()
  let y = 0
  let widest = 0
  for (const row of shown) {
    const ratios = row.reduce((sum, { size }) => sum + ratioOf(size), 0)
    const height = Math.min(tallestRow, (boardWidth - (row.length - 1) * gap.across) / ratios)
    let x = 0
    for (const { key, size } of row) {
      const w = ratioOf(size) * height
      boxes.set(key, { x, y, w, h: height })
      x += w + gap.across
    }
    widest = Math.max(widest, across(row, height))
    y += height + gap.down
  }
  return { boxes, size: { w: Math.max(widest, 1), h: Math.max(y - gap.down, 1) } }
}

export function cameraFor(room: Size, target: Box, edge: { readonly side: number; readonly foot: number }) {
  const width = Math.max(1, room.w - 2 * edge.side)
  const height = Math.max(1, room.h - edge.side - edge.foot)
  const scale = Math.min(width / target.w, height / target.h)
  return {
    scale,
    x: (room.w - target.w * scale) / 2 - target.x * scale,
    y: edge.side + (height - target.h * scale) / 2 - target.y * scale,
  }
}
