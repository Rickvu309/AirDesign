import { expect, it } from "vitest"
import { applyEdit, doomFromTree, shotOf } from "../history/index.js"
import { compileIntent } from "../intents/index.js"
import {
  childrenOf,
  type Doom,
  isRefusal,
  materialsOf,
  deckNode,
  nodeId,
  propOf,
  rev,
  slidesOf,
} from "../model/index.js"
import { filmMaterial, filmShot, placement, starts, testTheme } from "../testing/index.js"

const start = (): Doom =>
  doomFromTree({ theme: testTheme, size: { w: 1080, h: 1920, product: "motion" }, slides: [{ children: [] }] }).doom

it("puts a picture in a film without a white card under it", () => {
  const film = start()
  const asset = "b".repeat(64)
  const writes = compileIntent(
    film,
    { op: "insert", kind: "picture", parent: slidesOf(film)[0]!.id, fill: { image: asset } } as never,
    () => nodeId("s:1"),
    placement,
    starts,
    { pictures: new Map([[asset, { width: 600, height: 200, alpha: false }]]) },
  )
  if (isRefusal(writes) || !Array.isArray(writes)) throw new Error(JSON.stringify(writes))
  expect(new Set(writes.map(({ node }) => node)).size).toBe(1)
})

it("writes a photo and shots, and rewrites a shot in the layer it is in", () => {
  let minted = 0
  const land = (film: Doom, intent: Parameters<typeof compileIntent>[1]) => {
    const writes = compileIntent(film, intent, () => nodeId(`s:${String(++minted)}`), placement, starts)
    if (isRefusal(writes) || !Array.isArray(writes)) throw new Error(JSON.stringify(writes))
    const author = { kind: "person", id: "maker" } as const
    const landed = applyEdit(film, { once: `once${String(film.rev)}`, author, writes, rev: rev(film.rev + 1) })
    if (isRefusal(landed)) throw new Error(JSON.stringify(landed))
    return landed
  }
  const [first] = slidesOf(start())
  const entries = { "material.kite": filmMaterial("a"), bpm: 124 }
  const one = land(start(), { op: "film", entries, shot: { target: first!.id, name: "Open", props: filmShot("kite") } })
  const two = land(one, { op: "film", shot: { after: null, notes: "It lands", props: filmShot("kite") } })
  const shots = slidesOf(two)
  expect(shots.map((slide) => propOf(slide, "name"))).toEqual(["Shot 2", "Open"])
  expect(propOf(shots[0], "notes")?.chars).toBe("It lands")
  const [frame, ...others] = childrenOf(two, shots[1]!.id)
  expect(others).toEqual([])
  expect(propOf(frame, "box")).toMatchObject({ w: 1080, h: 1920 })
  const three = land(two, { op: "film", shot: { target: shots[1]!.id, props: { ...filmShot("kite"), beats: 8 } } })
  expect(childrenOf(three, shots[1]!.id).map(({ id }) => id)).toEqual([frame!.id])
  expect(shotOf(three.nodes.get(frame!.id))?.beats).toBe(8)
  expect(materialsOf(propOf(deckNode(three), "film")).map(([id]) => id)).toEqual(["kite"])
})
