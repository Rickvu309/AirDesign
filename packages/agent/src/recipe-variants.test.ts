import { layOutFromDrafts } from "@airdesign/taste/testing"
import { expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { changed, drawn, partOf, scriptsOf } from "./testing/recipes.js"

layOutFromDrafts()

const variant = (page: string, from: string, to: string) => drawn(changed(scriptsOf(page)[0]!, from, to))

async function sound(page: string, from: string, to: string) {
  const drawing = await variant(page, from, to)
  expect(drawing.problems).toEqual([])
  return drawing
}

it("moves the engine's parts together through its strokes", { timeout: 4 * scriptLimits.ms }, async () => {
  const at = (crank: number) => variant("mechanism-piston-engine", "const crank=90;", `const crank=${String(crank)};`)
  const [top, bottom, fired, exhaust] = [await at(0), await at(180), await at(360), await at(630)]
  expect(partOf(top, "Piston").at[2]! - partOf(bottom, "Piston").at[2]!).toBeCloseTo(80, 3)
  expect(partOf(exhaust, "Exhaust valve").at[2]).toBeLessThan(partOf(fired, "Exhaust valve").at[2]!)
  expect(partOf(exhaust, "Intake valve").at[2]).toBe(partOf(fired, "Intake valve").at[2])
})

it("runs the gearbox power path through the chosen gear pair", { timeout: 2 * scriptLimits.ms }, async () => {
  const at = (gear: number) => sound("mechanism-gearbox", "const gear = 2;", `const gear = ${String(gear)};`)
  const across = (drawing: Awaited<ReturnType<typeof at>>) =>
    partOf(drawing, "Power path").shape.points!.map(([x]) => x)
  const [first, third] = [await at(1), await at(3)]
  expect(across(first)).toContain(70)
  expect(across(first)).not.toContain(-40)
  expect(across(third)).toContain(-40)
  expect(partOf(third, "Sleeve 2").at[0]).toBe(-66)
  expect(partOf(third, "Gear 3 on output").material).toBe("Engaged")
})

it("blocks the lock's plug when the key is out", { timeout: scriptLimits.ms }, async () => {
  const locked = await sound("mechanism-door-lock", "const key = true;", "const key = false;")
  expect(partOf(locked, "Driver pin 1").at[2]! - 4.5).toBeLessThan(12)
  expect(partOf(locked, "Plug turn")).toBeUndefined()
  expect(partOf(locked, "Key")).toBeUndefined()
})

it("shows no rack movement while the steering wheel is straight", { timeout: scriptLimits.ms }, async () => {
  const straight = await sound("mechanism-steering", "const wheel = 60;", "const wheel = 0;")
  expect(partOf(straight, "Rack slides")).toBeUndefined()
})

it("opens the pump's delivery valve on the push stroke", { timeout: scriptLimits.ms }, async () => {
  const out = await sound("mechanism-piston-pump", "const crank = 110;", "const crank = 270;")
  expect(partOf(out, "Delivery valve").at[2]! - 60).toBe(18)
  expect(partOf(out, "Suction valve").at[2]! + 60).toBe(7)
})

it("turns the universal joint's output by the joint equation", { timeout: scriptLimits.ms }, async () => {
  const joint = await sound("mechanism-universal-joint", "const turn = 40;", "const turn = 60;")
  expect(Math.tan((partOf(joint, "Output yoke").rotate![0]! * Math.PI) / 180)).toBeCloseTo(
    Math.tan(Math.PI / 3) / Math.cos(Math.PI / 6),
    2,
  )
})

it("lifts the jack's saddle as the screw turns", { timeout: 2 * scriptLimits.ms }, async () => {
  const at = (turns: number) => sound("mechanism-scissor-jack", "const turns = 30;", `const turns = ${String(turns)};`)
  const [low, high] = [await at(10), await at(40)]
  expect(partOf(high, "Saddle pad").at[2]! - partOf(low, "Saddle pad").at[2]!).toBeGreaterThan(20)
})

it("moves the lens image where the thin lens equation puts it", { timeout: scriptLimits.ms }, async () => {
  const nearer = await variant("study-lens", "u = 75", "u = 60")
  expect(partOf(nearer, "Image").shape.points![0]![0]).toBeCloseTo(60, 6)
})
