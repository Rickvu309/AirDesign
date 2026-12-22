import { expect, it } from "vitest"
import { notedDraw } from "../../../testing/noted-draw.js"

it.each([
  [
    "a fifth driver",
    {
      focus: "",
      drivers: Array.from({ length: 5 }, (_, at) => ({ name: `Item ${String(at + 1)}`, note: "120, up 3%" })),
    },
    { field: "drivers", code: "block-count", note: /5 drivers are more than the 4/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("driver-equation", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("driver-equation", {}).notes).toEqual([])
  expect(
    notedDraw("driver-equation", {
      focus: "",
      drivers: Array.from({ length: 8 }, (_, at) => ({ name: `Item ${String(at + 1)}`, note: "120, up 3%" })),
    }).refused,
  ).toMatch(/^box: .*px/)
})
