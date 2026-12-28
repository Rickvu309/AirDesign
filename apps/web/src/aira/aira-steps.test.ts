import { catalog, projectTools } from "@airdesign/catalog"
import { describe, expect, it } from "vitest"
import type { AiraStep, ToolState } from "@/aira/aira-loop"
import {
  changedHere,
  pieceKeys,
  refusedLast,
  remainingSteps,
  replyPieces,
  shownSteps,
  stepLine,
} from "@/aira/aira-steps"
import { airaRefusalWords } from "@/copy/aira-copy"

function tool(name: string, state: ToolState, id = name): AiraStep {
  return { kind: "tool", id, name, state }
}

const states: readonly ToolState[] = ["working", "done", "refused", "stopped"]

describe("stepLine", () => {
  it("says what each catalog tool did in plain words, never its internal name", () => {
    for (const { name } of projectTools(catalog)) {
      for (const state of states) {
        const line = stepLine("deck", name, state)
        if (line === null) continue
        expect(line).not.toContain("airdesign")
        expect(line).not.toContain("_")
        expect(line).toMatch(/^[A-Z]/)
      }
    }
  })

  it("writes a running step in the present tense and a finished one in the past", () => {
    expect(stepLine("deck", "airdesign_execute", "working")).toBe("Working on slides")
    expect(stepLine("deck", "airdesign_execute", "done")).toBe("Worked on slides")
    expect(stepLine("deck", "airdesign_execute", "working")).toBe("Working on slides")
    expect(stepLine("deck", "airdesign_execute", "done")).toBe("Worked on slides")
  })

  it("says a refused step could not be done and a stopped step was stopped", () => {
    expect(stepLine("deck", "airdesign_execute", "refused")).toBe("Couldn't change slides")
    expect(stepLine("deck", "airdesign_execute", "stopped")).toBe("Stopped working on slides")
  })

  it("gives every tool Aira can call its own words in each state", () => {
    for (const { name } of projectTools(catalog)) {
      if (name === "airdesign_stop_run") continue
      const said = states.map((state) => stepLine("deck", name, state))
      expect(new Set(said).size, name).toBe(states.length)
      expect(said, name).not.toContain(stepLine("deck", "airdesign_future_tool", "done"))
    }
  })

  it("says a refused tool Aira does not know could not finish its step", () => {
    expect(stepLine("deck", "airdesign_future_tool", "refused")).toBe("Couldn't finish a step")
  })

  it("hides the call that only ends Aira's turn", () => {
    expect(stepLine("deck", "airdesign_stop_run", "done")).toBeNull()
  })

  it("says a working or finished step by the summary Aira gave it, with a capital first letter", () => {
    expect(stepLine("deck", "airdesign_execute", "working", "Add the pricing slide")).toBe("Add the pricing slide")
    expect(stepLine("deck", "airdesign_execute", "done", "add the pricing slide")).toBe("Add the pricing slide")
    expect(stepLine("deck", "airdesign_execute", "done", " ")).toBe("Worked on slides")
  })

  it("keeps plain refused and stopped words when the step has a summary", () => {
    expect(stepLine("deck", "airdesign_execute", "refused", "Add the pricing slide")).toBe("Couldn't change slides")
    expect(stepLine("deck", "airdesign_execute", "stopped", "Add the pricing slide")).toBe("Stopped working on slides")
    expect(stepLine("deck", "airdesign_stop_run", "done", "Stop")).toBeNull()
  })

  it("names a tool it does not know by what it touched, not by its id", () => {
    expect(stepLine("deck", "airdesign_future_tool", "done")).toBe("Worked on the deck")
    expect(stepLine("deck", "airdesign_future_tool", "working")).toBe("Working on the deck")
  })
})

