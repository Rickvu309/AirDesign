import { mediaViewPath, photoViewPath } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it, vi } from "vitest"
import { deckThumbnail, type Thumbnail } from "./thumbnail-paint"
import { mendPhotos, photoRoom } from "./thumbnail-photos"

const [slidePhoto, cropped, tight, tiled] = ["a", "b", "c", "d"].map((each) => each.repeat(64)) as [
  string,
  string,
  string,
  string,
]

const fonts = vi.hoisted(() => ({ ready: true, tell: () => {} }))

await vi.hoisted(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as { JSDOM: new (html: string) => { window: Window & typeof globalThis } }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>")
  vi.stubGlobal("window", window)
  for (const key of ["document", "navigator", "HTMLElement", "Element", "Node", "MutationObserver"] as const)
    vi.stubGlobal(key, window[key])
})

vi.mock("@airdesign/render", async (load) => {
  const render = await load<typeof import("@airdesign/render")>()
  const { createElement, useSyncExternalStore } = await import("react")
  return {
    ...render,
    DoomSlide: (props: Parameters<typeof render.DoomSlide>[0]) => {
      const ready = useSyncExternalStore(
        (tell) => {
          fonts.tell = tell
          return () => {}
        },
        () => fonts.ready,
      )
      return createElement("div", { "data-fonts-pending": ready ? undefined : "" }, render.DoomSlide(props))
    },
  }
})

const fill = (asset: string, extra: object = { fit: "fill" }) => [{ kind: "image", asset, ...extra }]
const crop = (share: number) => ({ fit: "crop", crop: { x: 0, y: 0, w: share, h: share } })
const box = { x: 0, y: 0, w: 1920, h: 1080, rotation: 0, flipH: false, flipV: false }

vi.mock("@airdesign/live", () => ({
  httpDoomRemote: () => ({}),
  openDoomDeck: async () => ({
    ok: true,
    deck: {
      server: () => ({ rev: 1 }),
      pending: () => [],
      view: () =>
        doom.doomFromTree({
          theme: testTheme,
          slides: [
            {
              children: [
                fill("figure"),
                fill(slidePhoto),
                fill(cropped, crop(0.4)),
                fill(tight, crop(0.2)),
                fill(tiled, { fit: "tile" }),
              ].map((fills) => ({ type: "shape", props: { box, fills } })),
            },
          ],
        } as never).doom,
    },
  }),
}))

const addresses = (thumbnail: Thumbnail | null | undefined) => {
  const host = document.createElement("div")
  host.innerHTML = thumbnail?.markup ?? ""
  return [...host.querySelectorAll<HTMLElement>("[data-paint=image]")].map((each) =>
    each.style.backgroundImage.slice(5, -2),
  )
}

it("asks for each photo at the size its card and its crop show, and for the original when no copy is sharp enough", async () => {
  expect(addresses(await deckThumbnail("ad", 1, 600))).toEqual([
    photoViewPath("ad", slidePhoto, "small"),
    photoViewPath("ad", cropped, "large"),
    mediaViewPath("ad", tight),
    mediaViewPath("ad", tiled),
  ])
  expect(addresses(await deckThumbnail("ad", 1))).toEqual(
    [slidePhoto, cropped, tight, tiled].map((asset) => mediaViewPath("ad", asset)),
  )
})

it("rounds a card up to a room its photos fill on a screen of twice the pixels", () => {
  expect([photoRoom(290, 163, 2), photoRoom(358, 201, 3), photoRoom(675, 380, 2), photoRoom(1200, 675, 2)]).toEqual([
    600,
    854,
    1600,
    undefined,
  ])
})

it("paints when its fonts land, however late they are", async () => {
  vi.useFakeTimers()
  fonts.ready = false
  let painted: Thumbnail | null | undefined
  void deckThumbnail("late", 1, 600).then((thumbnail) => (painted = thumbnail))
  await vi.advanceTimersByTimeAsync(60_000)
  expect(painted).toBeUndefined()
  fonts.ready = true
  fonts.tell()
  await vi.advanceTimersByTimeAsync(1_000)
  vi.useRealTimers()
  expect(addresses(painted)).toHaveLength(4)
})

it("shows the original in place of a copy the server does not have, and asks again for one the line dropped", () => {
  const probes: EventTarget[] = []
  class Probe extends EventTarget {
    src = ""
    constructor() {
      super()
      probes.push(this)
    }
  }
  const line = { onLine: true }
  const page = new EventTarget()
  vi.stubGlobal("Image", Probe)
  vi.stubGlobal("navigator", line)
  vi.stubGlobal("window", page)
  const [one, two] = [slidePhoto, cropped].map((asset) => mediaViewPath("ad", asset, "small")) as [string, string]
  const markup = [one, two].map((url) => `<i style="background:url(${url.replaceAll("&", "&amp;")})"></i>`).join("")
  const photos = new Map([one, two].map((url) => [url, url.replace("&size=small", "")]))
  let shown: Thumbnail = { markup, size: { width: 1, height: 1 }, photos }
  mendPhotos(shown, (thumbnail) => (shown = thumbnail))
  probes[0]!.dispatchEvent(new Event("error"))
  expect(shown.markup.match(/size=small/g)).toHaveLength(1)
  line.onLine = false
  probes[1]!.dispatchEvent(new Event("error"))
  expect(shown.markup.match(/size=small/g)).toHaveLength(1)
  page.dispatchEvent(new Event("online"))
  expect(shown.markup).toContain(`${two.replaceAll("&", "&amp;")}#again`)
  expect(probes).toHaveLength(3)
  line.onLine = true
  probes[2]!.dispatchEvent(new Event("error"))
  expect(shown.markup).not.toContain("size=small")
  expect(shown.markup).toContain(cropped)
})
