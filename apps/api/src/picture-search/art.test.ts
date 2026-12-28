import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import { artPictures } from "./art.js"
import { fakeNet } from "./testing/fake-net.js"
import { ask, photosOf, png } from "./testing/found.js"

const { cleveland } = JSON.parse(readFileSync(new URL("./source-answers.json", import.meta.url), "utf8")) as {
  readonly cleveland: unknown
}

const pictures = "https://images.metmuseum.org/CRDImages/as"
const work = (id: number, about: Readonly<Record<string, unknown>> = {}) => ({
  objectID: id,
  isPublicDomain: true,
  primaryImage: `${pictures}/original/${String(id)}.jpg`,
  primaryImageSmall: `${pictures}/web-large/${String(id)}.jpg`,
  objectURL: `https://www.metmuseum.org/art/collection/search/${String(id)}`,
  title: "Rock and <i>Waves</i>",
  artistDisplayName: `Painter ${String(id)}`,
  objectDate: "dated 1773",
  classification: "Paintings",
  medium: "Ink on paper",
  ...about,
})
const down = { status: 503, body: {} }
const measuring = (width = 3000, height = 2000) => fakeNet(() => ({ body: png(width, height) }))

function museums(works: readonly ReturnType<typeof work>[] | undefined, second: unknown) {
  return fakeNet(({ hostname, pathname }) => {
    if (hostname !== "collectionapi.metmuseum.org") return second === undefined ? down : { body: second }
    if (works === undefined) return down
    if (pathname.endsWith("/search")) return { body: { objectIDs: works.map(({ objectID }) => objectID) } }
    const found = works.find(({ objectID }) => pathname.endsWith(`/${String(objectID)}`))
    return found === undefined ? { status: 404, body: {} } : { body: found }
  })
}

describe("art from two museums that put their pictures in the public domain", () => {
  it("takes turns, with the size read from the picture itself, and answers when one is down", async () => {
    const photos = photosOf(await artPictures(museums([work(1)], cleveland), measuring())(ask))
    expect(photos.slice(0, 2)).toMatchObject([
      {
        image: `${pictures}/original/1.jpg`,
        preview: `${pictures}/web-large/1.jpg`,
        alt: "Rock and Waves, Ink on paper",
        credit: "Painter 1, Rock and Waves, dated 1773. The Metropolitan Museum of Art",
        licence: "CC0",
        width: 3000,
        height: 2000,
      },
      { credit: expect.stringContaining("Cleveland Museum of Art"), width: 3400 },
    ])
    expect(photosOf(await artPictures(museums(undefined, cleveland), measuring())(ask))).toHaveLength(2)
    expect(photosOf(await artPictures(museums([work(1)], undefined), measuring())(ask))).toHaveLength(1)
    expect(await artPictures(museums(undefined, undefined), measuring())(ask)).toEqual({ ok: false, refusal: "server" })
  })

  it("leaves out what is not in the public domain, has no picture, or is too small", async () => {
    const closed = [work(1, { isPublicDomain: false }), work(2, { primaryImage: "" })]
    expect(photosOf(await artPictures(museums(closed, undefined), measuring())(ask))).toEqual([])
    expect(photosOf(await artPictures(museums([work(3)], undefined), measuring(900, 600))(ask))).toEqual([])
    const copyrighted = JSON.parse(JSON.stringify(cleveland).replaceAll("CC0", "Copyrighted"))
    expect(photosOf(await artPictures(museums(undefined, copyrighted), measuring())(ask))).toEqual([])
  })

  it("shows one large print of a work, and vessels nobody asked for after the prints", async () => {
    const hokusai = { title: "The Great Wave", artistDisplayName: "Katsushika Hokusai", classification: "Prints" }
    const works = [
      work(1, { title: "Hydria", classification: "Vases" }),
      work(2, hokusai),
      work(3, hokusai),
      work(4, hokusai),
    ]
    const sizes = fakeNet(({ pathname }) => ({ body: pathname.endsWith("/2.jpg") ? png(700, 500) : png(3000, 2000) }))
    const pages = async (query: string) =>
      photosOf(await artPictures(museums(works, undefined), sizes)({ ...ask, query })).map(({ page }) =>
        page.replace(/.*\//, ""),
      )
    expect(await pages("indigo wave")).toEqual(["3", "1"])
    expect(await pages("hydria")).toEqual(["1", "3"])
  })

  it("leaves out photographs of nude models, and shows a nude painting last unless the search asks for one", async () => {
    const works = [
      work(1, { title: "Reclining Nude" }),
      work(2, { title: "Study", tags: [{ term: "Women" }, { term: "Female Nudes" }] }),
      work(3, { title: "Male Nude", classification: "Photographs" }),
      work(4, { title: "Academy", classification: "Photographs", tags: [{ term: "Male Nudes" }] }),
      work(5, { title: "A couple engaged in sex, from an erotic series" }),
      work(6, { title: "Marble Hercules", classification: "Stone Sculpture", tags: [{ term: "Male Nudes" }] }),
      work(7),
    ]
    const pages = async (query: string) =>
      photosOf(await artPictures(museums(works, undefined), measuring())({ ...ask, query })).map(({ page }) =>
        page.replace(/.*\//, ""),
      )
    expect(await pages("sculpture study")).toEqual(["6", "7", "1", "2"])
    expect(await pages("nude study")).toEqual(["1", "2", "7", "6"])
    const [first] = (cleveland as { readonly data: readonly object[] }).data
    const told = { data: [{ ...first, type: "Photograph", description: "One of his photographs of nude models." }] }
    expect(photosOf(await artPictures(museums(undefined, told), measuring())(ask))).toEqual([])
  })

  it("says when a part is missing, and refuses when no work could be read", async () => {
    const lost = fakeNet(({ hostname, pathname }) => {
      if (hostname !== "collectionapi.metmuseum.org") return down
      if (pathname.endsWith("/search")) return { body: { objectIDs: [1, 2] } }
      return pathname.endsWith("/1") ? { body: work(1) } : { status: 429, body: {} }
    })
    expect(await artPictures(lost, measuring())(ask)).toMatchObject({ ok: true, photos: [{}], missing: true })
    const busy = fakeNet(({ hostname, pathname }) => {
      if (hostname !== "collectionapi.metmuseum.org") return down
      return pathname.endsWith("/search") ? { body: { objectIDs: [1, 2] } } : { status: 429, body: {} }
    })
    expect(await artPictures(busy, measuring())(ask)).toEqual({ ok: false, refusal: "limit" })
    const whole = await artPictures(museums([work(1)], cleveland), measuring())(ask)
    expect(whole).toMatchObject({ missing: false })
  })
})
