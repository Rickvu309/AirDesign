import type { Resolved, ResolvedPaint } from "@airdesign/doom"
import { radiusOf } from "./effects.js"
import { cornersIn, type Matrix } from "./geometry.js"
import type { Moment } from "./mean.js"
import type { Mover } from "./motion.js"
import { type Posed, posed } from "./posed.js"

const nearly = 0.05

const longestSide = ([a, b, c, d]: Matrix) => Math.max(Math.hypot(a, b), Math.hypot(c, d))
const shortestSide = ([a, b, c, d]: Matrix) => Math.min(Math.hypot(a, b), Math.hypot(c, d))

const cornerOf = ({ box: { w, h }, radius }: Resolved, at: number) => Math.min(radius[at]!, w / 2, h / 2)

const boxed = ({ geometry }: Resolved) => geometry === null || geometry.kind === "rect"

function holds({ node, matrix }: Posed, around: Posed): boolean {
  const [a, b, c, d, e, f] = matrix
  const area = a * d - b * c
  if (area === 0 || !boxed(node)) return false
  const least = Math.min(...around.node.radius.map((_, at) => cornerOf(around.node, at)))
  const [grown, room] = [longestSide(matrix), shortestSide(around.matrix)]
  if (node.radius.some((_, at) => cornerOf(node, at) * grown > (least + nearly) * room)) return false
  const { w, h } = around.node.box
  return cornersIn(around.matrix, { x: 0, y: 0, w, h }).every((spot) => {
    const [across, down] = [spot.x - e, spot.y - f]
    const [x, y] = [(d * across - c * down) / area, (a * down - b * across) / area]
    return x >= -nearly && y >= -nearly && x <= node.box.w + nearly && y <= node.box.h + nearly
  })
}

type Source = {
  readonly mover: Mover
  readonly hides: (paint: ResolvedPaint, box: Resolved["box"]) => boolean
  readonly gone: (id: string) => boolean
  readonly moment: () => Moment
}

export function covererOf({ mover, hides, gone, moment }: Source) {
  function coveredAt(card: Posed, beat: number): boolean {
    const over = (source: Resolved, parent: Matrix): boolean => {
      const now = mover.now(source.id, beat)
      const faint = source.opacity * now.opacity < 1 || now.body < 1 || now.reveal < 1 || (now.mask ?? 0) > 0
      if (gone(source.id) || faint || now.blur + radiusOf(source, "layerBlur") > 0) return false
      const one = posed(source, now, parent)
      const whole = holds(one, card)
      if (whole && one.node.fills.some((paint) => hides(paint, one.node.box))) return true
      return (whole || !one.node.clip) && within(one)
    }
    const within = ({ node, inside }: Posed) =>
      node.children.every(({ mask }) => mask !== true) && node.children.some((child) => over(child, inside))
    return within(card)
  }
  return function covered(card: Posed, beat: number): boolean {
    if (!card.node.clip || !boxed(card.node) || !coveredAt(card, beat)) return false
    const { open, close } = moment()
    if (open === close) return true
    const [first, last] = [mover.now(card.node.id, open), mover.now(card.node.id, close)]
    const rests = first.scroll === last.scroll && first.w === last.w && first.h === last.h
    return rests && coveredAt(card, open) && coveredAt(card, close)
  }
}
