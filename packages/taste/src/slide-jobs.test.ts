import { deckOf, doomFromTree } from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, blocks, guide, newDeckTheme, picturesOf } from "./index.js"
import { jobBlocks } from "./blocks/slide-jobs.js"

const jobs = [
  "title",
  "agenda",
  "recommendation",
  "key-number",
  "comparison",
  "trend",
  "breakdown",
  "process",
  "timeline",
  "quote",
  "team",
  "showcase",
]
const definitions = blocks()

it("tags every kit block with at least one known slide job", () => {
  expect(Object.keys(jobBlocks).sort()).toEqual(jobs.toSorted())
  const assigned = new Set(Object.values(jobBlocks).flat())
  expect([...assigned].filter((name) => !definitions.some((block) => block.name === name))).toEqual([])
  for (const block of definitions) {
    expect(block.jobs, block.name).not.toHaveLength(0)
    for (const job of block.jobs) expect(jobs, block.name).toContain(job)
  }
})

it.each(jobs)("lists %s in the kit and serves two or three playable, filled examples", (job) => {
  const path = `kit/jobs/${job}`
  expect(guide("kit")?.markdown).toContain(`\`${path}\``)
  const page = guide(path)
  expect(page?.markdown).toBeDefined()
  const options = [...(page?.markdown ?? "").matchAll(/```json\n([^`]+)\n```/g)].map(([, data]) =>
    JSON.parse(data ?? ""),
  )
  expect(options.length).toBeGreaterThanOrEqual(2)
  expect(options.length).toBeLessThanOrEqual(3)
  expect(new Set(options.map(({ block }) => block)).size).toBe(options.length)

  const theme = newDeckTheme
  const size = deckOf(doomFromTree({ theme, slides: [] }).doom).size
  for (const { block: name, ...props } of options) {
    const definition = definitions.find((each) => each.name === name)
    expect(definition?.jobs).toContain(job)
    expect(page?.markdown).toContain(`"kit/${name}"`)
    expect(
      Object.entries(props).some(
        ([key, value]) => JSON.stringify(value) !== JSON.stringify(definition?.props[key]?.default),
      ),
    ).toBe(true)
    const assets = new Map(picturesOf(name, props).named.map(({ name }) => [name, "a".repeat(64)]))
    expect(() => block(name, picturesOf(name, props, assets).props, { theme, size }), name).not.toThrow()
  }
})
