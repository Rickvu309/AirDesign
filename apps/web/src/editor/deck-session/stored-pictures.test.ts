import * as doom from "@airdesign/doom"
import { embeddedPngArt, testTheme } from "@airdesign/doom/testing"
import { expect, it, vi } from "vitest"
import { sha256 } from "./sha256"
import { storePictures, storedWrites } from "./stored-pictures"

const placeMedia = vi.hoisted(() => vi.fn())
vi.mock("@airdesign/live", () => ({ placeMedia }))

const picture = sha256(doom.embeddedPng(embeddedPngArt)!)
const image = (asset: string) => [{ kind: "image" as const, asset, fit: "fill" as const }]

const showing = (asset: string) => {
  const box = { x: 0, y: 0, w: 90, h: 60, rotation: 0, flipH: false, flipV: false }
  const view = doom.doomFromTree({
    theme: testTheme,
    size: { w: 1920, h: 1080 },
    slides: [{ children: [{ type: "shape", name: "Model", props: { box, fills: image(asset) } }] }],
  }).doom
  const node = [...view.nodes.values()].find((each) => doom.propOf(each, "name") === "Model")!.id
  return { view, writes: [{ node, prop: "fills", value: image(embeddedPngArt) }] as doom.Write[] }
}

it("writes a drawn picture by its name once it is stored, and uploads it once per deck", async () => {
  const { view, writes } = showing("a".repeat(64))
  placeMedia.mockResolvedValue(picture)
  await storePictures("one", writes)
  await storePictures("one", writes)
  expect(placeMedia).toHaveBeenCalledTimes(1)
  expect(storedWrites("one", view, writes)).toMatchObject([{ prop: "fills", value: image(picture) }])
  expect(storedWrites("other", view, writes)).toEqual(writes)
})

it("keeps the picture in the edit when its upload fails, is refused or takes too long", async () => {
  const { view, writes } = showing("a".repeat(64))
  placeMedia.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(undefined)
  await storePictures("offline", writes)
  expect(storedWrites("offline", view, writes)).toEqual(writes)
  await storePictures("offline", writes)
  expect(storedWrites("offline", view, writes)).toEqual(writes)
})

it("writes nothing for a redraw that gives the picture the deck already shows", () => {
  const { view, writes } = showing(picture)
  expect(storedWrites("reopened", view, writes)).toEqual([])
})
