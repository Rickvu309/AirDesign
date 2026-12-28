import * as doom from "@airdesign/doom"

import type { SplitPart } from "../deck-host.js"
import { splitDeck } from "./split-deck.js"

type Screen = {
  readonly ok: true
  readonly width: number
  readonly height: number
  readonly clear: boolean
  readonly layers: readonly SplitPart[]
}
type Seen = {
  readonly id: doom.NodeId
  readonly text?: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export async function swappedFilm(old: Screen) {
  const deck = await splitDeck()
  const { run, later, fold } = deck
  later.push(old)
  const box = `{ x: 300, y: 100, w: ${String(old.width)}, h: ${String(old.height)} }`
  const made = await run(
    `split({ target: insert({ parent: slide, kind: "picture", name: "Invoices", fill: { image: "brand:acme.example" }, box: ${box} }) })`,
  )
  const id = made.result.id as doom.NodeId
  const seen = (parent: doom.NodeId = id, from = { x: 0, y: 0 }): Seen[] =>
    doom.childrenOf(fold(), parent).flatMap((node) => {
      if (doom.propOf(node, "hidden") === true) return []
      const { x, y, w, h } = doom.propOf(node, "box")!
      const at = { x: from.x + x, y: from.y + y }
      const text = doom.propOf(node, "text")?.chars
      return [{ id: node.id, ...(text === undefined ? {} : { text }), ...at, w, h }, ...seen(node.id, at)]
    })
  const edit = async (script: string) => {
    const { ok, error } = await run(script)
    if (!ok) throw new Error(JSON.stringify(error))
  }
  const swap = (now: Screen, was = old) => {
    later.push(was, now)
    return run(`split({ target: "${id}", image: "brand:spotify.com" })`)
  }
  return { ...deck, id, seen, edit, swap }
}
