import { createHash } from "node:crypto"

import type { ScreenshotView } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { FontSource } from "../platform/font-source.js"
import type { Sql } from "../platform/pool.js"
import { type PictureRequest, ServerPictures } from "../picture/server-pictures.js"
import { deckPainter } from "./agent-screenshots.js"
import { DeckScreenshots, shelfOf } from "./deck-screenshots.js"

type Shot = Awaited<ReturnType<ServerPictures["paint"]>>

class HeldPictures extends ServerPictures {
  readonly paints: { readonly request: PictureRequest; readonly answer: (shot: Shot) => void }[] = []
  private unanswered = 0

  override paint(request: PictureRequest): Promise<Shot> {
    this.unanswered += 1
    return new Promise((resolve) =>
      this.paints.push({
        request,
        answer: (shot) => {
          this.unanswered -= 1
          resolve(shot)
        },
      }),
    )
  }

  override painting(): number {
    return this.unanswered
  }
}

const refused = { failure: "refused", note: "too heavy" } as const
const photo = { kind: "image", asset: "e".repeat(64), fit: "fill" } as const
const email = "one@example.com"
const id = "deck" as Parameters<ReturnType<typeof deckPainter>>[0]
const shelf = shelfOf(id, email)

const fonts = new FontSource(undefined, async () => {
  throw new Error("no network in this test")
})
const sources = { fonts, asset: async () => undefined }

const plain = {}
const withPhoto = { fills: [photo] }
const blurred = { kind: "backgroundBlur", radius: 20 } as const
const shadow = { x: 0, y: 4, blur: 8, spread: 0, color: { var: "text" }, opacity: 0.4 } as const
const stops = [
  { at: 0, color: { var: "accent1" } },
  { at: 1, color: { var: "accent2" } },
] as const
const stroke = { weight: 4, align: "center", dash: "solid" } as const

const effects = {
  dropShadow: ["server", { ...shadow, kind: "dropShadow" }],
  innerShadow: ["server", { ...shadow, kind: "innerShadow" }],
  layerBlur: ["server", { kind: "layerBlur", radius: 8 }],
  backgroundBlur: ["tab", blurred],
} satisfies { readonly [Kind in doom.Effect["kind"]]: readonly ["server" | "tab", doom.Effect & { kind: Kind }] }

const paints = {
  solid: ["server", { kind: "solid", color: { var: "accent1" } }],
  gradient: ["server", { kind: "gradient", shape: "linear", angle: 90, stops }],
  image: ["tab", photo],
} satisfies { readonly [Kind in doom.Paint["kind"]]: readonly ["server" | "tab", doom.Paint & { kind: Kind }] }

const looks = [
  ...Object.entries(effects).map(([kind, [painter, effect]]) => [kind, painter, { effects: [effect] }] as const),
  ...Object.entries(paints).flatMap(([kind, [painter, paint]]) => [
    [`${kind} fill`, painter, { fills: [paint] }] as const,
    [`${kind} stroke`, painter, { strokes: [paint], stroke }] as const,
  ]),
  ["theme style without a background blur", "server", { effects: "soft" }] as const,
  ["theme style with a background blur", "tab", { effects: "glow" }] as const,
]

function opened(looks: readonly object[], wait = 5_000, product: "deck" | "motion" = "deck") {
  const { doom: fold, slides } = doom.doomFromTree({
    size: { w: 1920, h: 1080, product },
    theme: { ...testTheme, effectStyles: { ...testTheme.effectStyles, glow: [blurred] } },
    slides: looks.map((look, at) => ({
      children: [
        {
          type: "shape" as const,
          props: {
            box: { x: 100, y: 100, w: 400 + at, h: 300, rotation: 0, flipH: false, flipV: false },
            ...look,
          },
        },
      ],
    })),
  })
  const server = new HeldPictures()
  const shots = new DeckScreenshots(undefined, undefined, server)
  const keys = slides.map((slide) => ({
    slide,
    key: createHash("sha256").update(doom.slideKeyText(fold, slide)).digest("hex"),
  }))
  const screenshots = deckPainter({
    db: undefined as unknown as Sql,
    email,
    shots,
    wait,
    fonts: sources.fonts,
    originals: undefined,
    stores: 1,
  })
  shots.keep(shelf, 1, { keys, images: [] })
  return {
    server,
    wanted: () => shots.wantedAmong(shelf, slides),
    told: () => shots.wanted(shelf),
    tabSends: (at: number, data: string) =>
      shots.keep(shelf, 1, { keys, images: [{ ...keys[at]!, type: "image/jpeg", data }] }),
    exportDeck: () => shots.exports.exportDeck({ account: email, fold, format: "pdf", slides, sources }),
    close: () => shots.exports.close(),
    take: async (view?: ScreenshotView, asked = slides) => {
      const taken = await screenshots(id, fold, asked, undefined, view)
      if (taken === "no painter") throw new Error(taken)
      return asked.map((slide) => taken.get(slide))
    },
    slides,
  }
}

