import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { placementRules, rebuildOf, refitBlocks, roomOfLayer, staleNumbers, startRules, variablesOf } from "../index.js"
import { switchVariables } from "../testing/switch-style.js"
import { charsOf, layersOf, measure, restyled, restyledTo, savedDecks, slideOnly } from "./saved-decks.js"

let edits = 0
let minted = 0
const person: doom.Author = { kind: "person", id: "corpus" }
const by = (author: doom.Author = person): doom.LandBy => ({
  author,
  once: `old-rows-${String((edits += 1))}`,
  measure,
  starts: startRules,
  variables: variablesOf,
})

function savedBlock(name: string) {
  const { saved } = savedDecks().find(({ file }) => file.startsWith("2026-12-07"))!
  const stored = saved.decks.find(
    ({ format, fold }) => format === "wide" && JSON.stringify(fold).includes(`"${name}"`),
  )!
  const opened = doom.readFold(stored.fold)!
  for (const slide of doom.slidesOf(opened)) {
    const found = doom
      .descendantsOf(opened, slide.id)
      .find(({ id }) => doom.propOf(opened.nodes.get(id), "origin")?.block === name)
    if (found !== undefined) return { fold: slideOnly(stored.fold, slide.id), root: found.id }
  }
  throw new Error(`no ${name} in the saved deck`)
}

function landed(fold: doom.Doom, writes: readonly doom.Write[]) {
  const landing = doom.land(fold, writes, by())
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing.after
}

function redrawn(fold: doom.Doom, root: doom.NodeId, change: object) {
  const node = fold.nodes.get(root)!
  const { theme, size, values } = doom.deckOf(fold)
  const { base, next } = rebuildOf(doom.propOf(node, "origin")!, change, {
    theme,
    size,
    values,
    room: roomOfLayer(node),
  })
  const compiled = doom.intentWrites(fold, [{ op: "rebuild", target: root, base, next }], {
    mint: () => doom.nodeId(`redrawn:${String((minted += 1))}`),
    placement: placementRules,
    starts: startRules,
    measure,
  })
  if (doom.isRefusal(compiled)) throw new Error(JSON.stringify(compiled))
  const agent: doom.Author = { kind: "agent", id: "aira", run: `run-${String((edits += 1))}` }
  const landing = doom.land(fold, compiled.writes, { ...by(agent), phase: "start" })
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return { landing, dropped: compiled.writes.flatMap((write) => write.rebuildDrop ?? []) }
}

const layerAt = (fold: doom.Doom, root: doom.NodeId, path: string) => {
  const found = layersOf({ fold, root: fold.nodes.get(root)! }).find((layer) => layer.path.endsWith(path))
  if (found === undefined) throw new Error(`no layer at ${path}`)
  return found.node
}

const inside = (fold: doom.Doom, root: doom.NodeId, id: doom.NodeId) =>
  doom.descendantsOf(fold, root).some((node) => node.id === id)

const heldBlock = (fold: doom.Doom, root: doom.NodeId) =>
  [root, ...doom.descendantsOf(fold, root).map(({ id }) => id)].map((id) => {
    const { rev: _rev, ...kept } = fold.nodes.get(id) as doom.Node & { readonly rev: unknown }
    return kept
  })

const cases = [
  {
    block: "butterfly",
    colour: "Left: First class/Bar",
    faded: "Right: Second class/Bar",
    retyped: "Left: Third class/Value",
    change: (props: { readonly rows: readonly (readonly [string, readonly number[]])[] }) => ({
      rows: props.rows.map(([name, pair]) => [name, name === "Crew" ? [6, pair[1]] : pair]),
    }),
  },
  {
    block: "ranked-list",
    colour: "Track: London/Bar: London",
    faded: "Track: Paris/Bar: Paris",
    retyped: "Track: Berlin/Value: Berlin",
    change: (props: { readonly rows: readonly (readonly [string, number])[] }) => ({
      rows: props.rows.map(([name, value]) => [name, name === "Copenhagen" ? 48 : value]),
    }),
  },
] as const

type Marked = {
  readonly fold: doom.Doom
  readonly root: doom.NodeId
  readonly ids: readonly [doom.NodeId, doom.NodeId, doom.NodeId]
  readonly words: string
}

const fills: doom.Props["fills"] = [{ kind: "solid", color: { var: "accent3" } }]

