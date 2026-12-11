import { describe, expect, it } from "vitest"

import { DrawingBudget, drawingTime, newcomer } from "./drawing-budget.js"
import { PictureWorker, spent } from "./svg-draw.js"

const hour = drawingTime.windowMs

function clocked(newcomers: ReadonlySet<string> = new Set()) {
  let at = 0
  const budget = new DrawingBudget({ now: () => at, newcomer: async (lane) => newcomers.has(lane) })
  return { budget, move: (ms: number) => (at += ms) }
}

describe("each account may spend a set time of the picture child each hour", () => {
  it("turns an account away once it has spent its burst, and lets it draw again at its hourly rate", async () => {
    const { budget, move } = clocked()
    const hold = await budget.admit("heavy@example.com")
    budget.spend("heavy@example.com", drawingTime.accountBurstMs, hold)
    expect(await budget.admit("heavy@example.com")).toBeUndefined()
    expect(await budget.admit("honest@example.com")).toBeDefined()
    move(hour / 60)
    expect(await budget.admit("heavy@example.com")).toBeDefined()
  })

  it("lets accounts younger than a week share a quarter of the child's hour and a short burst, and never turns older accounts away for it", async () => {
    const young = new Set(Array.from({ length: 50 }, (_, at) => `young${String(at)}@example.com`))
    const { budget, move } = clocked(young)
    const heavy = async () => {
      let ran = 0
      for (const lane of young) {
        const hold = await budget.admit(lane)
        if (hold === undefined) continue
        budget.spend(lane, 3_000, hold)
        ran += 3_000
      }
      return ran
    }
    expect(await heavy()).toBeLessThanOrEqual(drawingTime.newcomerBurstMs + 3_000)
    move(60_000)
    expect(await heavy()).toBeLessThanOrEqual(60_000 * drawingTime.newcomerShare + 3_000)
    expect(await budget.admit("established@example.com")).toBeDefined()
  })

  it("counts an account as young for its first seven days", () => {
    const now = Date.UTC(2026, 11, 11)
    expect(newcomer(new Date(now - 6 * 86_400_000), now)).toBe(true)
    expect(newcomer(new Date(now - 8 * 86_400_000), now)).toBe(false)
    expect(newcomer("-infinity", now)).toBe(false)
    expect(newcomer(null, now)).toBe(true)
  })
})

describe("the picture child refuses an account's new pictures past its time, never a first view", () => {
  const logo = new TextEncoder().encode(
    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="10" height="10" fill="red"/></svg>',
  )

  it("answers spent to a new upload and still draws a picture someone views", async () => {
    const worker = new PictureWorker({ budget: { admit: async () => undefined, spend: () => undefined } })
    expect(await worker.accept("heavy@example.com", logo)).toBe(spent)
    expect(await worker.view("heavy@example.com", logo, 64, true)).toBe(spent)
    const view = await worker.view("heavy@example.com", logo, 64)
    expect(view !== undefined && typeof view === "object" && "bytes" in view).toBe(true)
  }, 60_000)

  it("charges the time of every job to the account it ran for", async () => {
    const charged = new Map<string, number>()
    let tick = 0
    const worker = new PictureWorker({
      now: () => (tick += 1),
      budget: {
        admit: async () => ({ ms: 0, pooled: false }),
        spend: (lane, ms) => void charged.set(lane, (charged.get(lane) ?? 0) + ms),
      },
    })
    await worker.view("owner@example.com", logo, 64)
    await worker.accept("uploader@example.com", logo)
    expect([...charged.keys()].sort()).toEqual(["owner@example.com", "uploader@example.com"])
    expect([...charged.values()].every((ms) => ms > 0)).toBe(true)
  }, 60_000)
})
