import * as doom from "@airdesign/doom"

import { BlockPropertyError } from "./tree/index.js"
import { definitionNamed, drawnAt, roomOfLayer, unloadedBlocks } from "./catalog/index.js"
import { placementRules } from "./placement-rules.js"
import { startRules } from "./start-rules.js"

const minted = "fit"

const mintAfter = (fold: doom.Doom) => {
  let last = Math.max(
    0,
    ...[...fold.nodes.keys()].flatMap((id) =>
      id.startsWith(`${minted}:`) ? [Number(id.slice(minted.length + 1))] : [],
    ),
  )
  return () => doom.nodeId(`${minted}:${String((last += 1))}`)
}

export const refitBlocks: doom.Refit = (before, writes, after) => {
  const touched = new Set(writes.map(({ node }) => node))
  const resized = [...new Set(writes.flatMap((write) => (write.prop === "box" ? [write.node] : [])))]
  const intents = resized.flatMap((id): Extract<doom.Intent, { op: "rebuild" }>[] => {
    const node = after.nodes.get(id)
    const origin = doom.propOf(node, "origin")
    const [was, now] = [doom.propOf(before.nodes.get(id), "box"), doom.propOf(node, "box")]
    if (origin === undefined || was === undefined || now === undefined || !doom.onDeck(after.nodes, id)) return []
    if (unloadedBlocks([origin.block]).length > 0) return []
    const sized = definitionNamed(origin.block)?.fitHeight === true
    const tall = was.h !== now.h
    if (!tall && (was.w === now.w || (!sized && doom.propOf(node, "sizing")?.h === "hug"))) return []
    if (writes.some((write) => write.node === id && write.prop === "origin")) return []
    if (doom.descendantsOf(after, id).some((each) => touched.has(each.id))) return []
    try {
      const base = drawnAt(origin, doom.deckOf(before), sized ? was : roomOfLayer(before.nodes.get(id)))
      const next = drawnAt(origin, doom.deckOf(after), sized || tall ? now : roomOfLayer(node))
      return sized || base.fills || next.fills ? [{ op: "rebuild", target: id, base: base.tree, next: next.tree }] : []
    } catch (error) {
      if (error instanceof BlockPropertyError) return []
      throw error
    }
  })
  if (intents.length === 0) return []
  const compiled = doom.intentWrites(after, intents, {
    mint: mintAfter(after),
    placement: placementRules,
    starts: startRules,
  })
  return doom.isRefusal(compiled) ? [] : compiled.writes
}
