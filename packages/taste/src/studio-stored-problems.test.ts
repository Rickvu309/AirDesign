import { createHash } from "node:crypto"
import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { figureProblems } from "./figure-problems.js"
import { importModel } from "./families/models/index.js"
import { block, keepStoredMesh, placementRules, startRules, style } from "./index.js"
import { binaryStl, ringMesh } from "./testing/model-files.js"

const theme = style("consulting")!.theme

function ringOf(tube: number) {
  const model = importModel(binaryStl(ringMesh(20, tube, 48, 16)))
  if (!model.ok) throw new Error(model.reason)
  const data = String((model.parts[0]!.shape as { data: string }).data)
  const bytes = Uint8Array.from(Buffer.from(data, "base64"))
  return { model, data, bytes, sha256: createHash("sha256").update(bytes).digest("hex") }
}

const aroundCore = ({ model }: ReturnType<typeof ringOf>, shape: object, pin: object) => ({
  camera: { azimuth: 40, elevation: 88 },
  studio: model.studio,
  parts: [
    { ...model.parts[0], name: "Ring", shape },
    { name: "Core", material: model.parts[0]!.material, shape: { kind: "box", size: [4, 4, 1] } },
  ],
  pins: [{ on: "Core", label: "Core", ...pin }],
})

function deckWith(drawn: ReturnType<typeof aroundCore>, named: ReturnType<typeof aroundCore>) {
  const grown = doom.doomFromTree({ theme, slides: [{ children: [] }] })
  const { size } = doom.deckOf(grown.doom)
  let minted = 0
  const placed = doom.intentWrites(
    grown.doom,
    [
      {
        op: "paste",
        parent: grown.slides[0]!,
        piece: block("figure", drawn, { theme, size, room: { w: 1200, h: 700 } }),
        box: { x: 80, y: 200 },
      },
    ],
    { mint: () => doom.nodeId(`k:${String((minted += 1))}`), placement: placementRules, starts: startRules },
  )
  if (doom.isRefusal(placed)) throw new Error(JSON.stringify(placed))
  const nodes = [...placed.after.nodes].map(([id, node]) => {
    const origin = doom.propOf(node, "origin")
    return [id, origin?.block === "figure" ? { ...node, origin: { ...origin, props: named } } : node] as const
  })
  const fold = { ...placed.after, nodes: new Map(nodes) } as doom.Doom
  return () => figureProblems(fold, grown.slides).filter(({ says }) => says.includes("Core"))
}

it.each([
  { check: "a part the model hides", tube: 5, pin: {} },
  { check: "a point pinned on a part", tube: 6, pin: { at: [0, 0, 0.5] } },
])("checks $check again once the figure's stored model has loaded", { timeout: 60_000 }, ({ tube, pin }) => {
  const ring = ringOf(tube)
  const inline = aroundCore(ring, { kind: "mesh", data: ring.data }, pin)
  const problems = deckWith(inline, aroundCore(ring, { kind: "mesh", stored: ring.sha256 }, pin))
  const whileWaiting = problems()
  keepStoredMesh(ring.sha256, ring.bytes)
  expect(problems()).toEqual(deckWith(inline, inline)())
  expect(problems()).not.toEqual(whileWaiting)
})
