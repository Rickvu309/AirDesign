import { meshBudget } from "./studio-geometry.js"

type Copy = {
  a0: number
  a1: number
  a2: number
  b0: number
  b1: number
  b2: number
  c0: number
  c1: number
  c2: number
  mx: number
  my: number
  mz: number
  pixel: number
}

export function transformed(
  buffer: Float64Array,
  used: number,
  local: Float64Array,
  copies: readonly Copy[],
  sx: number,
  sy: number,
  sz: number,
) {
  for (let start = 0; start < local.length; start += meshBudget.triangle) {
    for (const copy of copies) used = corners(buffer, used, local, start, copy, sx, sy, sz)
  }
  return used
}

function corners(
  buffer: Float64Array,
  used: number,
  local: Float64Array,
  start: number,
  { a0, a1, a2, b0, b1, b2, c0, c1, c2, mx, my, mz, pixel }: Copy,
  sx: number,
  sy: number,
  sz: number,
) {
  for (let j = start; j < start + meshBudget.triangle; j += meshBudget.vertex) {
    const x = local[j]! * sx,
      y = local[j + 1]! * sy,
      z = local[j + 2]! * sz
    const u = local[j + meshBudget.nx]! / sx,
      v = local[j + meshBudget.ny]! / sy,
      w = local[j + meshBudget.nz]! / sz
    const inv = 1 / (Math.sqrt(u * u + v * v + w * w) || 1)
    buffer[used++] = a0 * x + b0 * y + c0 * z + mx
    buffer[used++] = a1 * x + b1 * y + c1 * z + my
    buffer[used++] = a2 * x + b2 * y + c2 * z + mz
    buffer[used++] = (a0 * u + b0 * v + c0 * w) * inv
    buffer[used++] = (a1 * u + b1 * v + c1 * w) * inv
    buffer[used++] = (a2 * u + b2 * v + c2 * w) * inv
  }
  buffer[used++] = pixel
  return used
}
