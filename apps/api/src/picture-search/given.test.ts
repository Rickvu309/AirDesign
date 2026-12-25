import { describe, expect, it } from "vitest"

import { together } from "./source.js"
import { type Asked, fakeNet } from "./testing/fake-net.js"
import { ask, photosOf } from "./testing/found.js"
import { commonsPictures } from "./world.js"

const file = (at: number, title: string, about: Readonly<Record<string, string>> = {}) => ({
  title: `File:${title}.jpg`,
  index: at,
  imageinfo: [
    {
      url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${String(at)}.jpg`,
      width: 3000,
      height: 2000,
      descriptionurl: `https://commons.wikimedia.org/wiki/File:${title.replaceAll(" ", "_")}.jpg`,
      extmetadata: Object.fromEntries(
        Object.entries({ LicenseShortName: "CC0", ...about }).map(([name, value]) => [name, { value }]),
      ),
    },
  ],
})
const commons = (pages: readonly unknown[], asked: Asked[] = []) =>
  commonsPictures(
    fakeNet(() => ({ body: { query: { pages } } }), asked),
    0,
  )
const alts = async (found: ReturnType<ReturnType<typeof commons>["given"]>) =>
  photosOf(await found).map(({ alt }) => alt)

describe("stock photos that Unsplash and Pixabay gave to Wikimedia Commons", () => {
  it("are asked for with any of the words, and come closest match first", async () => {
    const asked: Asked[] = []
    const pages = [
      file(1, "Laptop on a desk"),
      file(2, "Hands on a laptop"),
      file(3, "Hands typing on a laptop"),
      file(4, "Mountain lake"),
    ]
    expect(await alts(commons(pages, asked).given({ ...ask, query: "hands typing on a laptop" }))).toEqual([
      "Hands typing on a laptop",
      "Hands on a laptop",
    ])
    const search = asked[0]?.url.searchParams.get("gsrsearch")
    expect(search).toContain('incategory:"Images from Unsplash|Images from Pixabay"')
    expect(search).toMatch(/ \(hands OR typing OR laptop\)$/)
    expect(asked).toHaveLength(1)
    const [photo] = photosOf(await commons(pages).given({ ...ask, query: "laptop" }))
    expect(photo?.licence).toBe("CC0, but the people and brands in it have not agreed to an ad")
  })

  it("ask nothing when no word is left to look for", async () => {
    const asked: Asked[] = []
    expect(await alts(commons([], asked).given({ ...ask, query: "the" }))).toEqual([])
    expect(asked).toEqual([])
  })
})

describe("real-world photos", () => {
  it("put modern photos before scans and old ones", async () => {
    const pages = [
      file(1, "Hanoi street 1931"),
      file(2, "Hanoi market", { DateTimeOriginal: "1972-05-01" }),
      file(3, "Hanoi lake", { Categories: "Scans of maps|Hanoi" }),
      file(4, "Hanoi bridge", {
        DateTimeOriginal: "2019-03-02 10:00:00",
        Categories: "Bridges completed in 1902",
      }),
    ]
    expect(await alts(commons(pages).world(ask))).toEqual([
      "Hanoi bridge",
      "Hanoi street 1931",
      "Hanoi market",
      "Hanoi lake",
    ])
    const old = await alts(commons(pages).world({ ...ask, query: "hanoi 1931" }))
    expect(old[0]).toBe("Hanoi street 1931")
    const wanted = photosOf(await commons(pages).world({ ...ask, query: "hanoi manuscript" }))
    expect(wanted.every(({ dated }) => dated === undefined)).toBe(true)
    const cat = file(1, "Hanoi cat", { DateTimeOriginal: "2019-01-01", Categories: "Black and white cats" })
    expect(photosOf(await commons([cat]).world(ask))[0]?.dated).toBeUndefined()
  })
})

describe("many people searching at once", () => {
  it("wait for their turn, three at a time, instead of being refused", async () => {
    let now = 0
    let most = 0
    const net = fakeNet(() => ({ body: { query: { pages: [file(1, "Hanoi lake")] } } }))
    const { given } = commonsPictures({
      resolve: net.resolve,
      get: async (...sent) => {
        most = Math.max(most, (now += 1))
        await new Promise((done) => setTimeout(done, 5))
        now -= 1
        return net.get(...sent)
      },
    })
    const found = await Promise.all(Array.from({ length: 8 }, () => alts(given(ask))))
    expect(found).toEqual(Array.from({ length: 8 }, () => ["Hanoi lake"]))
    expect(most).toBe(3)
  })
})

describe("sources asked together", () => {
  const busy = async () => ({ ok: false, refusal: "limit" }) as const
  it("answer while one of them does, and say why when none does", async () => {
    const { world } = commons([file(1, "Hanoi lake")])
    expect(await together(busy, world)(ask)).toMatchObject({ ok: true, photos: [{ alt: "Hanoi lake" }], missing: true })
    expect(await together(busy, busy)(ask)).toEqual({ ok: false, refusal: "limit" })
  })
})
