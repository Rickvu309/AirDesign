import { limits } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, BlockPropertyError, style } from "../index.js"
import { definitionNamed } from "./index.js"

const deck = { theme: style("consulting")!.theme, size: { w: 1920, h: 1080 } }

function refusal(name: string, props: object): BlockPropertyError {
  try {
    block(name, props, deck)
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`${name} drew`)
}

const draws = (name: string, props: object) => block(name, props, deck).type === "frame"

const echoesLong = (note: string, sent: string) => note.includes(sent.slice(0, 41))

describe("a block's refusal names the prop the agent sent", () => {
  it("names a text prop that is too long for the label it lands in, with the bytes that fit", () => {
    const suffix = "Quarterly ".repeat(800).slice(0, limits.valueBytes - 1)
    const error = refusal("bar", { suffix })
    expect(error.field).toBe("suffix")
    expect(error.message).toMatch(/^bar: suffix is 7,999 bytes/u)
    expect(echoesLong(error.message, suffix)).toBe(false)
    const most = Number(/keep it to ([\d,]+) bytes/u.exec(error.message)![1]!.replaceAll(",", ""))
    expect(refusal("bar", { suffix: suffix.slice(0, most) }).field).toBe("box")
    expect(refusal("bar", { suffix: suffix.slice(0, most + 1) }).field).toBe("suffix")
  })

  it("names the path of text past the most a value holds", () => {
    const name = "A".repeat(9_000)
    const error = refusal("bar", {
      rows: [
        [name, 3],
        ["B", 4],
      ],
      focus: "",
    })
    expect(error.field).toBe("rows[0][0]")
    expect(error.message).toBe("bar: rows[0][0] is 9,000 bytes; keep it to 8,000 bytes or fewer.")
  })

  it("names the path and the bytes that fit when a block changes the text's case before its part", () => {
    const schema = definitionNamed("control-data-plane")!.props as Readonly<
      Record<string, { readonly default: unknown }>
    >
    const elements = schema["elements"]!.default as readonly object[]
    const sent = (technology: string) => ({
      elements: elements.map((element, at) => (at === 1 ? { ...element, technology } : element)),
    })
    const long = "Quarterly revenue by region and product ".repeat(200).slice(0, limits.valueBytes)
    const error = refusal("control-data-plane", sent(long))
    expect(error.field).toBe("elements[1].technology")
    const most = Number(/keep it to ([\d,]+) bytes/u.exec(error.message)![1]!.replaceAll(",", ""))
    expect(refusal("control-data-plane", sent(long.slice(0, most))).message).not.toMatch(
      /elements\[1\]\.technology|fit\./u,
    )
    expect(refusal("control-data-plane", sent(long.slice(0, most + 1))).field).toBe("elements[1].technology")
  })

  it("names the path of a control character a part refuses", () => {
    const error = refusal("capability-map", {
      domains: [
        {
          name: "Q3\u0007",
          capabilities: [{ name: "Win customers", subcapabilities: ["Onboard"], status: "Maintain" }],
        },
        { name: "Products", capabilities: [{ name: "Build", subcapabilities: ["Design"], status: "Maintain" }] },
      ],
    })
    expect(error.field).toBe("domains[0].name")
    expect(error.message).toBe("capability-map: domains[0].name contains a control character. Remove it.")
  })
})

describe("a refusal echoes no long text", () => {
  it("clips a long label the block trimmed before it quoted it", () => {
    const schema = definitionNamed("component-view")!.props as Readonly<Record<string, { readonly default: unknown }>>
    const links = schema["links"]!.default as readonly object[]
    const says = `${"Quarterly revenue by region and product ".repeat(5)}  `
    const error = refusal("component-view", { links: links.map((link, at) => (at === 0 ? { ...link, says } : link)) })
    expect(echoesLong(error.message, says.trim())).toBe(false)
  })
})

describe("degenerate chart data draws", () => {
  const lines = ["App", "Branch", "Website", "Chat", "Phone"]
  it("draws a slope whose values are all zero", () => {
    expect(draws("slope", { rows: lines.map((name) => [name, [0, 0]]) })).toBe(true)
  })
})

describe("a block too heavy to draw names its longest list and how many items fit", () => {
  it("names rows and a count that draws", () => {
    const rows = Array.from({ length: 2_000 }, (_, at) => [`Row ${String(at + 1)}`, at + 1])
    const error = refusal("bar", { rows, focus: "" })
    expect(error.field).toBe("rows")
    const fit = Number(/(\d+) fit/u.exec(error.message)?.[1])
    expect(error.message).toMatch(/^bar: rows has 2,000 items/u)
    expect(draws("bar", { rows: rows.slice(0, fit), focus: "" })).toBe(true)
    expect(() => block("bar", { rows: rows.slice(0, fit + 1), focus: "" }, deck)).toThrow(BlockPropertyError)
  })
})

describe("a list past the most items its prop holds", () => {
  it("names the prop, its count and the most it holds", () => {
    const rows = Array.from({ length: 500 }, (_, at) => [`Order ${String(at + 1)}`, `Customer ${String(at + 1)}`])
    const error = refusal("table", { rows })
    expect(error.field).toBe("rows")
    expect(error.message).toBe(
      "table: rows has 500 items, and it holds at most 64. rows must be rows of text cells, the header first",
    )
  })

  it("states the same most for any count past it, and that most draws", () => {
    const table = (count: number) => [
      ["Order", "Customer"],
      ...Array.from({ length: count - 1 }, (_, at) => [`Order ${String(at + 1)}`, `Customer ${String(at + 1)}`]),
    ]
    const most = (count: number) => /holds at most (\d+)/u.exec(refusal("table", { rows: table(count) }).message)?.[1]
    expect([most(65), most(101), most(500)]).toEqual(["64", "64", "64"])
    expect(refusal("table", { rows: table(64) }).field).toBe("box")
  })

  it("claims no count when an item is wrong", () => {
    const rows = Array.from({ length: 30 }, (_, at) =>
      at === 20 ? ["Order", "Customer", "Amount"] : [`Order ${String(at + 1)}`, "Customer"],
    )
    expect(refusal("table", { rows }).message).not.toMatch(/holds at most/u)
  })
})
