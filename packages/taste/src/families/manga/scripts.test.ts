import { describe, expect, it } from "vitest"
import core from "../../../files/variables/core.json" with { type: "json" }
import { isScript, scriptNames, scriptOf, scripts, trueInk } from "./scripts.js"

const fields = ["base", "accent", "shadow", "rim", "skyTop", "skyBottom"] as const
const channel = (hex: string, at: number) => Number.parseInt(hex.slice(1 + at * 2, 3 + at * 2), 16)

describe("colour scripts", () => {
  it("names the six scenes and gives each one a base, an accent, a shadow, a rim and a sky", () => {
    expect([...scriptNames]).toEqual(["fire", "rain", "gate", "shadow", "dusk", "day"])
    for (const name of scriptNames) {
      const script = scriptOf(name)
      expect(Object.keys(script).sort()).toEqual([...fields].sort())
      for (const field of fields) expect(script[field]).toMatch(/^#[0-9A-F]{6}$/)
      expect(isScript(name)).toBe(true)
    }
    expect(isScript("ink")).toBe(false)
    expect(isScript(210)).toBe(false)
  })

  it("keeps fire and dusk warm, rain and the gate cold, and day pale", () => {
    const red = (name: (typeof scriptNames)[number]) => channel(scriptOf(name).skyTop, 0)
    const blue = (name: (typeof scriptNames)[number]) => channel(scriptOf(name).skyTop, 2)
    expect(red("fire")).toBeGreaterThan(blue("fire"))
    expect(red("dusk")).toBeGreaterThan(blue("dusk"))
    expect(blue("rain")).toBeGreaterThan(red("rain"))
    expect(blue("gate")).toBeGreaterThan(red("gate"))
    expect(channel(scriptOf("day").base, 0)).toBeGreaterThan(180)
    expect(channel(scriptOf("fire").shadow, 0)).toBeLessThan(40)
    expect(channel(scriptOf("rain").accent, 0)).toBeGreaterThan(channel(scriptOf("rain").accent, 2))
  })

  it("matches the named variables sound effects and captions read", () => {
    const read = (alias: string) => {
      const found = Object.entries(core).find(([key]) => key === alias.slice(1, -1))
      const value = found?.[1]
      return typeof value === "string" ? value : ""
    }
    for (const name of scriptNames) {
      const painted = scriptOf(name)
      for (const field of fields) expect(read(scripts[name][field])).toBe(painted[field])
    }
    expect(read(trueInk.black)).toBe("#".concat("000000"))
    expect(read(trueInk.white)).toBe("#".concat("FFFFFF"))
  })
})
