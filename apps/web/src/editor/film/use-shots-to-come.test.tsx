import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { useShotsToCome } from "./use-shots-to-come"

const jsdom = "jsdom"
const { JSDOM } = await import(jsdom)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><body></body>").window
vi.stubGlobal("window", window)
vi.stubGlobal("document", window.document)
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
const { createRoot } = await import("react-dom/client")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

type Seen = Parameters<typeof useShotsToCome>

async function shownAfter(...seen: readonly Seen[]) {
  let shown = false
  const Film = ({ now }: { readonly now: Seen }) => {
    shown = useShotsToCome(...now)
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  for (const now of seen) await act(async () => root.render(<Film now={now} />))
  await act(async () => root.unmount())
  return shown
}

const asked = (count: number, making = true) => ({ count, making })

it.each<[string, boolean, readonly Seen[]]>([
  [
    "waits for the next shot once the first one of an empty film is there",
    true,
    [
      [true, asked(1)],
      [false, asked(1)],
    ],
  ],
  [
    "is over when every shot is there",
    false,
    [
      [true, asked(1)],
      [false, asked(1, false)],
    ],
  ],
  [
    "waits again when the first request is tried again",
    true,
    [
      [true, asked(1)],
      [false, asked(1)],
      [false, asked(1, false)],
      [false, asked(1)],
    ],
  ],
  [
    "says nothing of the first request of a new chat",
    false,
    [
      [true, asked(1)],
      [false, asked(1)],
      [false, asked(1, false)],
      [false, asked(0, false)],
      [false, asked(1)],
    ],
  ],
  ["leaves an empty film to its start screen", false, [[true, asked(1)]]],
  [
    "says nothing of a later request",
    false,
    [
      [true, asked(1)],
      [false, asked(1, false)],
      [false, asked(2)],
    ],
  ],
  [
    "says nothing of a film that had shots",
    false,
    [
      [false, null],
      [false, asked(1)],
    ],
  ],
])("%s", async (_name, shown, seen) => {
  expect(await shownAfter(...seen)).toBe(shown)
})
