import { mediaSize, mediaTypeOf } from "@airdesign/doom"
import { gunzipSync } from "node:zlib"
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import { LocalOriginalStore } from "../platform/local-original-store.js"
import { viewKeys, viewOf, viewSides } from "./picture-view.js"

const encoded = (text: string) => new TextEncoder().encode(text)
const open = '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 10 10">'

const sheetOf = (count: number) => {
  const names = Array.from({ length: count }, (_, at) => at.toString(36))
  return encoded(
    `${open}<style>${names.map((name) => `.c${name}`).join(",")}{mask:${names.map((name) => `url(#r${name})`).join(" ")}}</style><rect width="1" height="1"/></svg>`,
  )
}

const pathOf = () =>
  encoded(
    `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><path d="M0 0${" 0".repeat(32_000)}" fill="${"url(#z)".repeat(2_000)}"/></svg>`,
  )

const threadMs = async (work: () => Promise<unknown>) => {
  const before = process.threadCpuUsage()
  const value = await work()
  const { user, system } = process.threadCpuUsage(before)
  return { value, ms: (user + system) / 1000 }
}

describe("a stored SVG is read in the child, never on the server's thread", () => {
  it.for([
    ["a style rule of 5,000 selectors and 5,000 references", () => sheetOf(5_000)],
    ["a style rule of 20,000 selectors and 20,000 references", () => sheetOf(20_000)],
    ["a long path whose fill names a picture many times", pathOf],
  ] as const)("hands %s to the child in a few milliseconds of the thread", { timeout: 60_000 }, async ([, made]) => {
    const store = new LocalOriginalStore()
    const stored = made()
    const viewing = {
      key: `media/${String(stored.byteLength)}`,
      store,
      lane: "reader@example.com",
      size: "full",
    } as const
    const asked = await threadMs(() => viewOf(stored, viewing))
    expect(asked.ms).toBeLessThan(50)
    expect(asked.value === undefined || mediaTypeOf(asked.value as Uint8Array) === "image/png").toBe(true)
  })
})

describe("an SVG is shown as a rendition made once, or as itself when it is one of AirDesign's own logos", () => {
  it("draws an uploaded SVG to a picture whose long side is the view's side, keeps it beside the original and reads it back", async () => {
    const store = new LocalOriginalStore()
    const charged: number[] = []
    const logo = encoded(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><circle cx="50" cy="50" r="40" fill="red"/></svg>',
    )
    const viewing = {
      key: "media/a/deck/logo",
      store,
      lane: "reader@example.com",
      size: "full",
      charge: async (bytes: number) => (bytes !== 0 && charged.push(bytes), true),
    } as const
    const view = await viewOf(logo, viewing)
    expect(view instanceof Uint8Array && mediaTypeOf(view)).toBe("image/png")
    expect(mediaSize(view as Uint8Array)).toEqual({ width: viewSides.full, height: viewSides.full / 2 })
    expect(await store.read("media/a/deck/logo.full")).toEqual(view)
    expect(charged).toEqual([(view as Uint8Array).byteLength])
    expect(viewKeys("media/a/deck/logo")).toEqual(["media/a/deck/logo.full", "media/a/deck/logo.card"])
    const card = await viewOf(logo, { ...viewing, size: "card" })
    expect(mediaSize(card as Uint8Array)).toEqual({ width: viewSides.card, height: viewSides.card / 2 })
  }, 60_000)

  it("hands back a bundled logo as the vector it is, filters and all", async () => {
    const set = JSON.parse(
      gunzipSync(readFileSync(new URL("../../logos/logo-set.json.gz", import.meta.url))).toString("utf8"),
    ) as { brands: { name: string; logos: { svg?: string }[] }[] }
    const filtered = set.brands.flatMap((brand) => brand.logos).find((logo) => logo.svg?.includes("<filter"))!.svg!
    const view = await viewOf(encoded(filtered), {
      key: "media/b/deck/bundled",
      store: new LocalOriginalStore(),
      lane: "reader@example.com",
      size: "full",
    })
    expect(view instanceof Uint8Array && mediaTypeOf(view)).toBe("image/svg+xml")
    expect(new TextDecoder().decode(view as Uint8Array)).toContain("<filter")
  }, 60_000)
})

describe("viewers of a slide full of SVGs all get their pictures the first time", () => {
  const logoOf = (at: number) =>
    encoded(
      `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80"><rect width="80" height="80" fill="hsl(${String(at * 11)},70%,45%)"/><path d="M100 20h${String(40 + at)}v8H100z"/></svg>`,
    )

  it("answers every logo of a thirty-logo wall asked at once, not busy", async () => {
    const store = new LocalOriginalStore()
    const views = await Promise.all(
      Array.from({ length: 30 }, (_, at) =>
        viewOf(logoOf(at), { key: `media/wall/deck/${String(at)}`, store, lane: "author@example.com", size: "card" }),
      ),
    )
    expect(views.map((view) => view instanceof Uint8Array && mediaTypeOf(view))).toEqual(
      Array.from({ length: 30 }, () => "image/png"),
    )
  }, 120_000)

  it("draws and charges a picture once when two viewers ask for it first at the same time", async () => {
    const store = new LocalOriginalStore()
    const charged: number[] = []
    const viewing = {
      key: "media/race/deck/logo",
      store,
      lane: "author@example.com",
      size: "full",
      charge: async (bytes: number) => (bytes !== 0 && charged.push(bytes), true),
    } as const
    const [one, two] = await Promise.all([viewOf(logoOf(99), viewing), viewOf(logoOf(99), viewing)])
    expect(one).toEqual(two)
    expect(charged).toHaveLength(1)
  }, 60_000)
})

describe("a drawing is kept only once it is paid for, and only while its picture is kept", () => {
  const logo = encoded(
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect width="90" height="90" fill="teal"/></svg>',
  )

  it("keeps no drawing and charges nothing when its owner has no room for it", async () => {
    const store = new LocalOriginalStore()
    const asked: number[] = []
    const view = await viewOf(logo, {
      key: "media/full/deck/logo",
      store,
      lane: "full@example.com",
      size: "full",
      charge: async (bytes) => (asked.push(bytes), false),
    })
    expect(view).toBeUndefined()
    expect(asked).toHaveLength(1)
    expect(await store.read("media/full/deck/logo.full")).toBeUndefined()
  }, 60_000)

  it("draws a picture refused for lack of room once its owner has room again", async () => {
    const store = new LocalOriginalStore()
    let room = false
    const viewing = {
      key: "media/freed/deck/logo",
      store,
      lane: "freed@example.com",
      size: "card",
      charge: async () => room,
    } as const
    expect(await viewOf(logo, viewing)).toBeUndefined()
    room = true
    expect((await viewOf(logo, viewing)) instanceof Uint8Array).toBe(true)
    expect(await store.read("media/freed/deck/logo.card")).toBeInstanceOf(Uint8Array)
  }, 60_000)

  it("gives the charge back when another server kept the same drawing first", async () => {
    const store = new LocalOriginalStore()
    const racing = Object.assign(Object.create(store) as LocalOriginalStore, {
      read: async () => undefined,
      write: async (key: string, bytes: Uint8Array) => (await store.write(key, bytes), false),
    })
    let charged = 0
    const view = await viewOf(logo, {
      key: "media/race2/deck/logo",
      store: racing,
      lane: "author@example.com",
      size: "card",
      charge: async (bytes) => ((charged += bytes), true),
    })
    expect(view instanceof Uint8Array).toBe(true)
    expect(charged).toBe(0)
  }, 60_000)

  it("removes a drawing it kept while its picture was deleted", async () => {
    const store = new LocalOriginalStore()
    let held = true
    const view = await viewOf(logo, {
      key: "media/gone/deck/logo",
      store,
      lane: "author@example.com",
      size: "card",
      charge: async (bytes) => {
        if (bytes !== 0) held = false
        return bytes !== 0 || held
      },
    })
    expect(view instanceof Uint8Array).toBe(true)
    expect(await store.read("media/gone/deck/logo.card")).toBeUndefined()
  }, 60_000)
})
