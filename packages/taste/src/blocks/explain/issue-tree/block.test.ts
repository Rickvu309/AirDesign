import { expect, it } from "vitest"
import { notedDraw } from "../../../testing/noted-draw.js"

const split = (deep: number): object[] => [
  deep === 1
    ? { text: "The last cost rose", status: "open" }
    : { text: `Level ${String(deep)} rose`, children: split(deep - 1) },
  { text: `Level ${String(deep)} held`, status: "disproven" },
]

it.each([
  [
    "one level",
    { branches: Array.from({ length: 3 }, (_, at) => ({ text: `Cost ${String(at)} rose`, status: "open" })) },
    { field: "branches", code: "block-form", note: /one level.* hypotheses/ },
  ],
  [
    "one branch",
    { branches: Array.from({ length: 1 }, (_, at) => ({ text: `Cost ${String(at)} rose`, status: "open" })) },
    { field: "branches", code: "block-form", note: /only restates it/ },
  ],
  [
    "five branches",
    { branches: Array.from({ length: 5 }, (_, at) => ({ text: `Cost ${String(at)} rose`, status: "open" })) },
    { field: "branches", code: "block-count", note: /5 branches under .* are more than the 4/ },
  ],
  [
    "thirteen leaves",
    { branches: Array.from({ length: 13 }, (_, at) => ({ text: `Cost ${String(at)} rose`, status: "open" })) },
    { field: "branches", code: "block-count", note: /13 leaves are more than the 12/ },
  ],
  [
    "a fourth level",
    { branches: split(4) },
    { field: "branches", code: "block-count", note: /4 levels are more than the 3/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("issue-tree", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("issue-tree", {}).notes).toEqual([])
  expect(
    notedDraw("issue-tree", {
      branches: Array.from({ length: 30 }, (_, at) => ({ text: `Cost ${String(at)} rose`, status: "open" })),
    }).refused,
  ).toMatch(/^box: .*px/)
})

it.each([
  ["no branches", { branches: [] }, /branches that answer it/],
  ["a leaf with no status", { branches: [{ text: "Cost rose" }] }, /needs a status/],
  [
    "a parent with a status",
    { branches: [{ text: "Cost rose", status: "open", children: split(1) }] },
    /children, so they carry its status/,
  ],
])("refuses %s", (_, props, refused) => {
  expect(notedDraw("issue-tree", props).refused).toMatch(refused)
})
