import * as doom from "@airdesign/doom"

import { plain } from "./film-marks.js"
import { type Fields, photosIn, wrongIn } from "./film-photos.js"
import { weightName } from "./film-weights.js"
import type { Operation, OperationContext } from "./operation.js"

const painted: ReadonlySet<string> = new Set([
  ...["ground", "fill", "stroke", "color", "ink", "markFill", "recolor", "gradient"],
])
const bare: ReadonlySet<string> = new Set(["fill", "stroke"])
const short = /^#(?:[\da-f]{3}|[\da-f]{4})$/i
const mostTold = 6

function asMeant(value: unknown, field = "", inside = false): unknown {
  if (field === "weight" && !inside) return weightName(value)
  if (typeof value === "string") {
    if (!painted.has(field)) return value
    if (value === "transparent" && bare.has(field) && !inside) return "none"
    if (!short.test(value)) return value
    const digits = [...value.slice(1)].map((digit) => digit + digit).join("")
    return `#${digits.length === 8 && /ff$/i.test(digits) ? digits.slice(0, 6) : digits}`
  }
  if (Array.isArray(value)) return value.map((each: unknown) => asMeant(each, field, inside))
  if (!plain(value) || field === "props") return value
  const poses = inside || field === "from" || field === "to" || field === "steps"
  return Object.fromEntries(Object.entries(value).map(([name, each]) => [name, asMeant(each, name, poses)]))
}

function byName(at: OperationContext, value: unknown, field: string): unknown {
  if (typeof value !== "string" || at.view.nodes.has(value as doom.NodeId) || photosIn(at.view).has(value)) return value
  const shots = doom.slidesOf(at.view)
  const found = shots.flatMap((shot) =>
    [shot, ...doom.descendantsOf(at.view, shot.id)].flatMap((node) =>
      doom.propOf(node, "name") === value ? [{ id: node.id, shot }] : [],
    ),
  )
  if (found.length < 2) return found[0]?.id ?? value
  const told = found
    .slice(0, mostTold)
    .map(({ id, shot }) => (id === shot.id ? `${id}, a shot` : `${id} in shot ${shot.id}`))
  const more = found.length > mostTold ? ` and ${String(found.length - mostTold)} more` : ""
  return wrongIn(at)(field, `${String(found.length)} have this name: ${told.join("; ")}${more}. Give the id.`)
}

const idFields = ["target", "targets", "parent", "after", "before", "above", "under"] as const

export function heard(held: Operation): Operation {
  if (held.readsNoDeck === true) return held
  return {
    ...held,
    run: (at, fields) => {
      const named = { node: (id: unknown, field: string) => at.node(byName(at, id, field), field) }
      const listening = Object.create(at, Object.getOwnPropertyDescriptors(named)) as OperationContext
      const said = asMeant(fields) as Fields
      const ids = idFields.flatMap((field) => {
        const value = said[field]
        if (value === undefined) return []
        const each = Array.isArray(value)
          ? value.map((one: unknown) => byName(at, one, field))
          : byName(at, value, field)
        return [[field, each] as const]
      })
      return held.run(listening, { ...said, ...Object.fromEntries(ids) })
    },
  }
}
