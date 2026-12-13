import { createHash } from "node:crypto"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const corners = [0, 1].flatMap((z) =>
  [0, 1].flatMap((y) => [0, 1].map((x) => `v ${String(x * 4)} ${String(y * 4)} ${String(z * 4)}`)),
)
const faces = [
  [1, 3, 4, 2],
  [5, 6, 8, 7],
  [1, 2, 6, 5],
  [3, 7, 8, 4],
  [1, 5, 7, 3],
  [2, 4, 8, 6],
].map((face) => `f ${face.join(" ")}`)
const data = btoa(["o Block", ...corners, ...faces].join("\n"))

type Part = { readonly shape: { readonly kind: string; readonly data?: string; readonly stored?: string } }

function heldByDigest(fold: doom.Doom, figure: doom.NodeId) {
  const node = fold.nodes.get(figure)!
  const origin = doom.propOf(node, "origin")!
  const parts = origin.props.parts as readonly Part[]
  const bytes = Buffer.from(parts[0]!.shape.data!, "base64")
  const sha256 = createHash("sha256").update(bytes).digest("hex")
  const stored = parts.map((part) => ({ ...part, shape: { kind: "mesh", stored: sha256 } }))
  const nodes = new Map(fold.nodes)
  nodes.set(figure, { ...node, origin: { ...origin, props: { ...origin.props, parts: stored } } } as doom.Node)
  return { fold: { ...fold, nodes }, sha256 }
}

it(
  "reads a figure that holds a stored model by its digest, and no agent edit writes one",
  { timeout: scriptLimits.ms * 4 },
  async () => {
    const host = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
    let calls = 0
    const session: Session = { agent: "stored", mint: () => `stored-${String(++calls)}` }
    const call = (args: Record<string, unknown>) => {
      session.once = `call-${String(++calls)}`
      return callTool("airdesign_execute", args, session, host)
    }
    const made = await call({
      script: `createDeck(); const model = importModel({ data: ${JSON.stringify(data)} })
insert({ kind: "block", block: "figure", parent: get().slides[0], studio: model.studio, parts: model.parts })`,
    })
    expect(made.ok, JSON.stringify(made.fields).slice(0, 400)).toBe(true)
    const { deck, result: figure } = made.fields as { deck: string; result: doom.NodeId }
    const id = [...host.decks.keys()].find((each) => each === deck)!
    const { fold, sha256 } = heldByDigest(host.decks.get(id)!, figure)
    host.decks.set(id, fold)
    const picture = () =>
      JSON.stringify([...host.decks.get(id)!.nodes.values()].find((node) => doom.propOf(node, "name") === "Model"))

    const read = await call({ deck, script: `get({ target: ${JSON.stringify(figure)} }).origin.props.parts` })
    expect(read.ok, JSON.stringify(read.fields).slice(0, 400)).toBe(true)
    expect(read.fields.result).toEqual([expect.objectContaining({ shape: { kind: "mesh", stored: sha256 } })])
    expect(JSON.stringify(read.fields).length).toBeLessThan(2000)

    const drawnBefore = picture()
    const turned = await call({
      deck,
      script: `update({ target: ${JSON.stringify(figure)}, props: { camera: { azimuth: 70, elevation: 30 } } })`,
    })
    expect(JSON.stringify(turned.fields)).toContain(
      `its stored model ${sha256.slice(0, 8)} is not loaded, so the figure keeps its last drawing`,
    )
    expect(picture()).toBe(drawnBefore)

    const parts = JSON.stringify([{ name: "Block", material: "Plastic", shape: { kind: "mesh", stored: sha256 } }])
    const inserted = await call({
      deck,
      script: `insert({ kind: "block", block: "figure", parent: get().slides[0], studio: { materials: [{ name: "Plastic", finish: "steel" }] }, parts: ${parts} })`,
    })
    expect(inserted.ok).toBe(false)
    expect(JSON.stringify(inserted.fields)).toContain("Give the mesh as data from importModel")
  },
)
