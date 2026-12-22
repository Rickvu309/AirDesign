import { expect, it } from "vitest"
import { notedDraw } from "../../../testing/noted-draw.js"

it.each([
  [
    "a seventeenth shortcut",
    {
      shortcuts: Array.from({ length: 17 }, (_, at) => ({
        group: `Task ${String(Math.floor(at / 4))}`,
        action: `Do ${String(at)}`,
        keys: "Ctrl+D",
      })),
    },
    { field: "shortcuts", code: "block-count", note: /17 shortcuts are more than the 16/ },
  ],
  [
    "twenty-four shortcuts",
    {
      shortcuts: Array.from({ length: 24 }, (_, at) => ({
        group: `Task ${String(Math.floor(at / 4))}`,
        action: `Do ${String(at)}`,
        keys: "Ctrl+D",
      })),
    },
    { field: "shortcuts", code: "block-count", note: /24 shortcuts/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("keyboard-shortcuts", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("keyboard-shortcuts", {}).notes).toEqual([])
  expect(
    notedDraw("keyboard-shortcuts", {
      shortcuts: Array.from({ length: 40 }, (_, at) => ({
        group: `Task ${String(Math.floor(at / 4))}`,
        action: `Do ${String(at)}`,
        keys: "Ctrl+D",
      })),
    }).refused,
  ).toMatch(/^box: .*px/)
})
