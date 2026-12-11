import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { startRules, variablesOf } from "../index.js"
import { charsOf, layersOf, measure, rebuilt, savedDecks, slideOnly } from "./saved-decks.js"

const savedPeerStrip = () => {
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
    return { fold, root: fold.nodes.get(found.id)! }
  }
  throw new Error("no peer strip in the saved deck")
}

const westHub = (fold: doom.Doom, root: doom.Node) =>
  layersOf({ fold, root }).find(({ node }) => /^West hub|^East hub/u.test(charsOf(node) ?? ""))!.node

const typed = (fold: doom.Doom, node: doom.Node, chars: string) => {
  const text = doom.propOf(node, "text")!
  const landing = doom.land(
    fold,
    [
      {
        node: node.id,
        prop: "text",
        value: { ...text, chars, spans: text.spans.slice(0, 1).map((span) => ({ ...span, end: chars.length })) },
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

const westHubAt85 = (fold: doom.Doom, root: doom.Node) => {
  const { peers: saved } = doom.propOf(root, "origin")!.props as {
    readonly peers: readonly [string, number | null][]
  }
  const peers = saved.map(([name, value]) => [name, name === "West hub" ? 85 : value])
  const after = rebuilt(fold, root, { peers })
  if (typeof after === "string") throw new Error(after)
  return charsOf(westHub(after, after.nodes.get(root.id)!))
}

it("shows the new number in an old deck's peer label after its data changes, in today's words", () => {
  const { fold, root } = savedPeerStrip()
  expect(charsOf(westHub(fold, root))).toBe("West hub \u00b7 81")
  expect(westHubAt85(fold, root)).toBe("West hub: 85")
})

it("keeps a word a person typed into an old deck's peer label when its data changes", () => {
  const { fold, root } = savedPeerStrip()
  const edited = typed(fold, westHub(fold, root), "East hub \u00b7 81")
  expect(westHubAt85(edited, edited.nodes.get(root.id)!)).toBe("East hub \u00b7 81")
})

it("keeps a mark a person typed in place of an old deck's dot when its data changes", () => {
  const { fold, root } = savedPeerStrip()
  const edited = typed(fold, westHub(fold, root), "West hub / 81")
  expect(westHubAt85(edited, edited.nodes.get(root.id)!)).toBe("West hub / 81")
})

it("redraws an old deck's other peer labels in today's words when one value changes", () => {
  const { fold, root } = savedPeerStrip()
  const origin = doom.propOf(root, "origin")!.props as { readonly peers: readonly [string, number | null][] }
  const after = rebuilt(fold, root, {
    peers: origin.peers.map(([name, value]) => [name, name === "West hub" ? 85 : value]),
  })
  if (typeof after === "string") throw new Error(after)
  const shown = layersOf({ fold: after, root: after.nodes.get(root.id)! }).flatMap(({ node }) => charsOf(node) ?? [])
  expect(shown).toEqual(expect.arrayContaining(["West hub: 85", "South hub: 87", "East hub: 90", "Service target: 92"]))
})

it("keeps the capitals a person typed into another old peer label when one value changes", () => {
  const { fold, root } = savedPeerStrip()
  const east = layersOf({ fold, root }).find(({ node }) => /^East hub/u.test(charsOf(node) ?? ""))!.node
  const edited = typed(fold, east, "EAST HUB \u00b7 90")
  const origin = doom.propOf(root, "origin")!.props as { readonly peers: readonly [string, number | null][] }
  const after = rebuilt(edited, edited.nodes.get(root.id)!, {
    peers: origin.peers.map(([name, value]) => [name, name === "West hub" ? 85 : value]),
  })
  if (typeof after === "string") throw new Error(after)
  expect(charsOf(after.nodes.get(east.id))).toBe("EAST HUB \u00b7 90")
})

const savedArea = () => {
  const { saved } = savedDecks().find(({ file }) => file.startsWith("2026-12-04"))!
  const stored = saved.decks.find(({ format, fold }) => format === "wide" && JSON.stringify(fold).includes(`"area"`))!
  const opened = doom.readFold(stored.fold)!
  for (const slide of doom.slidesOf(opened)) {
    const found = doom
      .descendantsOf(opened, slide.id)
      .find(({ id }) => doom.propOf(opened.nodes.get(id), "origin")?.block === "area")
    if (found === undefined) continue
    const fold = slideOnly(stored.fold, slide.id)
    return { fold, root: fold.nodes.get(found.id)! }
  }
  throw new Error("no area chart in the saved deck")
}

const typedBeforeMarks = (fold: doom.Doom, node: doom.Node, chars: string) => {
  const json = doom.foldToJson(fold) as { readonly nodes: Record<string, object> }
  const text = doom.propOf(node, "text")!
  json.nodes[node.id] = { ...json.nodes[node.id], text: { ...text, chars, spans: [] } }
  return doom.readFold(json)!
}

it("keeps a first word a person deleted from an old deck's title before hand marks, when the block redraws", () => {
  const { fold, root } = savedArea()
  const title = layersOf({ fold, root }).find(({ node }) => charsOf(node) === "Online reached 45% of orders in 2025")!
  const edited = typedBeforeMarks(fold, title.node, "reached 45% of orders in 2025")
  const after = rebuilt(edited, edited.nodes.get(root.id)!, {})
  if (typeof after === "string") throw new Error(after)
  expect(charsOf(after.nodes.get(title.node.id))).toBe("reached 45% of orders in 2025")
})

const savedPassengers = () => {
  const { saved } = savedDecks().find(({ file }) => file.startsWith("2026-12-04"))!
  for (const stored of saved.decks) {
    const opened = doom.readFold(stored.fold)!
    const found = [...opened.nodes.values()].find(
      (node) =>
        doom.propOf(node, "origin")?.block === "stacked-column" &&
        JSON.stringify(doom.propOf(node, "origin")!.props).includes("airline passengers"),
    )
    if (found === undefined) continue
    const slide = doom
      .slidesOf(opened)
      .find(({ id }) => doom.descendantsOf(opened, id).some((node) => node.id === found.id))!
    const fold = slideOnly(stored.fold, slide.id)
    return { fold, root: fold.nodes.get(found.id)! }
  }
  throw new Error("no saved stacked column of airline passengers")
}

it.fails("shows the new number in an old deck's stacked column after its data changes, though older code rounded the old one otherwise", () => {
  const { fold, root } = savedPassengers()
  const label = (at: doom.Doom) =>
    charsOf(
      layersOf({ fold: at, root: at.nodes.get(root.id)! }).find(
        ({ node }) => doom.propOf(node, "name") === "Value: Apr–Jun in 1956",
      )!.node,
    )
  expect(label(fold)).toBe("1.01")
  const { parts } = doom.propOf(root, "origin")!.props as { readonly parts: readonly [string, (number | null)[]][] }
  const changed = parts.map(([name, values]) => [name, name === "Apr–Jun" ? [1.38, ...values.slice(1)] : values])
  const after = rebuilt(fold, root, { parts: changed })
  if (typeof after === "string") throw new Error(after)
  expect(label(after)).toBe("1.38")
})
