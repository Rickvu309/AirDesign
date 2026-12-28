import { describe, expect, it } from "vitest"
import { resetsWhen, usagePercent } from "./aira-usage"

const resets = "2026-11-16T00:00:00.000Z"

describe("weekly usage readout", () => {
  it("rounds the share used to a whole percent and stops at 100", () => {
    expect(usagePercent({ used: 0.01464, allowed: 2, resets })).toBe(1)
    expect(usagePercent({ used: 0.5, allowed: 2, resets })).toBe(25)
    expect(usagePercent({ used: 2, allowed: 2, resets })).toBe(100)
    expect(usagePercent({ used: 3, allowed: 2, resets })).toBe(100)
    expect(usagePercent({ used: 0, allowed: 0, resets })).toBe(100)
  })

  it("shows nothing used on a server with no weekly cap", () => {
    expect(usagePercent({ used: 40, allowed: null, resets })).toBe(0)
  })

  it("says the reset with its date, in the person's own clock", () => {
    expect(resetsWhen(resets, { locale: "en-US", timeZone: "Asia/Ho_Chi_Minh" })).toBe("Mon, Nov 16, 7:00 AM")
    expect(resetsWhen(resets, { locale: "en-US", timeZone: "Asia/Singapore" })).toBe("Mon, Nov 16, 8:00 AM")
    expect(resetsWhen(resets, { locale: "en-US", timeZone: "America/Los_Angeles" })).toBe("Sun, Nov 15, 4:00 PM")
    expect(resetsWhen(resets, { locale: "fr-FR", timeZone: "Europe/Paris" })).toBe("lun. 16 nov., 1:00")
  })
})
