import { createHash } from "node:crypto"

import type { ScreenshotView } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { afterAll, expect, it } from "vitest"

import { FontSource } from "../platform/font-source.js"
import type { Sql } from "../platform/pool.js"
import { deckPainter } from "./agent-screenshots.js"
import { DeckScreenshots, shelfOf } from "./deck-screenshots.js"

const fonts = new FontSource(undefined, async () => {
  throw new Error("no network in this test")
})
const shots = new DeckScreenshots()

afterAll(async () => {
  await Promise.all([shots.pictures.close(), shots.exports.close()])
})

it("paints each view on the server although the open tab has the whole slide, and keeps the views apart", async () => {
  const made = doom.doomFromTree({
    theme: { ...testTheme, fonts: { heading: "Geist", body: "Geist" } },
    slides: [
      {
        children: [
          {
            type: "shape",
            props: {
              box: { x: 600, y: 300, w: 40, h: 40, rotation: 0, flipH: false, flipV: false },
              geometry: { kind: "ellipse" },
              fills: [{ kind: "solid", color: { var: "text" } }],
            },
          },
        ],
      },
    ],
  })
  const slide = made.slides[0]!
  const [layer] = doom.descendantsOf(made.doom, slide)
  const id = "deck" as Parameters<ReturnType<typeof deckPainter>>[0]
  const email = "one@example.com"
  const key = createHash("sha256").update(doom.slideKeyText(made.doom, slide)).digest("hex")
  const fromTab = { slide, key, type: "image/jpeg", data: "QUFB" } as const
  shots.keep(shelfOf(id, email), 1, { keys: [{ slide, key }], images: [fromTab] })
  const screenshots = deckPainter({
    db: undefined as unknown as Sql,
    email,
    shots,
    wait: 1,
    fonts,
    originals: undefined,
    stores: 1,
  })
  const taken = async (view?: ScreenshotView) => {
    const answer = await screenshots(id, made.doom, [slide], 1280, view)
    if (answer === "no painter") throw new Error(answer)
    return answer.get(slide)
  }
  const views = [
    await taken(),
    await taken({ grid: true }),
    await taken({ zoom: layer!.id }),
    await taken({ zoom: layer!.id, grid: true }),
    await taken({ zoom: { x: 0, y: 0, w: 50, h: 50 } }),
  ]
  expect(views[0]).toBe("QUFB")
  expect(new Set(views).size).toBe(5)
  expect(await taken({ zoom: layer!.id })).toBe(views[2])
})

it("paints a film's shot of layers without an open tab", async () => {
  const props = {
    box: { x: 600, y: 300, w: 400, h: 400, rotation: 0, flipH: false, flipV: false },
    fills: [{ kind: "solid" as const, color: { var: "text" as const } }],
  }
  const made = doom.doomFromTree({
    theme: testTheme,
    size: { w: 1920, h: 1080, product: "motion" },
    slides: [{ props: { timing: { beats: 4 } }, children: [{ type: "shape", props }] }],
  })
  const screenshots = deckPainter({
    db: undefined as unknown as Sql,
    email: "two@example.com",
    shots,
    wait: 1,
    fonts,
    originals: undefined,
    stores: 1,
  })
  const id = "film" as Parameters<typeof screenshots>[0]
  const answer = await screenshots(id, made.doom, made.slides, 1280)
  if (answer === "no painter") throw new Error(answer)
  expect(String(answer.get(made.slides[0]!)).length).toBeGreaterThan(1_000)
})
