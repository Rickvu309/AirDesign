import * as doom from "@airdesign/doom"
import { afterEach, describe, expect, it, vi } from "vitest"

import { blockDefinitions } from "./catalog/index.js"
import { block, blockOf, blocks, formats, styles, variablesOf } from "./index.js"

vi.mock("@airdesign/doom", async (original) => {
  const real = await original<typeof doom>()
  return { ...real, doomFromTree: vi.fn(real.doomFromTree), resolveVariables: vi.fn(real.resolveVariables) }
})

const wide = formats[0]!.size
const { theme } = styles[0]!

afterEach(() => {
  vi.mocked(doom.doomFromTree).mockClear()
  vi.mocked(doom.resolveVariables).mockClear()
})

function definitionsTouched(look: () => void) {
  const held: readonly { minimumOf: (...args: never[]) => unknown }[] = [...blockDefinitions.values()]
  const spies = held.map((definition) => vi.spyOn(definition, "minimumOf"))
  look()
  const touched = spies.filter((spy) => spy.mock.calls.length > 0).length
  for (const spy of spies) spy.mockRestore()
  return touched
}

describe("block lookup work", () => {
  it("builds one block definition to look up one block, not all of them", () => {
    const variables = variablesOf(theme, wide)
    expect(definitionsTouched(() => blockOf("bar", variables, theme))).toBe(1)
    expect(definitionsTouched(() => blockOf("bar", variables, theme))).toBe(0)
    const other = styles[1]!.theme
    const otherVariables = variablesOf(other, wide)
    expect(definitionsTouched(() => blocks(otherVariables, other))).toBe(blockDefinitions.size)
    expect(definitionsTouched(() => blocks(otherVariables, other))).toBe(0)
    expect(blockOf("bar", variables, theme)).toEqual(blocks(variables, theme).find(({ name }) => name === "bar"))
    expect(blockOf("no-such-block", variables, theme)).toBeUndefined()
  })

  it("resolves variables once for equal themes held in different objects", () => {
    const size = { w: wide.w + 2, h: wide.h }
    const first = variablesOf(structuredClone(theme), size)
    const again = [1, 2, 3].map(() => variablesOf(structuredClone(theme), size))
    expect(vi.mocked(doom.resolveVariables)).toHaveBeenCalledTimes(1)
    expect(again.every((each) => each === first)).toBe(true)
    variablesOf({ ...theme, fonts: { ...theme.fonts, body: "Another" } }, size)
    expect(vi.mocked(doom.resolveVariables)).toHaveBeenCalledTimes(2)
  })

  it("probes at most five widths to name the width a refused block needs", () => {
    const statement = "We need $14M to open 40 stores in Benelux by the end of Q3 2027, ".repeat(2)
    const { minimum } = blockOf("statement")!
    vi.mocked(doom.doomFromTree).mockClear()
    expect(() => block("statement", { statement }, { theme, size: wide, room: { w: minimum.w } })).toThrow(
      /Use shorter text, or a box at least \d+ px wide\./,
    )
    expect(vi.mocked(doom.doomFromTree)).toHaveBeenCalledTimes(5)
  })
})
