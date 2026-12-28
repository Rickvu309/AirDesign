import { type Places, seen } from "./places.js"

export type Side = "top" | "bottom" | "right"
type Place = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const upright = 1.5
const buttons = { top: 220 / 1920, bottom: 1536 / 1920, right: 920 / 1080, below: 1150 / 1920 } as const
export const tiny = 26 / 1080
export const forPhones = (tall: number) => tall >= 1

export function underButtons({ x, y, w, h }: Place, tall: number): Side | undefined {
  if (tall < upright) return undefined
  if (y < buttons.top * tall) return "top"
  if (y + h > buttons.bottom * tall) return "bottom"
  return x + w > buttons.right && y + h > buttons.below * tall ? "right" : undefined
}

export function nearerIn({ closeAt, beats }: Places): number {
  const close = Array.from({ length: Math.ceil(beats * 2) }, (_, at) => closeAt(Math.min(at / 2, beats)))
  return Math.max(...close) / Math.min(...close)
}

const whole = 0.95

export function usedIn({ paths, placeAt, tall, beats }: Places): number {
  const used: number[] = []
  for (let beat = 0.5; beat < beats; beat += 1) {
    let [top, bottom] = [tall, 0]
    const at = new Map<string, ReturnType<typeof placeAt>>()
    const placed = (id: string) => {
      const held = at.get(id) ?? placeAt(id, beat)
      at.set(id, held)
      return held
    }
    for (const [id, path] of paths) {
      const { x, w, opacity, ...own } = placed(id)
      const holders = path.slice(0, -1).flatMap((each) => (each.clip === true ? [placed(each.id)] : []))
      const y = Math.max(own.y, ...holders.map((each) => each.y))
      const h = Math.min(own.y + own.h, ...holders.map((each) => each.y + each.h)) - y
      const covers = w >= whole && h >= whole * tall
      if (opacity < seen || covers || w <= 0 || h <= 0 || x >= 1 || x + w <= 0 || y >= tall || y + h <= 0) continue
      top = Math.min(top, Math.max(0, y))
      bottom = Math.max(bottom, Math.min(tall, y + h))
    }
    if (bottom > top) used.push((bottom - top) / tall)
  }
  return used.toSorted((one, other) => one - other)[Math.floor(used.length / 2)] ?? 1
}
