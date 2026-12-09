import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, BlockPropertyError, formats, styles } from "../../../index.js"

const { theme } = styles.find(({ id }) => id === "house")!
const { size } = formats[0]!

function drawn(props: object) {
  const tree = block("headline-number", props, { theme, size })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const root = grown.ids["Headline number"] ?? Object.values(grown.ids)[0]!
  const texts = doom.childrenOf(grown.doom, root)
  const ink = (name: string) =>
    doom.propOf(
      texts.find((each) => each.name === name)!,
      "text",
    )!.spans[0]!.color
  return { tree, number: ink("Number"), words: ink("Words") }
}

function refused(props: object) {
  try {
    block("headline-number", props, { theme, size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.field
  }
  return undefined
}

describe("the headline-number block", () => {
  it("sets the title's figure and its words in the ground's ink on an accent tile", () => {
    const { tree, number, words } = drawn({ value: "$654B", words: "global buyout value in 2022" })
    expect(tree).toMatchObject({ props: { fills: [{ kind: "solid", color: { var: "accent1" } }] } })
    expect(number).toEqual({ var: "background" })
    expect(words).toEqual({ var: "background" })
  })

  it("refuses a value with no figure and words past one line, naming the prop", () => {
    expect(refused({ value: "Most" })).toBe("value")
    expect(refused({ words: Array.from({ length: 21 }, () => "word").join(" ") })).toBe("words")
    expect(refused({ value: "" })).toBe("value")
  })
})
