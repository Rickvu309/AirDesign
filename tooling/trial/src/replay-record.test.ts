import "./test-home.ts"
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { scratchDir } from "./fixture.ts"
import { readRecorded, recordedOf } from "./replay-record.ts"

const use = (id: string, name: string, input: unknown) =>
  JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", id, name, input }] } })

const answer = (id: string, content: unknown) =>
  JSON.stringify({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: id, content }] } })

const transcript = [
  JSON.stringify({ type: "system", subtype: "init" }),
  use("1", "mcp__airdesign__airdesign_execute", { script: 'createDeck({ name: "Q3" })' }),
  answer("1", JSON.stringify({ ok: true, deck: "d1", rev: 1, slides: ["s:3"], style: "house" })),
  use("2", "Read", { file: "notes.md" }),
  answer("2", "words the model read"),
  use("3", "mcp__airdesign__airdesign_execute", { deck: "d1", script: 'insert({ parent: "s:3" })' }),
  answer("3", JSON.stringify({ ok: true, deck: "d1", rev: 2, runId: "rabcdefghijk", note: "made mabcdefghijk:1" })),
  use("4", "mcp__airdesign__airdesign_execute", { deck: "d1", script: "screenshot()" }),
  answer("4", [
    { type: "image", source: { data: "/9j/" } },
    { type: "text", text: JSON.stringify({ ok: false, refusal: "field" }) },
  ]),
  "not json",
].join("\n")

describe("reading a transcript's AirDesign calls", () => {
  it("keeps each AirDesign call with what its answer said, and nothing the model wrote between", () => {
    const recorded = recordedOf("brief", transcript)
    expect(recorded.calls).toEqual([
      {
        tool: "execute",
        input: { script: 'createDeck({ name: "Q3" })' },
        ok: true,
        rev: 1,
        deck: "d1",
        slides: ["s:3"],
        style: "house",
      },
      {
        tool: "execute",
        input: { deck: "d1", script: 'insert({ parent: "s:3" })' },
        ok: true,
        rev: 2,
        deck: "d1",
        runId: "rabcdefghijk",
      },
      { tool: "execute", input: { deck: "d1", script: "screenshot()" }, ok: false },
    ])
    expect(recorded.firstSeen).toEqual({ mabcdefghijk: 1 })
    expect(JSON.stringify(recorded)).not.toContain("words the model read")
  })

  it("finds transcripts and saved calls under a folder, through links, by stable names", () => {
    const root = scratchDir("replay-record-")
    const trial = path.join(root, "store", "runs", "02-column-main", "1")
    mkdirSync(trial, { recursive: true })
    writeFileSync(path.join(trial, "transcript.jsonl"), transcript)
    mkdirSync(path.join(root, "pick"))
    symlinkSync(path.join(root, "store"), path.join(root, "pick", "store"))
    writeFileSync(path.join(root, "pick", "figures.calls.json"), JSON.stringify(recordedOf("x", transcript)))
    expect(readRecorded(path.join(root, "pick")).map((each) => each.name)).toEqual([
      "figures",
      "store/runs/02-column-main/1",
    ])
  })
})
