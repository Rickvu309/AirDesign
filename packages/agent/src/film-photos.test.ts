import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import type { DeckHost } from "./index.js"
import { brandImages } from "./testing/brand-logos.js"
import { brandHex as paint } from "./testing/deck-values-art.js"
import { openFilm, photo } from "./testing/open-film.js"
import { photoStandIn } from "./testing/photo-stand-in.js"

const withBackground: DeckHost["images"] = async (...asked) =>
  new Map(
    [...(await brandImages(...asked))].map(([name, image]) => [name, image.ok ? { ...image, alpha: false } : image]),
  )

it("lifts a photo off its background when it is added again with cutOut", async () => {
  const { landed } = await openFilm({ images: withBackground })
  const add = (cutOut: boolean) =>
    `insert({ kind: "photo", name: "Kite", image: "brand:stripe.com", cutOut: ${String(cutOut)} }); get().photos`
  expect((await landed(add(false))).result).toEqual([expect.objectContaining({ cutOut: false, thick: 0.05 })])
  expect((await landed(add(true))).result).toEqual([expect.objectContaining({ cutOut: true, thick: 0.12 })])
  expect((await landed(add(false))).result).toEqual([expect.objectContaining({ cutOut: false, thick: 0.05 })])
})

const twoThings = () => {
  const [width, height] = [100, 50]
  const inside = (at: number) => {
    const [x, y] = [at % width, Math.floor(at / width)]
    return y >= 10 && y < 40 && ((x >= 10 && x < 30) || (x >= 50 && x < 90))
  }
  const rgba = Uint8Array.from({ length: width * height * 4 }, (_, each) =>
    each % 4 === 3 ? (inside(Math.floor(each / 4)) ? 255 : 0) : 90,
  )
  return Promise.resolve({ rgba, width, height })
}

it("lands nothing while a cut-out is still being made, and keeps a photo whole when it has no subject", async () => {
  const failing = (refusal: string): Partial<DeckHost> => ({
    images: withBackground,
    photo: { ...photoStandIn(), bake: async () => ({ ok: false, refusal, note: "Told why." }) },
  })
  const slow = await openFilm(failing("waiting"))
  expect(await slow.run(photo)).toMatchObject({ ok: false, refusal: "waiting", field: "cutOut" })
  expect((await slow.landed("get().photos")).result).toEqual([])
  const plain = await openFilm(failing("subject"))
  const { result, swapped } = await plain.landed(`${photo}; get().photos`)
  expect(result).toEqual([expect.objectContaining({ cutOut: false, thick: 0.05 })])
  expect(swapped).toEqual([expect.stringContaining("Told why.")])
})

it("says where each thing stands when a photo holds several, and lifts the one it is pointed at", async () => {
  const { landed, fold } = await openFilm({ images: withBackground, traceImage: twoThings })
  const add = (cutOut: string) =>
    `insert({ kind: "photo", name: "Kite", image: "brand:stripe.com", cutOut: ${cutOut} })`
  const both = await landed(add("true"))
  expect(both.swapped).toEqual([
    expect.stringContaining("{ x: 0.5, y: 0.2, w: 0.4, h: 0.6 } and { x: 0.1, y: 0.2, w: 0.2, h: 0.6 }"),
  ])
  const box = "{ box: { x: 0.5, y: 0.2, w: 0.4, h: 0.6 } }"
  const { result } = await landed(`${add(box)}; get().photos`)
  expect(result).toHaveLength(2)
  expect(result[0].image).toBe(result[1].image)
  const cuts = () => [...doom.materialsOf(doom.propOf(doom.deckNode(fold()), "film"))].map(([, { made }]) => made?.cut)
  const [whole, one] = cuts()
  expect([typeof whole, typeof one, whole === one]).toEqual(["string", "string", false])
  await landed(`update({ target: "${String(result[0].id)}", cutOut: ${box} })`)
  expect(cuts()[0]).not.toBe(whole)
  expect(
    (await landed(`update({ target: "${String(result[0].id)}", cutOut: false }); get().photos[0]`)).result,
  ).toEqual(expect.objectContaining({ cutOut: false, thick: 0.05 }))
})

it("keeps a cut that was pointed and colors given by hand when a photo is named again", async () => {
  const { landed, fold } = await openFilm({ images: withBackground, traceImage: twoThings })
  const cuts = () => [...doom.materialsOf(doom.propOf(doom.deckNode(fold()), "film"))].map(([, { made }]) => made?.cut)
  const add = (more: string) => `insert({ kind: "photo", image: "brand:stripe.com"${more} })`
  const [one, other] = ["{ box: { x: 0, y: 0, w: 0.4, h: 1 } }", "{ box: { x: 0.4, y: 0, w: 0.5, h: 1 } }"]
  const id = (await landed(add(`, cutOut: ${one}, colors: ["${paint}"]`))).result as string
  expect((await landed(add(`, cutOut: ${one}`))).result).toBe(id)
  const [first] = cuts()
  const { result } = await landed(`update({ target: "${id}", cutOut: ${other} }); get().photos`)
  expect(result).toEqual([expect.objectContaining({ id, colors: [paint] })])
  const [second] = cuts()
  expect(second).not.toBe(first)
  expect((await landed(add(`, cutOut: ${one}`))).result).not.toBe(id)
  expect(cuts()).toHaveLength(2)
  expect(cuts()[0]).toBe(second)
  const whole = (await landed(add(""))).result as string
  await landed(`update({ target: "${whole}", cutOut: ${other} })`)
  const before = cuts()
  await landed(add(""))
  expect(cuts()).toEqual(before)
})

