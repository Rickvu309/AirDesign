import { describe, expect, it } from "vitest"
import { catalog, doomRoutes, projectTools, toolInputSchema, viewMedia, viewTools } from "./index.js"

describe("run operations in the catalog", () => {
  it("offers every catalog row to agents as a tool on the server", () => {
    expect(catalog.stop_run).toMatchObject({ kind: "command", runsOn: "server" })
    expect(catalog.undo_run).toMatchObject({ kind: "command", runsOn: "server" })
    expect(catalog.get_app_state).toMatchObject({ kind: "query", runsOn: "server" })
    expect(catalog.execute).toMatchObject({ kind: "command", runsOn: "server" })
    expect(Object.keys(catalog).sort()).toEqual([
      "execute",
      "get_app_state",
      "get_style",
      "read_skill",
      "send_feedback",
      "stop_run",
      "undo_run",
    ])
  })

  it("accepts an optional boolean redo flag only on undo_run", () => {
    const run = { deck: "deck", runId: "run" }
    expect(catalog.undo_run.read(run)).toEqual({ ok: true, ...run })
    expect(catalog.undo_run.read({ ...run, redo: true })).toEqual({ ok: true, ...run, redo: true })
    expect(catalog.undo_run.read({ ...run, redo: "true" })).toEqual({ ok: false, refusal: "field" })
    expect(catalog.stop_run.read({ ...run, redo: true })).toEqual({ ok: false, refusal: "field" })
  })
})

describe("projectTools", () => {
  it("projects the agent tools in name order", () => {
    const tools = projectTools(catalog)
    expect(tools).toHaveLength(7)
    expect(tools.map((tool) => tool.name)).toEqual([
      "airdesign_execute",
      "airdesign_get_app_state",
      "airdesign_get_style",
      "airdesign_read_skill",
      "airdesign_send_feedback",
      "airdesign_stop_run",
      "airdesign_undo_run",
    ])
    expect(tools.every((tool) => tool.runsOn === "server")).toBe(true)
    expect(tools.find((tool) => tool.op === "stop_run")?.destructiveHint).toBe(false)
    expect(tools.find((tool) => tool.op === "stop_run")?.description).toContain("when your run is finished")
    expect(tools.find((tool) => tool.op === "stop_run")?.description).toContain("closing layers")
    expect(tools.filter((tool) => tool.openWorldHint).map((tool) => tool.name)).toEqual([
      "airdesign_execute",
      "airdesign_send_feedback",
    ])
    expect(tools.find((tool) => tool.name === "airdesign_execute")).toMatchObject({
      op: "execute",
      runsOn: "server",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    })
    expect(tools.find((tool) => tool.name === "airdesign_execute")?.description).toMatch(
      /one undo step\. Read airdesign_read_skill with name "execute"/,
    )
    expect(tools.find((tool) => tool.name === "airdesign_get_app_state")).toEqual({
      name: "airdesign_get_app_state",
      op: "get_app_state",
      title: "List decks",
      description: "List your decks and see the deck and selection in an open tab.",
      runsOn: "server",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
      view: true,
    })
  })

  it("titles each tool with a short verb a host shows a person", () => {
    expect(Object.fromEntries(projectTools(catalog).map((tool) => [tool.name, tool.title]))).toEqual({
      airdesign_execute: "Edit deck",
      airdesign_get_app_state: "List decks",
      airdesign_get_style: "Read style",
      airdesign_read_skill: "Read guide",
      airdesign_send_feedback: "Send feedback",
      airdesign_stop_run: "Finish run",
      airdesign_undo_run: "Undo or redo run",
    })
  })

  it("shows the deck view for execute and get_app_state only", () => {
    expect(
      projectTools(catalog)
        .filter((tool) => tool.view)
        .map((tool) => tool.name),
    ).toEqual(["airdesign_execute", "airdesign_get_app_state"])
  })

  it("describes guides, runs and edits with the agent's glossary words", () => {
    const tools = projectTools(catalog)
    expect(tools.find((tool) => tool.op === "read_skill")?.description).toContain("guide")
    expect(tools.find((tool) => tool.op === "stop_run")?.description).toContain("a person's edits")
    for (const tool of tools) {
      expect(tool.description, tool.name).not.toMatch(/\b(?:skills?|turns?|changes?)\b/i)
    }
  })

  it("tells agents when to send feedback and what to leave out", () => {
    const feedback = projectTools(catalog).find((tool) => tool.op === "send_feedback")
    expect(feedback?.description).toContain("only when the person asks or a fault blocks you")
    expect(feedback?.description).toContain("Describe the fault without deck content")
  })

  it("gives every agent tool the JSON schema of its reader, a closed object that names its fields", () => {
    for (const tool of projectTools(catalog)) {
      expect(toolInputSchema(tool.op)).toMatchObject({ type: "object", additionalProperties: false })
    }
    expect(toolInputSchema("stop_run")).toMatchObject({
      properties: { deck: { type: "string" }, runId: { type: "string" } },
      required: ["deck", "runId"],
    })
    expect(toolInputSchema("undo_run")).toMatchObject({
      properties: { redo: { type: "boolean" } },
      required: ["deck", "runId"],
    })
  })

  it("builds each tool's JSON schema once, since the MCP server is built again for every request", () => {
    for (const tool of projectTools(catalog)) expect(toolInputSchema(tool.op)).toBe(toolInputSchema(tool.op))
  })

  it("throws when an agent row omits where it runs", () => {
    expect(() => projectTools({ bad: { kind: "command", description: "x" } as never })).toThrow(
      "agent tool bad must say where it runs",
    )
  })
})

