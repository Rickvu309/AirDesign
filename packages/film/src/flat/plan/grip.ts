import type { Move, Resolved } from "@airdesign/doom"
import { feelAt } from "../feel.js"
import type { Across } from "../riding.js"
import type { Ease, Key, On } from "../shot.js"
import { bentKeys } from "./bend.js"
import type { Lines } from "./line.js"
import { meeting, seenFrom, type Where } from "./stand.js"
import { charsOf, pieceOf, spotIn } from "./text.js"
import type { Fault } from "./when.js"

export type Said = NonNullable<Move["from"]>
type Hold = { readonly at: number; readonly ease: Ease; readonly on: On }
type Point = { readonly x: number; readonly y: number }
export type Turn = {
  readonly layer: string
  readonly node: Resolved
  readonly move: Move
  readonly lines: Lines
  readonly movers: Map<string, number>
  readonly bent: Key[]
  readonly holds: Hold[]
  readonly start: number
}

const marks = 12
const near = 24

const mixed = (one: Point, other: Point, time: number): Point => ({
  x: one.x + (other.x - one.x) * time,
  y: one.y + (other.y - one.y) * time,
})

export function gripsOf(where: Where, across: Across, faults: Fault[]) {
  function met({ layer, node, move }: Turn, on: string, beat: number, word: Said["word"]) {
    const [here, stands] = [where(layer, beat), where(on, beat)]
    if (here === undefined || stands === undefined) {
      faults.push({ why: "gone-layer", layer, move: move.id, names: on })
      return undefined
    }
    const there = seenFrom(here, stands, across, beat)
    const piece = word && pieceOf(charsOf(there.node), word)
    const spot = piece && spotIn(there.node, piece)
    if (word !== undefined && spot === undefined)
      faults.push({ why: "gone-words", layer, move: move.id, names: word.words })
    return { ...meeting(here, node, there, spot), there, spot }
  }

  function heldOn(turn: Turn, { on, word, stay, x = 0, y = 0 }: Said, beat: number): On | undefined {
    const { by, part } = turn.move
    const found = stay === true && on !== undefined && (by ?? part) === undefined && met(turn, on, beat, word)
    if (!found) return undefined
    const { zoom, spot, there } = found
    const { w, h } = there.node.box
    const middle = spot === undefined ? { x: w / 2, y: h / 2 } : { x: spot.x + spot.w / 2, y: spot.y + spot.h / 2 }
    if (w === 0 || h === 0) return undefined
    const beside = (by: number) => (zoom === 0 ? 0 : by / zoom)
    return { layer: on, x: (middle.x + beside(x)) / w, y: (middle.y + beside(y)) / h }
  }

  function standsOn({ layer, node }: Turn, { on }: Hold, beat: number): Point | undefined {
    const [here, stands] = [where(layer, beat), where(on.layer, beat)]
    if (here === undefined || stands === undefined) return undefined
    const there = seenFrom(here, stands, across, beat)
    const { w, h } = there.node.box
    return meeting(here, node, there, { x: on.x * w, y: on.y * h, w: 0, h: 0 })
  }

  function letGo(turn: Turn, beat: number): boolean {
    const { lines, holds } = turn
    const last = holds.at(-1)
    const since = Math.max(lines.since("x"), lines.since("y"))
    if (last === undefined || since >= last.at) return false
    const put = ({ x, y }: Point, at: number, ease: Ease) => {
      lines.put("x", at, x, ease)
      lines.put("y", at, y, ease)
    }
    const goal = standsOn(turn, last, beat)
    if (goal === undefined) return false
    if (last.at <= beat) {
      put(goal, beat, "cut")
      return false
    }
    holds.pop()
    const held = holds.at(-1)
    const from = Math.max(since, held?.at ?? 0)
    const startAt = (at: number): Point =>
      (held !== undefined && held.at > since ? standsOn(turn, held, at) : undefined) ?? {
        x: lines.now("x", from) as number,
        y: lines.now("y", from) as number,
      }
    let stood = startAt(beat)
    for (let mark = 1; mark <= marks; mark += 1) {
      const at = from + ((beat - from) * mark) / marks
      stood = mixed(startAt(at), standsOn(turn, last, at) ?? goal, feelAt(last.ease, (at - from) / (last.at - from)))
      put(stood, at, "even")
    }
    return Math.hypot(goal.x - stood.x, goal.y - stood.y) > near
  }

  function curve({ lines, bent }: Turn, goal: Partial<Point>, bend: number, from: number, to: number, feel: Ease) {
    const after = bent.findIndex(({ at }) => at > from)
    const [before, next] = after < 0 ? [bent.at(-1), undefined] : [bent[after - 1], bent[after]]
    const spot = (key: Key | undefined): Point => ({ x: key?.x ?? 0, y: key?.y ?? 0 })
    const off =
      next === undefined || before === undefined
        ? spot(before)
        : mixed(spot(before), spot(next), (from - before.at) / (next.at - before.at))
    if (after >= 0) bent.length = after
    const way = (name: "x" | "y") => {
      const value = goal[name]
      return value === undefined ? 0 : value - (lines.now(name, from) as number)
    }
    bent.push(...bentKeys({ x: way("x"), y: way("y") }, bend, from, to, feel, off))
  }

  return { met, heldOn, letGo, curve }
}
