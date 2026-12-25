import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { afterAll, expect, it } from "vitest"

import { FontSource } from "../platform/font-source.js"
import { ServerPictures } from "./server-pictures.js"

const pictures = new ServerPictures()

afterAll(async () => {
  await pictures.close()
})

it("takes a waiting slide out of the queue once nobody needs its picture", async () => {
  const { doom: fold, slides } = doom.doomFromTree({
    theme: { ...testTheme, fonts: { heading: "Geist", body: "Geist" } },
    slides: [{ children: [] }],
  })
  const fonts = new FontSource(undefined, async () => {
    throw new Error("no network in this test")
  })
  const request = {
    account: "one@example.com",
    fold,
    slide: slides[0]!,
    sources: { fonts, asset: async () => undefined },
  }
  const over = new AbortController()
  const first = pictures.paint({ ...request, key: "first" })
  const dropped = pictures.paint({ ...request, key: "dropped", over: over.signal })
  expect(pictures.painting()).toBe(2)
  over.abort()
  expect(pictures.painting()).toBe(1)
  expect(await dropped).toMatchObject({ failure: "refused" })
  expect(typeof (await first)).toBe("string")
}, 30_000)
