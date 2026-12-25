import { guide } from "@airdesign/taste"
import { expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { drawn, scriptsOf } from "./testing/recipes.js"

const archetypes = ["archetype-cutaway", "archetype-exploded", "archetype-linkage"]

it("sends a reader with no recipe from the studio page to each machine archetype", () => {
  const studio = guide("studio", "deck")!.markdown
  for (const name of archetypes) {
    expect(studio).toContain(`\`${name}\``)
    expect(guide(name, "deck")?.listed).toBe(false)
    expect(guide(name, "deck")?.files[0]?.size).toBeLessThanOrEqual(12_000)
  }
  expect(guide("products", "deck")!.markdown).toContain("`archetype-exploded`")
  expect(guide("mechanisms", "deck")!.markdown).toContain("`archetype-cutaway`")
  expect(guide("mechanisms", "deck")!.markdown).toContain("`archetype-linkage`")
  expect(guide("products", "deck")!.markdown).toContain("`archetype-linkage`")
})

it.each(archetypes)("draws every label in the %s archetype", { timeout: scriptLimits.ms }, async (name) => {
  const { labels, problems, shown } = await drawn(scriptsOf(name)[0]!)
  expect(labels.length).toBeGreaterThanOrEqual(5)
  expect(problems).toEqual([])
  expect(shown).toEqual(labels)
})

it("opens the linkage page with the short lid script and keeps the drawbridge below it", () => {
  const [first, second] = scriptsOf("archetype-linkage")
  expect(first).toContain("const lid=hinge(pivot,open);")
  expect(second).toContain("const open=55;")
  expect(guide("archetype-linkage", "deck")!.description).toMatch(/\blid\b.*\bpedal\b/)
})

it("draws every label in the drawbridge linkage", { timeout: scriptLimits.ms }, async () => {
  const { labels, problems, shown } = await drawn(scriptsOf("archetype-linkage")[1]!)
  expect(problems).toEqual([])
  expect(shown).toEqual(labels)
})
