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

describe("stock photos that Unsplash, Pixabay and Pxhere gave to Wikimedia Commons", () => {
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
    expect(search).toContain('incategory:"Images from Unsplash|Images from Pixabay|Images from Pxhere"')
    expect(search).toMatch(/ \(hands OR typing OR laptop\)$/)
    expect(asked).toHaveLength(1)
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
      file(4, "Hanoi bridge", { DateTimeOriginal: "2019-03-02 10:00:00" }),
    ]
    expect(await alts(commons(pages).world(ask))).toEqual([
      "Hanoi bridge",
      "Hanoi street 1931",
      "Hanoi market",
      "Hanoi lake",
    ])
  })
})

describe("sources asked together", () => {
  const busy = async () => ({ ok: false, refusal: "limit" }) as const
  it("answer while one of them does, and say why when none does", async () => {
    const { world } = commons([file(1, "Hanoi lake")])
    expect(await alts(together(busy, world)(ask))).toEqual(["Hanoi lake"])
    expect(await together(busy, busy)(ask)).toEqual({ ok: false, refusal: "limit" })
  })
})
