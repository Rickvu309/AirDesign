import { describe, expect, it } from "vitest"

import { agentSearch, pictureSearch } from "./picture-search.js"
import { type Found, near, type PictureSource, ranked } from "./source.js"
import { ask } from "./testing/found.js"

const photo = (alt: string, about: Partial<Found> = {}): Found => ({
  image: "https://isorepublic.com/a.jpg",
  preview: "https://isorepublic.com/a-small.jpg",
  width: 2048,
  height: 1365,
  alt,
  credit: "Photo from ISO Republic",
  licence: "CC0",
  page: `https://isorepublic.com/photo/${alt.toLowerCase().replaceAll(" ", "-")}/`,
  ...about,
})
const finds =
  (...photos: readonly Found[]): PictureSource =>
  async () => ({ ok: true, photos })
const altsOf = (photos: readonly Found[]) => photos.map(({ alt }) => alt)

describe("a search puts the photos that fit its words first", () => {
  it("ranks by the words a photo says, singular or plural, and puts repeats and old scans later", () => {
    const photos = [
      photo("Street Art"),
      photo("Hanoi", { page: "https://commons.wikimedia.org/wiki/File:Street_food_stalls_in_Vietnam.jpg" }),
      photo("Vietnam street food 1"),
      photo("Vietnam street food 2"),
      photo("Vietnam street food market", { dated: "scan" }),
    ]
    expect(altsOf(ranked(photos, "vietnam street foods"))).toEqual([
      "Hanoi",
      "Vietnam street food 1",
      "Vietnam street food 2",
      "Street Art",
      "Vietnam street food market",
    ])
    expect(altsOf(near(photos, "vietnam street foods"))).toEqual([
      "Hanoi",
      "Vietnam street food 1",
      "Vietnam street food 2",
    ])
  })

  it("reads an address that is not written correctly", () => {
    const [found] = ranked([photo("Oak", { page: "https://commons.wikimedia.org/wiki/File:100%_oak.jpg" })], "oak")
    expect(found?.alt).toBe("Oak")
  })

  it("mixes stock and real-world photos by fit, then fills up with what stock found, and leaves scans out", async () => {
    const letter = photo("Minutes of a business meeting", { dated: "scan" })
    const stock = finds(photo("Woman at work"), photo("Business Meeting"))
    const mixed = await pictureSearch({ stock, world: finds(letter, photo("Meeting table for business")) }).find({
      ...ask,
      query: "business meeting",
    })
    expect(mixed.ok && altsOf(mixed.photos)).toEqual([
      "Business Meeting",
      "Meeting table for business",
      "Woman at work",
    ])
    const loose = await pictureSearch({ stock, world: finds(letter) }).find({ ...ask, query: "zebra" })
    expect(loose.ok && altsOf(loose.photos)).toEqual(["Woman at work", "Business Meeting"])
  })

  it("finds a word said exactly before one that only starts the same, and a word inside unspaced writing", () => {
    expect(altsOf(ranked([photo("Glasgow street"), photo("Market"), photo("Glass"), photo("Mars")], "glass"))[0]).toBe(
      "Glass",
    )
    expect(altsOf(ranked([photo("Market"), photo("Mars")], "mars"))).toEqual(["Mars", "Market"])
    expect(near([photo("北京咖啡店")], "咖啡店")).toHaveLength(1)
  })

  it("reads Vietnamese names with and without their marks", async () => {
    const world = finds(photo("Phố cổ Hội An"), photo("Cầu Rồng Đà Nẵng"))
    for (const [query, alt] of [
      ["Hoi An", "Phố cổ Hội An"],
      ["Hội An", "Phố cổ Hội An"],
      ["da nang", "Cầu Rồng Đà Nẵng"],
    ] as const) {
      const found = await pictureSearch({ stock: finds(photo("Beach")), world }).find({ ...ask, query })
      expect(found.ok && altsOf(found.photos)).toEqual([alt, "Beach"])
    }
  })

  it("keeps an old picture that says every word, before new ones that miss some", async () => {
    const painting = photo("The Starry Night by Van Gogh", { dated: "year" })
    const world = finds(painting, photo("Night", { dated: "year" }))
    const found = await pictureSearch({
      stock: finds(photo("Starry Night Sky"), photo("Starry Night by the Van")),
      world,
    }).find({
      ...ask,
      query: "starry night van gogh",
    })
    expect(found.ok && altsOf(found.photos)).toEqual([painting.alt, "Starry Night by the Van", "Starry Night Sky"])
  })

  it("does not wait long for a slow source once the other has enough", async () => {
    const stock = finds(photo("Oak"), photo("Oak table"))
    const slow: PictureSource = () => new Promise(() => {})
    const found = await pictureSearch({ stock, world: slow }).find({ ...ask, query: "oak", count: 2 })
    expect(found.ok && altsOf(found.photos)).toEqual(["Oak", "Oak table"])
  })

  it("waits for the slower source when the other only came close, and shows what it found by then", async () => {
    const later: PictureSource = async (...[, over]) => {
      await new Promise((ready) => setTimeout(ready, 1_700))
      return { ok: true, photos: over?.aborted === true ? [] : [photo("Street food in Hanoi, Vietnam")] }
    }
    const stock = finds(photo("Seoul street food"), photo("Korean street food"))
    const found = await pictureSearch({ stock, world: later }).find({ ...ask, query: "vietnam street food", count: 2 })
    expect(found.ok && altsOf(found.photos)).toEqual(["Street food in Hanoi, Vietnam", "Seoul street food"])

    const part: PictureSource = (_, over) =>
      new Promise((answer) =>
        over?.addEventListener("abort", () => answer({ ok: true, photos: [photo("Old oak")], missing: true })),
      )
    const oaks = await pictureSearch({
      stock: finds(photo("Old oak by a lake"), photo("Old oak table")),
      world: part,
    }).find({
      ...ask,
      query: "old oak",
      count: 2,
    })
    expect(oaks.ok && altsOf(oaks.photos)).toContain("Old oak")
  })

  it("keeps what one source found when the other hangs and the call runs out of time", async () => {
    const hangs: PictureSource = () => new Promise(() => {})
    const stock = finds(photo("Seoul street food"))
    const find = agentSearch(pictureSearch({ stock, world: hangs }), undefined, { call: 1_800, sheet: 100 })
    const found = await find({ ...ask, query: "vietnam street food", count: 2 })
    expect(found.ok && found.photos.map(({ alt }) => alt)).toEqual(["Seoul street food"])
  })

  it("puts stock photos before real-world ones when both miss a word", async () => {
    const world = finds(photo("House of the Mountain Doctor"), photo("Doctor and patient in a clinic"))
    const stock = finds(photo("Nurse Doctor"), photo("Medical Doctor"))
    const found = await pictureSearch({ stock, world }).find({ ...ask, query: "doctor patient" })
    expect(found.ok && altsOf(found.photos)).toEqual([
      "Doctor and patient in a clinic",
      "Nurse Doctor",
      "Medical Doctor",
      "House of the Mountain Doctor",
    ])
  })
})
