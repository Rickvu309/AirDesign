import { expect, test } from "vitest"

import type { SplitPart } from "./deck-host.js"
import { withGroups } from "./split-groups.js"

type Box = readonly [x: number, y: number, w: number, h: number]

const placed = (parts: readonly ((id: number) => SplitPart)[]): SplitPart[] => [
  {
    id: 0,
    parent: -1,
    name: "Page",
    box: { x: 0, y: 0, w: 1200, h: 800 },
    kind: "shape",
    role: "box",
    radius: [0, 0, 0, 0],
    fill: { kind: "flat", rgb: [255, 255, 255] },
    edge: null,
    shade: null,
  },
  ...parts.map((part, at) => part(at + 1)),
]
const base = (id: number, name: string, [x, y, w, h]: Box) => ({ id, parent: 0, name, box: { x, y, w, h } })
const words =
  (text: string, box: Box, size = 14) =>
  (id: number): SplitPart => ({
    ...base(id, text, box),
    kind: "words",
    text,
    family: "Inter",
    weight: 400,
    size,
    tracking: 0,
    pitch: size * 1.2,
    baseline: box[1] + box[3],
    ascent: 0.97,
    descent: 0.24,
    color: [20, 20, 20],
  })
const shape =
  (name: string, box: Box) =>
  (id: number): SplitPart =>
    ({ ...placed([])[0]!, ...base(id, name, box) }) as SplitPart

function said(parts: readonly ((id: number) => SplitPart)[]) {
  const layers = withGroups(placed(parts))
  const inside = (id: number) => layers.filter(({ parent }) => parent === id).map(({ name }) => name)
  return layers
    .filter((layer) => layer.kind === "group")
    .map(({ id, name, role, box }) => ({ name, role, box, holds: inside(id) }))
}

const people = ["Ana", "Bo", "Cam", "Dee"]
const list = people.flatMap((name, at) => [
  shape(`Avatar ${name}`, [40, 100 + at * 40, 24, 24]),
  words(name, [76, 106 + at * 40, 20 + at * 9, 12]),
  words(`${String(at + 3)} shifts`, [300 - at * 4, 106 + at * 40, 50 + at * 4, 12]),
])

test("a list becomes one row for each line, all as wide as the list, with what the line holds inside", () => {
  expect(said([words("Who can work", [40, 60, 110, 14], 18), ...list])).toEqual(
    people.map((name, at) => ({
      name: `Row ${name}`,
      role: "row",
      box: { x: 40, y: 100 + at * 40, w: 310, h: 24 },
      holds: [`Avatar ${name}`, name, `${String(at + 3)} shifts`],
    })),
  )
})

test("a tall bar beside the list and lines between its rows do not hide the rows", () => {
  const bar = shape("Side bar", [0, 0, 30, 800])
  const lines = [1, 2, 3].map((at) => shape(`Line ${String(at)}`, [40, 91 + at * 40, 310, 1]))
  expect(said([bar, ...lines, ...list]).map(({ name }) => name)).toEqual(people.map((name) => `Row ${name}`))
})

test("numbers with their labels side by side become one group each", () => {
  const tiles = ["Orders", "Income", "Visits"].flatMap((name, at) => [
    words(name, [80 + at * 300, 200, 60, 14]),
    words(String(41 + at), [80 + at * 300, 224, 40, 30], 36),
  ])
  expect(said(tiles).map(({ name, role, holds }) => [name, role, holds.length])).toEqual([
    ["Group Orders", "group", 2],
    ["Group Income", "group", 2],
    ["Group Visits", "group", 2],
  ])
})

test("two columns of different text are not taken for rows", () => {
  const menu = Array.from({ length: 8 }, (_, at) => words(`Page ${String(at)}`, [20, 100 + at * 27, 90, 12]))
  const story = Array.from({ length: 11 }, (_, at) => words(`Story ${String(at)}`, [300, 96 + at * 19, 500, 14], 16))
  expect(said([...menu, ...story])).toEqual([])
})

test("grouping moves no layer and leaves none out", () => {
  const before = placed(list)
  const after = withGroups(before)
  const plain = after.filter((layer): layer is SplitPart => layer.kind !== "group")
  expect(plain.map((layer) => ({ ...layer, parent: 0 }))).toEqual(before.map((layer) => ({ ...layer, parent: 0 })))
})

test("two menus side by side, or the columns of links at the foot of a page, are columns, not rows", () => {
  const menus = [0, 1, 2].flatMap((column) =>
    ["one", "two", "three", "four"].map((name, at) =>
      words(`${["Menu", "Task", "Help"][column]!} ${name}`, [40 + column * 260, 100 + at * 30, 80, 12]),
    ),
  )
  expect(said(menus).map(({ name, holds }) => [name, holds.length])).toEqual([
    ["Group Menu one", 4],
    ["Group Task one", 4],
    ["Group Help one", 4],
  ])
})

test("cards of a grid without frames become one group each, not one per line of the grid", () => {
  const shop = Array.from({ length: 9 }, (_, at) => {
    const [x, y] = [60 + (at % 3) * 300, 60 + Math.floor(at / 3) * 240]
    const name = `Chair ${"ABCDEFGHI"[at]!}`
    return [
      shape(`Photo ${name}`, [x, y, 200, 140]),
      words(name, [x, y + 156, 80, 12]),
      words(`$${String(at + 11)}`, [x, y + 180, 30, 12]),
    ]
  }).flat()
  const groups = said(shop)
  expect(groups.map(({ name }) => name).toSorted()).toEqual([..."ABCDEFGHI"].map((letter) => `Group Chair ${letter}`))
  expect(groups.every(({ role, holds }) => role === "group" && holds.length === 3)).toBe(true)
})

test("a line of a table with a column of numbers is a row, and a thin line drawn inside it goes along", () => {
  const cities = ["Hue", "Da Nang", "Hoi An"].flatMap((name, at) => [
    shape(`Bar ${name}`, [38, 98 + at * 40, 400, 20]),
    shape(`Underline ${name}`, [40, 114 + at * 40, 60, 2]),
    words(name, [40, 100 + at * 40, 60, 12]),
    words(String(120 + at * 7), [400, 100 + at * 40, 30, 12]),
  ])
  expect(said(cities).map(({ name, holds }) => [name, holds.length])).toEqual([
    ["Row Hue", 4],
    ["Row Da Nang", 4],
    ["Row Hoi An", 4],
  ])
})

test("a table of states with a dot before each is a list of rows, though its columns look alike", () => {
  const states = ["Passed", "Failed", "Skipped"]
  const runs = ["Login", "Search", "Export", "Invite"].flatMap((name, at) => [
    shape(`Dot ${name}`, [40, 100 + at * 40, 12, 12]),
    words(name, [60, 100 + at * 40, 60, 12]),
    ...[0, 1, 2].flatMap((column) => [
      shape(`Dot ${name} ${String(column)}`, [240 + column * 160, 100 + at * 40, 12, 12]),
      words(states[(at + column) % 3]!, [260 + column * 160, 100 + at * 40, 60, 12]),
    ]),
  ])
  expect(said(runs).map(({ name, holds }) => [name, holds.length])).toEqual([
    ["Row Login", 8],
    ["Row Search", 8],
    ["Row Export", 8],
    ["Row Invite", 8],
  ])
})
