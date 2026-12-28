import type { Color, Hex, Move, Resolved } from "@airdesign/doom"
import { rankOf } from "../motion.js"
import type { Across } from "../riding.js"
import type { Ease, Key, Pose, Track } from "../shot.js"
import { gripsOf, type Said, type Turn } from "./grip.js"
import { groupedBy } from "./groups.js"
import { type Lines, linesFrom } from "./line.js"
import { pathsIn, placeOf, type Where } from "./stand.js"
import { charsOf, lineHeight, partsIn, pieceOf, restOf } from "./text.js"
import { type Fault, lengthOf, type Moves, type Spans } from "./when.js"

type Tools = {
  readonly paths: ReturnType<typeof pathsIn>
  readonly spans: Spans
  readonly color: (color: Color) => Hex
  readonly across: Across
}
type Adding = (layer: string, track: Track) => void
type Plain = Partial<Pose>
type Handed = { readonly at: number; readonly shown: 0 | 1; readonly again?: true }

export const easeOf = (feel: Move["feel"] = "soft"): Ease =>
  typeof feel === "object" && "x1" in feel ? [feel.x1, feel.y1, feel.x2, feel.y2] : feel

const inks = ["fill", "ink", "stroke", "markFill"] as const
const comes = 0.35
const settles = 0.8
const leaves = 0.4

const reads = (node: Resolved, move: Move): Move["by"] => {
  const masked = [move.from, move.to, ...(move.steps ?? [])].some((pose) => pose?.mask === true)
  return move.by ?? (masked && node.text !== null ? "line" : undefined)
}

export const spreadOf =
  (paths: Tools["paths"]) =>
  (layer: string, move: Move): number => {
    const { every = 0, part, order = "first" } = move
    const node = paths.get(layer)?.at(-1)
    const by = node && reads(node, move)
    if (by === undefined || every === 0 || node === undefined) return 0
    const count = partsIn(node, by, part && pieceOf(charsOf(node), part))
    return every * Math.max(0, ...Array.from({ length: count }, (_, at) => rankOf(order, at, count)))
  }

const groupOf = (node: Resolved, move: Move) => {
  const by = reads(node, move)
  return by === undefined && move.part === undefined
    ? ""
    : JSON.stringify([by, move.part, move.every, move.order, move.near])
}

function delaysFrom(near: string, node: Resolved, every: number, where: Where, beat: number): readonly number[] {
  const middle = (id: string) => {
    const stand = where(id, beat)
    if (stand === undefined) return { x: 0, y: 0 }
    const { x, y, w, h } = placeOf(stand)
    return { x: x + w / 2, y: y + h / 2 }
  }
  const from = middle(near)
  const far = node.children.map(({ id }) => {
    const { x, y } = middle(id)
    return Math.round(Math.hypot(x - from.x, y - from.y))
  })
  const ranks = [...new Set(far)].toSorted((one, other) => one - other)
  return far.map((each) => every * ranks.indexOf(each))
}

const becoming = ({ box, radius, fills: [fill] }: Resolved, zoom: number, lines: Lines): Plain => ({
  w: box.w * zoom,
  h: box.h * zoom,
  radius: radius[0] * zoom,
  ...(fill?.kind === "solid" && lines.rest("fill") !== undefined ? { fill: fill.color } : {}),
})