describe("replyPieces", () => {
  it("keeps text where it streamed and folds each run of tool calls into one row", () => {
    const pieces = replyPieces("deck", [
      { kind: "text", text: "I will change the title." },
      tool("airdesign_execute", "done"),
      { kind: "text", text: "The title now reads Hello." },
    ])
    expect(pieces).toEqual([
      { kind: "text", text: "I will change the title." },
      {
        kind: "steps",
        finished: [{ id: "airdesign_execute", text: "Worked on slides", state: "done" }],
        failed: [],
      },
      { kind: "text", text: "The title now reads Hello." },
    ])
  })

  it("counts every finished call and keeps each one's words for when the count opens", () => {
    const summed = (id: string, summary: string): AiraStep => ({
      kind: "tool",
      id,
      name: "airdesign_execute",
      state: "done",
      summary,
    })
    const [row] = replyPieces("deck", [summed("a", "Add the pricing slide"), summed("b", "KPI row on slide 2")])
    expect(row).toMatchObject({
      finished: [{ text: "Add the pricing slide" }, { text: "KPI row on slide 2" }],
      failed: [],
    })
  })

  it("shows only the first running step beside the count, never the calls queued behind it", () => {
    const [row] = replyPieces("deck", [
      tool("airdesign_execute", "done", "a"),
      tool("airdesign_execute", "working", "b"),
      tool("airdesign_get_style", "working", "c"),
    ])
    expect(row).toEqual({
      kind: "steps",
      finished: [{ id: "a", text: "Worked on slides", state: "done" }],
      failed: [],
      running: { id: "b", text: "Working on slides", state: "working" },
    })
  })

  it("keeps a refused step in view with each of its reasons once", () => {
    const refused = (id: string, refusal: string): AiraStep => ({
      kind: "tool",
      id,
      name: "airdesign_execute",
      state: "refused",
      refusal,
    })
    const [row] = replyPieces("deck", [
      refused("a", "person-protected"),
      refused("b", "person-protected"),
      refused("c", "stale"),
    ])
    expect(row).toMatchObject({
      finished: [],
      failed: [
        {
          text: "Couldn't change slides",
          state: "refused",
          reasons: [airaRefusalWords.deck["person-protected"], airaRefusalWords.deck.stale],
        },
      ],
    })
    expect(airaRefusalWords.deck["person-protected"]).toBe(
      "You edited that layer while Aira was working, so Aira left it as you made it.",
    )
  })

  it("gives no reason for a refusal it has no words for, and none for a stopped step", () => {
    const [row] = replyPieces("deck", [
      { kind: "tool", id: "a", name: "airdesign_execute", state: "refused", refusal: "future" },
      { kind: "tool", id: "b", name: "airdesign_execute", state: "stopped" },
    ])
    expect(row).toMatchObject({
      failed: [
        { state: "refused", reasons: [] },
        { state: "stopped", reasons: [] },
      ],
    })
  })

  it("writes every refusal reason as one plain sentence or two, with no internal names", () => {
    for (const [code, words] of Object.values(airaRefusalWords).flatMap(Object.entries<string>)) {
      expect(words, code).toMatch(/^[A-Z].*\.$/)
      expect(words, code).not.toMatch(/airdesign_|runId|_/)
    }
  })

  it("keeps a retried attempt's words apart from the earlier attempt's", () => {
    expect(
      replyPieces("deck", [{ kind: "text", text: "Done." }, { kind: "retry" }, { kind: "text", text: "Ok." }]),
    ).toEqual([
      { kind: "text", text: "Done." },
      { kind: "text", text: "Ok." },
    ])
  })

  it("leaves out the turn-ending call without splitting the row around it", () => {
    const pieces = replyPieces("deck", [
      tool("airdesign_execute", "done"),
      tool("airdesign_stop_run", "done"),
      tool("airdesign_get_app_state", "done"),
    ])
    expect(pieces).toHaveLength(1)
    expect(pieces[0]).toMatchObject({ finished: [{ text: "Worked on slides" }, { text: "Listed your files" }] })
    expect(JSON.stringify(pieces)).not.toContain("stop")
  })

  it("shows nothing for a reply that only ended the turn", () => {
    expect(replyPieces("deck", [tool("airdesign_stop_run", "done")])).toEqual([])
  })
})

describe("recovered refusals", () => {
  const refused = (id: string, refusal = "run-fenced"): AiraStep => ({
    kind: "tool",
    id,
    name: "airdesign_execute",
    state: "refused",
    refusal,
  })

  it("does not call a reply failed when a later call of the same tool landed", () => {
    expect(refusedLast([refused("a"), tool("airdesign_execute", "done", "b")])).toBe(false)
  })

  it("calls a reply failed when the refusal came after the last landed call", () => {
    expect(refusedLast([tool("airdesign_execute", "done", "a"), refused("b")])).toBe(true)
  })

  it("calls a reply failed when only a different tool landed after the refusal", () => {
    expect(refusedLast([refused("a"), tool("airdesign_get_style", "done", "b")])).toBe(true)
  })

  it("hides a refusal once a later call recovered it, with its reason", () => {
    const steps = remainingSteps([refused("a", "stale"), tool("airdesign_execute", "done", "b")])
    const [row] = replyPieces("deck", steps)
    expect(row).toMatchObject({ kind: "steps", failed: [] })
    expect(JSON.stringify(row)).not.toContain(airaRefusalWords.deck.stale)
  })

  it("keeps a refusal to itself while Aira can still repair it, and tells it when the reply is over", () => {
    const steps = [tool("airdesign_execute", "done", "a"), refused("b", "field")]
    expect(shownSteps({ steps, end: "working" })).toEqual([steps[0]])
    expect(shownSteps({ steps, end: "done" })).toEqual(steps)
    const asking: AiraStep = { kind: "question", id: "q", question: { question: "Which?", options: [] } as never }
    expect(shownSteps({ steps: [...steps, asking], end: "working" })).toHaveLength(3)
    const kept = [refused("c", "person-protected")]
    expect(shownSteps({ steps: kept, end: "working" })).toEqual(kept)
    const recovered = [...steps, tool("airdesign_execute", "done", "c")]
    expect(shownSteps({ steps: recovered, end: "done" })).toEqual([steps[0], recovered[2]])
  })

  it("keeps the words after a refusal the same piece when the refusal is told", () => {
    const words = (text: string): AiraStep => ({ kind: "text", text })
    const steps = [words("One"), refused("a", "field"), words("Two")]
    const keysOf = (end: "working" | "done") => {
      const pieces = replyPieces("deck", shownSteps({ steps, end }))
      return pieceKeys(pieces).filter((_, at) => pieces[at]?.kind === "text")
    }
    expect(keysOf("done")).toEqual(keysOf("working"))
  })

  it("keeps a refusal nothing recovered, with its reason", () => {
    const [row] = replyPieces("deck", remainingSteps([tool("airdesign_execute", "done", "a"), refused("b", "stale")]))
    expect(row).toMatchObject({
      failed: [{ text: "Couldn't change slides", state: "refused", reasons: [airaRefusalWords.deck.stale] }],
    })
  })
})

it("counts an earlier request she took back as a change of this file, unless it was another file's", () => {
  const back = { kind: "tool", id: "a", name: "airdesign_undo_run", state: "done" } as const
  const took = { asked: "Go back", steps: [back], end: "failed", runs: [] } as const
  expect(changedHere(took)).toBe(true)
  expect(changedHere({ ...took, steps: [{ ...back, state: "refused" }] })).toBe(false)
  expect(changedHere({ ...took, others: [{ deck: "story", run: "r2", rev: 4 }] })).toBe(false)
})
