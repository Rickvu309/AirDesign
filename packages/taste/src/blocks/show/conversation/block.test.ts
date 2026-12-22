import { describe, expect, it } from "vitest"

import { drawnWith, noted } from "../../../testing/noted.js"
import { refusal } from "../../../testing/refusal.js"

const turns = (count: number, words = "Which bay?") =>
  Array.from({ length: count }, (_, at) => ({ speaker: at % 2 === 0 ? "Driver" : "Dispatch", words }))

describe("the conversation", () => {
  it("notes few or many turns, a third speaker and a long turn, and draws them", () => {
    expect(noted("conversation", {})).toEqual(drawnWith())
    expect(noted("conversation", { turns: turns(6) })).toEqual(drawnWith())
    expect(noted("conversation", { turns: turns(1) })).toEqual(drawnWith(["turns", "block-count", "one turn"]))
    expect(noted("conversation", { turns: turns(7) })).toEqual(drawnWith(["turns", "block-count", "7 turns"]))
    expect(noted("conversation", { turns: [...turns(2), { speaker: "Guard", words: "Bay 7." }] })).toEqual(
      drawnWith(["turns", "block-form", "3 speakers"]),
    )
    const long = "Can you tell me where to go when the bay on my booking is still occupied?"
    expect(noted("conversation", { turns: [...turns(1), { speaker: "Driver", words: long }] })).toEqual(
      drawnWith(["turns.1.words", "block-words", "73 characters"]),
    )
  })

  it("refuses an exchange taller than the body, no turns, an unnamed speaker and a turn with no words", () => {
    expect(refusal("conversation", { turns: turns(16) })).toMatchObject({
      field: "box",
      message: expect.stringContaining("transcript"),
    })
    expect(refusal("conversation", { turns: [] }).message).toMatch(/turns people spoke/)
    expect(refusal("conversation", { turns: [...turns(1), { speaker: "", words: "Hello?" }] }).message).toMatch(
      /speaker of turn 2/,
    )
    expect(refusal("conversation", { turns: turns(2, " ") }).message).toMatch(/spoken words/)
  })
})
