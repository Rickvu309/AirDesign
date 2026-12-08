import { expect, it } from "vitest"

import { definitions } from "./catalog/block-list.js"
import { type Kit } from "./parts/define-part.js"
import { kitFor } from "./parts/index.js"
import { sampleOf, variantsOf } from "./testing/samples.js"

const figure = /^[^\p{L}\d]*\d/u
const statusWord = /\p{L}{3,}/u
const separator = /^\W*(?:vs\.?|versus)\W*$/iu

const tagsDrawn = () =>
  definitions.map((block) => {
    const kit = kitFor(block)
    const tags: string[] = []
    const tracked: Kit = {
      ...kit,
      part(name, props, place) {
        if (name === "tag" && typeof props?.text === "string") tags.push(props.text)
        return kit.part(name, props, place)
      },
    }
    const inputs = [{}, ...[undefined, ...variantsOf(block.name)].map((variant) => sampleOf(block.name, variant))]
    for (const form of block.forms) for (const input of inputs) block.build(input, tracked, form)
    return { block: block.name, tags: [...new Set(tags)] }
  })

it("words every tag as a status, never a bare figure or a separator", () => {
  const offenders = tagsDrawn().flatMap(({ block, tags }) =>
    tags
      .filter((words) => (figure.test(words) && !statusWord.test(words)) || separator.test(words))
      .map((words) => `${block}: ${words}`),
  )
  expect(offenders).toEqual([])
}, 15_000)

it("keeps every tag to one line", () => {
  const kit = kitFor({ name: "Chart" })
  expect(() => kit.part("tag", { text: "R1\nCall spiral" })).toThrow(/one line/)
  expect(() => kit.part("tag", { text: "R1" })).not.toThrow()
  const offenders = tagsDrawn().flatMap(({ block, tags }) =>
    tags.filter((words) => words.includes("\n")).map((words) => `${block}: ${JSON.stringify(words)}`),
  )
  expect(offenders).toEqual([])
}, 15_000)
