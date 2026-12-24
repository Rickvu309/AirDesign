import { act } from "react"
import type { Root } from "react-dom/client"
import { afterAll, afterEach, beforeEach, expect, test, vi } from "vitest"
import { christmasEnds, christmasPlace } from "@airdesign/catalog"
import { christmasCopy } from "@/copy/christmas-copy"
import type { Dressing } from "./season"

const name = "jsdom"
const { JSDOM } = (await import(name)) as { JSDOM: new (html: string) => { window: Window & typeof globalThis } }
const page = new JSDOM("<!doctype html><html><body></body></html>").window
vi.stubGlobal("window", page)
for (const each of ["document", "Element", "HTMLElement", "Node", "Event", "MouseEvent", "StorageEvent"] as const)
  vi.stubGlobal(each, page[each])
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
const { createRoot } = await import("react-dom/client")
const { ChristmasOff, ChristmasTurn } = await import("./christmas")
const { Button } = await import("@/components/ui/button")
const { startChristmas } = await import("./season")
afterAll(() => {
  vi.unstubAllGlobals()
})

const person = { webdriver: false }
const day = new Date(2026, 11, 25, 9).getTime()
const dressing: Dressing = {
  makeCostume: () => ({ step: () => undefined, draw: () => undefined, drawSnow: () => undefined, calm: () => true }),
  openSledge: () => undefined,
}
const drawn = () => document.documentElement.hasAttribute("data-christmas")
let host: HTMLElement
let root: Root

function shelf(kept?: string) {
  const held = new Map(kept === undefined ? [] : [[christmasPlace, kept]])
  return {
    held,
    getItem: (key: string) => held.get(key) ?? null,
    setItem: (key: string, value: string) => void held.set(key, value),
  }
}

async function start(
  store: () => ReturnType<typeof shelf>,
  clock: () => number = () => day,
  load = () => Promise.resolve(dressing),
) {
  await act(async () => {
    startChristmas(load, person, store, clock)
    root.render(
      <>
        <ChristmasTurn item={(props) => <Button data-turn {...props} />} />
        <ChristmasOff />
      </>,
    )
  })
}
const turn = () => host.querySelector<HTMLButtonElement>("[data-turn]")
const off = () => host.querySelector<HTMLButtonElement>("[data-christmas-off]")

beforeEach(() => {
  vi.useFakeTimers()
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.useRealTimers()
})

test("one click takes Christmas away and keeps it away, and the menu brings it back", async () => {
  const store = shelf()
  await start(() => store)
  expect(drawn()).toBe(true)
  expect(turn()?.textContent).toBe(christmasCopy.turnOff)
  await act(async () => off()?.click())
  expect(drawn()).toBe(false)
  expect(off()).toBeNull()
  expect(store.held.get(christmasPlace)).toBe("off")
  expect(turn()?.textContent).toBe(christmasCopy.turnOn)
  await act(async () => turn()?.click())
  expect(drawn()).toBe(true)
  expect(store.held.get(christmasPlace)).toBe("on")
})

test("a person who turned it off never loads its pictures", async () => {
  const load = vi.fn(() => Promise.resolve(dressing))
  await start(() => shelf("off"), undefined, load)
  expect(load).not.toHaveBeenCalled()
  expect(drawn()).toBe(false)
})

test("an open page puts Christmas away when 1 January ends, and its menu line with it", async () => {
  vi.setSystemTime(christmasEnds() - 5000)
  await start(() => shelf(), Date.now)
  expect(drawn()).toBe(true)
  await act(async () => vi.advanceTimersByTime(5000))
  expect(drawn()).toBe(false)
  expect(turn()).toBeNull()
})

test("a clock set months early does not end it at once", async () => {
  await start(
    () => shelf(),
    () => new Date(2026, 5, 1).getTime(),
  )
  await act(async () => vi.advanceTimersByTime(1000))
  expect(drawn()).toBe(true)
})

test("a browser that refuses storage, or a failed download, leaves the page working", async () => {
  await start(() => {
    throw new Error("storage is blocked")
  })
  expect(drawn()).toBe(true)
  await act(async () => off()?.click())
  expect(drawn()).toBe(false)
  await start(
    () => shelf(),
    undefined,
    () => Promise.reject(new Error("offline")),
  )
  expect(drawn()).toBe(false)
  expect(turn()?.textContent).toBe(christmasCopy.turnOff)
})

test("a laptop that slept past the end puts Christmas away when its tab is seen again", async () => {
  vi.setSystemTime(christmasEnds() - 5000)
  await start(() => shelf(), Date.now)
  vi.setSystemTime(christmasEnds() + 5000)
  await act(async () => document.dispatchEvent(new Event("visibilitychange")))
  expect(drawn()).toBe(false)
})

test("turning it off in another tab turns it off here", async () => {
  await start(() => shelf())
  const said = (newValue: string) => new StorageEvent("storage", { key: christmasPlace, newValue })
  await act(async () => window.dispatchEvent(said("off")))
  expect(drawn()).toBe(false)
  await act(async () => window.dispatchEvent(said("on")))
  expect(drawn()).toBe(true)
})
