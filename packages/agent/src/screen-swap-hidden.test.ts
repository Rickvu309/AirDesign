import { expect, it } from "vitest"

import type { SplitPart } from "./index.js"
import { splitScreen } from "./testing/split-screen.js"
import { swappedFilm } from "./testing/swapped-film.js"

type Words = Extract<SplitPart, { readonly kind: "words" }>
type Row = readonly [name: string, status: string, amount: string]

const page = splitScreen[0]!
const plain = splitScreen.find((part) => part.kind === "words") as Words
const blurred = splitScreen.find((part) => part.kind === "picture" && part.unsure === true) as Extract<
  SplitPart,
  { readonly kind: "picture" }
>
const columns = [300, 620, 900]
const menu = ["Overview", "Customers", "Reports", "Settings"]

const words = (id: number, text: string, x: number, y: number): Words => ({
  ...plain,
  id,
  parent: 0,
  name: text,
  text,
  size: 16,
  baseline: y + 14,
  box: { x, y, w: text.length * 9, h: 14 },
})
const unsure = (id: number, text: string, x: number, y: number): SplitPart => {
  const { parent, name, box } = words(id, text, x, y)
  return { ...blurred, id, parent, name, text, box }
}
const screen = (rows: readonly Row[], line = "Sent this month", read: typeof unsure = words) =>
  ({
    ok: true,
    width: 1200,
    height: 1200,
    clear: false,
    layers: [
      { ...page, box: { x: 0, y: 0, w: 1200, h: 1200 } },
      read(90, line, 300, 40),
      ...menu.map((text, at) => words(91 + at, text, 30, 120 + at * 36)),
      ...rows.flatMap((row, at) =>
        row.map((text, column) => words(at * 3 + column + 1, text, columns[column]!, 120 + at * 48)),
      ),
    ],
  }) as const

const [halden, oak, tom, lune]: readonly Row[] = [
  ["Halden Bikes", "Paid", "€410"],
  ["Oak Works", "Open", "€275"],
  ["Tom Reed", "Late", "€480"],
  ["Lune Bakery", "Paid", "€120"],
]
const all = [halden!, oak!, tom!, lune!]
const without = [halden!, oak!, lune!]

async function filmed(rows: readonly Row[] = all) {
  const film = await swappedFilm(screen(rows))
  const shows = (says: string) => film.seen().filter(({ text }) => text?.includes(says) === true).length
  const idOf = (says: string) => film.seen().find(({ text }) => text === says)!.id
  return { ...film, shows, idOf }
}
const outOf = (result: { readonly out?: unknown }) =>
  ((result.out ?? []) as string[]).map((each) => each.split(" ")[0]!)

it.each([
  ["taken out", (id: string) => `remove({ targets: ["${id}"] })`],
  ["hidden", (id: string) => `update({ target: "${id}", hidden: true })`],
])("keeps an amount out that was %s, left the app, and came back later", async (_, away) => {
  const { edit, idOf, shows, swap } = await filmed()
  await edit(away(idOf("€480")))
  await swap(screen(without))
  await swap(screen(without, "Sent this week"), screen(without))
  const { result } = await swap(screen(all), screen(without, "Sent this week"))
  expect(shows("Tom Reed")).toBe(1)
  expect(shows("€480")).toBe(0)
  expect(outOf(result)).toHaveLength(1)
})

it("shows what a person brings back, and leaves it there from then on", async () => {
  const { edit, idOf, shows, swap } = await filmed()
  await edit(`remove({ targets: ["${idOf("€480")}"] })`)
  await swap(screen(without))
  const { result } = await swap(screen(all), screen(without))
  await edit(`update({ target: "${outOf(result)[0]!}", hidden: false })`)
  expect(shows("€480")).toBe(1)
  const { result: next } = await swap(screen(all, "Sent this week"), screen(all))
  expect(shows("€480")).toBe(1)
  expect(outOf(next)).toEqual([])
})

it("hides a line that says a hidden name somewhere else on the screen", async () => {
  const { edit, idOf, shows, swap } = await filmed()
  await edit(`update({ target: "${idOf("Tom Reed")}", hidden: true })`)
  const { result } = await swap(screen(all, "Reminder sent to Tom Reed, €480"))
  expect(shows("Tom Reed")).toBe(0)
  expect(outOf(result)).toHaveLength(1)
})

it("hides that line also when the reader is not sure of it and it comes in as a picture", async () => {
  const { edit, idOf, seen, swap } = await filmed()
  const place = seen().find(({ text }) => text === "Sent this month")!
  await edit(`remove({ targets: ["${idOf("Tom Reed")}"] })`)
  const { result } = await swap(screen(all, "Reminder sent to Tom Reed", unsure))
  expect(seen().filter(({ x, y }) => x === place.x && y === place.y)).toEqual([])
  expect(outOf(result)).toHaveLength(1)
})

it("hides a line about a hidden name, though a name one letter away stays on the screen", async () => {
  const { edit, idOf, shows, swap } = await filmed([...all, ["Tim Reed", "Paid", "€90"]])
  await edit(`remove({ targets: ["${idOf("Tom Reed")}"] })`)
  const both = [...all, ["Tim Reed", "Paid", "€90"]] as const
  const { result } = await swap(screen(both, "Tom Reed called"), screen(both))
  expect([shows("Tom Reed"), shows("Tim Reed")]).toEqual([0, 1])
  expect(outOf(result)).toHaveLength(1)
})

it("remembers the old value of a hidden amount that changed", async () => {
  const { edit, idOf, shows, swap } = await filmed()
  await edit(`update({ target: "${idOf("€480")}", hidden: true })`)
  const [changed, line] = [[halden!, oak!, ["Tom Reed", "Late", "€520"], lune!] as const, "€480 is still open"]
  await swap(screen(changed))
  await swap(screen(changed, line), screen(changed))
  expect(shows("€480")).toBe(0)
})

it("still brings in a new row that only shares a status with a hidden one", async () => {
  const { edit, idOf, shows, swap } = await filmed()
  await edit(`update({ target: "${idOf("Tom Reed")}", hidden: true })`)
  await edit(`update({ target: "${idOf("Late")}", hidden: true })`)
  const { result } = await swap(screen([...all, ["Moss Tin", "Paid", "€660"]]))
  expect([shows("Moss Tin"), shows("€660"), shows("Paid")]).toEqual([1, 1, 3])
  expect(outOf(result)).toEqual([])
})
