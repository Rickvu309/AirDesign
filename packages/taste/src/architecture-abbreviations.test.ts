import { readFileSync } from "node:fs"
import type * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { blockDefinitions } from "./blocks/index.js"
import { block, blocks, formats, style } from "./index.js"
import { abbreviationsIn, isAbbreviation, spelledOut, unexplained } from "./testing/abbreviations.js"

const { theme } = style("consulting")!
const size = formats[0]!.size
const allowed: Record<string, string> = JSON.parse(
  readFileSync(new URL("../files/abbreviations.json", import.meta.url), "utf8"),
)

const drawnText = (node: doom.TreeNode): string[] => {
  const own = (node.props as { text?: { chars?: string } | string }).text
  const chars = typeof own === "string" ? own : own?.chars
  return [...(chars ? [chars] : []), ...((node.children ?? []) as doom.TreeNode[]).flatMap(drawnText)]
}

const sampleText = (name: string, props: object = {}) => drawnText(block(name, props, { theme, size })).join("\n")

const fix = (name: string, word: string) =>
  `${name} draws ${word} without spelling it out once. Spell it out once, e.g. 'Virtual private cloud (VPC)', ` +
  `or add ${word} to packages/taste/files/abbreviations.json with the merged block whose two verdicts accepted it.`

const architecture = blocks()
  .map(({ name }) => name)
  .filter((name) => blockDefinitions.get(name)!.family === "architecture-diagrams")

describe("an architecture diagram sample", () => {
  it.each(architecture)("%s spells out each abbreviation once or lists it in abbreviations.json", (name) => {
    expect(unexplained(sampleText(name), allowed).map((word) => fix(name, word))).toEqual([])
  })

  it("lists only terms that a sample still draws", () => {
    const drawn = new Set(architecture.flatMap((name) => sampleText(name).match(/[A-Za-z][A-Za-z0-9]*/g) ?? []))
    expect(Object.keys(allowed).filter((term) => !drawn.has(term))).toEqual([])
  })

  it("fails a threat-model drawn with the abbreviations it had before they were spelled out", () => {
    const text = sampleText("threat-model", {
      zones: [{ name: "Internet" }, { name: "Shop VPC" }],
      elements: [
        { name: "Shopper", type: "entity", zone: "Internet" },
        { name: "Orders API", type: "process", zone: "Shop VPC", number: "1.0" },
        { name: "Orders DB", type: "store", zone: "Shop VPC" },
      ],
      links: [
        { from: "Shopper", to: "Orders API", says: "TLS request" },
        { from: "Orders API", to: "Orders DB", says: "Order row" },
      ],
      threats: [{ on: "TLS request", kind: "tampering", says: "Edited in transit" }],
    })
    expect(unexplained(text, allowed)).toEqual(["VPC", "TLS"])
    expect(unexplained(text, {})).toEqual(["VPC", "API", "DB", "TLS"])
  })
})

describe("the abbreviation finder", () => {
  it.each(["VPC", "OTLP", "S3", "EC2", "ID", "p99", "p95", "PromQL", "mTLS", "gRPC", "IoT", "OAuth", "PostgreSQL"])(
    "finds %s",
    (word) => expect(isAbbreviation(word)).toBe(true),
  )

  it.each(["Orders", "Shop", "A", "a", "x1y", "CloudFront", "PaymentSession", "CardToken", "Checkout", "iPad", "The"])(
    "passes over %s",
    (word) => expect(isAbbreviation(word)).toBe(false),
  )

  it("leaves version numbers alone", () => {
    expect(abbreviationsIn("Released as v26.12.1 after v2.0; build v26")).toEqual(["v26"])
  })

  it("reads a sentence once per abbreviation", () => {
    expect(abbreviationsIn("Orders API calls the API over TLS; p99 under 200 ms; ports 8080")).toEqual([
      "API",
      "TLS",
      "p99",
    ])
  })

  it("accepts words then the abbreviation in brackets", () => {
    expect(spelledOut("Virtual private cloud (VPC)\nShop VPC", "VPC")).toBe(true)
    expect(spelledOut("Content delivery network (CDN)", "CDN")).toBe(true)
  })

  it("accepts the abbreviation then words in brackets", () => {
    expect(spelledOut("OTLP (OpenTelemetry protocol)", "OTLP")).toBe(true)
  })

  it("does not accept a bare use, another term's brackets or a partial match", () => {
    expect(spelledOut("Shop VPC", "VPC")).toBe(false)
    expect(spelledOut("Virtual private cloud (VPCs)", "VPC")).toBe(false)
    expect(spelledOut("Virtual private cloud (VPC)", "PC")).toBe(false)
    expect(spelledOut("Region (EU)", "API")).toBe(false)
  })

  it("lists the abbreviations a text leaves unexplained, and none an allowlist entry covers", () => {
    const text = "Orders API\nVirtual private cloud (VPC)\nShop VPC\nAWS Lambda"
    expect(unexplained(text, {})).toEqual(["API", "AWS"])
    expect(unexplained(text, { AWS: "the vendor's name" })).toEqual(["API"])
  })
})
