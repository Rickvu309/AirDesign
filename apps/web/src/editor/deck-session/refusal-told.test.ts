import * as doom from "@airdesign/doom"
import type { DoomDeck } from "@airdesign/live"
import { expect, it, vi } from "vitest"
import { toldDeck } from "./refusal-told"

const loads = vi.hoisted(() => [] as string[][])

vi.mock("@airdesign/taste/browser", async (actual) => ({
  ...(await actual<typeof import("@airdesign/taste/browser")>()),
  unloadedBlocks: (names: Iterable<string>) => [...names],
  loadBlocks: (names: Iterable<string>) => {
    loads.push([...names])
    return Promise.resolve()
  },
}))

it("tells the person when undo or redo finds its layers changed by someone else, and stays quiet with nothing to undo", async () => {
  const { refusalCopy } = await import("@/copy/editor-copy")
  const answers = [
    { ok: false, reason: "changed" },
    { ok: false, reason: "nothing" },
  ] as const
  let at = 0
  const deck = { view: () => doom.emptyDoom, undo: () => answers[at++]!, redo: () => answers[0] } as unknown as DoomDeck
  const said: string[] = []
  const hidden = { show: () => undefined, hide: () => undefined }
  const told = toldDeck(deck, (text) => said.push(text), hidden)
  told.undo()
  told.undo()
  told.redo()
  expect(said).toEqual([refusalCopy.undoChanged, refusalCopy.redoChanged])
})

it("tells the person when an edit fails to land, so a taken-back edit never reads as saved", async () => {
  const { refusalCopy } = await import("@/copy/editor-copy")
  const deck = {
    view: () => doom.emptyDoom,
    push: () => {
      throw new Error("The figure block has not loaded yet")
    },
  } as unknown as DoomDeck
  const said: string[] = []
  const hidden = { show: () => undefined, hide: () => undefined }
  const told = toldDeck(deck, (text) => said.push(text), hidden)
  expect(() => told.push([])).toThrow("The figure block has not loaded yet")
  expect(said).toEqual([refusalCopy.refused])
})

it("says blocks are still loading when an edit fails before a block's code arrives", async () => {
  const { designCopy } = await import("@/copy/design-copy")
  const { styles } = await import("@airdesign/taste")
  const view = doom.doomFromTree({
    theme: styles[0]!.theme,
    size: { w: 1920, h: 1080 },
    slides: [{ children: [{ type: "frame", props: { origin: { block: "figure", props: {} } } }] }],
  }).doom
  const deck = {
    view: () => view,
    push: () => {
      throw new Error("The figure block has not loaded yet")
    },
  } as unknown as DoomDeck
  const said: string[] = []
  const told = toldDeck(deck, (text) => said.push(text), { show: () => undefined, hide: () => undefined })
  expect(() => told.push([])).toThrow("The figure block has not loaded yet")
  expect(said).toEqual([designCopy.themeBlocksPending])
  expect(loads).toEqual([["figure"]])
})
