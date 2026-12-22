import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const context = { theme: styles[0]!.theme, size: formats[0]!.size }
const map = (notes: object[]) =>
  JSON.stringify(block("empathy-map", { person: "Ari", title: "Picking up an order", notes }, context))

it("keeps one person's four perspectives in view even where observations are missing", () => {
  const drawn = map([{ kind: "does", note: "Checks the receipt" }])
  for (const name of ["Ari", "Picking up an order", "Says", "Thinks", "Does", "Feels", "Checks the receipt"])
    expect(drawn).toContain(`"chars":"${name}"`)
  expect(drawn.match(/"chars":"Checks the receipt"/g)).toHaveLength(1)
  expect(drawn).not.toContain("Mara")
})

it("keeps statements separate from inferences, without adding quotation marks", () => {
  const drawn = map([
    { kind: "says", note: "I can wait" },
    { kind: "thinks", note: "I might miss the bus" },
  ])
  expect(drawn).toContain('"chars":"I can wait"')
  expect(drawn).toContain('"chars":"I might miss the bus"')
  expect(drawn).toContain('"chars":"Illustrative example"')
})

it("names the field when a note is blank or ambiguous", () => {
  for (const notes of [[{ kind: "says", note: "  " }], [{ kind: "why", note: "Unsure" }]]) {
    expect(() => map(notes)).toThrow(expect.objectContaining({ field: "notes" }))
  }
})

it("holds six observations per quadrant in a compact box", () => {
  const notes = ["says", "thinks", "does", "feels"].flatMap((kind) =>
    Array.from({ length: 6 }, (_, i) => ({ kind, note: `Observation ${String(i + 1)}` })),
  )
  const drawn = JSON.stringify(
    block("empathy-map", { notes, status: "research-based" }, { ...context, room: { w: 1104, h: 668 } }),
  )
  expect(drawn.match(/"chars":"Observation /g)).toHaveLength(24)
  expect(drawn).toContain('"chars":"Research findings"')
  expect(drawn).not.toContain("Illustrative example")
})

it.each([
  [
    "a seventh note in a group",
    { notes: Array.from({ length: 7 }, (_, at) => ({ kind: "feels", note: `Feeling ${String(at)}` })) },
    { field: "notes", code: "block-count", note: /7 notes in Feels are more than the 6/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("empathy-map", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("empathy-map", {}).notes).toEqual([])
  expect(
    notedDraw("empathy-map", {
      notes: Array.from({ length: 16 }, (_, at) => ({ kind: "feels", note: `Feeling ${String(at)}` })),
    }).refused,
  ).toMatch(/^box: .*px/)
})
