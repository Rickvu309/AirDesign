import { describe, expect, it } from "vitest"
import { stageLayout } from "./stage-room.js"
import type { ZoneLink } from "../zones/index.js"
import { kitFor } from "../../parts/index.js"
import { styles } from "../../variables/index.js"
import { formats, variablesOf } from "../../variables/index.js"

const parts = [
  { name: "Orders", layer: "Collect", lane: "Primary" },
  { name: "Returns", layer: "Collect", lane: "Secondary" },
  { name: "Check schema", layer: "Clean", lane: "Primary" },
  { name: "Check keys", layer: "Clean", lane: "Secondary" },
  { name: "Order facts", layer: "Serve", lane: "Primary" },
].map((part) => ({ ...part, type: "Service", technology: "Glue", does: "Checks rows" }))

const link = (from: string, to: string, says = "Reads rows"): ZoneLink => ({ from, to, says, over: "SQL" })

const { theme } = styles[0]!
const { size } = formats[0]!
const kit = kitFor({ name: "stage-fixture" }, { theme, variables: variablesOf(theme, size) })
const refuse = (field: string, note: string): never => {
  throw new Error(`${field}: ${note}`)
}
const drawing = (links: readonly ZoneLink[]) => stageLayout({ parts, links, refuse, beside: true }, kit)
const refusal = (links: readonly ZoneLink[]) => {
  try {
    drawing(links)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error("Expected the lane to refuse")
}
const within = (text: string, most: number) => text.slice(0, text.lastIndexOf(" ", most + 1)).trim()

describe("lane limits", () => {
  it("names the characters a lane holds for says, and a label that long lands", () => {
    const says = "Reads every returned order line"
    const note = refusal([link("Orders", "Check schema"), link("Returns", "Check schema", says)])
    const [, most] =
      /shorten "Reads every returned order line" on Returns to Check schema to (\d+) characters or fewer for this lane, in two words or more/.exec(
        note,
      ) ?? []
    expect(Number(most)).toBeGreaterThanOrEqual("Reads every".length)
    expect(() =>
      drawing([link("Orders", "Check schema"), link("Returns", "Check schema", within(says, Number(most)))]),
    ).not.toThrow()
  })

  it("names over when the protocol alone fills the lane", () => {
    const wide = { ...link("Returns", "Check schema"), over: "PostgreSQL logical replication" }
    const note = refusal([link("Orders", "Check schema"), wide])
    const [, most] =
      /shorten over "PostgreSQL logical replication" on Returns to Check schema to (\d+) characters or fewer for this lane/.exec(
        note,
      ) ?? []
    expect(Number(most)).toBeGreaterThan(0)
    expect(() =>
      drawing([link("Orders", "Check schema"), { ...wide, over: wide.over.slice(0, Number(most)).trim() }]),
    ).not.toThrow()
  })

  it("names every link in the lane that does not fit, so one retry fixes them all", () => {
    const says = "Reads every returned order line"
    const note = refusal([link("Orders", "Check schema", says), link("Returns", "Check keys", says)])
    expect(note).toMatch(/on Orders to Check schema to \d+ characters/)
    expect(note).toMatch(/on Returns to Check keys to \d+ characters/)
  })
})