it("gives an agent the server's picture when it is first, and then stops asking the open tab", async () => {
  const { server, take, wanted, slides } = opened([plain, plain])
  const taking = take()
  expect(wanted()).toEqual(slides)
  for (const [at, data] of ["first", "second"].entries()) {
    await expect.poll(() => server.paints.length).toBe(at + 1)
    server.paints[at]!.answer(data)
  }
  expect(await taking).toEqual(["first", "second"])
  expect(wanted()).toEqual([])
})

it("still takes the next photo from an open tab that the server has just beaten to a plain slide", async () => {
  const { server, take, tabSends, slides } = opened([plain, withPhoto])
  const plainOnly = take(undefined, slides.slice(0, 1))
  server.paints[0]!.answer("server")
  expect(await plainOnly).toEqual(["server"])
  const photoOnly = take(undefined, slides.slice(1))
  tabSends(1, "tab")
  expect(await photoOnly).toEqual(["tab"])
  expect(server.paints).toHaveLength(1)
})

it("gives an agent the open tab's picture when it is first, so a slow or stuck server costs nothing", async () => {
  const { server, take, wanted, tabSends, slides } = opened([plain, plain])
  const taking = take()
  expect(wanted()).toEqual(slides)
  expect(server.paints).toHaveLength(1)
  tabSends(0, "tab")
  tabSends(1, "tab too")
  expect(await taking).toEqual(["tab", "tab too"])
  expect(server.paints).toHaveLength(1)
})

it("asks only the open tab for a film's shots", async () => {
  const { server, take, wanted, tabSends, slides } = opened([plain], undefined, "motion")
  const taking = take()
  expect(wanted()).toEqual(slides)
  tabSends(0, "tab")
  expect(await taking).toEqual(["tab"])
  expect(server.paints).toHaveLength(0)
})

it("adds nothing to a server that is painting for another agent or exporting a deck, and waits for the open tab as before", async () => {
  const painting = opened([plain])
  void painting.server.paint({} as PictureRequest)
  const beside = painting.take()
  expect(painting.wanted()).toEqual(painting.slides)
  painting.tabSends(0, "tab")
  expect(await beside).toEqual(["tab"])
  expect(painting.server.paints).toHaveLength(1)

  const exporting = opened([plain])
  void exporting.exportDeck()
  const during = exporting.take()
  expect(exporting.wanted()).toEqual(exporting.slides)
  exporting.tabSends(0, "tab")
  expect(await during).toEqual(["tab"])
  expect(exporting.server.paints).toHaveLength(0)
  await exporting.close()
})

it("waits for the open tab when the server refuses, then asks the server for what it can draw", async () => {
  const deck = opened([plain])
  const taking = deck.take()
  deck.server.paints[0]!.answer(refused)
  deck.tabSends(0, "tab")
  expect(await taking).toEqual(["tab"])
  const alone = opened([plain], 10)
  const unanswered = alone.take()
  alone.server.paints[0]!.answer(refused)
  await expect.poll(() => alone.server.paints.length).toBe(2)
  expect(alone.server.paints.map(({ request }) => request.whole)).toEqual([true, undefined])
  alone.server.paints[1]!.answer(refused)
  expect(await unanswered).toEqual([refused])
})

it.each(looks)("takes a slide with a %s from the %s", async (_, painter, look) => {
  const { server, take, wanted, tabSends, slides } = opened([look])
  const taking = take()
  expect(wanted()).toEqual(slides)
  expect(server.paints).toHaveLength(painter === "server" ? 1 : 0)
  tabSends(0, "tab")
  expect(await taking).toEqual(["tab"])
})

it("asks the open tab only for the photo slide of a deck once the server has painted the others", async () => {
  const { server, take, wanted, tabSends, slides } = opened([plain, withPhoto])
  const taking = take()
  expect(wanted()).toEqual(slides)
  server.paints[0]!.answer("server")
  await expect.poll(wanted).toEqual([slides[1]])
  tabSends(1, "tab")
  expect(await taking).toEqual(["server", "tab"])
  expect(server.paints).toHaveLength(1)
})

it("paints a photo on the server when the open tab sends nothing, and takes it from that tab again as soon as it answers", async () => {
  const { server, take, tabSends, told } = opened([withPhoto], 10)
  const first = take()
  await expect.poll(() => server.paints.length).toBe(1)
  server.paints[0]!.answer("server")
  expect(await first).toEqual(["server"])
  const inSilence = take()
  await expect.poll(() => server.paints.length).toBe(2)
  expect(told()).toBe(true)
  server.paints[1]!.answer("again")
  expect(await inSilence).toEqual(["again"])
  tabSends(0, "tab")
  expect(await take()).toEqual(["tab"])
  expect(server.paints).toHaveLength(2)
})
