import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block } from "./catalog/index.js"
import { retailElements, retailPoster } from "./blocks/explain/data-mesh/sample.js"
import { styles } from "./variables/index.js"
import { sampleOf } from "./testing/samples.js"
import { formats } from "./variables/index.js"

const { size } = formats[0]!

function drawn(props: object, id: string) {
  const { theme } = styles.find((style) => style.id === id)!
  const tree = block("data-mesh", props, { theme, size })
  const { doom: fold } = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  return [...fold.nodes.values()].flatMap((node) => {
    const text = doom.propOf(node, "text")
    return text === undefined ? [] : [text]
  })
}

describe("data-mesh in the labelled card style", () => {
  for (const [form, props] of [
    ["slide", sampleOf("data-mesh")],
    ["poster", retailPoster],
  ] as const)
    for (const id of ["consulting", "midnight"])
      it(`draws no brackets in the ${form} in ${id}`, () => {
        expect(drawn(props, id).filter(({ chars }) => /[[\]]/u.test(chars))).toEqual([])
      })

  it("writes each source as its name in bold over its technology, with no kind label", () => {
    const card = drawn(sampleOf("data-mesh"), "consulting").find(({ chars }) => chars.startsWith("Order log"))!
    expect(card.chars).toBe("Order log\nAurora")
    expect(card.spans.map(({ bold }) => bold === true)).toEqual([true, false])
  })

  it("gives every sample part but the data products a pack icon", () => {
    const parts = [...retailPoster.elements, ...retailElements].filter(({ type }) => type !== "product")
    const icons = parts.map(({ icon }) => icon)
    expect(icons.filter((icon) => !/^(aws|azure|gcp|k8s|tech)\//u.test(icon ?? ""))).toEqual([])
  })
})
