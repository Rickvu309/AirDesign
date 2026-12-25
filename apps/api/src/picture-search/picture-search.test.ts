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
  "world" | "cleveland" | "space" | "textures" | "textureFiles",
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
    expect(asked).toHaveLength(1)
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

  it("world asks three times at once, and lets the next search in when one is stopped", async () => {
    let calls = 0
    const net = fakeNet(() => ({ body: commonsPage({}) }))
    const stuck = {
      ...net,
      get: (...sent: Parameters<typeof net.get>) => {
        calls += 1
        if (calls > 3) return net.get(...sent)
        return new Promise<never>((_, failed) => sent[2].addEventListener("abort", () => failed(sent[2].reason)))
      },
    }
    const search = worldPhotos(stuck)
    const over = new AbortController()
    const running = [1, 2, 3].map(() => search(ask, over.signal))
    await expect.poll(() => calls).toBe(3)
    const fourth = new AbortController()
    const waiting = search(ask, fourth.signal)
    fourth.abort()
    expect(await waiting).toEqual({ ok: false, refusal: "limit" })
    const fifth = search(ask)
    expect(calls).toBe(3)
    over.abort()
    expect(await Promise.all(running)).toEqual([1, 2, 3].map(() => ({ ok: false, refusal: "server" })))
    expect(photosOf(await fifth)).toHaveLength(1)
  })

  it("world asks nothing for a while after Wikimedia says it was asked too often", async () => {
    const asked: Asked[] = []
    const search = worldPhotos(fakeNet(() => ({ status: 429, body: {} }), asked))
    for (const _ of [1, 2]) expect(await search(ask)).toEqual({ ok: false, refusal: "limit" })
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

  it("world asks again when Wikimedia says its search is busy, and gives up for a while after six tries", async () => {
    let calls = 0
    const busyOnce = fakeNet(() => ({
      body: (calls += 1) <= 2 ? { error: { code: "cirrussearch-too-busy-error" } } : answers.world,
    }))
    expect(photosOf(await worldPhotos(busyOnce, 0)(ask))).toHaveLength(2)
    const asked: Asked[] = []
    const busy = worldPhotos(
      fakeNet(() => ({ body: { error: { code: "cirrussearch-too-busy-error" } } }), asked),
      0,
    )
    for (const _ of [1, 2]) expect(await busy(ask)).toEqual({ ok: false, refusal: "limit" })
    expect(asked).toHaveLength(6)
    const broken = worldPhotos(
      fakeNet(() => ({ body: { error: { code: "internal" } } }), asked),
      0,
    )
    expect(await broken(ask)).toEqual({ ok: false, refusal: "server" })
    expect(asked).toHaveLength(9)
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
    expect(await search({ ...ask, query: "marshmallow" })).toEqual({ ok: false, refusal: "server" })
    const without = await search({ ...ask, query: "oak" })
    expect(without).toMatchObject({ ok: true, missing: true })
    expect(photosOf(without).map(({ credit }) => credit)).not.toContain("Texture from Poly Haven")
    broken = false
    const together = await Promise.all([1, 2].map(() => search({ ...ask, query: "oak" })))
    for (const found of together) expect(photosOf(found)[0]?.credit).toBe("Texture from Poly Haven")
    expect(asked.filter(({ url }) => url.pathname === "/assets")).toHaveLength(3)
  })

  it("texture answers from its own list when the other site never does", async () => {
    const hanging = { ...fakeNet(() => ({ body: {} })), get: () => new Promise<never>(() => {}) }
    const found = await texturePictures(() => 0, hanging, 10)({ ...ask, query: "wood" })
    expect(found).toMatchObject({ ok: true, missing: true })
    expect(photosOf(found).length).toBeGreaterThan(0)
  })

  it("texture reads its list once a day and matches the words", async () => {
    let time = 0
    const asked: Asked[] = []
    const net = fakeNet(
      ({ pathname }) => ({ body: pathname === "/assets" ? answers.textures : answers.textureFiles }),
      asked,
    )
    const search = texturePictures(() => time, net)
    const oak = photosOf(await search({ ...ask, query: "oak texture" }))
    expect(oak[0]).toMatchObject({
      width: 2048,
      height: 2048,
      credit: "Texture from Poly Haven",
      page: "https://polyhaven.com/a/oak_veneer_01",
    })
    expect(oak.slice(1).map(({ credit }) => credit)).toEqual(oak.slice(1).map(() => "Texture from ambientCG"))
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
      ...photosOf(await artPictures(fakeNet(() => ({ body: answers.cleveland })))(ask)),
      ...photosOf(await spacePhotos(fakeNet(() => ({ body: answers.space })))(ask)),
    ]
    expect(placed.length).toBeGreaterThan(4)
    for (const { image } of placed) expect(searchedHosts).toContain(new URL(image).hostname)
  })
})
