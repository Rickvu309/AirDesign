import * as doom from "@airdesign/doom"
import { rebuildOf, roomOfLayer } from "@airdesign/taste"

import { keptNames } from "./agent-read.js"
import { refused } from "./answer.js"
import { expanded } from "./block-edit.js"
import { deckRedraw, drawnFromDeck } from "./deck-redraw.js"
import type { OperationContext } from "./operation.js"

const fieldsOf: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(keptNames).map(([field, name]) => [name, field]),
)
const names = Object.keys(fieldsOf)

function blockHolding(view: doom.Doom, node: doom.Node): doom.Node | undefined {
  for (let at: doom.Node | undefined = node; at !== undefined;) {
    if (doom.propOf(at, "origin") !== undefined) return at
    const up: doom.NodeId | undefined = doom.parentOf(at)?.id
    at = up === undefined ? undefined : view.nodes.get(up)
  }
  return undefined
}

export async function release(at: OperationContext, target: unknown, asked: unknown): Promise<string> {
  const node = at.node(target, "target")
  const root = blockHolding(at.view, node)
  const kept = Object.keys(doom.handOf(node)).filter((field) => field !== doom.blockMark)
  const heldNames = names.filter((name) => kept.some((field) => field.split(".")[0] === fieldsOf[name]))
  const holds = heldNames.length === 0 ? "keeps no field by hand" : `keeps ${heldNames.join(", ")} by hand`
  if (root === undefined)
    return at.refuse(
      refused("field", { field: "target", note: `${node.id} is not in a block, so there is nothing to release.` }),
    )
  if (
    !Array.isArray(asked) ||
    asked.length === 0 ||
    asked.some((name) => typeof name !== "string" || !names.includes(name))
  )
    return at.refuse(
      refused("field", {
        field: "release",
        note: `Give release a list of fields from ${names.join(", ")}. ${node.id} ${holds}.`,
      }),
    )
  const loose = (asked as string[]).find((name) => !heldNames.includes(name))
  if (loose !== undefined)
    return at.refuse(
      refused("field", { field: "release", note: `${node.id} does not keep ${loose} by hand: it ${holds}.` }),
    )
  const fields = kept.filter((field) => (asked as string[]).some((name) => fieldsOf[name] === field.split(".")[0]))
  const origin = doom.propOf(root, "origin")!
  if (drawnFromDeck(origin)) {
    const redraw = deckRedraw(at.view, origin, {})
    if ("note" in redraw) return at.refuse(refused("field", { field: "target", note: redraw.note }))
    await at.step({
      op: "rebuild",
      target: root.id,
      base: redraw.base,
      next: redraw.next,
      release: { node: node.id, fields },
    })
    return released(at, node, asked as string[])
  }
  const { base, next } = expanded(at, "props", origin.block, ({ theme, size, values }) =>
    rebuildOf(origin, {}, { theme, size, values, room: roomOfLayer(root) }),
  )
  await at.step({ op: "rebuild", target: root.id, base, next, release: { node: node.id, fields } })
  return released(at, node, asked as string[])
}

function released(at: OperationContext, node: doom.Node, asked: readonly string[]): string {
  const words = (layer: doom.Node | undefined) => {
    const text = doom.propOf(layer, "text")
    return text === undefined ? undefined : doom.textToMarkdown(text)
  }
  const was = words(node)
  const now = words(at.view.nodes.get(node.id))
  const drawn = `${node.id} draws its ${asked.join(", ")} from its block again`
  if (!asked.includes("text") || was === undefined || now === undefined || was === now) return `${drawn}.`
  return `${drawn}: it printed ${JSON.stringify(was)}, typed by hand, and now prints ${JSON.stringify(now)}, with the block's own text look. Tell the person whose words were replaced.`
}
