import { describe, expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"

const neutral = styles.find(({ id }) => id === "neutral")!.theme
const size = formats[0]!.size
const tree = (props: object) => block("character", props, { theme: neutral, size, room: { w: 220, h: 400 } })
const refusal = (props: object) => {
  try {
    tree(props)
  } catch (error) {
    return (error as Error).message
  }
  return "accepted"
}

describe("the character's body", () => {
  it("draws a male and a female body from one look key, and the plain shape without it", () => {
    for (const body of ["male", "female"]) expect(refusal({ look: { build: "adult", body } }), body).toBe("accepted")
    const [plain, male, female] = [undefined, "male", "female"].map((body) =>
      JSON.stringify(tree({ look: { build: "adult", ...(body === undefined ? {} : { body }) } })),
    )
    expect(new Set([plain, male, female]).size).toBe(3)
    expect(refusal({ look: { body: "giant" } })).not.toBe("accepted")
  })
})
