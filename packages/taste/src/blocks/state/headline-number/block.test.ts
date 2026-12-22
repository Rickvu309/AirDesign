import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, BlockPropertyError, formats, styles } from "../../../index.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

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
    )!.spans[0]?.color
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
  it("sets the title's figure in the accent and its words in the page's ink, on the page's own ground", () => {
    const { tree, number, words } = drawn({ value: "$654B", words: "global buyout value in 2022" })
    expect((tree.props as { fills?: unknown }).fills ?? []).toEqual([])
    expect(number).toEqual({ var: "accent1" })
    expect(words).toBeUndefined()
  })

  it("refuses an empty value, naming the prop, and words too long for the column", () => {
    expect(refused({ words: Array.from({ length: 80 }, () => "word").join(" ") })).toBe("box")
    expect(refused({ value: "" })).toBe("value")
  })

  it("adds no note to its own sample", () => {
    expect(drawnNotes("headline-number", {}).notes).toEqual([])
  })

  it.each([
    ["a value with no digit", { value: "Half" }, [noted("value", "block-form", "no digit")]],
    [
      "words past one line",
      { words: Array.from({ length: 24 }, () => "in").join(" ") },
      [noted("words", "block-words", "24 words")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("headline-number", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })
})
