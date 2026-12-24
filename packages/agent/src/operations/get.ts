import * as doom from "@airdesign/doom"

import { readForAgent, wordsAhead } from "../agent-read.js"
import { refused } from "../answer.js"
import { readAnswer } from "../deck-read.js"
import { layoutChecked, mostAsked } from "../budget.js"
import { handBack } from "../hand-back.js"
import { defineOperation, kindWords, limitOf, type OperationContext } from "../operation.js"
import { listed } from "../problems-answer.js"
import { imagesIn, readNodes } from "../read-nodes.js"

async function deckRead(at: OperationContext, find: unknown, cursor: unknown, limit: unknown) {
  const query = {
    ...(typeof find === "string" ? { find } : {}),
    ...(typeof cursor === "string" ? { cursor } : {}),
    limit: limitOf(at, limit, typeof find === "string" ? mostAsked.foundLines : undefined),
  }
  const slides = doom.slidesOf(at.view).map((slide) => slide.id)
  const laid = query.find === undefined ? await at.laid(slides) : undefined
  const large = at.view.nodes.size >= layoutChecked.turn
  if (large) await handBack()
  await wordsAhead(at.view, slides)
  if (large) await handBack()
  const answered = readAnswer(at.opened, query, laid)
  if (!answered.ok) at.refuse(answered)
  const { ok: _ok, problems, ...deck } = answered.fields
  return { kind: "deck", ...deck, problems: problems ?? [] }
}

async function nodeRead(at: OperationContext, target: unknown, limit: unknown) {
  const node = at.node(target, "target")
  const shown = limitOf(at, limit, mostAsked.shownProblems)
  const slide = node.type === "slide" ? node.id : doom.slideOf(at.view, node.id)
  if (slide === undefined) at.refuse(refused("dead", { field: "target", node: node.id }))
  const inside = new Set([node.id, ...doom.descendantsOf(at.view, node.id).map((each) => each.id)])
  const laid = await at.laid([slide], undefined, (found) => found.node === undefined || inside.has(found.node))
  if (at.view.nodes.size >= layoutChecked.turn) await handBack()
  await wordsAhead(at.view, [slide])
  const lines = readForAgent(at.view, [slide], laid.boxes, node.type === "slide" ? undefined : node.id).split("\n")
  const layers = (
    node.type === "slide" ? lines : lines.filter((line) => inside.has(line.trim().split(" ")[0] as doom.NodeId))
  ).join("\n")
  const images = imagesIn(at.view, node)
  const photos = images.length === 0 ? undefined : await at.photo?.recipes(images)
  const nodes = readNodes(at.view, node, laid.boxes, photos)
  if (at.view.nodes.size >= layoutChecked.turn) await handBack()
  const box = laid.boxes?.get(node.id) ?? doom.propOf(node, "box")
  const name = doom.propOf(node, "name")
  const origin = doom.propOf(node, "origin")
  return {
    id: node.id,
    ...(origin === undefined ? {} : { origin }),
    kind: kindWords(node),
    ...(name === undefined ? {} : { name }),
    ...(box === undefined ? {} : { box: { x: box.x, y: box.y, w: box.w, h: box.h } }),
    ...(node.type === "slide" ? {} : { parent: doom.parentOf(node)?.id }),
    children: doom.childrenOf(at.view, node.id).map((child) => child.id),
    nodes,
    layers,
    problems: listed(
      laid.problems.filter((found) => found.node === undefined || inside.has(found.node as doom.NodeId)),
      shown,
    ),
    ...(laid.layout === "measured" && laid.heavy === undefined ? {} : { measured: false }),
  }
}

export const get = defineOperation({
  name: "get",
  fields: ["target", "find", "cursor", "limit"],
  example: "get({ target: slide }).nodes",
  run: async (at, { target, find, cursor, limit }) => {
    const value = target === undefined ? await deckRead(at, find, cursor, limit) : await nodeRead(at, target, limit)
    at.read()
    return value
  },
})
