import { expect, it } from "vitest"
import { failedLoad, recovered } from "./page-load"

const blip = () =>
  new TypeError("Failed to fetch dynamically imported module: https://studio.airdesign.app/assets/editor-a1.js")

function recoveryOf(served: "newer" | "same" | "none" = "none", reloads = true, reloaded = false) {
  const seen = { waits: [] as number[], reloads: 0, reports: [] as unknown[] }
  return {
    seen,
    recovery: {
      waits: [500, 1_500, 3_000],
      wait: async (pause: number) => void seen.waits.push(pause),
      servedBuild: async () => served,
      reloaded: () => reloaded,
      reload: () => {
        seen.reloads += 1
        return reloads
      },
      report: (error: unknown) => void seen.reports.push(error),
    },
  }
}

function loaderFailing(times: number, error: () => unknown = blip) {
  const calls = { count: 0 }
  const load = async () => {
    calls.count += 1
    if (calls.count <= times) throw error()
    return "page"
  }
  return { calls, load }
}

it("a blip that clears on the second try loads the page with nothing shown or reported", async () => {
  const { seen, recovery } = recoveryOf()
  const { calls, load } = loaderFailing(1)
  expect(await recovered(load, recovery)).toBe("page")
  expect(calls.count).toBe(2)
  expect(seen.waits).toEqual([500])
  expect(seen.reports).toEqual([])
  expect(seen.reloads).toBe(0)
})

it("a file that stays out of reach is fetched four times, then reported once as a failed load", async () => {
  const { seen, recovery } = recoveryOf()
  const { calls, load } = loaderFailing(99)
  expect(await recovered(load, recovery)).toBeUndefined()
  expect(calls.count).toBe(4)
  expect(seen.waits).toEqual([500, 1_500, 3_000])
  expect(seen.reports).toHaveLength(1)
  expect(seen.reloads).toBe(0)
})

it("a file a new build replaced reloads the page once and never shows the failure", async () => {
  const { seen, recovery } = recoveryOf("newer", true, true)
  const { load } = loaderFailing(99)
  const settled = { done: false }
  void recovered(load, recovery).then(() => {
    settled.done = true
  })
  await expect.poll(() => seen.reloads).toBe(1)
  expect(settled.done).toBe(false)
  expect(seen.reports).toEqual([])
})

it("a new build that already had its one reload shows the failure instead of reloading again", async () => {
  const { seen, recovery } = recoveryOf("newer", false)
  const { load } = loaderFailing(99)
  expect(await recovered(load, recovery)).toBeUndefined()
  expect(seen.reloads).toBe(1)
  expect(seen.reports).toHaveLength(1)
})

it("a file that fails while the server still answers this build reloads the page once, as Safari keeps a failed import failed", async () => {
  const { seen, recovery } = recoveryOf("same")
  const { load } = loaderFailing(99)
  const settled = { done: false }
  void recovered(load, recovery).then(() => {
    settled.done = true
  })
  await expect.poll(() => seen.reloads).toBe(1)
  expect(settled.done).toBe(false)
  expect(seen.reports).toEqual([])
})

it("a file that still fails on this build after a reload shows the failure instead of reloading again", async () => {
  const { seen, recovery } = recoveryOf("same", true, true)
  const { load } = loaderFailing(99)
  expect(await recovered(load, recovery)).toBeUndefined()
  expect(seen.reloads).toBe(0)
  expect(seen.reports).toHaveLength(1)
})

it("a page that crashes while it runs is not taken for a failed load and is thrown as before", async () => {
  const { seen, recovery } = recoveryOf()
  const crash = new RangeError("Maximum call stack size exceeded")
  const { calls, load } = loaderFailing(1, () => crash)
  await expect(recovered(load, recovery)).rejects.toBe(crash)
  expect(calls.count).toBe(1)
  expect(seen.reports).toEqual([])
})

it("names the failed loads of Chrome, Firefox, Safari and a missing style sheet, and nothing else", () => {
  expect(failedLoad(blip())).toBe(true)
  expect(failedLoad(new TypeError("error loading dynamically imported module: https://x/assets/a.js"))).toBe(true)
  expect(failedLoad(new TypeError("Importing a module script failed."))).toBe(true)
  expect(
    failedLoad(
      new TypeError("'text/html' is not a valid JavaScript MIME type for module script 'https://x/assets/a.js'."),
    ),
  ).toBe(true)
  expect(failedLoad(new Error("Unable to preload CSS for https://x/assets/a.css"))).toBe(true)
  expect(failedLoad(new TypeError("Cannot read properties of undefined (reading 'x')"))).toBe(false)
  expect(failedLoad("Failed to fetch dynamically imported module")).toBe(false)
})
