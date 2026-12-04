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
