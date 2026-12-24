import { describe, expect, it } from "vitest"

import { readCreateDeck } from "./create-wire.js"
import { readTemplateAsk, readTemplatesAsk } from "./template-script-wire.js"

describe("templates() fields", () => {
  it("reads a query, a scope and a limit, all optional", () => {
    expect(readTemplatesAsk({})).toEqual({ ok: true })
    expect(readTemplatesAsk({ query: " pitch ", scope: "all", limit: 5 })).toEqual({
      ok: true,
      query: "pitch",
      scope: "all",
      limit: 5,
    })
  })

  it("names the field that is off and its form", () => {
    expect(readTemplatesAsk({ scope: "everyone" })).toMatchObject({ refusal: "field", field: "scope", fault: "form" })
    expect(readTemplatesAsk({ limit: 21 })).toMatchObject({ refusal: "field", field: "limit", fault: "form" })
    expect(readTemplatesAsk({ query: "" })).toMatchObject({ refusal: "field", field: "query" })
    expect(readTemplatesAsk({ owner: "me" })).toMatchObject({ refusal: "field", field: "owner", fault: "unknown" })
  })
})

describe("template() fields", () => {
  it("takes one id", () => {
    expect(readTemplateAsk({ id: "tabc123" })).toEqual({ ok: true, id: "tabc123" })
    expect(readTemplateAsk({})).toMatchObject({ refusal: "field", field: "id", fault: "missing" })
    expect(readTemplateAsk({ id: "../t" })).toMatchObject({ refusal: "field", field: "id", fault: "form" })
  })
})

describe("createDeck with a template", () => {
  it("takes a template and a name", () => {
    expect(readCreateDeck({ template: "tabc123", name: "Acme pitch" })).toMatchObject({
      ok: true,
      template: "tabc123",
      name: "Acme pitch",
    })
  })

  it("refuses a style or a format beside a template", () => {
    expect(readCreateDeck({ template: "tabc123", style: "neutral" })).toMatchObject({
      refusal: "field",
      field: "style",
    })
    expect(readCreateDeck({ template: "tabc123", format: "wide" })).toMatchObject({
      refusal: "field",
      field: "format",
    })
  })
})

describe("createDeck from a file", () => {
  it("takes a file id and a name", () => {
    expect(readCreateDeck({ from: "d123", name: "Hush One, Feed 1440x1800" })).toEqual({
      ok: true,
      from: "d123",
      name: "Hush One, Feed 1440x1800",
    })
    expect(readCreateDeck({ from: "../d" })).toMatchObject({ refusal: "field", field: "from", fault: "form" })
  })

  it.each([
    ["product", { product: "page" }],
    ["style", { style: "neutral" }],
    ["format", { format: "wide" }],
    ["size", { size: { w: 1080, h: 1350 } }],
    ["template", { template: "tabc123" }],
  ])("refuses a %s beside a file", (field, more) => {
    expect(readCreateDeck({ from: "d123", ...more })).toMatchObject({
      refusal: "field",
      field,
      note: expect.stringContaining("without product, style, format, size or template"),
    })
  })
})
