import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { noteMessage, waitingNotes, type SlideNote } from "./note-message"

const node = (id: string) => id as doom.NodeId
const slides = [node("s1"), node("s2"), node("s3")]
const deck = { id: "d1", name: "Trips", product: "deck" as const }
const note = (id: number, slide: string, rest: Partial<SlideNote> = {}): SlideNote => ({
  id,
  slide: node(slide),
  layers: [node(`l${String(id)}`)],
  name: "Title",
  words: "Shorter",
  at: { left: 0, top: 0, right: 0, bottom: 0 },
  sent: null,
  seen: false,
  ...rest,
})

describe("the message that carries a person's notes to the chat", () => {
  it("names the deck, then each note's slide, layer name and layer id", () => {
    const first = note(2, "s1")
    const third = note(1, "s3", { layers: [node("a"), node("b")], name: "2 layers", words: "Align these" })
    const { text, told } = noteMessage(deck, slides, [first, third])
    expect(text).toBe(
      [
        'Change these in my AirDesign deck "Trips" (deck d1):',
        "1. Slide 1 (s1), Title (l2): Shorter",
        "2. Slide 3 (s3), 2 layers (a, b): Align these",
      ].join("\n"),
    )
    expect(told).toEqual([first, third])
  })

  it("speaks of pages when the file is made of pages", () => {
    const { text } = noteMessage({ ...deck, product: "page" }, slides, [note(1, "s2")])
    expect(text.split("\n")[1]).toBe("1. Page 2 (s2), Title (l1): Shorter")
    expect(text).not.toMatch(/slide|deck/i)
  })

  it("waits to send notes in slide order, without sent or empty ones or ones whose slide is gone", () => {
    const kept = [note(1, "s2"), note(2, "s1")]
    const others = [note(3, "s1", { sent: doom.emptyDoom }), note(4, "s1", { words: " " }), note(5, "gone")]
    expect(waitingNotes(slides, [...kept, ...others])).toEqual([kept[1], kept[0]])
  })

  it("keeps each note on one line without invisible characters, and keeps joined emoji", () => {
    const { text } = noteMessage(deck, slides, [
      note(1, "s1", { words: "  Make\n\n\nit\t\u200b shor\u00adter\u202e 👩‍🚀 " }),
    ])
    expect(text.split("\n")[1]).toBe("1. Slide 1 (s1), Title (l1): Make it shorter 👩‍🚀")
  })

  it("stays within 8,000 characters and leaves the notes that do not fit for the next message", () => {
    const notes = Array.from({ length: 40 }, (_, at) => note(at + 1, "s1", { words: "x".repeat(500) }))
    const first = noteMessage(deck, slides, notes)
    expect(first.text.length).toBeLessThanOrEqual(8000)
    expect(first.told.length).toBeGreaterThan(10)
    const rest = noteMessage(
      deck,
      slides,
      notes.filter((each) => !first.told.includes(each)),
    )
    expect(rest.told[0]).toBe(notes[first.told.length])
  })

  it("always has room for one note, however many layers it covers and however long the deck's name is", () => {
    const layers = Array.from({ length: 2000 }, (_, at) => node(`layer-${String(at)}`))
    const { text, told } = noteMessage({ ...deck, name: "n".repeat(9000) }, slides, [note(1, "s1", { layers })])
    expect(told).toHaveLength(1)
    expect(text).toContain("layer-11, 1988 more)")
    expect(text.length).toBeLessThanOrEqual(8000)
  })
})
