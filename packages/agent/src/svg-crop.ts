import { quote } from "@airdesign/taste/words"

import type { Art } from "./svg-art.js"
import type { Rect } from "./svg-paint.js"

const partShare = 0.1
const shapeShare = 0.5
const mostNamed = 6

type Lost = {
  readonly name: string | undefined
  readonly art: Art
  readonly share: number
  readonly sides: readonly string[]
}

function outside(box: Rect, page: Rect): Omit<Lost, "name" | "art"> {
  const [w, h] = [Math.max(box.w, 1e-3), Math.max(box.h, 1e-3)]
  const left = Math.max(0, page.x - box.x)
  const top = Math.max(0, page.y - box.y)
  const right = Math.max(0, box.x + w - page.x - page.w)
  const bottom = Math.max(0, box.y + h - page.y - page.h)
  const share = 1 - (Math.max(0, w - left - right) * Math.max(0, h - top - bottom)) / (w * h)
  const past = [
    ["left", left / w],
    ["right", right / w],
    ["top", top / h],
    ["bottom", bottom / h],
  ] as const
  return { share, sides: past.filter(([, part]) => part > 0.02).map(([side]) => side) }
}

function lostIn(arts: readonly Art[], page: Rect): readonly Lost[] {
  return arts.flatMap((art) => {
    if (art.props?.mask === true) return []
    const { share, sides } = outside(art.box, page)
    if (art.mask !== undefined && share <= partShare) return []
    if (art.id !== undefined && share > partShare) {
      const inner = lostIn(art.children ?? [], page).filter((lost) => lost.name !== undefined)
      return art.children !== undefined && share < shapeShare && inner.length > 0
        ? inner
        : [{ name: art.id, art, share, sides }]
    }
    if (art.children !== undefined) return lostIn(art.children, page)
    return share > shapeShare ? [{ name: undefined, art, share, sides }] : []
  })
}

const far = 1e6
const met = (a: number, b: number) => Math.abs(a - b) < 0.5

function bled(page: Rect, slide: Rect): Rect {
  const [left, top] = [met(page.x, slide.x) ? page.x - far : page.x, met(page.y, slide.y) ? page.y - far : page.y]
  const right = met(page.x + page.w, slide.x + slide.w) ? page.x + page.w + far : page.x + page.w
  const bottom = met(page.y + page.h, slide.y + slide.h) ? page.y + page.h + far : page.y + page.h
  return { x: left, y: top, w: right - left, h: bottom - top }
}

type Spot = { readonly x: number; readonly y: number; readonly scale: number; readonly tall: number }

export function croppedOf(
  arts: readonly Art[],
  page: Rect,
  { x, y, scale, tall }: Spot,
  slide: Rect | undefined,
): readonly string[] {
  const lost = lostIn(arts, slide === undefined ? page : bled(page, slide))
  const parts = lost.filter(({ name }) => name !== undefined)
  const spot = ({ tag = "g", box }: Art) =>
    `<${tag}> at ${[(box.x - x) / scale, (box.y - y) / tall].map((side) => String(Math.round(side))).join(",")}`
  const plain = [...new Set(lost.flatMap(({ name, art }) => (name === undefined ? [spot(art)] : [])))]
  const words = [
    ...parts
      .slice(0, mostNamed)
      .map(
        ({ name, share, sides }) =>
          `${quote(name!)} (${String(Math.round(share * 100))}% past the ${sides.join(" and ")})`,
      ),
    ...(parts.length > mostNamed ? [`${String(parts.length - mostNamed)} more parts`] : []),
    ...plain.slice(0, mostNamed),
    ...(plain.length > mostNamed ? [`${String(plain.length - mostNamed)} more shapes`] : []),
  ]
  if (words.length === 0) return []
  return [`${words.join(", ")}: cropped at the edge of the viewBox. Move it in or widen the viewBox if it should show.`]
}
