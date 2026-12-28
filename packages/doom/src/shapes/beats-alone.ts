import type { Doom, Node, Props } from "../model/index.js"
import { childrenOf, propOf } from "../model/index.js"

type Motion = Props["motion"]
type Move = Motion["moves"][number]

const longest = 256

function partsOf(fold: Doom, node: Node, { by, part, from, to, steps = [] }: Move): number {
  const text = propOf(node, "text")?.chars
  const masked = [from, to, ...steps].some((pose) => pose?.mask === true)
  const cut = by ?? (masked && text !== undefined ? "line" : undefined)
  if (cut === "child") return childrenOf(fold, node.id).filter((each) => propOf(each, "hidden") !== true).length
  if (cut === undefined || text === undefined) return 1
  const words = part === undefined ? text : text.split(part.words).length > (part.nth ?? 1) ? part.words : ""
  if (cut === "letter") return words.replace(/\s/gu, "").length
  return words.split(cut === "line" ? /\n/u : /\s+/u).filter((each) => each.trim() !== "").length
}

function lastRank(count: number, order: Move["order"]): number {
  const half = Math.max(0, count - 1) / 2
  return order === "middle" ? half : order === "edges" ? Math.floor(half) : half * 2
}

export function lengthAlone(fold: Doom, node: Node | undefined, move: Move): number {
  const { for: way = 1, steps, back = false, repeat = 0, every = 0, order } = move
  const once = steps === undefined ? way * (back ? 2 : 1) : Math.max(...steps.map(({ at }) => at))
  const parts = every === 0 || node === undefined ? 1 : partsOf(fold, node, move)
  return once * (1 + repeat) + every * lastRank(parts, order)
}

export function beatsAlone(fold: Doom, node: Node): Motion | undefined {
  const motion = propOf(node, "motion")
  if (motion === undefined) return undefined
  const moves = motion.moves.map((move): Move => {
    const { id, at, with: beside, after, before, plus } = move
    const starts = { at, with: beside, after, before, plus }
    const said = Object.fromEntries(Object.entries(starts).filter(([, value]) => value !== undefined))
    return { id, ...said, for: Math.min(longest, lengthAlone(fold, node, move)) }
  })
  return { moves }
}
