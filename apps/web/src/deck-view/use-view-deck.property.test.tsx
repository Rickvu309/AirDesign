import { doomFromTree, emptyDoom, slidesOf, textFromMarkdown } from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import type { DoomRemote, DoomView } from "@airdesign/live"
import { act } from "react"
import { afterAll, expect, it, vi } from "vitest"
import type { OpenDeck, ViewOpening } from "./use-view-deck"

const warm = vi.hoisted(() => ({ asked: [] as unknown[][], done: () => {} }))
vi.mock("@airdesign/render", () => ({
  warmDoomFonts: (...asked: unknown[]) => {
    warm.asked.push(asked)
    return new Promise<void>((resolve) => (warm.done = resolve))
  },
}))

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body></body></html>").window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  HTMLElement: window.HTMLElement,
  Element: window.Element,
  Node: window.Node,
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)

const { createRoot } = await import("react-dom/client")
const { useViewDeck } = await import("./use-view-deck")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

type Refusal = Extract<Awaited<ReturnType<OpenDeck<DoomView>>>, { readonly ok: false }>["refusal"]

const remote = {} as DoomRemote

const shownFor: Record<Refusal, ViewOpening["status"]> = {
  session: "signed-out",
  deck: "missing",
  owner: "missing",
  field: "unavailable",
  payload: "unavailable",
  cursor: "unavailable",
  size: "unavailable",
  stale: "unavailable",
  server: "unavailable",
  newer: "newer",
  expired: "unavailable",
  limit: "unavailable",
  large: "unavailable",
}

type Answer =
  | { readonly kind: "refused"; readonly refusal: Refusal }
  | { readonly kind: "thrown" }
  | { readonly kind: "opened"; readonly followed: "stopped" | "gone" | "newer" | "never" }

const answers: readonly Answer[] = [
  ...Object.keys(shownFor).map((refusal) => ({ kind: "refused" as const, refusal: refusal as Refusal })),
  { kind: "thrown" },
  ...(["stopped", "gone", "newer", "never"] as const).map((followed) => ({ kind: "opened" as const, followed })),
]

const expected = (answer: Answer): ViewOpening["status"] =>
  answer.kind === "refused"
    ? shownFor[answer.refusal]
    : answer.kind === "thrown"
      ? "unavailable"
      : answer.followed === "gone"
        ? "missing"
        : "ready"

async function settle() {
  for (let round = 0; round < 5; round += 1) await act(async () => new Promise((done) => setTimeout(done, 0)))
}

it.each(answers.map((answer) => [JSON.stringify(answer), answer] as const))(
  "never leaves a deck view loading, whatever the open answers: %s",
  async (_, answer) => {
    const deck = {
      view: () => emptyDoom,
      follow: (signal: AbortSignal) =>
        answer.kind === "opened" && answer.followed !== "never"
          ? Promise.resolve(answer.followed)
          : new Promise<"stopped">((done) => signal.addEventListener("abort", () => done("stopped"))),
    } as unknown as DoomView
    const open: OpenDeck<DoomView> = async () => {
      if (answer.kind === "thrown") throw new TypeError("offline")
      if (answer.kind === "refused") return { ok: false, refusal: answer.refusal }
      return { ok: true, deck }
    }
    const seen: ViewOpening[] = []
    function Probe() {
      seen.push(useViewDeck("deck", remote, open))
      return null
    }
    const root = createRoot(window.document.createElement("div"))
    await act(async () => root.render(<Probe />))
    await settle()
    const last = seen.at(-1)
    expect(last?.status).toBe(expected(answer))
    expect(last?.status).not.toBe("loading")
    expect(last?.status === "ready" && last.outdated).toBe(answer.kind === "opened" && answer.followed === "newer")
    await act(async () => root.unmount())
  },
)

const deckSaying = (words: string) =>
  doomFromTree({
    theme: testTheme,
    slides: [
      {
        children: [
          {
            type: "shape",
            name: "title",
            props: {
              box: { x: 0, y: 0, w: 600, h: 100, rotation: 0, flipH: false, flipV: false },
              text: textFromMarkdown(words, "body"),
            },
          },
        ],
      },
    ],
  }).doom

it.each([
  ["Revenue", 0],
  ["กำไรเพิ่มขึ้น", 1],
])("a deck view that says %s waits for %i dictionary reads before it shows", async (words, reads) => {
  warm.asked = []
  const view = deckSaying(words)
  const deck = { view: () => view, follow: () => new Promise(() => {}) } as unknown as DoomView
  const open: OpenDeck<DoomView> = async () => ({ ok: true, deck })
  let status: ViewOpening["status"] | undefined
  function Probe() {
    status = useViewDeck("deck", remote, open).status
    return null
  }
  const root = createRoot(window.document.createElement("div"))
  await act(async () => root.render(<Probe />))
  await settle()
  expect(warm.asked).toHaveLength(reads)
  expect(status).toBe(reads === 0 ? "ready" : "loading")
  for (const asked of warm.asked)
    expect(asked).toEqual([window.document, view, slidesOf(view).map(({ id }) => id), 1_000])
  await act(async () => warm.done())
  expect(status).toBe("ready")
  await act(async () => root.unmount())
})
