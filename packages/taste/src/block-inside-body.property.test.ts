import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { expect, it } from "vitest"

import { BlockPropertyError, block, blocks, formats, problemRules, styles, variablesOf } from "./index.js"
import { sampleOf } from "./testing/samples.js"

const estimate = doom.measureWith({})
const names = blocks().map(({ name }) => name)
const looks = styles.flatMap(({ id, theme }) =>
  formats.map(({ name, size }) => ({ look: `${id} / ${name}`, theme, size })),
)

const boxes = fc.record({
  name: fc.constantFrom(...names),
  content: fc.constantFrom("default" as const, "sample" as const),
  look: fc.constantFrom(...looks),
  across: fc.oneof(fc.constant(0), fc.double({ min: 0, max: 1, noNaN: true })),
  down: fc.oneof(fc.constant(0), fc.double({ min: 0, max: 1, noNaN: true })),
})

function outcome({
  name,
  content,
  look: { look, theme, size },
  across,
  down,
}: typeof boxes extends fc.Arbitrary<infer R> ? R : never) {
  const variables = variablesOf(theme, size)
  const listed = blocks(variables, theme).find((each) => each.name === name)!
  const whole = "fills" in listed
  const body = {
    x: whole ? 0 : Number(variables["layout.margin.side"]),
    y: whole ? 0 : Number(variables["layout.region.body.y"]),
    w: Number(variables[whole ? "layout.slide.w" : "layout.region.body.w"]),
    h: Number(variables[whole ? "layout.slide.h" : "layout.region.body.h"]),
  }
  const { minimum } = listed
  const w = Math.round(minimum.w + across * Math.max(0, body.w - minimum.w))
  const h = minimum.h === undefined ? undefined : Math.round(minimum.h + down * Math.max(0, body.h - minimum.h))
  const room = h === undefined ? { w } : { w, h }
  const where = `${name} ${content} in ${look} at ${JSON.stringify(room)} (minimum ${JSON.stringify(minimum)})`
  let tree: doom.TreeNode
  try {
    tree = block(name, content === "sample" ? sampleOf(name) : {}, { theme, size, room })
  } catch (error) {
    const atMinimum = content === "default" && w === minimum.w && (h === undefined || h === minimum.h)
    if (error instanceof BlockPropertyError && error.field.startsWith("box") && !atMinimum)
      return { where, refused: true }
    throw error
  }
  const own = tree.props as doom.Props
  const placed = { ...tree, props: { ...own, box: { ...own.box, x: body.x, y: body.y, ...room } } }
  const { doom: fold, slides } = doom.doomFromTree({ theme, size, slides: [{ name: where, children: [placed] }] })
  const [drawn] = doom.resolveSlide(fold, slides[0]!, estimate)
  const problems = doom
    .layoutProblems(fold, slides, estimate, problemRules)
    .filter(({ code }) => code !== "low-contrast" && code !== "small-text")
    .map(({ code, node }) => `${code} at ${doom.propOf(fold.nodes.get(node), "name") ?? node}`)
  return {
    where,
    problems,
    pastTheBody: Math.max(0, Math.ceil(drawn!.box.w - body.w), Math.ceil(drawn!.box.h - body.h)),
  }
}

it("draws any block inside the body at any box from its minimum to the body, its defaults even at the minimum, or refuses the box", () => {
  fc.assert(
    fc.property(boxes, (given) => {
      const result = outcome(given)
      if (!("refused" in result)) expect(result).toEqual({ where: result.where, problems: [], pastTheBody: 0 })
    }),
    { numRuns: 60 },
  )
}, 60_000)
