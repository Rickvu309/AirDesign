import * as doom from "@airdesign/doom"
import { formats, styles } from "@airdesign/taste"
import { expect, it, vi } from "vitest"
import { designCopy } from "@/copy/design-copy"
import { figureWrites, writeTurn } from "./figure-writes"
import type { EditorClient } from "./use-deck"

const said = vi.hoisted(() => [] as string[])

vi.mock("./refusal-told", () => ({ tellRefusal: (text: string) => said.push(text) }))

const box = { box: { x: 0, y: 0, w: 900, h: 600, rotation: 0, flipH: false, flipV: false } }

it("tells a person turning a figure whose stored model has not loaded that it is waiting, and writes nothing", () => {
  const props = {
    studio: { materials: [{ name: "Steel", finish: "steel" }] },
    parts: [{ name: "Housing", material: "Steel", shape: { kind: "mesh", stored: "a".repeat(64) } }],
  }
  const grown = doom.doomFromTree({
    theme: styles[0]!.theme,
    size: formats[0]!.size,
    slides: [{ children: [{ type: "frame", name: "Pump", props: { ...box, origin: { block: "figure", props } } }] }],
  })
  const figure = [...grown.doom.nodes.values()].find((node) => doom.propOf(node, "name") === "Pump")!
  let minted = 0
  const mint = () => doom.nodeId(`turn:${String((minted += 1))}`)
  const made = figureWrites(grown.doom, mint, figure.id, { azimuth: 30, elevation: 30, apart: 0 })
  expect(made).toBeNull()
  expect(said).toEqual([designCopy.figureWaiting])
})

it("refuses to turn a studio figure whose stored model has not loaded, so its pose and picture never part", () => {
  said.length = 0
  const props = {
    studio: { materials: [{ name: "Steel", finish: "steel" }] },
    parts: [{ name: "Housing", material: "Steel", shape: { kind: "mesh", stored: "b".repeat(64) } }],
  }
  const grown = doom.doomFromTree({
    theme: styles[0]!.theme,
    size: formats[0]!.size,
    slides: [{ children: [{ type: "frame", name: "Pump", props: { ...box, origin: { block: "figure", props } } }] }],
  })
  const figure = [...grown.doom.nodes.values()].find((node) => doom.propOf(node, "name") === "Pump")!
  const pushed: unknown[] = []
  const client = {
    view: () => grown.doom,
    push: (writes: unknown) => {
      pushed.push(writes)
      return { ok: true, once: "turn" }
    },
    subscribe: () => () => undefined,
    mint: () => doom.nodeId("turn:1"),
  } as unknown as EditorClient
  writeTurn(client, figure.id, { azimuth: 50, elevation: 30, apart: 0 }, null)
  expect(pushed).toEqual([])
  expect(said).toEqual([designCopy.figureWaiting])
})
