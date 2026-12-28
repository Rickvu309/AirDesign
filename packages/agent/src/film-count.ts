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

const isSaid = (chars: string, { text }: doom.NumberForm, said: string) =>
  said.trim() !== "" && chars.includes(said.trim()) && doom.numberFormOf(said)?.text === text

function alikeIn({ point, comma, clock }: doom.NumberForm, bare: string): number | undefined {
  if (clock === true || point === "" || !/^-?\d/.test(bare)) return undefined
  const [whole = "", part, ...more] = bare.replace("-", "").split(point)
  const groups = whole.split(comma)
  const isWhole = groups.length === 1 || groups.slice(1).every((group) => group.length === 3)
  if (more.length > 0 || !isWhole || ![...groups, part ?? "0"].every((digits) => /^\d+$/.test(digits))) return undefined
  return Number(`${bare.startsWith("-") ? "-" : ""}${groups.join("")}.${part ?? "0"}`)
}

const wordsOf = (chars: string, { at, text }: doom.NumberForm) =>
  [chars.slice(0, at), chars.slice(at + text.length)].map((part) => part.trim().toLowerCase().replace(/s$/, ""))

function wordedIn(chars: string, shown: doom.NumberForm | undefined, said: string): string | undefined {
  const form = doom.numberFormOf(said)
  if (shown === undefined || form === undefined || form.text === said.trim()) return undefined
  return doom.sameValue(wordsOf(chars, shown), wordsOf(said, form)) ? form.text : undefined
}

export function numberIn(at: OperationContext, field: string, said: string, layer: doom.NodeId): number {
  const wrong = wrongIn(at)
  const chars = charsOf(at, layer)
  const shown = doom.numberFormOf(chars)
  if (written.clock.test(said)) {
    if (shown !== undefined && shown.clock !== true && /\d:\d\d/.test(chars)) wrong(field, firstCounts(shown))
    if (shown?.clock !== true)
      wrong(field, `The design of this layer shows no time. Put a time such as "${said}" in it, then count to another.`)
    return said.split(":").reduce((all, each) => all * 60 + Number(each), 0)
  }
  if (shown !== undefined && isSaid(chars, shown, said)) return doom.numberValueOf(shown)
  const worded = wordedIn(chars, shown, said)
  if (worded !== undefined) return numberIn(at, field, worded, layer)
  const bare = bareOf(said)
  const alike = shown && alikeIn(shown, bare)
  if (alike !== undefined) return alike
  if (written.either.test(bare))
    wrong(field, `"${said}" can be read two ways. Give the number itself: ${bare.replace(".", "")} or ${bare}.`)
  if (written.plain.test(bare)) return Number(bare)
  if (written.commas.test(bare)) return Number(bare.replaceAll(",", ""))
  if (written.points.test(bare)) return Number(bare.replaceAll(".", "").replace(",", "."))
  if (written.spaces.test(bare)) return Number(bare.replace(/['’\u00a0\u202f ]/g, "").replace(",", "."))
  return wrong(field, 'Give a number such as 1904, or a time such as "6:28".')
}

const firstCounts = ({ text }: doom.NumberForm) =>
  `The first number of a text counts, and here that is ${text}. Put the other one in a text of its own.`

const outOf = /^\s*(?:\/|of|out of|von|de|sur|trên)\s*$/iu

function laterNumber(chars: string, first: doom.NumberForm, goal: unknown): boolean {
  let rest = chars.slice(first.at + first.text.length)
  for (let form = doom.numberFormOf(rest); form !== undefined; form = doom.numberFormOf(rest)) {
    if (doom.numberValueOf(form) === goal) return !outOf.test(rest.slice(0, form.at))
    rest = rest.slice(form.at + form.text.length)
  }
  return false
}

function counted(at: OperationContext, count: unknown, layer: doom.NodeId): Fields {
  const chars = charsOf(at, layer)
  const form = doom.numberFormOf(chars)
  if (count === true && form === undefined)
    wrongIn(at)("count", `This layer shows no number. It says "${chars.slice(0, 80)}".`)
  if (count === true) return { from: { count: 0 } }
  const goal = typeof count === "string" ? numberIn(at, "count", count, layer) : count
  if (form === undefined) return { to: { count: goal } }
  const shown = doom.numberValueOf(form)
  if (shown !== goal && laterNumber(chars, form, goal)) wrongIn(at)("count", firstCounts(form))
  if (form.clock === true) return shown === 0 ? { from: { count: goal } } : { to: { count: shown === goal ? 0 : goal } }
  if (goal === 0 && shown > 0)
    at.noted(() => [`It counts from ${form.text} down to 0. To count up from 0 to ${form.text}, write count: true.`])
  return shown === goal ? { from: { count: 0 } } : { to: { count: goal } }
}

function countsUp({ from, to, ...asked }: Fields): Fields {
  const says = (pose: unknown) => plain(pose) && pose.count === true
  if (!says(from) && !says(to))
    return { ...asked, ...(from !== undefined && { from }), ...(to !== undefined && { to }) }
  const kept = (pose: unknown) => {
    const { count: _count, ...rest } = (pose ?? {}) as Fields
    return Object.keys(rest).length === 0 ? undefined : rest
  }
  const [starts, ends] = [kept(from), kept(to)]
  return { ...asked, ...(starts && { from: starts }), ...(ends && { to: ends }), count: true }
}

export function withCount(at: OperationContext, told: Fields, layer: doom.NodeId): Fields {
  const { count, ...asked } = countsUp(told)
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
