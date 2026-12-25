import * as doom from "@airdesign/doom"
import { block, placementRules, startRules, style } from "@airdesign/taste"
import { expect, it } from "vitest"
import { pushLook } from "./look-writes"

const theme = style("consulting")!.theme
const values = { "space.300": 26 }

const post = (azimuth: number) => ({
  studio: { materials: [{ name: "Metal", finish: "steel" }] },
  parts: [{ name: "Post", material: "Metal", shape: { kind: "box", size: [2, 2, 6] } }],
  camera: { azimuth, elevation: 20 },
  pins: [{ on: "Post", label: "Post" }],
})

function deckOfStoredFigures() {
  let made = 0
  const mint = () => doom.nodeId(`f:${String((made += 1))}`)
  const grown = doom.doomFromTree({ theme, slides: [{ children: [] }, { children: [] }] })
  const { size } = doom.deckOf(grown.doom)
  const placed = doom.intentWrites(
    grown.doom,
    [
      ...grown.slides.map((parent, at) => ({
        op: "paste" as const,
        parent,
        piece: block("figure", post(20 + at), { theme, size, room: { w: 900, h: 500 } }),
        box: { x: 80, y: 200 },
      })),
      { op: "variables", values },
    ],
    { mint, placement: placementRules, starts: startRules },
  )
  if (doom.isRefusal(placed)) throw new Error(JSON.stringify(placed))
  const stored = JSON.stringify(doom.foldToJson(placed.after)).replace(/data:image\/png;base64,[\w+/=]+/g, (asset) =>
    doom.sha256(doom.embeddedPng(asset)!),
  )
  return { mint, view: doom.readFold(JSON.parse(stored))! }
}

it("clears a deck's own values without sending the pictures its figures already have stored", () => {
  const { mint, view } = deckOfStoredFigures()
  const pictures = doom.imageAssets(view)
  const pushed: (readonly doom.Write[])[] = []
  pushLook(
    { deck: "stored", view: () => view, mint, push: (writes) => (pushed.push(writes), { ok: true, unchanged: true }) },
    { values: { "space.300": null } },
  )
  expect(pictures.size).toBe(2)
  expect(pushed).toHaveLength(1)
  expect(pushed[0]!.some(({ prop }) => prop === "origin")).toBe(true)
  expect(pushed[0]!.filter(({ prop }) => prop === "fills")).toEqual([])
  expect(JSON.stringify(pushed).length).toBeLessThan(30_000)
})
