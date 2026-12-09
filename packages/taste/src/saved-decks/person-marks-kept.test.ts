import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { startRules, variablesOf } from "../index.js"
import { charsOf, layersOf, measure, placedFresh, rebuilt, savedDecks, slideOnly } from "./saved-decks.js"

const freshPeerStrip = () => {
  const { saved } = savedDecks().find(({ file }) => file.startsWith("2026-12-04"))!
  const stored = saved.decks.find(
    ({ format, fold }) => format === "wide" && JSON.stringify(fold).includes(`"peer-strip"`),
  )!
  const opened = doom.readFold(stored.fold)!
  for (const slide of doom.slidesOf(opened)) {
    const found = doom
      .descendantsOf(opened, slide.id)
      .find(({ id }) => doom.propOf(opened.nodes.get(id), "origin")?.block === "peer-strip")
    if (found === undefined) continue
    const fold = slideOnly(stored.fold, slide.id)
    const root = fold.nodes.get(found.id)!
    const { theme, size } = doom.deckOf(fold)
    const box = doom.propOf(root, "box")!
    const fresh = placedFresh("peer-strip", doom.propOf(root, "origin")!.props, { theme, size }, { w: box.w, h: box.h })
    if (typeof fresh === "string") throw new Error(fresh)
    return fresh
  }
  throw new Error("no peer strip in the saved deck")
}

const westHub = (fold: doom.Doom, root: doom.Node) =>
  layersOf({ fold, root }).find(({ node }) => /^West/u.test(charsOf(node) ?? ""))!.node

const typed = (fold: doom.Doom, node: doom.Node, chars: string) => {
  const text = doom.propOf(node, "text")!
  const landing = doom.land(
    fold,
    [
      {
        node: node.id,
        prop: "text",
        value: {
          ...text,
          chars,
          paras: chars.split("\n").map((_, at) => text.paras[at] ?? text.paras.at(-1)!),
          spans: text.spans.slice(0, 1).map((span) => ({ ...span, end: chars.length })),
        },
      },
    ],
    {
      author: { kind: "person", id: "corpus" },
      once: `typed-${chars}`,
      measure,
      starts: startRules,
      variables: variablesOf,
    },
  )
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing.after
}

const afterAnotherPeerChanges = (fold: doom.Doom, root: doom.Node, label: doom.Node) => {
  const { peers } = doom.propOf(root, "origin")!.props as { readonly peers: readonly [string, number | null][] }
  const after = rebuilt(fold, root, {
    peers: peers.map(([name, value]) => [name, name === "East hub" ? 95 : value]),
  })
  if (typeof after === "string") throw new Error(after)
  return charsOf(after.nodes.get(label.id))
}

it.each([
  ["an em dash", (drawn: string) => drawn.replace(/: | \u00b7 /u, " \u2014 ")],
  ["a middle dot", (drawn: string) => drawn.replace(/: | \u00b7 /u, " \u00b7 ")],
  ["a line break", (drawn: string) => drawn.replace(" ", "\n")],
])("keeps %s a person typed into a new block's label when another value changes", (_, edit) => {
  const { fold, root } = freshPeerStrip()
  const label = westHub(fold, root)
  const chars = edit(charsOf(label)!)
  const edited = typed(fold, label, chars)
  expect(afterAnotherPeerChanges(edited, edited.nodes.get(root.id)!, label)).toBe(chars)
})
