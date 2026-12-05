import { expect, it } from "vitest"

import { isSlideJob, jobBlocks, jobEvidence, type SlideJob } from "./blocks/slide-jobs.js"
import { block, blocks, formats, guide, picturesOf, styles } from "./index.js"

const jobCounts = {
  title: 5,
  agenda: 5,
  recommendation: 23,
  "key-number": 11,
  comparison: 48,
  trend: 15,
  breakdown: 37,
  process: 31,
  timeline: 16,
  quote: 5,
  team: 9,
  showcase: 23,
} satisfies Record<SlideJob, number>
const jobs = Object.keys(jobCounts).filter(isSlideJob)
const definitions = blocks()
const purposes = new Map(definitions.map(({ name, purpose }) => [name, purpose]))
const looks = styles.flatMap(({ id, theme, variants }) => [
  { name: id, theme },
  ...variants.map(({ name, theme }) => ({ name: `${id}/${name}`, theme })),
])

it("tags every kit block with at least one known slide job", () => {
  expect(Object.keys(jobBlocks).sort()).toEqual(jobs.toSorted())
  const assigned = new Set(Object.values(jobBlocks).flat())
  expect([...assigned].filter((name) => !definitions.some((block) => block.name === name))).toEqual([])
  for (const block of definitions) {
    expect(block.jobs, block.name).not.toHaveLength(0)
    for (const job of block.jobs) expect(jobs, block.name).toContain(job)
  }
})

it("keeps the existing block count in every job with no duplicates", () => {
  for (const job of jobs) {
    const count = jobCounts[job]
    const assigned = jobBlocks[job]
    expect(assigned, job).toHaveLength(count)
    expect(new Set(assigned), job).toHaveLength(count)
  }
})

it.each(jobs)("renders %s with every evidence group and the registered purposes", (job) => {
  const path = `kit/jobs/${job}`
  expect(guide("kit")?.markdown).toContain(`\`${path}\``)
  const page = guide(path)
  const choices = page?.markdown.split("## Choose by your evidence\n")[1]?.split("## Examples")[0]
  expect(choices).toBeDefined()
  expect(choices?.split("\n").filter((line) => line.startsWith("**") || line.startsWith("- "))).toEqual(
    jobEvidence[job].flatMap(({ evidence, blocks }) => [
      `**${evidence}**`,
      ...blocks.map((name) => `- \`${name}\`: ${purposes.get(name) ?? ""}`),
    ]),
  )
})

it.each(jobs)("builds both filled %s examples in every style and format", (job) => {
  const examples = guide(`kit/jobs/${job}`)?.markdown.split("\n## Examples\n")[1] ?? ""
  const options = [...examples.matchAll(/```json\n([^`]+)\n```/g)].map(([, data]) => JSON.parse(data ?? ""))
  expect(options).toHaveLength(2)
  expect(new Set(options.map(({ block }) => block)).size).toBe(options.length)

  for (const { block: name, ...props } of options) {
    const definition = definitions.find((each) => each.name === name)
    expect(definition?.jobs).toContain(job)
    expect(examples).toContain(`"kit/${name}"`)
    expect(
      Object.entries(props).some(
        ([key, value]) => JSON.stringify(value) !== JSON.stringify(definition?.props[key]?.default),
      ),
    ).toBe(true)
    const assets = new Map(picturesOf(name, props).named.map(({ name }) => [name, "a".repeat(64)]))
    const resolved = picturesOf(name, props, assets).props
    for (const { name: look, theme } of looks) {
      for (const { name: format, size } of formats)
        expect(() => block(name, resolved, { theme, size }), `${name} in ${look} / ${format}`).not.toThrow()
    }
  }
})
