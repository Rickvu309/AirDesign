import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { savedChat, type SavedChat } from "./aira-history"
import { airaChat, type AiraEnd } from "./aira-loop"
import { airaTabs, type AiraTabs } from "./aira-tabs"
import { browserTabs, held, Line, locks, waiting } from "./testing/browser-tabs"

const deck = "deck-1"
const chat = (end: AiraEnd, words = "", id = "chat-1"): SavedChat =>
  savedChat(
    { ...airaChat(deck), exchanges: [{ asked: "Make it", steps: [{ kind: "text", text: words }], end, runs: [] }] },
    { id, started: 1, updated: 2 },
  )

function tab() {
  const seen: string[] = []
  const heard = {
    chat: ({ exchanges: [first] }: SavedChat, followed: boolean) =>
      void seen.push(`${followed ? "followed" : "heard"} ${String(first?.end)}`),
    gone: () => void seen.push("gone"),
    stop: () => void seen.push("stop"),
    answer: (question: string, text: string) => void seen.push(`${question}: ${text}`),
  }
  const line = airaTabs(deck, heard)!
  open.push(line)
  return { ...line, seen }
}

let open: AiraTabs[] = []
const settle = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal("BroadcastChannel", Line)
  vi.stubGlobal("navigator", { locks })
})

afterEach(async () => {
  for (const each of open) each.close()
  await settle()
  open = []
  browserTabs.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("shows a second tab the work as it goes, and its end once the work is over", async () => {
  const [one, two] = [tab(), tab()]
  one.tell(chat("working"))
  await settle()
  expect(two.seen).toEqual(["heard working"])
  expect(await two.watched("chat-1")).toBe(true)
  two.watch(chat("working"))
  one.tell(chat("working", "The idea"))
  one.tell(chat("done", "The idea"))
  await settle()
  expect(two.seen).toEqual(["heard working", "followed working"])
  one.over()
  await vi.advanceTimersByTimeAsync(1000)
  expect(two.seen).toEqual(["heard working", "followed working", "followed done"])
  expect(await two.watched("chat-1")).toBe(false)
  expect(one.seen).toEqual([])
})

it("carries a stop and an answer to the tab at work, and to no other", async () => {
  const [one, two, three] = [tab(), tab(), tab()]
  one.tell(chat("working"))
  await settle()
  two.watch(chat("working"))
  two.answer("q-1", "Red")
  two.stop()
  await settle()
  expect(one.seen).toEqual(["q-1: Red", "stop"])
  expect(three.seen).toEqual(["heard working"])
})

it("says that the tab at work is gone when it closes without a last word", async () => {
  const [one, two] = [tab(), tab()]
  one.tell(chat("working"))
  await settle()
  two.watch(chat("working"))
  one.close()
  await vi.advanceTimersByTimeAsync(1500)
  expect(two.seen).toEqual(["heard working", "gone"])
})

it("holds nothing back from a tab that comes again while another watches", async () => {
  const [one, two] = [tab(), tab()]
  one.tell(chat("working"))
  await settle()
  two.watch(chat("working"))
  await settle()
  expect(waiting()).toBe(0)
  one.close()
  await settle()
  expect(await tab().watched("chat-1")).toBe(false)
})

it("lets one tab alone send what waited", async () => {
  const [one, two, three] = [tab(), tab(), tab()]
  one.tell(chat("working"))
  await settle()
  expect(await two.claim(chat("done"))).toBe(false)
  one.tell(chat("done"))
  one.over()
  await settle()
  const claims = [two.claim(chat("done")), three.claim(chat("done"))]
  await settle()
  expect(await Promise.all(claims)).toEqual([true, false])
  two.tell(chat("working", "Next"))
  await settle()
  expect(one.seen).toEqual(["heard working"])
})

it("hears of another chat while it is at work itself", async () => {
  const [one, two] = [tab(), tab()]
  two.tell(chat("working", "", "chat-2"))
  one.tell(chat("working"))
  await settle()
  one.tell(chat("done"))
  one.over()
  await settle()
  expect(two.seen).toEqual(["heard working", "heard done"])
})

it("holds nothing after a turn that ended at once", async () => {
  const one = tab()
  one.tell(chat("working"))
  one.tell(chat("stopped"))
  one.over()
  await settle()
  expect(held.size).toBe(0)
})

it("does without where the browser has no locks", () => {
  vi.stubGlobal("navigator", {})
  expect(airaTabs(deck, { chat: vi.fn(), gone: vi.fn(), stop: vi.fn(), answer: vi.fn() })).toBeUndefined()
})
