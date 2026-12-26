import { expect, test } from "vitest"

import { movesOf, pairsOf, type Sort, type Thing } from "./split-pairs.js"

type Row = readonly [name: string, count: string]

const thing = (key: string, up: string, sort: Sort, name: string, box: readonly number[]): Thing => ({
  key,
  up,
  sort,
  name,
  text: sort === "words" ? name : "",
  paint: "",
  box: { x: box[0]!, y: box[1]!, w: box[2]!, h: box[3]! },
})
const listOf = (rows: readonly Row[], grouped = true): Thing[] =>
  rows.flatMap(([name, count], at) => {
    const [y, row] = [0.1 + at * 0.05, `row${String(at)}`]
    const up = grouped ? row : ""
    return [
      ...(grouped ? [thing(row, "", "group", `Row ${name}`, [0.1, y, 0.5, 0.03])] : []),
      thing(`avatar${String(at)}`, up, "picture", `Avatar ${name}`, [0.1, y, 0.03, 0.03]),
      thing(`name${String(at)}`, up, "words", name, [0.15, y + 0.01, name.length * 0.01, 0.012]),
      thing(`count${String(at)}`, up, "words", count, [0.55, y + 0.01, 0.05, 0.012]),
    ]
  })
const people: readonly Row[] = [
  ["Ana", "14"],
  ["Bob", "7"],
  ["Cam", "28"],
  ["Dee", "35"],
]
const zed: Row = ["Zed", "3"]

const said = (now: readonly Thing[], was: readonly Thing[]) => {
  const pairs = pairsOf(now, was)
  return {
    wrong: pairs.filter((pair) => pair.now.name !== pair.was.name).map((pair) => [pair.was.name, pair.now.name]),
    added: now.filter((each) => !pairs.some((pair) => pair.now === each)).map(({ name }) => name),
    gone: was.filter((each) => !pairs.some((pair) => pair.was === each)).map(({ name }) => name),
    moved: movesOf(pairs).map(({ pair }) => pair.was.name),
  }
}
const rowOf = ([name, count]: Row) => [`Row ${name}`, `Avatar ${name}`, name, count]

test.for([true, false])("a new line on top moves the others and is the only new one (in rows: %s)", (grouped) => {
  const { wrong, added, gone, moved } = said(listOf([zed, ...people], grouped), listOf(people, grouped))
  expect([wrong, gone]).toEqual([[], []])
  expect(added).toEqual(rowOf(zed).slice(grouped ? 0 : 1))
  if (grouped) expect(moved.toSorted()).toEqual(people.map(([name]) => `Row ${name}`))
  else expect(moved).toHaveLength(12)
})

test("a line that is taken out is the only one gone", () => {
  const { wrong, added, gone, moved } = said(listOf(people.filter(([name]) => name !== "Bob")), listOf(people))
  expect([wrong, added]).toEqual([[], []])
  expect(gone).toEqual(rowOf(people[1]!))
  expect(moved.toSorted()).toEqual(["Row Cam", "Row Dee"])
})

test("a list in the other order keeps every line with its own parts, and says they moved", () => {
  const { wrong, added, gone, moved } = said(listOf(people.toReversed()), listOf(people))
  expect([wrong, added, gone]).toEqual([[], [], []])
  expect(moved.toSorted()).toEqual(people.map(([name]) => `Row ${name}`))
})

test("two numbers that change places are two numbers that changed", () => {
  const swapped = people.map(([name], at): Row => [name, people[at === 0 ? 1 : at === 1 ? 0 : at]![1]])
  const { wrong, moved } = said(listOf(swapped), listOf(people))
  expect(wrong.toSorted()).toEqual([
    ["14", "7"],
    ["7", "14"],
  ])
  expect(moved).toEqual([])
})

test("rows that all say Active don't lend a name: one is gone, another is new", () => {
  const active = (names: readonly string[]) => listOf(names.map((name): Row => [name, "Active"]))
  const { wrong, added, gone } = said(active(["Ana", "Cam", "Dee", "Fay"]), active(["Ana", "Bob", "Cam", "Dee"]))
  expect(wrong).toEqual([])
  expect(added).toEqual(rowOf(["Fay", "Active"]))
  expect(gone).toEqual(rowOf(["Bob", "Active"]))
})

test("a number that grows to the left stays where it is", () => {
  const price = (text: string, from: number) => thing("price", "", "words", text, [from, 0.1, 0.9 - from, 0.012])
  expect(said([price("$1,250", 0.84)], [price("$5", 0.88)]).moved).toEqual([])
})

test("a name that is edited while rows come in above keeps its row", () => {
  const active = (names: readonly string[]) => listOf(names.map((name): Row => [name, "Active"]))
  const { wrong, added, gone } = said(
    active(["Yen", "Zed", "Ana", "Bobby", "Cam", "Dee"]),
    active(["Ana", "Bob", "Cam", "Dee"]),
  )
  expect(wrong.map(([was, now]) => `${was!} is ${now!}`)).toContain("Bob is Bobby")
  expect([added, gone]).toEqual([[...rowOf(["Yen", "Active"]), ...rowOf(["Zed", "Active"])], []])
})
