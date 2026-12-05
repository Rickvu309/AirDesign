import fc from "fast-check"
import { createElement } from "react"
import { toast as sonner, type ToastT } from "sonner"
import { afterAll, afterEach, expect, it, vi } from "vitest"
import { toast } from "./toast"

vi.stubGlobal("requestAnimationFrame", (run: () => void) => setTimeout(run, 0))
vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id))

afterEach(() => sonner.dismiss())

afterAll(() => vi.unstubAllGlobals())

type Step =
  | { readonly kind: "show"; readonly cause: number }
  | { readonly kind: "close" | "timeout" | "late" | "dismiss"; readonly cause: number }

const step: fc.Arbitrary<Step> = fc.record({
  kind: fc.constantFrom("show", "show", "close", "timeout", "late", "dismiss"),
  cause: fc.integer({ min: 0, max: 2 }),
}) as fc.Arbitrary<Step>

const entryOf = (id: string | number): ToastT | undefined =>
  sonner
    .getHistory()
    .filter((entry): entry is ToastT => !("dismiss" in entry))
    .findLast((entry) => entry.id === id)

let run = 0

it("shows one notice per cause, and a late close of an old notice never takes down the newer one", () => {
  fc.assert(
    fc.property(fc.array(step, { minLength: 1, maxLength: 25 }), (steps) => {
      run += 1
      const name = (cause: number) => `cause-${String(run)}-${String(cause)}`
      const open = new Map<number, string | number>()
      const closed = new Map<number, (string | number)[]>()
      const used = new Set<string | number>()
      for (const each of steps) {
        const now = open.get(each.cause)
        if (each.kind === "show") {
          const id = toast.custom(() => createElement("p", null, "Unable to save"), {
            id: name(each.cause),
            duration: Infinity,
          })
          if (now !== undefined) expect(id).toBe(now)
          else expect(used.has(id)).toBe(false)
          used.add(id)
          open.set(each.cause, id)
          continue
        }
        if (each.kind === "dismiss") {
          toast.dismiss(name(each.cause))
        } else {
          const target = each.kind === "late" ? closed.get(each.cause)?.at(0) : now
          const entry = target === undefined ? undefined : entryOf(target)
          if (entry === undefined) continue
          if (each.kind === "timeout") entry.onAutoClose?.(entry)
          else entry.onDismiss?.(entry)
          if (each.kind === "late") continue
        }
        if (now !== undefined) closed.set(each.cause, [...(closed.get(each.cause) ?? []), now])
        open.delete(each.cause)
      }
    }),
    { numRuns: 200 },
  )
})
