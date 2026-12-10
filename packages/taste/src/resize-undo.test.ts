import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, placementRules, refitBlocks, startRules, styles, variablesOf } from "./index.js"
import { measure } from "./testing/hand-edits.js"

const [theme, size] = [styles.find(({ id }) => id === "house")!.theme, formats[0]!.size]
const person: doom.Author = { kind: "person", id: "quan" }
let edits = 0
let minted = 0
const mint = () => doom.nodeId(`r:${String((minted += 1))}`)

function deckWith(name: string, box?: { readonly x: number; readonly y: number }) {
  const empty = doom.doomFromTree({ theme, size, slides: [{ children: [] }] }).doom
  const slide = doom.slidesOf(empty)[0]!.id
  const piece = block(name, {}, { theme, size, room: {} })
  const made = doom.intentWrites(
    empty,
    [{ op: "paste", parent: slide, piece, ...(box === undefined ? {} : { box }) }],
    {
      mint,
      placement: placementRules,
      starts: startRules,
    },
  )
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  const fold = landed(empty, made.writes).after
  return { fold, root: doom.childrenOf(fold, slide)[0]!.id }
}

function landed(fold: doom.Doom, writes: readonly doom.Write[], author: doom.Author = person) {
  const once = `resize-${String((edits += 1))}`
  const landing = doom.land(fold, writes, {
    author: author.kind === "agent" ? { ...author, run: once } : author,
    ...(author.kind === "agent" ? { phase: "start" as const } : {}),
    once,
    measure,
    starts: startRules,
    variables: variablesOf,
    refit: refitBlocks,
  })
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing
}

type Step = { readonly step: doom.Landed; readonly before: doom.Doom; readonly after: doom.Doom }

function undone(fold: doom.Doom, { step, before }: Step): Step {
  const back = doom.undo(
    fold,
    { step, before },
    {
      author: step.author,
      once: `u-${String((edits += 1))}`,
      measure,
      owned: new Set([step.rev]),
      variables: variablesOf,
    },
  )
  if (doom.isRefusal(back)) throw new Error(JSON.stringify(back))
  return { step: { ...back.edit, rev: back.after.rev }, before: fold, after: back.after }
}

const heldBlock = (fold: doom.Doom, root: doom.NodeId) =>
  [root, ...doom.descendantsOf(fold, root).map(({ id }) => id)].map((id) => {
    const { rev: _rev, ...kept } = fold.nodes.get(id) as doom.Node & { readonly rev: unknown }
    return kept
  })

function resized(fold: doom.Doom, root: doom.NodeId, by: "a person's corner drag" | "an agent's update") {
  const box = doom.propOf(fold.nodes.get(root), "box")!
  const smaller = { ...box, w: Math.round(box.w * 0.6), h: Math.round(box.h * 0.6) }
  if (by === "a person's corner drag") {
    const made = landed(fold, [{ node: root, prop: "box", value: smaller }])
    return { step: { ...made.edit, rev: made.after.rev }, before: fold, after: made.after }
  }
  const agent: doom.Author = { kind: "agent", id: "aira" }
  const compiled = doom.intentWrites(
    fold,
    [{ op: "update", target: root, box: { x: box.x, y: box.y, w: smaller.w, h: smaller.h } }],
    {
      mint,
      placement: placementRules,
      starts: startRules,
      measure,
    },
  )
  if (doom.isRefusal(compiled)) throw new Error(JSON.stringify(compiled))
  const made = landed(fold, compiled.writes, agent)
  return { step: { ...made.edit, rev: made.after.rev }, before: fold, after: made.after }
}

const names = [
  "options-table",
  "column",
  "data-flow",
  "card-grid",
  "table",
  "figure",
  "rack",
  "state-machine",
  "rag-pipeline",
  "bump-chart",
  "flowchart",
]

describe("undo of a resize brings the block back exactly, with its marks and its link", () => {
  for (const name of names)
    for (const placedAt of [undefined, { x: 120, y: 160 }])
      for (const by of ["a person's corner drag", "an agent's update"] as const)
        it(`${name}, placed ${placedAt === undefined ? "with no box" : "with a box"}, resized by ${by}`, () => {
          const { fold, root } = deckWith(name, placedAt)
          const was = heldBlock(fold, root)
          const resize = resized(fold, root, by)
          const changed = heldBlock(resize.after, root)
          expect(doom.sameValue(changed, was)).toBe(false)
          const back = undone(resize.after, resize)
          expect(heldBlock(back.after, root)).toEqual(was)
          const again = undone(back.after, back)
          expect(heldBlock(again.after, root)).toEqual(changed)
          const twice = undone(again.after, again)
          expect(heldBlock(twice.after, root)).toEqual(was)
          const tab = [resize, back, again, twice].reduce((other, each) => {
            const folded = doom.applyEdit(other, { ...each.step, rev: doom.rev(other.rev + 1) })
            if (doom.isRefusal(folded)) throw new Error(JSON.stringify(folded))
            return folded
          }, fold)
          expect(heldBlock(tab, root)).toEqual(was)
          expect(doom.propOf(twice.after.nodes.get(root), "hand")).toEqual({ block: true })
        })
})

it("brings a block back exactly when an agent's run that resized it is undone", () => {
  for (const name of names) {
    const { fold, root } = deckWith(name)
    const was = heldBlock(fold, root)
    const resize = resized(fold, root, "an agent's update")
    const run = [{ ...resize.step, replaced: doom.replacedBy(fold, resize.step) }]
    const back = doom.undo(
      resize.after,
      { run },
      {
        author: resize.step.author,
        once: `run-${String((edits += 1))}`,
        measure,
        owned: new Set([resize.step.rev]),
        variables: variablesOf,
      },
    )
    if (doom.isRefusal(back)) throw new Error(JSON.stringify(back))
    expect(heldBlock(back.after, root), name).toEqual(was)
  }
})
