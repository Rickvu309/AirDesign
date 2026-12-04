type Size = { readonly w: number; readonly h: number }
type Box = Size & { readonly x: number; readonly y: number }

export const logoSpread = 1.3

export function logoBox(ratio: number, room: Size, area: number): Size {
  const w = Math.sqrt(area * ratio)
  const h = Math.sqrt(area / ratio)
  const shrink = Math.min(1, room.w / w, room.h / h)
  return { w: w * shrink, h: h * shrink }
}

const fitArea = (ratio: number, room: Size) => {
  const w = Math.min(room.w, room.h * ratio)
  return (w * w) / ratio
}

export function balancedLogos(logos: readonly { readonly ratio: number; readonly cell: Box }[]): readonly Box[] {
  const area = Math.min(...logos.map(({ ratio, cell }) => fitArea(ratio, cell))) * logoSpread
  return logos.map(({ ratio, cell }) => {
    const { w, h } = logoBox(ratio, cell, area)
    const size = { w: Math.round(w), h: Math.round(h) }
    return {
      x: Math.round(cell.x + (cell.w - size.w) / 2),
      y: Math.round(cell.y + (cell.h - size.h) / 2),
      ...size,
    }
  })
}
