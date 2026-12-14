import { describe, expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { scripts } from "../../../families/manga/index.js"
import variables from "../../../../files/variables/core.json" with { type: "json" }
import { character } from "./block.js"

const value = (alias: string) =>
  String((variables as Record<string, unknown>)[alias.slice(1, -1)] ?? alias).toLowerCase()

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
type Node = { readonly children?: readonly Node[] }
const colours = (node: Node): string[] => [
  ...((node as { props?: { fills?: readonly { color?: string }[] } }).props?.fills ?? []).flatMap((fill) =>
    typeof fill.color === "string" ? [fill.color] : [],
  ),
  ...(node.children ?? []).flatMap(colours),
]

describe("a colour script", () => {
  it("accepts a script name, keeps 45 as the default, and paints the accent", () => {
    expect(character.props.light.default).toBe(45)
    expect(character.props.light.accepts("fire")).toBe(true)
    expect(character.props.light.accepts(45)).toBe(true)
    expect(character.props.light.accepts("nope")).toBe(false)
    expect(character.props.fx.accepts(["slash", "eyes"])).toBe(true)
    expect(character.props.fx.accepts(["nope"])).toBe(false)
    expect(refusal({ light: "nope" })).toMatch(/light/)
    const ink = colours(tree({}) as Node)
    const accent = value(scripts.fire.accent)
    expect(ink.some((color) => color.toLowerCase() === accent)).toBe(false)
    const drawn = colours(tree({ light: "fire", fx: ["slash"], holding: { right: "katana" }, pose: "lunge" }) as Node)
    expect(drawn.some((color) => color.toLowerCase() === accent)).toBe(true)
  })
})