export function tracksOf(motion: Moves, tools: Tools, where: Where, faults: Fault[]) {
  const tracks: Record<string, Track[]> = {}
  const handed = new Map<string, Handed[]>()
  const { met, heldOn, letGo, curve } = gripsOf(where, tools.across, faults)
  const add: Adding = (layer, track) => (tracks[layer] ??= []).push(track)

  for (const [layer, { moves }] of Object.entries(motion)) {
    const node = tools.paths.get(layer)?.at(-1)
    if (node === undefined) continue
    const chars = charsOf(node)
    const groups = groupedBy(moves, (move) => groupOf(node, move))
    for (const own of groups.values()) {
      const lines = linesFrom(restOf(node, chars))
      const movers = new Map<string, number>()
      const [first] = own as [Move, ...Move[]]
      const piece = first.part && pieceOf(chars, first.part)
      if (first.part !== undefined && piece === undefined) {
        for (const { id } of own) faults.push({ why: "gone-words", layer, move: id, names: first.part.words })
        continue
      }
      const spanAt = ({ id }: Move) => tools.spans.get(layer)!.get(id)!
      const sorted = own.toSorted((one, other) => spanAt(one).start - spanAt(other).start)
      const [bent, holds]: [Key[], Turn["holds"]] = [[], []]
      for (const move of sorted) play({ layer, node, move, lines, movers, bent, holds, start: spanAt(move).start })
      const keys = [...holds, ...lines.keys()].toSorted((one, other) => one.at - other.at)
      if (keys.length === 0) continue
      const by = reads(node, first)
      const pivots = new Set(own.flatMap(({ pivot }) => (pivot === undefined ? [] : [pivot.join()])))
      if (pivots.size > 1) faults.push({ why: "two-pivots", layer })
      const last = <Name extends "pivot" | "pin" | "side" | "caret">(name: Name) => {
        const held = own.findLast((move) => move[name] !== undefined)?.[name]
        return held === undefined ? {} : { [name]: held }
      }
      const { near, every = 0, order } = first
      const parted = {
        ...(by === undefined ? {} : { by }),
        ...(piece === undefined ? {} : { part: piece }),
        ...(by === undefined || every === 0 ? {} : { each: every }),
        ...(order === undefined ? {} : { order }),
        ...(near !== undefined && by === "child"
          ? { delays: delaysFrom(near, node, every, where, spanAt(first).start) }
          : {}),
      }
      add(layer, {
        ...parted,
        ...last("pivot"),
        ...last("pin"),
        ...last("side"),
        ...last("caret"),
        keys,
      })
      if (bent.length > 0) add(layer, { ...parted, keys: bent })
    }
  }

  function plainOf(turn: Turn, said: Said, beat: number): Plain {
    const { layer, node, move, lines } = turn
    const {
      on,
      as,
      word,
      stay: _stay,
      mask,
      fill: _fill,
      ink: _ink,
      stroke: _stroke,
      markFill: _markFill,
      ...numbers
    } = said
    const plain: Record<string, unknown> = { ...numbers }
    for (const ink of inks) if (said[ink] !== undefined) plain[ink] = tools.color(said[ink])
    if (mask !== undefined) {
      plain.mask = mask ? 1 : 0
      const high = lineHeight(node)
      if (mask && high > 0 && said.opacity === undefined && Math.abs(said.y ?? 0) < high)
        plain.y = (said.y ?? 0) < 0 ? -high : high
    }
    const target = as ?? on
    if (target !== undefined) {
      const found = met(turn, target, beat, as === undefined ? word : undefined)
      if (found !== undefined) {
        plain.x = found.x + (said.x ?? 0)
        plain.y = found.y + (said.y ?? 0)
        if (as !== undefined) Object.assign(plain, becoming(found.there.node, found.zoom, lines))
      }
    }
    for (const name of Object.keys(plain) as (keyof Pose)[])
      if (lines.rest(name) === undefined && name !== "markFill") {
        faults.push({ why: name === "count" ? "no-number" : "no-text", layer, move: move.id, names: name })
        delete plain[name]
      }
    return plain as Plain
  }

  function handOver({ layer, node, move, start }: Turn, long: number) {
    const { from, to, back = false, repeat = 0 } = move
    const { once } = lengthOf(move)
    const give = (target: string, one: Handed) => handed.set(target, [...(handed.get(target) ?? []), one])
    const met = (target: string | undefined) => target !== undefined && target !== layer && tools.paths.has(target)
    const fade = (keys: readonly Key[]) => {
      for (const { id } of node.children) add(id, { keys })
    }
    if (met(from?.as)) {
      give(from!.as!, { at: start, shown: 0 })
      fade([
        { at: start + comes * long, opacity: 0 },
        { at: start + settles * long, opacity: 1, ease: "even" },
      ])
    }
    if (!met(to?.as)) return
    const rounds = Array.from({ length: repeat + 1 }, (_, round) => start + round * once)
    for (const at of rounds) {
      give(to!.as!, { at: at + long, shown: 1 })
      if (back) give(to!.as!, { at: at + long, shown: 0, again: true })
    }
    fade(
      rounds.flatMap((at): Key[] => [
        { at, opacity: 1, ease: "cut" },
        { at: at + leaves * long, opacity: 0, ease: "even" },
        ...(back
          ? ([
              { at: at + (2 - leaves) * long, opacity: 0, ease: "cut" },
              { at: at + 2 * long, opacity: 1, ease: "even" },
            ] as const)
          : []),
      ]),
    )
  }

  function play(turn: Turn) {
    const { layer, move, lines, movers, start } = turn
    const { once } = lengthOf(move)
    const ease = easeOf(move.feel)
    const way = move.for ?? 1
    const cut = new Map<string, number | undefined>()
    const halts = (from: number) => {
      if (letGo(turn, from)) for (const name of ["x", "y"]) cut.set(name, movers.get(name))
    }
    const go = (from: number, to: number, pose: Plain, feel: Ease, home = false, said: Said = {}) => {
      if ((pose.x ?? pose.y) !== undefined) {
        halts(from)
        curve(turn, pose, (home ? -1 : 1) * (move.bend ?? 0), from, to, feel)
      }
      const on = heldOn(turn, said, to)
      if (on !== undefined) {
        for (const name of ["x", "y"] as const) {
          if (to > from && lines.keep(name, from)) cut.set(name, movers.get(name))
          movers.set(name, move.id)
        }
        turn.holds.push({ at: to, ease: to > from ? feel : "cut", on })
      }
      for (const [name, value] of Object.entries(pose) as [keyof Pose, number | string][]) {
        if (on !== undefined && (name === "x" || name === "y")) continue
        const masked = name === "mask"
        if (masked && (value === 1 || value === lines.now(name, from))) lines.set(name, from, value)
        else if (lines.go(name, from, to, masked ? 0 : value, masked ? "cut" : feel)) cut.set(name, movers.get(name))
        movers.set(name, move.id)
      }
    }
    for (let round = 0; round <= (move.repeat ?? 0); round += 1) {
      const at = start + round * once
      if (move.steps !== undefined) {
        const steps = move.steps.toSorted((one, other) => one.at - other.at)
        for (const [index, { at: beat, feel, ...said }] of steps.entries()) {
          const plain = plainOf(turn, said, at + beat)
          const own = feel === undefined ? ease : easeOf(feel)
          if (index === 0 && beat === 0) {
            const on = heldOn(turn, said, at)
            const { x: _x, y: _y, ...rest } = plain
            set(on === undefined ? plain : rest, at)
            if (on !== undefined) turn.holds.push({ at, ease: "cut", on })
          } else go(at + (steps[index - 1]?.at ?? 0), at + beat, plain, own, false, said)
        }
        continue
      }
      const [from, to] = [move.from && plainOf(turn, move.from, at), move.to && plainOf(turn, move.to, at + way)]
      const names = Object.keys({ ...from, ...to }) as (keyof Pose)[]
      if (names.includes("x") || names.includes("y")) halts(at)
      const beside = at > 0 && lines.since("x") < 0 && turn.holds.length === 0 && heldOn(turn, move.from ?? {}, at)
      if (beside) turn.holds.push({ at: 0, ease: "cut", on: beside })
      const before = Object.fromEntries(names.map((name) => [name, from?.[name] ?? lines.now(name, at)])) as Plain
      const after = Object.fromEntries(names.map((name) => [name, to?.[name] ?? lines.rest(name)])) as Plain
      if (from !== undefined) set(from, at)
      go(at, at + way, to === undefined ? after : { ...after, ...to }, ease, false, move.to)
      if (move.back === true) go(at + way, at + 2 * way, before, ease, true)
    }
    handOver(turn, way)
    if (cut.size > 0) {
      const [other] = cut.values()
      const names = [...cut].flatMap(([name, by]) => (by === other ? [name] : [])).join(", ")
      faults.push({ why: "clash", layer, move: move.id, names, ...(other === undefined ? {} : { other }) })
    }

    function set(pose: Plain, at: number) {
      for (const [name, value] of Object.entries(pose) as [keyof Pose, number | string][]) {
        lines.set(name, at, value)
        movers.set(name, move.id)
      }
    }
  }

  for (const [layer, events] of handed) {
    const sorted = events.toSorted((one, other) => one.at - other.at)
    const first = sorted.findIndex(({ shown, again }) => shown === 0 && again !== true)
    if (first < 0) continue
    add(layer, {
      keys: [
        { at: sorted[first]!.at - 1, opacity: 1 },
        ...sorted.slice(first).map(({ at, shown }) => ({ at, opacity: shown, ease: "cut" as const })),
      ],
    })
  }
  return tracks
}
