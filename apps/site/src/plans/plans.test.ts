import { readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { plans } from "./plans"

const licence = JSON.parse(readFileSync(new URL("../../../../tooling/licence/licence.json", import.meta.url), "utf8"))

it("shows three plans by the owner's names and no Team plan", () => {
  expect(plans.map((plan) => plan.name)).toEqual(["Free", "Pro", "Enterprise"])
  expect(JSON.stringify(plans)).not.toMatch(/\bteam plan\b/i)
})

it("shows no price for Pro, sells nothing and offers the waitlist in its place", () => {
  const pro = plans[1]!
  expect(pro.price).toBe("Not yet")
  expect(pro.note).toBe("We're still designing this one, and it will be worth the wait.")
  expect(pro.action).toBeUndefined()
  expect(pro.waitlist).toBe(true)
  expect(JSON.stringify(plans)).not.toMatch(/\$\d+ per|per editor|a month|\$12/)
  expect(plans.filter((plan) => plan.waitlist)).toEqual([pro])
})

it("marks every Pro feature planned, since none is built", () => {
  const [, ...features] = plans[1]!.features
  expect(features.length).toBeGreaterThan(0)
  for (const feature of features) expect(feature.planned).toBe(true)
  for (const feature of [...plans[0]!.features, ...plans[2]!.features]) expect(feature.planned).toBeFalsy()
})

it("states no Aira allowance in decks or pages", () => {
  expect(JSON.stringify(plans)).not.toMatch(/(decks?|pages?) a (month|week)|\$4\b/)
})

it("offers PowerPoint and present for decks only", () => {
  const words = plans[0]!.features.map((feature) => feature.words)
  expect(words).toContain("Design decks and pages in the full editor")
  expect(words).toContain("Export to PDF and PNG, and decks to PowerPoint")
  expect(words).toContain("Share a link to view or edit, or present a deck")
})

it("offers your own agent in Free", () => {
  expect(plans[0]!.features.map((feature) => feature.words)).toContain("Bring your own agent, like Claude or Codex")
})

it("ends Enterprise in a mail link to the holder's contact from the licence config, with no address printed", () => {
  expect(plans[2]!.action?.href).toBe(`mailto:${licence.contact}`)
  expect(JSON.stringify(plans.map((plan) => ({ ...plan, action: undefined })))).not.toContain(licence.contact)
})
