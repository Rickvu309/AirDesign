import type { Graph, GraphBox, GraphGroup, GraphLine, Point, Rect, Size } from "./graph-shape.js"

export type Fault = { readonly field: string; readonly note: string }

const most = { boxes: 16, lines: 24, side: 20_000 }

class Refused extends Error {
  readonly fault: Fault
  constructor(fault: Fault) {
    super(fault.note)
    this.fault = fault
  }
}

const refuse = (field: string, note: string): never => {
  throw new Refused({ field, note })
}

type Fields = Readonly<Record<string, unknown>>

function record(field: string, raw: unknown, names: readonly string[]): Fields {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    return refuse(field, `${field} takes { ${names.join(", ")} }.`)
  const unknown = Object.keys(raw).find((key) => !names.includes(key))
  return unknown === undefined
    ? (raw as Fields)
    : refuse(field, `${field} takes no ${unknown}. Its fields: ${names.join(", ")}.`)
}

const list = (field: string, raw: unknown): readonly unknown[] =>
  raw === undefined ? [] : Array.isArray(raw) ? raw : refuse(field, `${field} takes a list.`)

const name = (field: string, raw: unknown): string =>
  typeof raw === "string" && raw.trim() !== "" ? raw : refuse(field, `${field} takes a layer id or any other word.`)

const number = (field: string, raw: unknown): number =>
  typeof raw === "number" && Math.abs(raw) <= most.side
    ? raw
    : refuse(field, `${field} takes a number of pixels, ${String(most.side)} at most.`)

const length = (field: string, raw: unknown): number => {
  const read = number(field, raw)
  return read >= 1 ? read : refuse(field, `${field} takes a number of pixels, 1 or more.`)
}

const sizeOf = (field: string, raw: Fields): Size => ({
  w: length(`${field}.w`, raw["w"]),
  h: length(`${field}.h`, raw["h"]),
})

function wordsSize(field: string, raw: unknown): Size | undefined {
  if (raw === undefined) return undefined
  const { w, h } = sizeOf(field, record(field, raw, ["w", "h"]))
  return { w: Math.ceil(w), h: Math.ceil(h) }
}

function readRect(raw: unknown): Rect {
  const read = record("box", raw, ["x", "y", "w", "h"])
  return { x: number("box.x", read["x"]), y: number("box.y", read["y"]), ...sizeOf("box", read) }
}

function readBox(raw: unknown, at: number): GraphBox {
  const field = `boxes[${String(at)}]`
  const read = record(field, raw, ["id", "w", "h", "x", "y"])
  const placed: { readonly at?: Point } =
    read["x"] === undefined && read["y"] === undefined
      ? {}
      : { at: { x: number(`${field}.x`, read["x"]), y: number(`${field}.y`, read["y"]) } }
  return { id: name(`${field}.id`, read["id"]), ...sizeOf(field, read), ...placed }
}

function readGroup(raw: unknown, at: number): GraphGroup {
  const field = `groups[${String(at)}]`
  const read = record(field, raw, ["id", "holds", "title"])
  const title = wordsSize(`${field}.title`, read["title"])
  const holds = list(`${field}.holds`, read["holds"]).map((id) => name(`${field}.holds`, id))
  if (holds.length === 0) refuse(field, `${field} holds nothing. List the ids of the boxes or groups inside it.`)
  return { id: name(`${field}.id`, read["id"]), holds, ...(title === undefined ? {} : { title }) }
}

function heldOnce(groups: readonly GraphGroup[], known: ReadonlySet<string>) {
  const holder = new Map<string, string>()
  for (const { id, holds } of groups)
    for (const held of holds) {
      if (!known.has(held)) refuse("groups", `${id} holds ${held}, which is no box or group.`)
      const other = holder.get(held)
      if (other !== undefined) refuse("groups", `${other} and ${id} both hold ${held}. Keep it in one of them.`)
      holder.set(held, id)
    }
  const above = (id: string, seen: readonly string[] = []): readonly string[] => {
    const up = holder.get(id)
    if (up === undefined) return seen
    return seen.includes(up) ? refuse("groups", `${up} holds itself.`) : above(up, [...seen, up])
  }
  return above
}

export function readGraph(fields: Fields): Graph | Fault {
  try {
    const box = readRect(fields["box"])
    const boxes = list("boxes", fields["boxes"]).map(readBox)
    const groups = list("groups", fields["groups"]).map(readGroup)
    if (boxes.length === 0) refuse("boxes", "boxes takes at least one { id, w, h }.")
    if (boxes.length > most.boxes)
      refuse("boxes", `${String(boxes.length)} boxes are too many for one picture. Draw at most ${String(most.boxes)}.`)
    const ids = [...boxes, ...groups].map(({ id }) => id)
    const known = new Set(ids)
    const twice = ids.find((id, at) => ids.indexOf(id) !== at)
    if (twice !== undefined) refuse("boxes", `Two boxes or groups are called ${twice}. Give each its own id.`)
    const above = heldOnce(groups, known)
    for (const id of ids) above(id)
    const path = list("path", fields["path"]).map((id) => name("path", id))
    const steps = path.slice(1).map((to, at) => ({ from: path[at]!, to }))
    const lines = list("lines", fields["lines"]).map((raw, at): GraphLine => {
      const field = `lines[${String(at)}]`
      const read = record(field, raw, ["from", "to", "label"])
      const [from, to] = [name(`${field}.from`, read["from"]), name(`${field}.to`, read["to"])]
      const lost = [from, to].find((id) => !known.has(id))
      if (lost !== undefined) refuse(field, `${field} names ${lost}, which is no box or group.`)
      if (from === to || above(from).includes(to) || above(to).includes(from))
        refuse(
          field,
          `The line ${from} to ${to} never leaves ${from === to ? from : "the group"}. Join two separate boxes.`,
        )
      const label = wordsSize(`${field}.label`, read["label"])
      return {
        from,
        to,
        ...(label === undefined ? {} : { label }),
        path: steps.some((step) => step.from === from && step.to === to),
      }
    })
    if (lines.length > most.lines)
      refuse("lines", `${String(lines.length)} lines are too many to follow. Draw at most ${String(most.lines)}.`)
    if (new Set(path).size !== path.length)
      refuse("path", "path names a box twice. Name each box on it once, in order.")
    const gap = steps.find((step) => !lines.some(({ from, to }) => from === step.from && to === step.to))
    if (gap !== undefined) refuse("path", `path goes ${gap.from} to ${gap.to}, but no line does. Add that line.`)
    const direction = fields["direction"]
    if (direction !== undefined && direction !== "right" && direction !== "down")
      return refuse("direction", 'direction is "right" or "down". Leave it out and the one that fits is used.')
    return { box, boxes, groups, lines, ...(direction === undefined ? {} : { direction }) }
  } catch (thrown) {
    if (thrown instanceof Refused) return thrown.fault
    throw thrown
  }
}
