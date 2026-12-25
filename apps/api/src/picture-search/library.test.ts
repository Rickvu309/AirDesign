import { describe, expect, it } from "vitest"

import { libraryPhotos } from "./library.js"
import { type Asked, fakeNet } from "./testing/fake-net.js"
import { ask, photosOf } from "./testing/found.js"

const files = "https://isorepublic.com/wp-content/uploads"
const sized = (name: string, width: number, height: number) => ({ source_url: `${files}/${name}`, width, height })
const post = (title: string, sizes: Readonly<Record<string, unknown>> = {}) => ({
  link: `https://isorepublic.com/photo/${title.toLowerCase().replace(/[^a-z]+/g, "-")}/`,
  title: { rendered: title },
  _embedded: {
    "wp:featuredmedia": [
      {
        media_details: {
          sizes: {
            medium_large: sized("small.jpg", 768, 512),
            "2048x2048": sized("large.jpg", 2048, 1365),
            full: sized("full.jpg", 5760, 3840),
            ...sizes,
          },
        },
      },
    ],
  },
})
const answering = (posts: Readonly<Record<string, readonly unknown[]>>, asked: Asked[] = []) =>
  libraryPhotos(fakeNet((url) => ({ body: posts[url.searchParams.get("search") ?? ""] ?? [] }), asked))

describe("ISO Republic gives free stock photos without a key", () => {
  it("answers the large size, a small one for the sheet, and what the licence leaves open", async () => {
    const [photo] = photosOf(await answering({ doctor: [post("Doctor&#x2019;s Needle")] })({ ...ask, query: "doctor" }))
    expect(photo).toEqual({
      image: `${files}/large.jpg`,
      preview: `${files}/small.jpg`,
      width: 2048,
      height: 1365,
      alt: "Doctor’s Needle",
      credit: "Photo from ISO Republic",
      licence: "CC0, but the people and brands in it have not agreed to an ad",
      page: "https://isorepublic.com/photo/doctor-x-s-needle/",
    })
  })

  it("takes the full size only when it is not too large to place, and leaves small photos out", async () => {
    const none = { "2048x2048": undefined }
    const photos = photosOf(
      await answering({
        oak: [
          post("Oak One", none),
          post("Oak Two", { ...none, full: sized("fits.jpg", 5000, 3333) }),
          post("Oak Three", { ...none, full: sized("tiny.jpg", 900, 600) }),
        ],
      })({ ...ask, query: "oak" }),
    )
    expect(photos.map(({ image }) => image)).toEqual([`${files}/fits.jpg`])
  })

  it("asks again with fewer words when few photos match them all, and never twice for one photo", async () => {
    const asked: Asked[] = []
    const search = answering(
      {
        "coffee shop": [post("Coffee Shop in Rome")],
        "shop interior": [post("Shop Interior")],
        coffee: [post("Coffee Shop in Rome"), post("Coffee Cup")],
      },
      asked,
    )
    const photos = photosOf(await search({ ...ask, query: "the coffee shop interior" }))
    expect(photos.map(({ alt }) => alt)).toEqual(["Coffee Shop in Rome", "Shop Interior", "Coffee Cup"])
    expect(asked.map(({ url }) => url.searchParams.get("search"))).toEqual([
      "coffee shop interior",
      "coffee shop",
      "shop interior",
      "coffee",
      "shop",
      "interior",
    ])
  })

  it("leaves out a photo whose title says none of the words, or one only inside another", async () => {
    const photos = photosOf(
      await answering({ team: [post("Steam Train"), post("Teamwork")] })({ ...ask, query: "team" }),
    )
    expect(photos.map(({ alt }) => alt)).toEqual(["Teamwork"])
    const plural = answering({ doctors: [post("Doctor Needle")] })
    expect(photosOf(await plural({ ...ask, query: "doctors" }))).toHaveLength(1)
    const search = answering({ "cà phê": [post("Photographer Camera")] })
    expect(photosOf(await search({ ...ask, query: "cà phê" }))).toEqual([])
  })

  it("asks nothing when no word is left to look for", async () => {
    const asked: Asked[] = []
    for (const query of ["the", "???"])
      expect(photosOf(await answering({ "": [post("Oak")] }, asked)({ ...ask, query }))).toEqual([])
    expect(asked).toEqual([])
  })

  it("answers a refusal when the library is busy or broken", async () => {
    const busy = libraryPhotos(fakeNet(() => ({ status: 429, body: {} })))
    expect(await busy(ask)).toEqual({ ok: false, refusal: "limit" })
    const broken = libraryPhotos(fakeNet(() => ({ status: 500, body: {} })))
    expect(await broken(ask)).toEqual({ ok: false, refusal: "server" })
    expect(photosOf(await libraryPhotos(fakeNet(() => ({ body: { code: "none" } })))(ask))).toEqual([])
  })
})
