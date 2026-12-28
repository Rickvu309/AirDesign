import { describe, expect, it } from "vitest"

import { leadPicture, pagePictures, picturesOn } from "./page.js"
import { agentSearch, pictureSearch } from "./picture-search.js"
import { type Asked, fakeNet } from "./testing/fake-net.js"
import { png } from "./testing/found.js"

const base = new URL("https://cafe.example.com/menu/")
const ask = { query: "", orientation: undefined, count: 9, page: base.href }
const html = `<!doctype html><link rel="stylesheet" href="/look.css"><h1>Coffee at noon</h1>
<meta property="og:image" content="https://cdn.example.com/front.jpg?w=1200&amp;q=80">
<img src="/logo.png" alt="Logo"><img src="/brand.svg">
<img class="hero" src="small.jpg" srcset="small.jpg 400w, large.jpg 1600w" alt="Barista&#x2019;s hands">
<img src="data:image/gif;base64,R0lGOD" data-src='/lazy.jpg' alt="Oak bar">
<img src="http://cafe.example.com/open.jpg"><img alt="no address">
<img src="/tiny.jpg"><img src="/menu/large.jpg">`

const pages = (asked: Asked[] = []) => fakeNet(() => ({ body: new TextEncoder().encode(html) }), asked)
const pictures = fakeNet(({ pathname }) => ({
  body: pathname === "/tiny.jpg" ? png(120, 90) : pathname === "/lazy.jpg" ? png(900, 1200) : png(1600, 900),
}))
const sheet = fakeNet(() => ({ body: new TextEncoder().encode("h1 { font-family: Oak Sans; color: tan }") }))
const nets = { page: pages(), picture: pictures, sheet }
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

  it("lead with the share picture, or the first one large enough", async () => {
    const lead = (body: string, asked: Asked[] = []) =>
      leadPicture(base.href, open(), {
        page: fakeNet(() => ({ body: new TextEncoder().encode(body) })),
        picture: fakeNet(({ pathname }) => ({ body: pathname === "/tiny.jpg" ? png(120, 90) : png(1600, 900) }), asked),
      })
    const asked: Asked[] = []
    const whole = Buffer.from(png(1600, 900)).toString("base64")
    expect(await lead(html, asked)).toEqual({ type: "image/png", data: whole })
    expect(asked.map(({ url }) => url.hostname)).toEqual(["cdn.example.com"])
    expect(await lead('<img src="/tiny.jpg"><img src="/large.jpg">')).toEqual({ type: "image/png", data: whole })
    expect(await lead("<h1>Coffee at noon</h1>")).toBeUndefined()
    expect(await leadPicture("http://cafe.example.com/", open())).toBeUndefined()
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
    const found = await pagePictures(ask, () => false, open(), { page: pages(asked), picture: pictures, sheet })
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
    const gone = { page: fakeNet(() => ({ status: 404, body: {} })), picture: pictures, sheet }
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
    expect(found).toMatchObject({ site: { words: [{ text: "Coffee at noon" }], fonts: [{ family: "Oak Sans" }] } })
    expect(found).not.toHaveProperty("from")
    expect(JSON.stringify(found)).not.toContain("shot")
  })

  it.each([
    ["utf-8", "", [0xc3, 0xa9]],
    ["utf-8 with one broken letter", "", [0xc3, 0xa9, 0xc3, 0xa8, 0xff]],
    ["an older kind it names", "<meta charset=windows-1252>", [0xe9]],
    ["an older kind it does not name", "", [0xe9]],
    ["utf-8 that calls itself utf-16", "<meta charset=utf-16>", [0xc3, 0xa9]],
  ])("are read beside words written in %s", async (_, head, letters) => {
    const body = Buffer.concat([Buffer.from(`${head}<img src="/a.jpg"><h1>Caf`), Buffer.from(letters)])
    const found = await pagePictures(ask, undefined, open(), { ...nets, page: fakeNet(() => ({ body })) })
    expect(found.ok && found.site?.words[0]?.text).toMatch(/^Café/)
  })
})
