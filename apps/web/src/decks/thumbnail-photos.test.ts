import { mediaViewPath } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it, vi } from "vitest"
import { deckThumbnail } from "./thumbnail-paint"

const photo = "a".repeat(64)

await vi.hoisted(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as { JSDOM: new (html: string) => { window: Window & typeof globalThis } }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>")
  vi.stubGlobal("window", window)
  for (const key of ["document", "HTMLElement", "Element", "Node"] as const) vi.stubGlobal(key, window[key])
})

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
              children: ["figure", photo].map((asset) => ({
                type: "shape",
                props: { fills: [{ kind: "image", asset, fit: "fill" }] },
              })),
            },
          ],
        }).doom,
    },
  }),
}))

it("paints a file's stored photos from the server, and no other address", async () => {
  const host = document.createElement("div")
  host.innerHTML = (await deckThumbnail("ad", 1))?.markup ?? ""
  const images = [...host.querySelectorAll<HTMLElement>("[data-paint=image]")].map((each) => each.style.backgroundImage)
  expect(images).toEqual([`url("${mediaViewPath("ad", photo)}")`])
})