function markedBlock(fold: doom.Doom, root: doom.NodeId, { colour, faded, retyped }: (typeof cases)[number]): Marked {
  const bar = layerAt(fold, root, colour)
  const pale = layerAt(fold, root, faded)
  const value = layerAt(fold, root, retyped)
  const text = doom.propOf(value, "text")!
  const words = `about ${text.chars}`
  const marked = landed(
    landed(landed(fold, [{ node: bar.id, prop: "fills", value: fills }]), [
      { node: pale.id, prop: "opacity", value: 0.4 },
      { node: pale.id, prop: "hand.opacity", value: true },
    ]),
    [
      {
        node: value.id,
        prop: "text",
        value: { ...text, chars: words, spans: text.spans.slice(0, 1).map((span) => ({ ...span, end: words.length })) },
      },
    ],
  )
  return { fold: marked, root, ids: [bar.id, pale.id, value.id], words }
}

function keepsAll(after: doom.Doom, { root, ids: [bar, pale, value], words }: Marked) {
  for (const id of [bar, pale, value]) expect(inside(after, root, id)).toBe(true)
  expect(doom.propOf(after.nodes.get(bar), "fills")).toEqual(fills)
  expect(doom.propOf(after.nodes.get(pale), "opacity")).toBe(0.4)
  expect(charsOf(after.nodes.get(value))).toBe(words)
}

function undoneExactly(
  landing: { readonly after: doom.Doom; readonly edit: doom.Edit },
  before: doom.Doom,
  root: doom.NodeId,
) {
  const back = doom.undo(
    landing.after,
    { step: { ...landing.edit, rev: landing.after.rev }, before },
    {
      author: landing.edit.author,
      once: `undo-${String((edits += 1))}`,
      measure,
      owned: new Set([landing.after.rev]),
      variables: variablesOf,
    },
  )
  if (doom.isRefusal(back)) throw new Error(JSON.stringify(back))
  expect(heldBlock(back.after, root)).toEqual(heldBlock(before, root))
}

function resizedBy(marked: Marked) {
  const box = doom.propOf(marked.fold.nodes.get(marked.root), "box")!
  const landing = doom.land(
    marked.fold,
    [{ node: marked.root, prop: "box", value: { ...box, w: box.w - 300, h: box.h + 60 } }],
    { ...by(), refit: refitBlocks },
  )
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  expect(landing.edit.writes.length).toBeGreaterThan(3)
  return landing
}

function restyledBy(marked: Marked) {
  const session = doom.intentSession(marked.fold, {
    author: person,
    once: `old-rows-${String((edits += 1))}`,
    measure,
    starts: startRules,
    mint: () => doom.nodeId(`restyled:${String((minted += 1))}`),
    placement: placementRules,
  })
  const stepped = session.step({ op: "variables", theme: restyledTo.theme }, false).next()
  if (!stepped.done || doom.isRefusal(stepped.value)) throw new Error(JSON.stringify(stepped))
  const landing = session.finish()
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing
}

function linkedBack(marked: Marked) {
  const [, , value] = marked.ids
  const detached = doom.land(
    marked.fold,
    [
      { node: value, prop: "name", value: "Renamed by hand" },
      { node: marked.root, prop: "origin", value: null },
    ],
    by(),
  )
  if (doom.isRefusal(detached)) throw new Error(JSON.stringify(detached))
  expect(doom.propOf(detached.after.nodes.get(marked.root), "origin")).toBeUndefined()
  const back = doom.undo(
    detached.after,
    { step: { ...detached.edit, rev: detached.after.rev }, before: marked.fold },
    { ...by(), owned: new Set([detached.after.rev]), variables: variablesOf },
  )
  if (doom.isRefusal(back)) throw new Error(JSON.stringify(back))
  expect(doom.propOf(back.after.nodes.get(marked.root), "origin")).toEqual(
    doom.propOf(marked.fold.nodes.get(marked.root), "origin"),
  )
  return back.after
}

const steps = ["a person's resize", "a style switch", "a link-back and then a data change"] as const

it.each(cases.flatMap((each) => steps.map((step) => [each.block, step, each] as const)))(
  "keeps a hand colour, a hand opacity and a retyped value on three rows of a %s an older drawing placed, across %s, and undoes it in one exact step",
  (_, step, each) => {
    const saved = savedBlock(each.block)
    const marked = markedBlock(saved.fold, saved.root, each)
    if (step === "a link-back and then a data change") {
      const relinked = { ...marked, fold: linkedBack(marked) }
      keepsAll(relinked.fold, marked)
      const origin = doom.propOf(relinked.fold.nodes.get(marked.root), "origin")!
      const { landing, dropped } = redrawn(relinked.fold, marked.root, each.change(origin.props as never))
      expect(dropped).toEqual([])
      keepsAll(landing.after, marked)
      undoneExactly(landing, relinked.fold, marked.root)
      return
    }
    const landing = step === "a person's resize" ? resizedBy(marked) : restyledBy(marked)
    keepsAll(landing.after, marked)
    undoneExactly(landing, marked.fold, marked.root)
  },
)

