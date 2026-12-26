import { Color, SRGBColorSpace } from "three"
import { clamp } from "../pose/numbers.js"
import type { Plan } from "./plan.js"

type Picture = { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray }

const inked = (red: number, green: number, blue: number) =>
  new Color().setRGB(red / 255, green / 255, blue / 255, SRGBColorSpace)

export function averageOf({ data }: Picture): Color {
  const sum = [0, 0, 0]
  let all = 1e-6
  for (let at = 0; at < data.length; at += 4) {
    const seen = data[at + 3]!
    all += seen
    for (let part = 0; part < 3; part++) sum[part]! += data[at + part]! * seen
  }
  return inked(sum[0]! / all, sum[1]! / all, sum[2]! / all)
}

type Placing = Pick<Plan, "spot" | "up" | "right" | "ahead" | "lens">

export function groundAt({ width, height, data }: Picture, { spot, up, right, ahead, lens }: Placing): Color {
  const seen = right.clone().multiplyScalar(spot.x).addScaledVector(up, spot.y).addScaledVector(ahead, -spot.z)
  const deep = Math.max(1e-3, -seen.z)
  const column = Math.floor(clamp((seen.x / deep) * lens + 0.5) * (width - 1))
  const row = Math.floor(clamp(0.5 - ((seen.y / deep) * lens * width) / height) * (height - 1))
  const at = (row * width + column) * 4
  return inked(data[at]!, data[at + 1]!, data[at + 2]!)
}
