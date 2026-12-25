import { describe, expect, it } from "vitest"

import { pictureSearch } from "./picture-search.js"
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
      photo("Vietnam street food market", { dated: true }),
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

  it("mixes stock and real-world photos by fit, and shows loose ones only when nothing fits", async () => {
    const letter = photo("Minutes of a business meeting", { dated: true })
    const stock = finds(photo("Woman at work"), photo("Business Meeting"))
    const mixed = await pictureSearch({ stock, world: finds(letter, photo("Meeting table for business")) }).find({
      ...ask,
      query: "business meeting",
    })
    expect(mixed.ok && altsOf(mixed.photos)).toEqual(["Business Meeting", "Meeting table for business"])
    const loose = await pictureSearch({ stock, world: finds(letter) }).find({ ...ask, query: "zebra" })
    expect(loose.ok && altsOf(loose.photos)).toEqual(["Woman at work", "Business Meeting", letter.alt])
  })

  it("does not wait long for a slow source once the other has enough", async () => {
    const stock = finds(photo("Oak"), photo("Oak table"))
    const slow: PictureSource = () => new Promise(() => {})
    const found = await pictureSearch({ stock, world: slow }).find({ ...ask, query: "oak", count: 2 })
    expect(found.ok && altsOf(found.photos)).toEqual(["Oak", "Oak table"])
  })
})
