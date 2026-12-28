import * as doom from "@airdesign/doom"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { sampleDeck } from "@/samples/sample-slides"
import type { EditorClient } from "../deck-session/index"

const jsdom = "jsdom"
const { JSDOM } = await import(jsdom)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><body></body>").window
vi.stubGlobal("window", window)
vi.stubGlobal("document", window.document)
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
const { createRoot } = await import("react-dom/client")
const { useFilmShape } = await import("./use-film-shape")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

function opened(first: doom.Doom) {
  let view = first
  const heard = new Set<() => void>()
  const client = {
    view: () => view,
    subscribe: (hear: () => void) => {
      heard.add(hear)
      return () => heard.delete(hear)
    },
  } as unknown as EditorClient
  let now!: ReturnType<typeof useFilmShape>
  function Shown() {
    now = useFilmShape(client)
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  act(() => root.render(<Shown />))
  return {
    now: () => now,
    leaves: () => act(() => root.unmount()),
    lands: (writes: readonly object[]) => {
      const landed = doom.applyEdit(view, {
        once: `edit-${String(view.rev)}`,
        author: { kind: "person", id: "one" },
        writes: writes as readonly doom.Write[],
        rev: doom.rev(view.rev + 1),
      })
      if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
      view = landed
      act(() => heard.forEach((hear) => hear()))
    },
  }
}

it("follows the size a video gets after it was opened, until somebody picks a format", () => {
  const { doom: view } = doom.doomFromTree({
    theme: doom.deckOf(sampleDeck.doom).theme,
    size: { w: 1920, h: 1080, product: "motion" },
    slides: [{ children: [] }],
  })
  const shown = opened(view)
  expect(shown.now()).toMatchObject({ made: "wide", shape: "wide", other: null, offered: false })
  shown.lands([
    { node: doom.deckNode(view)!.id, prop: "size", value: { w: 1080, h: 1920 } },
    { node: doom.slidesOf(view)[0]!.id, prop: "timing", value: { beats: 4 } },
  ])
  expect(shown.now()).toMatchObject({ made: "tall", shape: "tall", other: null, offered: true })
  act(() => shown.now().choose("wide"))
  expect(shown.now()).toMatchObject({ made: "tall", shape: "wide", other: "wide" })
  shown.leaves()
})
