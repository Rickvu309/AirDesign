import { readFileSync } from "node:fs"
import type * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { blockDefinitions } from "./catalog/index.js"
import { checkoutSample } from "./blocks/explain/request-path/sample.js"
import { block, blocks, formats, style } from "./index.js"
import { labelledWords } from "./families/labels/index.js"
import {
  abbreviationsIn,
  inAuthorCasing,
  isAbbreviation,
  parseAllowlist,
  scopeNote,
  spelledOut,
  unexplained,
  unshouted,
} from "./testing/abbreviations.js"

const { theme } = style("consulting")!
const size = formats[0]!.size
const allowed = parseAllowlist(
  JSON.parse(readFileSync(new URL("../files/abbreviations.json", import.meta.url), "utf8")),
)

const charsIn = (text: unknown): string[] =>
  typeof text === "string"
    ? [text]
    : typeof text !== "object" || text === null
      ? []
      : "chars" in text && typeof text.chars === "string"
        ? [text.chars]
        : Object.values(text).flatMap(charsIn)

const anyId = new Proxy({}, { get: () => "n:0" })

const drawnText = (node: doom.TreeNode, lines: boolean): string[] => [
  ...charsIn(
    ((typeof node.props === "function" ? (lines ? node.props(anyId) : {}) : node.props) as { text?: unknown })?.text,
  ).filter(Boolean),
  ...((node.children ?? []) as doom.TreeNode[]).flatMap((child) => drawnText(child, lines)),
]

type Kind = Parameters<typeof inAuthorCasing>[1][number]

const isKind = (value: unknown): value is Omit<Kind, "does"> & { readonly does?: string } =>
  typeof value === "object" &&
  value !== null &&
  ["name", "type", "technology"].every((key) => typeof (value as Record<string, unknown>)[key] === "string")

const sampled = (name: string): readonly Kind[] =>
  name === "request-path" ? [...checkoutSample.standard.elements, ...checkoutSample.wide.elements] : []

const partsOf = (name: string, props: object) => [
  ...sampled(name),
  ...Object.values({
    ...Object.fromEntries(
      Object.entries(blockDefinitions.get(name)!.props).map(([key, { default: value }]) => [key, value]),
    ),
    ...props,
  }).flatMap((value) =>
    Array.isArray(value)
      ? value
          .map((item) => ({ type: "Container", technology: "", ...item }))
          .filter(isKind)
          .map((part) => ({ ...part, does: part.does ?? "" }))
      : [],
  ),
]

const sampleText = (name: string, props: object = {}, lines = false) =>
  unshouted(
    inAuthorCasing(drawnText(block(name, props, { theme, size }), lines).join("\n"), partsOf(name, props)),
    JSON.stringify([blockDefinitions.get(name), props]),
  )

const fix = (name: string, word: string) =>
  `${name} draws ${word} without spelling it out once. Spell it out once, e.g. 'Virtual private cloud (VPC)', ` +
  `or add ${word} to packages/taste/files/abbreviations.json with the merged block whose two verdicts accepted it.` +
  scopeNote(allowed, word)

const architecture = blocks()
  .map(({ name }) => name)
  .filter((name) => blockDefinitions.get(name)!.family === "architecture-diagrams")

describe("an architecture diagram sample", () => {
  it.each(architecture)("%s spells out each abbreviation once or lists it in abbreviations.json", (name) => {
    expect(unexplained(sampleText(name), allowed, name).map((word) => fix(name, word))).toEqual([])
  })

  it("lists only terms that a sample still draws", () => {
    const drawn = new Set(
      architecture.flatMap((name) => sampleText(name, {}, true).match(/[A-Za-z][A-Za-z0-9]*/g) ?? []),
    )
    expect(Object.keys(allowed).filter((term) => !drawn.has(term))).toEqual([])
  })

  it("scopes a term only to blocks that still draw it", () => {
    const words = (name: string) => new Set(sampleText(name, {}, true).match(/[A-Za-z][A-Za-z0-9]*/g) ?? [])
    const stale = Object.entries(allowed).flatMap(([term, entry]) =>
      entry.scope === "blocks"
        ? entry.blocks
            .filter((name) => !architecture.includes(name) || !words(name).has(term))
            .map((name) => `${term}: ${name}`)
        : [],
    )
    expect(stale).toEqual([])
  })

  it("shows the kind and technology in author casing for parts that leave out does", () => {
    const elements = (
      (blockDefinitions.get("tenancy-model")!.props as Record<string, { default: unknown }>).elements!
        .default as readonly Record<string, string>[]
    ).map(({ does = "", ...part }) => (does === "" ? part : { ...part, does }))
    const text = sampleText("tenancy-model", { elements })
    expect(text).toContain("Database")
    expect(text).toContain("Aurora")
    expect(text).not.toContain("DATABASE")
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
    expect(unexplained(text, allowed, "threat-model")).toEqual(["VPC", "DB", "TLS"])
    expect(unexplained(text, {}, "threat-model")).toEqual(["VPC", "API", "DB", "TLS"])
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
    expect(unexplained(text, {}, "any")).toEqual(["API", "AWS"])
    expect(unexplained(text, { AWS: { scope: "everywhere", reason: "the vendor's name" } }, "any")).toEqual(["API"])
  })

  it("lets a scoped term through inside its blocks and refuses it outside them", () => {
    const scoped = parseAllowlist({ EC2: { reason: "judged before", blocks: ["high-availability"] } })
    expect(unexplained("Web EC2", scoped, "high-availability")).toEqual([])
    expect(unexplained("Web EC2", scoped, "request-path")).toEqual(["EC2"])
    expect(scopeNote(scoped, "EC2")).toBe(" EC2 is allowlisted only for high-availability.")
    expect(scopeNote(scoped, "API")).toBe("")
  })

  it("reads a plain string as allowed everywhere and refuses a malformed entry", () => {
    const parsed = parseAllowlist({ AWS: "the vendor's name" })
    expect(unexplained("AWS Lambda", parsed, "request-path")).toEqual([])
    expect(() => parseAllowlist({ EC2: { reason: "judged before" } })).toThrow("EC2")
    expect(() => parseAllowlist({ EC2: { reason: "judged before", blocks: [] } })).toThrow("EC2")
  })

  it("reads a capitalised word in the casing its block writes it", () => {
    const drawn = unshouted(
      "SERVICE, API GATEWAY\nOrders",
      '{"guidance":"Each Service selects Pods; an API gateway fronts it"}',
    )
    expect(abbreviationsIn(drawn)).toEqual(["API"])
  })

  it("reads a labelled card's kind line in the author's casing, so plain words pass and real abbreviations do not", () => {
    const workload = { name: "Checkout service", type: "Workload", technology: "Go", does: "", icon: "tech/go" }
    const gateway = { name: "Edge", type: "API gateway", technology: "Kong", does: "", icon: "" }
    const text = [workload, gateway].map((part) => `${labelledWords(part).context}\n${part.name}`).join("\n")
    expect(unexplained(text, {}, "any")).toEqual(["WORKLOAD", "GO", "API", "GATEWAY", "KONG"])
    expect(unexplained(inAuthorCasing(text, [workload, gateway]), {}, "any")).toEqual(["API"])
  })
})