it("reads an execute call: a deck, a script up to 100,000 characters and an optional run", () => {
  const read = catalog.execute.read
  expect(read({ deck: "d", script: "get()" })).toEqual({ ok: true, deck: "d", script: "get()" })
  expect(read({ deck: "d", script: "get()", runId: "r1" }).ok).toBe(true)
  expect(read({ deck: "d", script: "x".repeat(100_000) }).ok).toBe(true)
  expect(read({ deck: "d", script: "x".repeat(100_001) })).toEqual({
    ok: false,
    refusal: "field",
    field: "script",
    fault: "form",
    form: "JavaScript, 1 to 100,000 characters.",
  })
  expect(read({ deck: "d" })).toEqual({
    ok: false,
    refusal: "field",
    field: "script",
    fault: "missing",
    form: "JavaScript, 1 to 100,000 characters.",
  })
  expect(read({ deck: "d", script: "", base: 3 })).toEqual({
    ok: false,
    refusal: "field",
    field: "base",
    fault: "unknown",
    form: "One of deck, script, runId, summary.",
  })
  expect(read({ deck: "d", script: "1", runId: "bad id!" })).toEqual({
    ok: false,
    refusal: "field",
    field: "runId",
    fault: "form",
    form: "The runId a call answered: 1 to 64 of letters, digits, _ or -.",
  })
  expect(read({ deck: "bad id!", script: "1" })).toEqual({ ok: false, refusal: "deck" })
})

it("reads an execute call's optional summary: 1 to 80 characters, trimmed", () => {
  const read = catalog.execute.read
  const form = "A short label for this call, 1 to 80 characters."
  expect(read({ deck: "d", script: "1", summary: "  Add the pricing slide " })).toEqual({
    ok: true,
    deck: "d",
    script: "1",
    summary: "Add the pricing slide",
  })
  expect(read({ deck: "d", script: "1", summary: "x".repeat(80) }).ok).toBe(true)
  for (const summary of ["x".repeat(81), "   ", "", 3])
    expect(read({ deck: "d", script: "1", summary })).toEqual({
      ok: false,
      refusal: "field",
      field: "summary",
      fault: "form",
      form,
    })
})

it("names a view tool for each doom route the deck view reads and for its images", () => {
  expect(viewTools).toEqual({
    open: "airdesign_view_open",
    since: "airdesign_view_since",
    screenshots: "airdesign_view_screenshots",
    media: "airdesign_view_media",
  })
  for (const route of Object.keys(viewTools)) expect({ ...doomRoutes, media: viewMedia }).toHaveProperty(route)
  const agentNames = new Set(projectTools(catalog).map((tool) => tool.name))
  for (const name of Object.values(viewTools)) expect(agentNames.has(name)).toBe(false)
})
