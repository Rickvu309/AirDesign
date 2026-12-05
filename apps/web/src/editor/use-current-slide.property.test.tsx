import fc from "fast-check"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import { nodeId, type NodeId } from "@airdesign/doom"
import { useCurrentSlide } from "./use-current-slide"

let close: () => void

beforeAll(async () => {
  const name = "jsdom"
  const { JSDOM } = (await import(name)) as {
    JSDOM: new (html: string, options: { url: string }) => { window: Window & typeof globalThis }
  }
  const { window } = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/s/abc" })
  close = () => window.close()
  for (const [key, value] of Object.entries({
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    IS_REACT_ACT_ENVIRONMENT: true,
  }))
    vi.stubGlobal(key, value)
})

afterAll(() => {
  close()
  vi.unstubAllGlobals()
})

type Step =
  | { readonly kind: "choose"; readonly at: number }
  | { readonly kind: "delete"; readonly at: number }
  | { readonly kind: "add"; readonly at: number }
  | { readonly kind: "move"; readonly from: number; readonly to: number }

const step: fc.Arbitrary<Step> = fc.oneof(
  fc.record({ kind: fc.constant("choose" as const), at: fc.nat(20) }),
  fc.record({ kind: fc.constant("delete" as const), at: fc.nat(20) }),
  fc.record({ kind: fc.constant("add" as const), at: fc.nat(20) }),
  fc.record({ kind: fc.constant("move" as const), from: fc.nat(20), to: fc.nat(20) }),
)

it("keeps the current slide on a slide of the deck, and on the same slide while it is there", async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 5 }), fc.array(step, { maxLength: 12 }), async (count, steps) => {
      let made = 0
      const mint = () => nodeId(`s:${String(++made)}`)
      let slides: NodeId[] = Array.from({ length: count }, mint)
      let current: NodeId | undefined
      let choose: (id: NodeId) => void = () => undefined
      function Probe({ list }: { readonly list: readonly NodeId[] }) {
        const [slide, chosen] = useCurrentSlide(list)
        current = slide
        choose = chosen
        return null
      }
      window.history.replaceState(null, "", "/s/abc")
      const root = createRoot(document.createElement("div"))
      try {
        await act(async () => root.render(<Probe list={slides} />))
        for (const each of steps) {
          const was = current
          if (each.kind === "choose" && slides.length > 0)
            await act(async () => choose(slides[each.at % slides.length]!))
          if (each.kind === "delete" && slides.length > 1)
            slides = slides.filter((_, index) => index !== each.at % slides.length)
          if (each.kind === "add") slides = slides.toSpliced(each.at % (slides.length + 1), 0, mint())
          if (each.kind === "move") {
            const moved = slides[each.from % slides.length]!
            const rest = slides.filter((id) => id !== moved)
            slides = rest.toSpliced(each.to % (rest.length + 1), 0, moved)
          }
          await act(async () => root.render(<Probe list={slides} />))
          expect(slides).toContain(current)
          if (each.kind === "choose") expect(current).toBe(slides[each.at % slides.length])
          else if (was !== undefined && slides.includes(was)) expect(current).toBe(was)
          expect(new URLSearchParams(window.location.search).get("node-id")).toBe(current)
        }
      } finally {
        await act(async () => root.unmount())
      }
    }),
    { numRuns: 80 },
  )
})
