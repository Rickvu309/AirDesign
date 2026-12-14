import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { readStudio } from "./studio-scene.js"

const materials = [{ name: "Red", color: testTheme.colors.accent5, roughness: 1 }]
const part = (name: string) => ({ name, material: "Red", shape: { kind: "box", size: [4, 4, 4] }, at: [0, 0, 0] })
const refusal = (more: object) => {
  try {
    readStudio({ studio: { materials }, parts: [part("Lens")], ...more })
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
  return ""
}

it("tells an agent how a part name must end when a prime or plus ends it", () => {
  expect(refusal({ parts: [part("Focal point F'")] })).toContain("ending with a letter, digit, . or )")
})

it("tells an agent how a pin label must end when a plus ends it", () => {
  expect(refusal({ pins: [{ on: "Lens", label: "Lost, leaving Na+" }] })).toContain(
    "ending with a letter, digit or . ) % ? !",
  )
})

it("still reads a name and a label that end in a letter", () => {
  expect(refusal({ pins: [{ on: "Lens", label: "Focal point F' of the lens" }] })).toBe("")
})
