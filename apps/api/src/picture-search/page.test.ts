import { describe, expect, it } from "vitest"

import { pagePictures, picturesOn } from "./page.js"
import { agentSearch, pictureSearch } from "./picture-search.js"
import { type Asked, fakeNet } from "./testing/fake-net.js"

const base = new URL("https://cafe.example.com/menu/")
const ask = { query: "", orientation: undefined, count: 9, page: base.href }
const html = `<!doctype html>
<meta property="og:image" content="https://cdn.example.com/front.jpg?w=1200&amp;q=80">
<img src="/logo.png" alt="Logo"><img src="/brand.svg">
<img class="hero" src="small.jpg" srcset="small.jpg 400w, large.jpg 1600w" alt="Barista&#x2019;s hands">
<img src="data:image/gif;base64,R0lGOD" data-src='/lazy.jpg' alt="Oak bar">
<img src="http://cafe.example.com/open.jpg"><img alt="no address">
<img src="/tiny.jpg"><img src="/menu/large.jpg">`

function png(width: number, height: number): Uint8Array {
  const bytes = Buffer.alloc(33)
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82])
  bytes.writeUInt32BE(width, 16)
  bytes.writeUInt32BE(height, 20)
  bytes.set([8, 6], 24)
  return bytes
}
const pages = (asked: Asked[] = []) => fakeNet(() => ({ body: new TextEncoder().encode(html) }), asked)
const pictures = fakeNet(({ pathname }) => ({
  body: pathname === "/tiny.jpg" ? png(120, 90) : pathname === "/lazy.jpg" ? png(900, 1200) : png(1600, 900),
}))
const nets = { page: pages(), picture: pictures }
const open = () => new AbortController().signal

describe("a web page's own pictures", () => {
  it("are read from its share picture and images, at the widest size, without logos or drawings", () => {
    expect(picturesOn(html, base)).toEqual([
      { url: "https://cdn.example.com/front.jpg?w=1200&q=80", alt: "" },
      { url: "https://cafe.example.com/menu/large.jpg", alt: "Barista’s hands" },
      { url: "https://cafe.example.com/lazy.jpg", alt: "Oak bar" },
      { url: "https://cafe.example.com/tiny.jpg", alt: "" },
    ])
  })

  it("are found however the page writes its addresses, and by what the file is, not by letters inside its name", () => {
    const found = (tags: string) => picturesOn(tags, base).map(({ url }) => url.replace("https://cafe.example.com", ""))
    expect(found("<img src=/a.jpg alt=x><img src='/catalogo/iconic-chair.jpg'><img src='/img/logo-2x.png'>")).toEqual([
      "/a.jpg",
      "/catalogo/iconic-chair.jpg",
    ])
    expect(found('<img srcset="/s.jpg 400w,/l.jpg 1600w">')).toEqual(["/l.jpg"])
    expect(found('<img srcset="/s.jpg 1x,/m.jpg 1.5x,/l.jpg 2x">')).toEqual(["/l.jpg"])
    expect(found('<img srcset="data:image/gif;base64,R0 1w" data-srcset="/b.jpg 900w">')).toEqual(["/b.jpg"])
    expect(found('<base href="/shop/"><img src="c.jpg?a=1&#38;b=2"><source src="film.mp4">')).toEqual([
      "/shop/c.jpg?a=1&b=2",
    ])
  })

  it("answer the ones large enough to use, and say that nobody checked their rights", async () => {
    const found = await pagePictures(ask, undefined, open(), nets)
    if (!found.ok) throw new Error(found.refusal)
    expect(found.photos.map(({ width, height }) => [width, height])).toEqual([
      [1600, 900],
      [1600, 900],
      [900, 1200],
    ])
    expect(found.photos[0]).toMatchObject({
      credit: "From cafe.example.com",
      licence: "Not known. It belongs to cafe.example.com or to its photographer",
      page: base.href,
    })
  })

  it("come first when they match the words asked, and keep to the orientation", async () => {
    const first = await pagePictures({ ...ask, query: "oak" }, undefined, open(), nets)
    expect(first).toMatchObject({ photos: [{ alt: "Oak bar" }, {}, {}] })
    const tall = await pagePictures({ ...ask, orientation: "portrait" }, undefined, open(), nets)
    expect(tall).toMatchObject({ ok: true, photos: [{ alt: "Oak bar" }] })
  })

  it("are not asked for until the person allows an address they did not give", async () => {
    const asked: Asked[] = []
    const found = await pagePictures(ask, () => false, open(), { page: pages(asked), picture: pictures })
    expect(found).toEqual({
      ok: false,
      refusal: "ask",
      ask: { kind: "fetch", address: base.href, allow: `fetch:${base.href}` },
    })
    expect(asked).toEqual([])
  })

  it("refuse an address that is not a public web page, and a page that does not answer", async () => {
    for (const page of ["http://cafe.example.com/", "not a page", "https://me@cafe.example.com/"])
      expect(await pagePictures({ ...ask, page }, undefined, open(), nets)).toEqual({ ok: false, refusal: "address" })
    const gone = { page: fakeNet(() => ({ status: 404, body: {} })), picture: pictures }
    expect(await pagePictures(ask, undefined, open(), gone)).toEqual({ ok: false, refusal: "server" })
  })

  it("reach the agent on the same numbered sheet, with no source named", async () => {
    const tiles: unknown[] = []
    const search = {
      ...pictureSearch({}),
      page: (...sent: Parameters<typeof pagePictures>) => pagePictures(sent[0], sent[1], sent[2], nets),
    }
    const found = await agentSearch(search, async (_size, laid) => {
      tiles.push(...laid)
      return "sheet"
    })({ ...ask, count: 2 })
    expect(tiles).toHaveLength(2)
    expect(found).toMatchObject({ ok: true, sheet: "sheet", photos: [{ number: 1 }, { number: 2 }] })
    expect(found).not.toHaveProperty("from")
    expect(JSON.stringify(found)).not.toContain("shot")
  })
})
