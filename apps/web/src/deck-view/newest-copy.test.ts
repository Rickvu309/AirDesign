import fc from "fast-check"
import { expect, it } from "vitest"
import { newestCopy, type CopyLine } from "./newest-copy"

function chat() {
  const lines = new Map<CopyLine, string>()
  const mail: (() => void)[] = []
  const open = (name: string): CopyLine => {
    const line: CopyLine = {
      onmessage: null,
      postMessage: (data) => {
        for (const [other, at] of lines)
          if (other !== line && at === name)
            mail.push(() => lines.has(other) && other.onmessage?.({ data } as MessageEvent))
      },
      close: () => void lines.delete(line),
    }
    lines.set(line, name)
    return line
  }
  const deliver = () => {
    for (let sent = mail.shift(); sent !== undefined; sent = mail.shift()) sent()
  }
  let made = 0
  const copy = (born = 0, page = new EventTarget()) =>
    newestCopy({ open, born, page, mint: () => `copy-${String((made += 1))}` })
  return { copy, deliver }
}

const live = (copies: readonly ReturnType<typeof newestCopy>[]) =>
  copies.flatMap((copy, index) => (copy.resting() ? [] : [index]))

it("rests every copy of a deck but the one that shows its latest finished run, whichever loads first", () => {
  const { copy, deliver } = chat()
  const copies = [copy(3), copy(2), copy(1)]
  copies[2]!.join("d1", 9)
  copies[0]!.join("d1", 4)
  deliver()
  copies[1]!.join("d1", 6)
  deliver()
  expect(live(copies)).toEqual([2])
})

it("leaves a copy of another deck alone", () => {
  const { copy, deliver } = chat()
  const copies = [copy(), copy()]
  copies[0]!.join("d1", 4)
  copies[1]!.join("d2", 9)
  deliver()
  expect(live(copies)).toEqual([0, 1])
})

it("hands the deck back and forth as a person picks a copy to use", () => {
  const { copy, deliver } = chat()
  const copies = [copy(), copy()]
  copies[0]!.join("d1", 4)
  copies[1]!.join("d1", 9)
  deliver()
  copies[0]!.take()
  deliver()
  expect(live(copies)).toEqual([0])
  copies[1]!.take()
  deliver()
  expect(live(copies)).toEqual([1])
})

it("rests a copy a person picked once another run finishes", () => {
  const { copy, deliver } = chat()
  const copies = [copy(), copy(), copy()]
  copies[0]!.join("d1", 4)
  copies[1]!.join("d1", 9)
  deliver()
  copies[0]!.take()
  deliver()
  copies[2]!.join("d1", 12)
  deliver()
  expect(live(copies)).toEqual([2])
})

it("wakes the next newest copy when the newest one goes away", () => {
  const { copy, deliver } = chat()
  const copies = [copy(), copy()]
  copies[0]!.join("d1", 4)
  copies[1]!.join("d1", 6)
  const leave = copy().join("d1", 9)
  deliver()
  expect(live(copies)).toEqual([])
  leave()
  deliver()
  expect(live(copies)).toEqual([1])
})

it("lets the copy that loaded last win when two show the same finished run", () => {
  const { copy, deliver } = chat()
  const copies = [copy(2), copy(1)]
  copies[0]!.join("d1", 4)
  copies[1]!.join("d1", 4)
  deliver()
  expect(live(copies)).toEqual([0])
})

it("wakes a copy opened after a person picked an older one, though no run finished between", () => {
  const { copy, deliver } = chat()
  const copies = [copy(1000), copy(2000), copy(3000)]
  copies[0]!.join("d1", 4)
  copies[1]!.join("d1", 4)
  deliver()
  copies[0]!.take()
  deliver()
  expect(live(copies.slice(0, 2))).toEqual([0])
  copies[2]!.join("d1", 4)
  deliver()
  expect(live(copies)).toEqual([2])
})

it("rests the older copies again after the browser goes back to the chat", () => {
  const { copy, deliver } = chat()
  const pages = [new EventTarget(), new EventTarget(), new EventTarget()]
  const copies = pages.map((page) => copy(0, page))
  copies.forEach((each, index) => each.join("d1", index + 1))
  deliver()
  for (const page of pages) page.dispatchEvent(new Event("pagehide"))
  deliver()
  for (const page of pages) page.dispatchEvent(new Event("pageshow"))
  deliver()
  expect(live(copies)).toEqual([2])
})

it("does not wait for a copy whose tab closed while another copy was loading", () => {
  const { copy, deliver } = chat()
  const closing = new EventTarget()
  copy(0, closing).join("d1", 9)
  deliver()
  const loading = copy()
  loading.join("d1", 4)
  closing.dispatchEvent(new Event("pagehide"))
  deliver()
  expect(loading.resting()).toBe(false)
})

it("keeps exactly one copy awake through any order of loading, leaving and taking over", () => {
  const step = fc.oneof(
    fc.record({ kind: fc.constant("join" as const), rev: fc.integer({ min: 1, max: 4 }) }),
    fc.record({ kind: fc.constantFrom("leave" as const, "take" as const), at: fc.nat(9) }),
    fc.record({ kind: fc.constant("deliver" as const) }),
  )
  fc.assert(
    fc.property(fc.array(step, { minLength: 1, maxLength: 30 }), (steps) => {
      const { copy, deliver } = chat()
      const shown: { readonly copy: ReturnType<typeof newestCopy>; readonly leave: () => void }[] = []
      for (const each of steps) {
        if (each.kind === "join") {
          const next = copy()
          shown.push({ copy: next, leave: next.join("d1", each.rev) })
        } else if (each.kind === "deliver") deliver()
        else if (shown.length > 0) {
          const at = each.at % shown.length
          if (each.kind === "take") shown[at]!.copy.take()
          else shown.splice(at, 1)[0]!.leave()
        }
      }
      deliver()
      expect(live(shown.map((each) => each.copy))).toHaveLength(Math.min(1, shown.length))
    }),
  )
})

it("stays awake where the chat gives the view no line to its other copies", () => {
  const copy = newestCopy({
    open: () => {
      throw new DOMException("The operation is insecure.", "SecurityError")
    },
  })
  copy.join("d1", 4)()
  expect(copy.resting()).toBe(false)
})

it("ends a held wait while it rests and asks again once it wakes, without failing the wait", async () => {
  const { copy, deliver } = chat()
  const older = copy()
  const newest = copy()
  older.join("d1", 4)
  const asked: AbortSignal[] = []
  const answers: ((answer: string) => void)[] = []
  const answer = older.whileNewest(
    (signal) =>
      new Promise<string>((resolve, reject) => {
        asked.push(signal)
        answers.push(resolve)
        signal.addEventListener("abort", () => reject(signal.reason as Error))
      }),
  )
  const leave = newest.join("d1", 9)
  deliver()
  expect(asked.map((signal) => signal.aborted)).toEqual([true])
  leave()
  deliver()
  await expect.poll(() => asked.length).toBe(2)
  answers[1]!("caught up")
  expect(await answer).toBe("caught up")
})

it("passes on a failure of its own and the caller's stop", async () => {
  const { copy } = chat()
  const only = copy()
  await expect(only.whileNewest(() => Promise.reject(new Error("offline")))).rejects.toThrow("offline")
  const stop = new AbortController()
  stop.abort()
  await expect(only.whileNewest(async () => "asked", stop.signal)).rejects.toThrow(DOMException)
})
