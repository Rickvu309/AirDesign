import { expect, it, vi } from "vitest"
import { startReplay } from "./replay"

const init = vi.hoisted(() => vi.fn())
vi.mock("posthog-js", () => ({ default: { init } }))

const settings = { MODE: "production", VITE_POSTHOG_KEY: "phc_key" }
const start = (load: () => Promise<never>) =>
  startReplay(settings, { webdriver: false }, { hostname: "studio.airdesign.app" }, load)

it("goes on without a recording, and reports nothing, when the recorder cannot be fetched", async () => {
  const gone = new TypeError("Failed to fetch dynamically imported module: https://studio.example/assets/module-a1.js")
  await expect(start(() => Promise.reject(gone))).resolves.toBeUndefined()
  expect(init).not.toHaveBeenCalled()
})

it("still reports a recorder that loads and crashes", async () => {
  const crash = new RangeError("Maximum call stack size exceeded")
  await expect(start(() => Promise.reject(crash))).rejects.toBe(crash)
})
