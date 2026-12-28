import * as doom from "@airdesign/doom"

import { plain } from "./film-marks.js"
import { type Fields, wrongIn } from "./film-photos.js"
import type { OperationContext } from "./operation.js"

const written = {
  clock: /^\d{1,2}(?::[0-5]\d){1,2}$/,
  plain: /^-?\d+(?:\.\d+)?$/,
  either: /^-?[1-9]\d{0,2}\.\d{3}$/,
  commas: /^-?[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/,
  points: /^-?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/,
  spaces: /^-?[1-9]\d{0,2}(?:['’\u00a0\u202f ]\d{3})+(?:[.,]\d+)?$/,
}

const charsOf = (at: OperationContext, layer: doom.NodeId) => doom.propOf(at.view.nodes.get(layer), "text")?.chars ?? ""

const bareOf = (said: string) =>
  said
    .replace("−", "-")
    .replace(/[$€£¥₫đ%]/g, "")
    .trim()

export function numberIn(at: OperationContext, field: string, said: string, layer: doom.NodeId): number {
  const wrong = wrongIn(at)
  const shown = doom.numberFormOf(charsOf(at, layer))
  if (written.clock.test(said)) {
    if (shown?.clock !== true)
      wrong(field, `The design of this layer shows no time. Put a time such as "${said}" in it, then count to another.`)
    return said.split(":").reduce((all, each) => all * 60 + Number(each), 0)
  }
  const bare = bareOf(said)
  if (shown !== undefined && bare === bareOf(shown.text)) return doom.numberValueOf(shown)
  if (written.either.test(bare))
    wrong(field, `"${said}" can be read two ways. Give the number itself: ${bare.replace(".", "")} or ${bare}.`)
  if (written.plain.test(bare)) return Number(bare)
  if (written.commas.test(bare)) return Number(bare.replaceAll(",", ""))
  if (written.points.test(bare)) return Number(bare.replaceAll(".", "").replace(",", "."))
  if (written.spaces.test(bare)) return Number(bare.replace(/['’\u00a0\u202f ]/g, "").replace(",", "."))
  return wrong(field, 'Give a number such as 1904, or a time such as "6:28".')
}

function laterNumber(chars: string, first: doom.NumberForm, goal: unknown): boolean {
  let rest = chars.slice(first.at + first.text.length)
  for (let form = doom.numberFormOf(rest); form !== undefined; form = doom.numberFormOf(rest)) {
    if (doom.numberValueOf(form) === goal) return true
    rest = rest.slice(form.at + form.text.length)
  }
  return false
}

function counted(at: OperationContext, count: unknown, layer: doom.NodeId): Fields {
  const chars = charsOf(at, layer)
  const form = doom.numberFormOf(chars)
  const goal = typeof count === "string" ? numberIn(at, "count", count, layer) : count
  if (form === undefined) return { to: { count: goal } }
  const shown = doom.numberValueOf(form)
  if (shown !== goal && laterNumber(chars, form, goal))
    wrongIn(at)(
      "count",
      `The first number of a text counts, and here that is ${form.text}. Put the other one in a text of its own.`,
    )
  if (form.clock === true) return shown === 0 ? { from: { count: goal } } : { to: { count: shown === goal ? 0 : goal } }
  return shown === goal ? { from: { count: 0 } } : { to: { count: goal } }
}

export function withCount(at: OperationContext, { count, ...asked }: Fields, layer: doom.NodeId): Fields {
  if (count === undefined) return asked
  if (asked.steps !== undefined) wrongIn(at)("count", "With steps, give count in each step.")
  const { from, to } = counted(at, count, layer)
  return {
    ...asked,
    ...(plain(from) && { from: { ...from, ...(asked.from as Fields | undefined) } }),
    ...(plain(to) && { to: { ...to, ...(asked.to as Fields | undefined) } }),
  }
}

export function countGone(move: doom.Move): doom.Move {
  const { from, to, ...kept } = move
  const without = (pose: doom.Move["from"]) => {
    const { count: _count, ...rest } = pose ?? {}
    return Object.keys(rest).length === 0 ? undefined : rest
  }
  const [starts, ends] = [without(from), without(to)]
  return { ...kept, ...(starts && { from: starts }), ...(ends && { to: ends }) }
}
