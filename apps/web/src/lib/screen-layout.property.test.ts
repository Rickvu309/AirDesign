import fc from "fast-check"
import { expect, it } from "vitest"
import { screenLayoutAt, watchScreenLayout, type ScreenLayout } from "./screen-layout"

type Event =
  | { readonly kind: "resize"; readonly width: number; readonly height: number }
  | { readonly kind: "keyboard"; readonly height: number }
  | { readonly kind: "down" | "up"; readonly pointer: number }

function fakeWindow(coarse: boolean, width: number, height: number) {
  const size = { width, height }
  const listeners = new Map<string, Set<(event: unknown) => void>>()
  const view = {
    get innerWidth() {
      return size.width
    },
    get innerHeight() {
      return size.height
    },
    document: {
      documentElement: {
        get clientWidth() {
          return size.width
        },
        get clientHeight() {
          return size.height
        },
      },
    },
    matchMedia: () => ({ matches: coarse, addEventListener() {}, removeEventListener() {} }),
    addEventListener: (type: string, run: (event: unknown) => void) => {
      listeners.set(type, (listeners.get(type) ?? new Set()).add(run))
    },
    removeEventListener: (type: string, run: (event: unknown) => void) => listeners.get(type)?.delete(run),
  }
  const fire = (type: string, event: unknown = {}) => {
    for (const run of listeners.get(type) ?? []) run(event)
  }
  return { view: view as unknown as Window, size, fire }
}

const side = fc.oneof(fc.integer({ min: 0, max: 1600 }), fc.constantFrom(0, 1, 600, 839, 840, 841))
const event: fc.Arbitrary<Event> = fc.oneof(
  { weight: 3, arbitrary: fc.record({ kind: fc.constant("resize" as const), width: side, height: side }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant("keyboard" as const), height: side }) },
  fc.record({ kind: fc.constantFrom("down" as const, "up" as const), pointer: fc.integer({ min: 1, max: 3 }) }),
)

it("changes the layout only when the width changes while no pointer is down, never on a height-only resize", () => {
  fc.assert(
    fc.property(
      fc.boolean(),
      fc.integer({ min: 2, max: 1600 }),
      fc.integer({ min: 2, max: 1600 }),
      fc.array(event, { maxLength: 30 }),
      (coarse, width, height, events) => {
        const { view, size, fire } = fakeWindow(coarse, width, height)
        let shown: ScreenLayout = screenLayoutAt({ width, height, coarse })
        let settled = { width, height }
        const down = new Set<number>()
        const stop = watchScreenLayout(view, (next) => {
          shown = next
        })
        for (const each of events) {
          const before = shown
          if (each.kind === "resize" || each.kind === "keyboard") {
            size.width = each.kind === "resize" ? each.width : size.width
            size.height = each.height
            fire("resize")
          } else if (each.kind === "down") {
            down.add(each.pointer)
            fire("pointerdown", { pointerId: each.pointer })
          } else {
            down.delete(each.pointer)
            fire("pointerup", { pointerId: each.pointer })
          }
          const steady = down.size > 0 || size.width <= 1 || size.height <= 1 || size.width === settled.width
          if (steady) {
            expect(shown).toBe(before)
            continue
          }
          settled = { width: size.width, height: size.height }
          expect(shown).toBe(screenLayoutAt({ ...settled, coarse }))
        }
        stop()
      },
    ),
    { numRuns: 400 },
  )
})
