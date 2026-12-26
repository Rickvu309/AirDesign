export type Read = (column: number, row: number) => number
export type Grid = { readonly wide: number; readonly high: number }

export function stretched(read: Read, from: Grid, { wide, high }: Grid): Float32Array {
  const out = new Float32Array(wide * high)
  const held = (at: number, size: number) => Math.min(size - 1, Math.max(0, at))
  for (let row = 0; row < high; row += 1)
    for (let column = 0; column < wide; column += 1) {
      const x = held(((column + 0.5) / wide) * from.wide - 0.5, from.wide)
      const y = held(((row + 0.5) / high) * from.high - 0.5, from.high)
      const [left, top] = [Math.floor(x), Math.floor(y)]
      const [right, bottom] = [held(left + 1, from.wide), held(top + 1, from.high)]
      const upper = read(left, top) * (1 - x + left) + read(right, top) * (x - left)
      const lower = read(left, bottom) * (1 - x + left) + read(right, bottom) * (x - left)
      out[row * wide + column] = upper * (1 - y + top) + lower * (y - top)
    }
  return out
}
