import type { StoredPicture } from "@airdesign/catalog"
import type * as doom from "@airdesign/doom"
import { act, createElement } from "react"
import { expect, it, vi } from "vitest"
import { useStillPhotos } from "./still-photo"

const read = vi.hoisted(() => [] as string[])
vi.mock("@airdesign/live", () => ({
  readMedia: async (_deck: string, assets: readonly string[], arrived: (asset: string, bytes: Uint8Array) => void) => {
    read.push(...assets)
    for (const asset of assets) arrived(asset, new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))
  },
}))

it("asks for no original of its own while the slide's photos are on their way", async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as { JSDOM: new (html: string) => { window: Window & typeof globalThis } }
  const { window } = new JSDOM("")
  vi.stubGlobal("window", window)
  vi.stubGlobal("document", window.document)
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  const { createRoot } = await import("react-dom/client")
  const photos = ["one", "two"].map((asset) => ({ node: asset as doom.NodeId, asset: asset as StoredPicture }))
  let still: ReturnType<typeof useStillPhotos> = new Map()
  function Probe({ landed }: { readonly landed: readonly string[] }) {
    still = useStillPhotos("deck", photos, (asset) => landed.includes(asset))
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  const show = (...landed: readonly string[]) => act(async () => root.render(createElement(Probe, { landed })))
  await show()
  expect([read, [...still]]).toEqual([[], []])
  await show("two")
  expect([read, [...still]]).toEqual([["two"], [["two", true]]])
  await show("two", "one")
  expect(read).toEqual(["two", "one"])
  expect(still.get("one" as doom.NodeId)).toBe(true)
  await act(async () => root.unmount())
  window.close()
  vi.unstubAllGlobals()
})
