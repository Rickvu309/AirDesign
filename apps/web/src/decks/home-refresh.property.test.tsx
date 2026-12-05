import fc from "fast-check"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import { deckRoutes } from "@airdesign/catalog"
import { Home } from "@/decks/home"

let close: () => void

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM('<!doctype html><html dir="ltr"><body></body></html>', { url: "http://localhost/" })
  close = () => window.close()
  window.matchMedia = () =>
    ({ matches: true, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
})

afterAll(() => {
  close()
  vi.unstubAllGlobals()
})

const listingOf = (answer: number) => ({
  ok: true,
  account: { email: "person@example.com" },
  decks: [
    {
      deck: `deck-${answer}`,
      name: `Listing ${answer}`,
      edited: "2026-12-05T00:00:00.000Z",
      created: "2026-12-05T00:00:00.000Z",
      doom: { rev: 1 },
    },
  ],
  trash: [],
})

it("shows the newest listing asked for, whatever order the answers come back in", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc
        .integer({ min: 1, max: 5 })
        .chain((focuses) =>
          fc.tuple(fc.constant(focuses), fc.shuffledSubarray(range(focuses + 1), { minLength: focuses + 1 })),
        ),
      async ([focuses, order]) => {
        const answers: Array<() => void> = []
        vi.stubGlobal("fetch", (url: string) => {
          if (!String(url).endsWith(deckRoutes.list.path)) return Promise.resolve(Response.json({ ok: true }))
          const answer = answers.length
          return new Promise<Response>((resolve) => answers.push(() => resolve(Response.json(listingOf(answer)))))
        })
        const host = document.createElement("div")
        document.body.append(host)
        const root: Root = createRoot(host)
        try {
          await act(async () => root.render(<Home section="recents" navigate={() => undefined} />))
          for (let focus = 0; focus < focuses; focus++)
            await act(async () => window.dispatchEvent(new window.Event("focus")))
          expect(answers).toHaveLength(focuses + 1)
          for (const answer of order) await act(async () => answers[answer]!())
          const shown = [...host.querySelectorAll("a, button, h2, h3, p, span")]
            .map((each) => each.textContent ?? "")
            .filter((text) => /^Listing \d+$/.test(text))
          expect(new Set(shown)).toEqual(new Set([`Listing ${focuses}`]))
        } finally {
          await act(async () => root.unmount())
          host.remove()
        }
      },
    ),
    { numRuns: 30 },
  )
})

function range(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index)
}
