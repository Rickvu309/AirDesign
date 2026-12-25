import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import { artPictures } from "./art.js"
import { agentSearch, pictureSearch, searchedHosts } from "./picture-search.js"
import type { Found, PictureSource } from "./source.js"
import { spacePhotos } from "./space.js"
import { type Asked, fakeNet } from "./testing/fake-net.js"
import { ask, photosOf } from "./testing/found.js"
import { texturePictures } from "./texture.js"
import { commonsPictures } from "./world.js"

const answers = JSON.parse(readFileSync(new URL("./source-answers.json", import.meta.url), "utf8")) as Record<
  "world" | "chicago" | "cleveland" | "space" | "textures" | "textureFiles",
  unknown
>

const oneOf = (at: number): Found => ({
  image: `https://images.pexels.com/${String(at)}.jpg`,
  preview: `https://images.pexels.com/${String(at)}-small.jpg`,
  width: 1920,
  height: 1080,
  alt: "",
  credit: "Photo by Sample Person",
  licence: "CC0",
  page: "https://www.pexels.com/photo/1/",
})
const finds =
  (...photos: readonly Found[]): PictureSource =>
  async () => ({ ok: true, photos })

const worldPhotos = (...sent: Parameters<typeof commonsPictures>) => commonsPictures(...sent).world

