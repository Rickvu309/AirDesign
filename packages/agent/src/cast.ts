import * as doom from "@airdesign/doom"
import { castOf, quote } from "@airdesign/taste"

import { redrawBlock } from "./block-edit.js"
import { deckOrder } from "./deck-define.js"
import type { OperationContext } from "./operation.js"

type Look = Readonly<Record<string, unknown>>
type Member = { readonly name: string; readonly look: Look }

const listed = (words: readonly string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)!}`
const keyOf = (name: string) => name.trim().toLowerCase()
const isLook = (value: unknown): value is Look => typeof value === "object" && value !== null && !Array.isArray(value)
const nameOf = (value: unknown) => (isLook(value) && typeof value.name === "string" ? value.name : undefined)
const sameLook = (a: Look, b: Look) => doom.sameValue(a, b)

function castIn(view: doom.Doom, block: string, fields: readonly string[]): Map<string, Member> {
  const cast = new Map<string, Member>()
  for (const node of deckOrder(view, block)) {
    const props = doom.propOf(node, "origin")!.props as Look
    for (const field of fields) {
      const name = nameOf(props[field])
      if (name !== undefined && !cast.has(keyOf(name))) cast.set(keyOf(name), { name, look: props[field] as Look })
    }
  }
  return cast
}

const unasked = (look: Look) =>
  Object.entries(look)
    .filter(([key]) => key !== "name")
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join(", ")

export function castProps(view: doom.Doom, block: string, raw: unknown) {
  const fields = castOf(block)
  const changed = new Map<string, Member>()
  if (fields.length === 0 || !isLook(raw)) return { props: raw, notes: [], changed }
  const cast = castIn(
    view,
    block,
    fields.map(([field]) => field),
  )
  const notes: string[] = []
  const props: Record<string, unknown> = { ...raw }
  for (const [field, { fresh, alike }] of fields) {
    const given = raw[field]
    if (typeof given === "string") {
      const found = cast.get(keyOf(given))
      if (found !== undefined) {
        props[field] = found.look
        continue
      }
      const look = {
        name: given,
        ...fresh(
          given,
          [...cast.values()].map((each) => each.look),
        ),
      }
      cast.set(keyOf(given), { name: given, look })
      props[field] = look
      notes.push(
        `${quote(given)} has no look yet, so it draws with ${unasked(look)}. Set look: { name: ${quote(given)}, build, hair, face, outfit, hairInk } in one panel and every panel with that name redraws.`,
      )
      continue
    }
    const name = nameOf(given)
    if (name === undefined || !isLook(given)) continue
    const found = cast.get(keyOf(name))
    const look = found === undefined ? given : { ...found.look, ...given }
    props[field] = look
    if (found !== undefined && sameLook(look, found.look)) continue
    cast.set(keyOf(name), { name, look })
    if (found !== undefined) changed.set(keyOf(name), { name, look })
    for (const [key, other] of cast) {
      const same = key === keyOf(name) ? [] : alike(look, other.look)
      if (same.length > 0)
        notes.push(
          `${quote(name)} and ${quote(other.name)} draw alike: the same ${listed(same)}. Give one another hair, hairInk, outfit or face so readers tell them apart.`,
        )
    }
  }
  return { props, notes, changed }
}

export async function followCast(
  at: OperationContext,
  block: string,
  changed: ReadonlyMap<string, Member>,
  self: doom.NodeId | undefined,
) {
  if (changed.size === 0) return
  const fields = castOf(block).map(([field]) => field)
  const redrawn = new Map<string, number>()
  const kept: string[] = []
  for (const node of deckOrder(at.view, block)) {
    if (node.id === self) continue
    const props = doom.propOf(node, "origin")!.props as Look
    const given: Record<string, unknown> = {}
    for (const field of fields) {
      const name = nameOf(props[field])
      const member = name === undefined ? undefined : changed.get(keyOf(name))
      if (member !== undefined && !sameLook(member.look, props[field] as Look)) given[field] = member.look
    }
    const names = Object.values(given).map((look) => nameOf(look)!)
    if (names.length === 0) continue
    if (at.guarded(node.id)) {
      kept.push(`${node.id} keeps its look because a person is changing it.`)
      continue
    }
    await redrawBlock(at, at.view.nodes.get(node.id)!, given)
    for (const name of names) redrawn.set(name, (redrawn.get(name) ?? 0) + 1)
  }
  at.swapped([
    ...[...redrawn].map(
      ([name, count]) => `${quote(name)} is redrawn in ${String(count)} more ${count === 1 ? "panel" : "panels"}.`,
    ),
    ...kept,
  ])
}
