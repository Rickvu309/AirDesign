import { sameValue } from "@airdesign/doom"
import { expect, it } from "vitest"

import { isSlideJob, jobEvidence } from "./families/kit/index.js"
import { block, blocks, formats, guide, picturesOf, styles } from "./index.js"
import { blocksFor } from "./job-guides.js"

const jobs = Object.keys(jobEvidence).filter(isSlideJob)
const definitions = blocks()
const purposes = new Map(definitions.map(({ name, purpose }) => [name, purpose]))
const looks = styles.flatMap(({ id, theme, variants }) => [
  { name: id, theme },
  ...variants.map(({ name, theme }) => ({ name: `${id}/${name}`, theme })),
])

it("tags every kit block with at least one known slide job", () => {
  for (const block of definitions) {
    expect(block.jobs, block.name).not.toHaveLength(0)
    for (const job of block.jobs) expect(jobs, block.name).toContain(job)
  }
})

it("sends an agent to draw where a job has evidence no offered block shows", () => {
  const empty = jobs.filter((job) => jobEvidence[job].some((evidence) => blocksFor(evidence).length === 0))
  expect(empty).toEqual(["process"])
  for (const job of jobs)
    expect(guide(`kit/jobs/${job}`, "deck")!.markdown.includes('{ name: "diagram" }'), job).toBe(empty.includes(job))
})

it.each(jobs)("renders %s with every evidence group an offered block shows and the registered purposes", (job) => {
  const path = `kit/jobs/${job}`
  expect(guide("kit", "deck")?.markdown).toContain(`\`${path}\``)
  const page = guide(path, "deck")
  const choices = page?.markdown.split("## Choose by your evidence\n")[1]?.split("## Examples")[0]
  expect(choices).toBeDefined()
  const listed = jobEvidence[job].flatMap((evidence) => {
    const held = blocksFor(evidence)
    return held.length === 0
      ? []
      : [`**${evidence}**`, ...held.map(({ name }) => `- \`${name}\`: ${purposes.get(name) ?? ""}`)]
  })
  const lines = choices?.split("\n").filter((line) => line.startsWith("**") || line.startsWith("- "))
  expect(lines?.slice(0, listed.length)).toEqual(listed)
})

it.each(jobs)("builds both filled %s examples in every style and format", (job) => {
  const examples = guide(`kit/jobs/${job}`, "deck")?.markdown.split("\n## Examples\n")[1] ?? ""
  const options = [...examples.matchAll(/```json\n([^`]+)\n```/g)].map(([, data]) => JSON.parse(data ?? ""))
  expect(options).toHaveLength(2)
  expect(new Set(options.map(({ block }) => block)).size).toBe(options.length)

  for (const { block: name, ...props } of options) {
    const definition = definitions.find((each) => each.name === name)
    expect(definition?.jobs).toContain(job)
    expect(examples).toContain(`"kit/${name}"`)
    expect(Object.entries(props).some(([key, value]) => !sameValue(value, definition?.props[key]?.default))).toBe(true)
    const assets = new Map(picturesOf(name, props).named.map(({ name }) => [name, "a".repeat(64)]))
    const resolved = picturesOf(name, props, assets).props
    for (const { name: look, theme } of looks) {
      for (const { name: format, size } of formats)
        expect(() => block(name, resolved, { theme, size }), `${name} in ${look} / ${format}`).not.toThrow()
    }
  }
})