it.each(cases)(
  "keeps a hand colour, a hand opacity and a retyped value on three rows of a $block an older drawing placed, across a data change",
  ({ block, colour, faded, retyped, change }) => {
    const saved = savedBlock(block)
    const root = saved.root
    const bar = layerAt(saved.fold, root, colour)
    const pale = layerAt(saved.fold, root, faded)
    const value = layerAt(saved.fold, root, retyped)
    const fills: doom.Props["fills"] = [{ kind: "solid", color: { var: "accent3" } }]
    const text = doom.propOf(value, "text")!
    const words = `about ${text.chars}`
    const marked = landed(
      landed(landed(saved.fold, [{ node: bar.id, prop: "fills", value: fills }]), [
        { node: pale.id, prop: "opacity", value: 0.4 },
        { node: pale.id, prop: "hand.opacity", value: true },
      ]),
      [
        {
          node: value.id,
          prop: "text",
          value: {
            ...text,
            chars: words,
            spans: text.spans.slice(0, 1).map((span) => ({ ...span, end: words.length })),
          },
        },
      ],
    )
    const origin = doom.propOf(marked.nodes.get(root), "origin")!
    const { landing, dropped } = redrawn(marked, root, change(origin.props as never))
    const after = landing.after
    expect(dropped).toEqual([])
    expect(doom.propOf(after.nodes.get(root), "origin")!.props).not.toEqual(origin.props)
    for (const id of [bar.id, pale.id, value.id]) expect(inside(after, root, id)).toBe(true)
    expect(doom.propOf(after.nodes.get(bar.id), "fills")).toEqual(fills)
    expect(doom.propOf(after.nodes.get(pale.id), "opacity")).toBe(0.4)
    expect(charsOf(after.nodes.get(value.id))).toBe(words)
    const back = doom.undo(
      after,
      { step: { ...landing.edit, rev: after.rev }, before: marked },
      {
        author: landing.edit.author,
        once: `undo-${String((edits += 1))}`,
        measure,
        owned: new Set([after.rev]),
        variables: variablesOf,
      },
    )
    if (doom.isRefusal(back)) throw new Error(JSON.stringify(back))
    expect(heldBlock(back.after, root)).toEqual(heldBlock(marked, root))
  },
)

it.each(["butterfly", "ranked-list"])(
  "keeps a hand colour on a %s an older drawing placed, across a style switch",
  (block) => {
    const saved = savedBlock(block)
    const path = block === "butterfly" ? "Left: First class/Bar" : "Track: London/Bar: London"
    const bar = layerAt(saved.fold, saved.root, path)
    const fills: doom.Props["fills"] = [{ kind: "solid", color: { var: "accent3" } }]
    const marked = landed(saved.fold, [{ node: bar.id, prop: "fills", value: fills }])
    const after = restyled(marked, restyledTo.theme)
    expect(inside(after, saved.root, bar.id)).toBe(true)
    expect(doom.propOf(after.nodes.get(bar.id), "fills")).toEqual(fills)
  },
)

it.each(["butterfly", "ranked-list"])(
  "keeps a hand colour on a %s an older drawing placed, across a person's resize",
  (block) => {
    const saved = savedBlock(block)
    const path = block === "butterfly" ? "Left: First class/Bar" : "Track: London/Bar: London"
    const bar = layerAt(saved.fold, saved.root, path)
    const fills: doom.Props["fills"] = [{ kind: "solid", color: { var: "accent3" } }]
    const marked = landed(saved.fold, [{ node: bar.id, prop: "fills", value: fills }])
    const box = doom.propOf(marked.nodes.get(saved.root), "box")!
    const landing = doom.land(
      marked,
      [{ node: saved.root, prop: "box", value: { ...box, w: box.w - 300, h: box.h + 60 } }],
      {
        ...by(),
        refit: refitBlocks,
      },
    )
    if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
    expect(doom.propOf(landing.after.nodes.get(saved.root), "box")!.w).toBe(box.w - 300)
    expect(landing.edit.writes.length).toBeGreaterThan(3)
    expect(inside(landing.after, saved.root, bar.id)).toBe(true)
    expect(doom.propOf(landing.after.nodes.get(bar.id), "fills")).toEqual(fills)
  },
)

const renames = [
  { block: "butterfly", path: "Left: Crew/Bar", row: "Crew", gone: "First class", now: "Bar: Female: Crew renamed" },
  { block: "ranked-list", path: "Track: London/Bar: London", row: "London", gone: "Paris", now: "Bar: London renamed" },
] as const

