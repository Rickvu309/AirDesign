import { afterEach, beforeEach, expect, it, vi } from "vitest"

import { LocalOriginalStore } from "../platform/local-original-store.js"
import type * as draw from "../platform/svg-draw.js"
import { busy, shrinkRaster } from "../platform/svg-draw.js"
import { photoOf } from "./photo-copy.js"

vi.mock("../platform/svg-draw.js", async (original) => {
  const real = await original<typeof draw>()
  return { ...real, shrinkRaster: vi.fn(real.shrinkRaster) }
})

const shrink = vi.mocked(shrinkRaster)
const photo = new Uint8Array(1_000).fill(1)
photo.set([0xff, 0xd8, 0xff])
const small = new Uint8Array(10)
const minute = 60_000

const tries = (lane: string) => shrink.mock.calls.filter(([asked]) => asked === lane).length

function ask(store: LocalOriginalStore, key: string, read: () => Promise<Uint8Array | undefined> = async () => photo) {
  const shrinking = { key, bytes: 1_000_000, store, lane: "author", size: "small", held: async () => true } as const
  return photoOf({ read, show: async (stored) => stored }, shrinking, 0)
}

async function asked(...args: Parameters<typeof ask>) {
  const shown = ask(...args)
  await vi.advanceTimersByTimeAsync(0)
  return shown
}

beforeEach(() => {
  vi.useFakeTimers()
  shrink.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
})

it("keeps a copy waiting while the worker is busy, asks again only after a pause, and then makes it", async () => {
  const store = new LocalOriginalStore()
  shrink.mockResolvedValue(busy)
  expect(await asked(store, "media/busy/photo")).toBe(photo)
  expect(tries("later")).toBe(1)
  await vi.advanceTimersByTimeAsync(minute)
  expect(tries("later")).toBeGreaterThan(2)
  expect(tries("later")).toBeLessThan(100)
  shrink.mockResolvedValue({ small })
  await vi.advanceTimersByTimeAsync(minute)
  expect([...store.objects.keys()]).toEqual(["media/busy/photo.card"])
  expect(await asked(store, "media/busy/photo")).toEqual(small)
})

it("tries a copy once more when the worker is lost long after the original was sent", async () => {
  const store = new LocalOriginalStore()
  shrink.mockImplementationOnce(() => new Promise((lost) => setTimeout(() => lost(undefined), 10_000)))
  shrink.mockResolvedValue({ small })
  expect(await asked(store, "media/lost/photo")).toBe(photo)
  expect(store.objects.size).toBe(0)
  await vi.advanceTimersByTimeAsync(minute)
  expect([...store.objects.keys()]).toEqual(["media/lost/photo.card"])
})

it("leaves a lost copy to its second try when someone opens the photo before it", async () => {
  const store = new LocalOriginalStore()
  shrink.mockResolvedValue(undefined)
  expect(await asked(store, "media/again/photo")).toBe(photo)
  expect(await asked(store, "media/again/photo")).toBe(photo)
  expect(shrink).toHaveBeenCalledTimes(1)
  shrink.mockResolvedValue({ small })
  await vi.advanceTimersByTimeAsync(minute)
  expect([...store.objects.keys()]).toEqual(["media/again/photo.card"])
})

it("gives up on a photo the worker is lost on twice, and still copies the photo behind it", async () => {
  const store = new LocalOriginalStore()
  const deadly = photo.slice()
  shrink.mockImplementation(async (lane, bytes) =>
    bytes === deadly ? undefined : lane === "author" ? busy : { small },
  )
  expect(await asked(store, "media/deadly/photo", async () => deadly)).toBe(deadly)
  expect(await asked(store, "media/behind/photo")).toBe(photo)
  await vi.advanceTimersByTimeAsync(minute)
  expect([...store.objects.keys()]).toEqual(["media/behind/photo.card"])
  const deaths = () => shrink.mock.calls.filter(([, bytes]) => bytes === deadly).length
  expect(deaths()).toBe(2)
  expect(await asked(store, "media/deadly/photo", async () => deadly)).toBe(deadly)
  await vi.advanceTimersByTimeAsync(minute)
  expect(deaths()).toBe(2)
})

it("leaves no copy of a photo deleted while its copy waits, and stops asking", async () => {
  const store = new LocalOriginalStore()
  let held: Uint8Array | undefined = photo
  shrink.mockResolvedValue(busy)
  await asked(store, "media/deleted/photo", async () => held)
  held = undefined
  shrink.mockReset().mockResolvedValue({ small })
  await vi.advanceTimersByTimeAsync(minute)
  expect(shrink).not.toHaveBeenCalled()
  expect(store.objects.size).toBe(0)
})

it("lets no more than a thousand copies wait", async () => {
  const store = new LocalOriginalStore()
  shrink.mockResolvedValue(busy)
  const wall = Promise.all(Array.from({ length: 1_010 }, (_, at) => ask(store, `media/wall/${String(at)}`)))
  await vi.advanceTimersByTimeAsync(0)
  await wall
  shrink.mockResolvedValue({ small })
  await vi.advanceTimersByTimeAsync(minute)
  expect(store.objects.size).toBe(1_000)
})