describe("each source answers only pictures a person may publish, with who made them", () => {
  it("world keeps CC0, public domain and CC BY, leaves out share-alike, and cleans the author's name", async () => {
    const asked: Asked[] = []
    const photos = photosOf(await worldPhotos(fakeNet(() => ({ body: answers.world }), asked))(ask))
    expect(photos.map(({ credit, licence }) => ({ credit, licence }))).toEqual([
      {
        credit:
          "“Street vendor pho ga Hanoi” by Lan & Minh, CC BY 3.0 (creativecommons.org/licenses/by/3.0), via Wikimedia Commons",
        licence: "CC BY 3.0",
      },
      { credit: "By Sample Author, via Wikimedia Commons", licence: "CC0" },
    ])
    expect(photos[0]).toMatchObject({
      image:
        "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c9/Street_vendor_pho_ga_Hanoi.jpg/1920px-Street_vendor_pho_ga_Hanoi.jpg",
      preview:
        "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c9/Street_vendor_pho_ga_Hanoi.jpg/500px-Street_vendor_pho_ga_Hanoi.jpg",
      width: 1920,
      height: 2560,
    })
    expect(photos.map(({ alt }) => alt)).toContain("Rolled food in a restaurant")
    expect(asked).toHaveLength(2)
  })

  const commonsPage = (about: Readonly<Record<string, string>>, path = "/wikipedia/commons/a/ab/Sample.jpg") => ({
    query: {
      pages: [
        {
          title: "File:Sample.jpg",
          index: 1,
          imageinfo: [
            {
              url: `https://upload.wikimedia.org${path}`,
              width: 1500,
              height: 1000,
              descriptionurl: "https://commons.wikimedia.org/wiki/File:Sample.jpg",
              extmetadata: Object.fromEntries(
                Object.entries({
                  LicenseShortName: "CC BY 4.0",
                  LicenseUrl: "https://creativecommons.org/licenses/by/4.0",
                  Artist: "Sample Author",
                  ...about,
                }).map(([name, value]) => [name, { value }]),
              ),
            },
          ],
        },
      ],
    },
  })
  const worldOf = async (about: Readonly<Record<string, string>>, path?: string) =>
    photosOf(await worldPhotos(fakeNet(() => ({ body: commonsPage(about, path) })))(ask))

  it("world credits an author the way they ask, and leaves out a CC BY picture it cannot credit in full", async () => {
    expect((await worldOf({ Attribution: "© Lan Studio / Commons" }))[0]?.credit).toBe(
      "© Lan Studio / Commons, CC BY 4.0 (creativecommons.org/licenses/by/4.0), via Wikimedia Commons",
    )
    expect(await worldOf({ Artist: "" })).toEqual([])
    expect(await worldOf({ Artist: "😀".repeat(81) })).toEqual([])
    expect(await worldOf({ LicenseUrl: "" })).toEqual([])
    expect(await worldOf({ Artist: "Unknown photographer" })).toEqual([])
    expect(await worldOf({ LicenseUrl: "http://creativecommons.org/licenses/by/4.0/" })).toHaveLength(1)
    expect((await worldOf({ Attribution: "Lan / CC BY 4.0, via Wikimedia Commons" }))[0]?.credit).toBe(
      "Lan / CC BY 4.0, via Wikimedia Commons (creativecommons.org/licenses/by/4.0)",
    )
    const hidden = [
      '© Jo <img style="display:none" src=x> / Sample Agency',
      '<span style="display:none">Hid <span>inner</span> leak</span>© Jo / Sample Agency',
      "<!-- note -->&#xa9; Jo <br/>/ Sample Agency<style>b > a {}</style>",
    ]
    for (const Attribution of hidden)
      expect((await worldOf({ Attribution }))[0]?.credit).toMatch(/^© Jo \/ Sample Agency, CC BY 4\.0/)
    const unknown = 'Unknown author<span style="display: none;">Unknown author</span>'
    expect((await worldOf({ LicenseShortName: "Public domain", Artist: unknown }))[0]?.credit).toBe(
      "From Wikimedia Commons",
    )
  })

  it("world answers what its first search found when time runs out, and lets the next search in", async () => {
    let calls = 0
    const over = new AbortController()
    const net = fakeNet(() => ({ body: commonsPage({}) }))
    const slow = {
      ...net,
      get: (...sent: Parameters<typeof net.get>) => {
        calls += 1
        if (calls === 1) return net.get(...sent)
        return new Promise<never>((_, failed) => sent[2].addEventListener("abort", () => failed(sent[2].reason)))
      },
    }
    const search = worldPhotos(slow)
    const first = search(ask, over.signal)
    const stuck = [search(ask, over.signal), search(ask, over.signal)]
    await expect.poll(() => calls).toBe(4)
    const fourth = new AbortController()
    const waiting = search(ask, fourth.signal)
    fourth.abort()
    expect(await waiting).toEqual({ ok: false, refusal: "limit" })
    expect(calls).toBe(4)
    over.abort()
    expect(photosOf(await first)).toHaveLength(1)
    expect(await Promise.all(stuck)).toEqual([1, 2].map(() => ({ ok: false, refusal: "server" })))
    calls = 0
    const again = new AbortController()
    const next = search(ask, again.signal)
    await expect.poll(() => calls).toBe(2)
    again.abort()
    expect(photosOf(await next)).toHaveLength(1)
  })

  it("world asks nothing for a while after Wikimedia says it was asked too often", async () => {
    const asked: Asked[] = []
    const search = worldPhotos(fakeNet(() => ({ status: 429, body: {} }), asked))
    expect(await search(ask)).toEqual({ ok: false, refusal: "limit" })
    expect(await search(ask)).toEqual({ ok: false, refusal: "limit" })
    expect(asked).toHaveLength(1)
  })

  it("world warns about a person or a mark, and leaves out what other laws limit", async () => {
    expect((await worldOf({ Restrictions: "personality" }))[0]?.licence).toContain("not for an ad")
    expect(await worldOf({ Restrictions: "insignia" })).toEqual([])
    expect(await worldOf({ Restrictions: "personality|currency" })).toEqual([])
  })

  it("world shows a small preview of an original that is not scaled", async () => {
    expect((await worldOf({}))[0]?.preview).toBe(
      "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Sample.jpg/500px-Sample.jpg",
    )
    const scan = "/wikipedia/commons/thumb/a/ab/Sample.tif/lossy-page1-1920px-Sample.tif.jpg"
    expect((await worldOf({}, scan))[0]?.preview).toContain("/lossy-page1-500px-Sample.tif.jpg")
  })

  it("world sends plain words only, so a search word cannot change the licence rule", async () => {
    const asked: Asked[] = []
    await worldPhotos(fakeNet(() => ({ body: answers.world }), asked))({
      ...ask,
      query: 'phở -haswbstatement:P275 OR "x"',
    })
    for (const { url } of asked) expect(url.searchParams.get("gsrsearch")).toMatch(/ phở haswbstatement P275 OR x$/)
  })

  it("world asks again when Wikimedia says its search is busy, and gives up after three tries", async () => {
    let calls = 0
    const busyOnce = fakeNet(() => ({ body: (calls += 1) <= 2 ? { error: { code: "busy" } } : answers.world }))
    expect(photosOf(await worldPhotos(busyOnce, 0)(ask))).toHaveLength(2)
    const asked: Asked[] = []
    const busy = fakeNet(() => ({ body: { error: { code: "busy" } } }), asked)
    expect(await worldPhotos(busy, 0)(ask)).toEqual({ ok: false, refusal: "limit" })
    expect(asked).toHaveLength(6)
  })

  it("art takes turns between two museums and still answers when one is down", async () => {
    const both = fakeNet(({ hostname }) => ({
      body: hostname === "api.artic.edu" ? answers.chicago : answers.cleveland,
    }))
    const photos = photosOf(await artPictures(both)(ask))
    expect(photos.slice(0, 2)).toMatchObject([
      {
        credit: "Claude Monet, Water Lilies, 1906. Art Institute of Chicago",
        licence: "CC0",
        width: 1686,
        height: 1619,
      },
      {
        credit:
          "Kamisaka Sekka (Japanese, 1866–1942), Flowers of a Hundred Worlds (Momoyogusa): Flower-draped Carts, 1909. Cleveland Museum of Art",
        width: 3400,
      },
    ])
    const one = fakeNet(({ hostname }) =>
      hostname === "api.artic.edu" ? { status: 503, body: {} } : { body: answers.cleveland },
    )
    expect(photosOf(await artPictures(one)(ask))).toHaveLength(2)
  })

  it("art shows one print of a work, and vessels nobody asked for after the prints", async () => {
    const work = (
      id: number,
      title: string,
      artwork_type_title: string,
      artist_title: string | null,
      width = 2000,
    ) => ({
      image_id: "3c27b499-af56-f0d5-93b5-a7f2f1ad5813",
      thumbnail: { width, height: 500 },
      is_public_domain: true,
      colorfulness: 20,
      id,
      title,
      artwork_type_title,
      artist_title,
    })
    const data = [
      work(1, "Hydria", "Vessel", null),
      work(4, "Small Wave", "Print", null, 700),
      work(5, "The Great Wave", "Print", "Katsushika Hokusai", 700),
      work(2, "The Great Wave", "Print", "Katsushika Hokusai"),
      work(3, "The Great Wave", "Print", "Katsushika Hokusai"),
    ]
    const net = fakeNet(({ hostname }) =>
      hostname === "api.artic.edu" ? { body: { data } } : { status: 503, body: {} },
    )
    const pages = async (query: string) =>
      photosOf(await artPictures(net)({ ...ask, query })).map(({ page }) => page.replace(/.*\//, ""))
    expect(await pages("indigo wave")).toEqual(["2", "1"])
    expect(await pages("greek vessel")).toEqual(["1", "2"])
  })

  it("space takes the largest file a deck can hold and leaves out what is too small or not NASA's", async () => {
    const photos = photosOf(await spacePhotos(fakeNet(() => ({ body: answers.space })))(ask))
    expect(photos).toHaveLength(1)
    expect(photos[0]).toMatchObject({
      image: "https://images-assets.nasa.gov/image/PIA14417/PIA14417~orig.jpg",
      width: 2800,
      credit: "NASA/JPL-Caltech",
    })
    const owned = JSON.parse(JSON.stringify(answers.space).replaceAll("The Dumbbell nebula", "Copyright A. Person."))
    expect(photosOf(await spacePhotos(fakeNet(() => ({ body: owned })))(ask))).toHaveLength(0)
  })

  it("art leaves out what a museum has not put in the public domain", async () => {
    const closed = JSON.parse(
      JSON.stringify(answers)
        .replaceAll('"is_public_domain":true', '"is_public_domain":false')
        .replaceAll("CC0", "Copyrighted"),
    )
    const net = fakeNet(({ hostname }) => ({
      body: hostname === "api.artic.edu" ? closed.chicago : closed.cleveland,
    }))
    expect(photosOf(await artPictures(net)(ask))).toEqual([])
  })

  it("drawing asks Wikimedia for drawings with the same licences", async () => {
    const asked: Asked[] = []
    await commonsPictures(fakeNet(() => ({ body: answers.world }), asked)).drawing(ask)
    expect(asked).toHaveLength(1)
    expect(asked[0]?.url.searchParams.get("gsrsearch")).toMatch(/^filetype:drawing haswbstatement:P275=/)
  })

  it("texture asks again after a broken list, and once for searches that arrive together", async () => {
    let broken = true
    const asked: Asked[] = []
    const net = fakeNet(
      ({ pathname }) => ({
        body: pathname !== "/assets" ? answers.textureFiles : broken ? { error: "maintenance" } : answers.textures,
      }),
      asked,
    )
    const search = texturePictures(() => 0, net)
    expect(await search({ ...ask, query: "oak" })).toEqual({ ok: false, refusal: "server" })
    broken = false
    const together = await Promise.all([1, 2].map(() => search({ ...ask, query: "oak" })))
    expect(together.map((found) => photosOf(found).length)).toEqual([1, 1])
    expect(asked.filter(({ url }) => url.pathname === "/assets")).toHaveLength(2)
  })

  it("texture reads its list once a day and matches the words", async () => {
    let time = 0
    const asked: Asked[] = []
    const net = fakeNet(
      ({ pathname }) => ({ body: pathname === "/assets" ? answers.textures : answers.textureFiles }),
      asked,
    )
    const search = texturePictures(() => time, net)
    expect(photosOf(await search({ ...ask, query: "oak texture" }))).toMatchObject([
      { width: 2048, height: 2048, credit: "Texture from Poly Haven", page: "https://polyhaven.com/a/oak_veneer_01" },
    ])
    expect(photosOf(await search({ ...ask, query: "marshmallow" }))).toEqual([])
    const lists = () => asked.filter(({ url }) => url.pathname === "/assets").length
    expect(lists()).toBe(1)
    time = 86_400_000
    await search(ask)
    expect(lists()).toBe(2)
  })

  it("answers only portrait pictures when the ask is portrait", async () => {
    const photos = photosOf(
      await worldPhotos(fakeNet(() => ({ body: answers.world })))({ ...ask, orientation: "portrait" }),
    )
    expect(photos.map(({ width, height }) => height > width)).toEqual([true])
  })
})

describe("a search picks its source and shows what it found", () => {
  it("asks stock and real-world photos at once, and answers with the one that found some when the other fails", async () => {
    const at = (number: number) => ({
      ...oneOf(number),
      alt: `Hanoi ${String(number)}00`,
      page: `https://www.pexels.com/photo/${String(number)}/`,
    })
    const world = finds(at(1), at(2), at(3))
    const alts = async (sources: Parameters<typeof pictureSearch>[0]) => {
      const found = await pictureSearch(sources).find({ ...ask, count: 4 })
      return found.ok && found.photos.map(({ page }) => Number(page.split("/").at(-2)))
    }
    const busy: PictureSource = async () => ({ ok: false, refusal: "limit" })
    expect(await alts({ stock: finds(at(4), at(1), at(5)), world })).toEqual([4, 1, 2, 5])
    expect(await alts({ stock: finds(at(1)), world: finds(at(2), at(1)) })).toEqual([1, 2])
    expect(await alts({ stock: finds(), world })).toEqual([1, 2, 3])
    expect(await alts({ stock: finds(), world: busy })).toBe(false)
    expect(await alts({ world })).toEqual([1, 2, 3])
    expect(await alts({ stock: busy, world })).toEqual([1, 2, 3])
    expect(await alts({ stock: finds(at(4)), world: busy })).toEqual([4])
    expect(await pictureSearch({ stock: busy, world: busy }).find(ask)).toEqual({ ok: false, refusal: "limit" })
    expect(await pictureSearch({ world }).find({ ...ask, from: "stock" })).toEqual({ ok: false, refusal: "setup" })
  })

  it("lays the previews on one numbered sheet, with a gap where one did not load, and keeps previews to itself", async () => {
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82])
    const net = fakeNet(({ pathname }) => (pathname === "/2-small.jpg" ? { status: 404, body: {} } : { body: png }))
    const tiles: unknown[] = []
    const search = agentSearch(pictureSearch({ stock: finds(oneOf(1), oneOf(2)) }, net), async (_size, laid) => {
      tiles.push(...laid)
      return "sheet"
    })
    const found = await search(ask)
    expect(tiles).toEqual([
      { number: 1, shot: Buffer.from(png).toString("base64") },
      { number: 2, shot: undefined },
    ])
    expect(found).toMatchObject({ ok: true, from: "stock", sheet: "sheet" })
    expect(JSON.stringify(found)).not.toContain("small")
  })

  it("still answers the pictures when the sheet cannot be painted, and searches at most four times a call", async () => {
    const search = agentSearch(
      pictureSearch(
        { stock: finds(oneOf(1)) },
        fakeNet(() => ({ status: 404, body: {} })),
      ),
      () => Promise.reject(new Error("no painter")),
    )
    const found = await Promise.all([1, 2, 3, 4].map(() => search(ask)))
    expect(found.every(({ ok }) => ok)).toBe(true)
    expect(await search(ask)).toEqual({ ok: false, refusal: "many" })
  })

  it("numbers pictures on across the searches of one call, and asks a source once for the same words", async () => {
    let calls = 0
    const stock: PictureSource = async () => {
      calls += 1
      return { ok: true, photos: [oneOf(1), oneOf(2)] }
    }
    const search = agentSearch(pictureSearch({ stock }), undefined)
    const numbers = async () => {
      const found = await search(ask)
      return found.ok && found.photos.map(({ number }) => number)
    }
    expect([await numbers(), await numbers()]).toEqual([
      [1, 2],
      [3, 4],
    ])
    expect(calls).toBe(1)
  })

  it("asks again when a part of the source was missing, instead of keeping the thin answer", async () => {
    let calls = 0
    const stock: PictureSource = async () => ({ ok: true, photos: [oneOf(1)], missing: (calls += 1) === 1 })
    const search = pictureSearch({ stock })
    for (const _ of [1, 2, 3]) await search.find({ ...ask, from: "stock" })
    expect(calls).toBe(2)
  })

  it("gives up on a slow source or a slow sheet instead of losing the call", async () => {
    const never = new Promise<never>(() => {})
    const waits = { call: 60, sheet: 20 }
    const slow = agentSearch(pictureSearch({ stock: () => never, world: () => never }), undefined, waits)
    expect(await slow(ask)).toEqual({ ok: false, refusal: "server" })
    expect(await slow(ask)).toEqual({ ok: false, refusal: "many" })
    const net = fakeNet(() => ({ body: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]) }))
    const found = await agentSearch(pictureSearch({ stock: finds(oneOf(1)) }, net), () => never, waits)(ask)
    expect(found).toMatchObject({ ok: true, photos: [{ number: 1 }] })
    expect(found).not.toHaveProperty("sheet")
  })

  it("names every host its pictures come from", async () => {
    const placed = [
      ...photosOf(await worldPhotos(fakeNet(() => ({ body: answers.world })))(ask)),
      ...photosOf(
        await artPictures(
          fakeNet(({ hostname }) => ({ body: hostname === "api.artic.edu" ? answers.chicago : answers.cleveland })),
        )(ask),
      ),
      ...photosOf(await spacePhotos(fakeNet(() => ({ body: answers.space })))(ask)),
    ]
    expect(placed.length).toBeGreaterThan(6)
    for (const { image } of placed) expect(searchedHosts).toContain(new URL(image).hostname)
  })
})