it.each(renames)(
  "keeps a hand colour on the row a person renames in a $block an older drawing placed, and names no hand edit when an unedited row goes",
  ({ block, path, row, gone, now }) => {
    const saved = savedBlock(block)
    const bar = layerAt(saved.fold, saved.root, path)
    const marked = landed(saved.fold, [{ node: bar.id, prop: "fills", value: fills }])
    const origin = doom.propOf(marked.nodes.get(saved.root), "origin")!
    const { rows, focus } = origin.props as {
      readonly rows: readonly (readonly [string, unknown])[]
      readonly focus?: string
    }
    const renamed = redrawn(marked, saved.root, {
      rows: rows.map(([name, value]) => [name === row ? `${row} renamed` : name, value]),
      ...(focus === row ? { focus: `${row} renamed` } : {}),
    })
    expect(renamed.dropped).toEqual([])
    expect(doom.propOf(renamed.landing.after.nodes.get(bar.id), "name")).toBe(now)
    expect(doom.propOf(renamed.landing.after.nodes.get(bar.id), "fills")).toEqual(fills)
    const removed = redrawn(marked, saved.root, {
      rows: rows.filter(([name]) => name !== gone),
      ...(focus === gone ? { focus: "" } : {}),
    })
    expect(removed.dropped).toEqual([])
    expect(doom.propOf(removed.landing.after.nodes.get(bar.id), "fills")).toEqual(fills)
  },
)

it.each(cases)("names a value retyped on a $block an older drawing placed as a stale number", ({ block, retyped }) => {
  const saved = savedBlock(block)
  const value = layerAt(saved.fold, saved.root, retyped)
  const text = doom.propOf(value, "text")!
  const typed = landed(saved.fold, [
    {
      node: value.id,
      prop: "text",
      value: { ...text, chars: "77", spans: text.spans.slice(0, 1).map((span) => ({ ...span, end: 2 })) },
    },
  ])
  const found = staleNumbers(
    typed,
    doom.slidesOf(typed).map(({ id }) => id),
  ).found
  expect(found.map(({ node, kept }) => [node, kept])).toEqual([[value.id, "77"]])
})

it.each([
  ["architecture", "Highlighted path", ""],
  ["system-context", "Tinted box", "Library Loans system context"],
] as const)("keeps %s notation across edits and allows changing it in either direction", (name, classic, visual) => {
  const { fold, root } = savedBlock(name)
  const words = (deck: doom.Doom) =>
    layersOf({ fold: deck, root: deck.nodes.get(root)! })
      .map(({ node }) => charsOf(node))
      .join("\n")
  const edit = (deck: doom.Doom, change: object) => redrawn(deck, root, change).landing.after
  const change = name === "architecture" ? { size: "slide" } : { description: "Manages loans" }
  const first = edit(fold, change)
  expect(words(first)).toContain(classic)
  const switched = edit(first, { notation: "visual" })
  if (visual !== "") expect(words(switched)).toContain(visual)
  expect(words(switched)).not.toContain(classic)
  const again = edit(switched, name === "architecture" ? { size: "auto" } : { description: "Tracks returns" })
  expect(words(again)).not.toContain(classic)
  expect(words(edit(again, { notation: "classic" }))).toContain(classic)
})

it("keeps an older journey unnumbered when changing slide format until the author turns numbering on", () => {
  const { fold, root } = savedBlock("journey-map")
  const { after } = switchVariables(fold, { op: "variables", size: { w: 1440, h: 1080 } })
  const numbers = (deck: doom.Doom) =>
    doom
      .descendantsOf(deck, root)
      .map(charsOf)
      .filter((text) => /^\d+$/.test(text ?? ""))
  expect(numbers(after)).toEqual([])
  const numbered = redrawn(after, root, { numbering: "continuous" }).landing.after
  expect(numbers(numbered)).toContain("1")
  expect(numbers(redrawn(numbered, root, { numbering: "none" }).landing.after)).toEqual([])
})

it("keeps the low point label and updates its reason on a saved journey", () => {
  const { fold, root } = savedBlock("journey-map")
  const { phases } = doom.propOf(fold.nodes.get(root), "origin")!.props as {
    phases: readonly { feeling?: string; reason?: string }[]
  }
  const { landing } = redrawn(fold, root, {
    phases: phases.map((phase) => (phase.feeling === "low" ? { ...phase, reason: "The lease is missing" } : phase)),
  })
  const words = doom.descendantsOf(landing.after, root).map(charsOf)
  expect(words.filter((text) => text === "Low point")).toHaveLength(1)
  expect(words).toContain("The lease is missing")
  expect(words.join(" ")).not.toContain("File list is unclear")
})