it("joins photos of one product from several sides, and lets the camera round it", async () => {
  const { landed, run, fold } = await openFilm()
  const both = `${photo}; const side = insert({ kind: "photo", image: "brand:figma.com", name: "Side" });`
  const round = 'insert({ kind: "shot", photo, camera: { from: { az: -60 }, to: { az: 70 } } })'
  const alone = await landed(`${both}; ${round}`)
  expect(alone.problems).toEqual([expect.objectContaining({ code: "shot-round" })])
  const ids = (await landed("get().photos.map(({ id }) => id)")).result as string[]
  const join = (sides: string) => `update({ target: "${ids[0]!}", sides: ${sides} }); get()`
  const back = await landed(join(`[{ photo: "${ids[1]!}", turn: 40 }]`))
  expect(back.result.problems).toEqual([expect.objectContaining({ code: "shot-round" })])
  const slow = await landed(join(`[{ photo: "${ids[1]!}", turn: 180 }]`))
  expect(slow.result.problems).toEqual([expect.objectContaining({ code: "shot-round" })])
  const fast = await landed("update({ target: get().shots[0].id, beats: 2 }); get()")
  expect(fast.result.problems).toEqual([])
  const { result } = await landed(join(`[{ photo: "${ids[1]!}", turn: 90 }]`))
  expect(result.problems).toEqual([])
  const [{ sides }] = result.photos
  expect(sides).toEqual([{ image: expect.stringMatching(/^[0-9a-f]{64}$/), turn: 90 }])
  const again = await landed(join(`[...get().photos[0].sides, { image: "brand:acme.example", turn: 180 }]`))
  expect(again.result.photos[0].sides).toEqual([sides[0], { image: expect.any(String), turn: 180 }])
  await landed(`update({ target: "${ids[0]!}", thick: 0.4 })`)
  expect(doom.materialsOf(doom.propOf(doom.deckNode(fold()), "film"))[0]![1].sides).toHaveLength(2)
  for (const [wrong, field] of [
    [`[{ photo: "${ids[1]!}", turn: 5 }]`, "sides.0.turn"],
    [`[{ photo: "${ids[1]!}" }]`, "sides.0.turn"],
    ['[{ photo: "gone", turn: 90 }]', "sides.0"],
    ["[]", "sides"],
    [`[{ photo: "${ids[0]!}", turn: 90 }]`, "sides.0"],
    [`[{ photo: "${ids[1]!}", image: "brand:acme.example", turn: 90 }]`, "sides.0"],
    [`[{ photo: "${ids[1]!}", turn: 90, cutOut: false }]`, "sides.0.cutOut"],
  ] as const)
    expect(await run(join(wrong))).toMatchObject({ ok: false, field })
  const bare = await landed(join("null"))
  expect(bare.result.photos[0]).not.toHaveProperty("sides")
})

it("shows an agent a photo, what was lifted out of it and its sides", async () => {
  const asked: (readonly string[])[] = []
  const look = async (_deck: DeckId, shown: readonly string[]) => {
    asked.push(shown)
    return "seen"
  }
  const { pictures, landed } = await openFilm({ look })
  const { result } = await landed(`const photo = insert({ kind: "photo", image: "brand:acme.example",
    sides: [{ image: "brand:figma.com", turn: 90 }] })
    screenshot({ target: photo })`)
  expect(result).toContain("from 90 degrees")
  expect(asked).toEqual([[expect.any(String), expect.any(String), expect.any(String)]])
  expect(pictures).toEqual(["seen"])
  const many = await landed(
    "get().photos.flatMap(({ id }) => Array.from({ length: 5 }, () => screenshot({ target: id })))",
  )
  expect(many.result.map((said: string) => said.startsWith("Not shown"))).toEqual([false, false, false, false, true])
  const { run } = await openFilm({ look: async () => undefined })
  expect(await run(`${photo}; screenshot({ target: photo })`)).toMatchObject({ ok: false, verb: "screenshot" })
})

it("leaves a photo that came without a background as thick as it is, whatever cutOut says", async () => {
  const { landed } = await openFilm()
  const { result } = await landed(`${photo}; update({ target: photo, cutOut: false }); get().photos`)
  expect(result).toEqual([expect.objectContaining({ thick: 0.12 })])
})
