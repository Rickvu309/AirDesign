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
  busy = 0

  override painting(): number {
    return this.busy
  }

  override paint(request: PictureRequest): Promise<Shot> {
    return new Promise((answer) => this.paints.push({ request, answer }))
  }
}

const refused = { failure: "refused", note: "too heavy" } as const
const photo = { kind: "image", asset: "e".repeat(64), fit: "fill" } as const
const email = "one@example.com"
const id = "deck" as Parameters<ReturnType<typeof deckPainter>>[0]
const shelf = shelfOf(id, email)

const plain = {}
const withPhoto = { fills: [photo] }
const frosted = { effects: [{ kind: "backgroundBlur", radius: 20 }] } as const
const emoji = { text: doom.textFromMarkdown("Launch 🚀", "heading") }

function opened(looks: readonly object[], wait = 5_000) {
  const { doom: fold, slides } = doom.doomFromTree({
    theme: testTheme,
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
    fonts: new FontSource(undefined, async () => {
      throw new Error("no network in this test")
    }),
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
    take: async (view?: ScreenshotView) => {
      const taken = await screenshots(id, fold, slides, undefined, view)
      if (taken === "no painter") throw new Error(taken)
      return slides.map((slide) => taken.get(slide))
    },
    slides,
  }
}

it("gives an agent the server's picture without asking the open tab to paint", async () => {
  const { server, take, told } = opened([plain, plain])
  const taking = take()
  for (const [at, data] of ["first", "second"].entries()) {
    await expect.poll(() => server.paints.length).toBe(at + 1)
    server.paints[at]!.answer(data)
  }
  expect(await taking).toEqual(["first", "second"])
  expect(told()).toBe(false)
})

it("asks the open tab for a slide the server refuses, and gives the refusal when the tab sends nothing", async () => {
  const deck = opened([plain])
  const taking = deck.take()
  deck.server.paints[0]!.answer(refused)
  await expect.poll(deck.wanted).toEqual(deck.slides)
  deck.tabSends(0, "tab")
  expect(await taking).toEqual(["tab"])
  const alone = opened([plain], 10)
  const unanswered = alone.take()
  alone.server.paints[0]!.answer(refused)
  expect(await unanswered).toEqual([refused])
})

it("asks the open tab for every slide left once the server is slow, takes the first picture of each, and drops the paint that lost", async () => {
  const { server, take, wanted, tabSends, slides } = opened([plain, plain])
  const taking = take()
  await expect.poll(wanted).toEqual(slides)
  expect(server.paints[0]!.request.over?.aborted).toBe(false)
  tabSends(0, "tab")
  await expect.poll(() => server.paints.length).toBe(2)
  expect(server.paints[0]!.request.over?.aborted).toBe(true)
  server.paints[1]!.answer("server")
  expect(await taking).toEqual(["tab", "server"])
  expect(wanted()).toEqual([])
})

it("asks the server and the open tab together for a slide with a photo", async () => {
  const { server, take, wanted, slides } = opened([withPhoto])
  const taking = take()
  expect(server.paints).toHaveLength(1)
  expect(wanted()).toEqual(slides)
  server.paints[0]!.answer("server")
  expect(await taking).toEqual(["server"])
  expect(wanted()).toEqual([])
})

it("leaves a photo to the open tab while the server paints for someone else", async () => {
  const { server, take, wanted, tabSends, slides } = opened([withPhoto])
  server.busy = 1
  const taking = take()
  await expect.poll(wanted).toEqual(slides)
  tabSends(0, "tab")
  expect(await taking).toEqual(["tab"])
  expect(server.paints).toHaveLength(0)
})

it("still asks a tab the server beat, so a later slide the server refuses comes from it", async () => {
  const { server, take, wanted, tabSends, slides } = opened([withPhoto])
  const beaten = take()
  server.paints[0]!.answer("server")
  await beaten
  const taking = take()
  server.paints[1]!.answer(refused)
  await expect.poll(wanted).toEqual(slides)
  tabSends(0, "tab")
  expect(await taking).toEqual(["tab"])
})

it.each([
  ["frosted glass", frosted],
  ["a color emoji", emoji],
])(
  "waits for the open tab's picture of %s, which the server draws without, and paints when no tab sends it",
  async (_, look) => {
    const { server, take, wanted, tabSends, slides } = opened([look])
    const taking = take()
    await expect.poll(wanted).toEqual(slides)
    expect(server.paints).toHaveLength(0)
    tabSends(0, "tab")
    expect(await taking).toEqual(["tab"])
    const alone = opened([look], 10)
    const unsent = alone.take()
    await expect.poll(() => alone.server.paints.length).toBe(1)
    alone.server.paints[0]!.answer("server")
    expect(await unsent).toEqual(["server"])
  },
)
