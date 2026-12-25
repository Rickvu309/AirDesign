import { expect, it } from "vitest"
import { doomRoutes } from "./doom-wire.js"
import { landInTurn, nextEditsLimit, type NextEdit } from "./next-edits.js"

const deck = "d1"
const field = { ok: false, refusal: "field" }
const edit = (once: string, ...bases: readonly (number | undefined)[]) => ({
  once,
  author: { kind: "person", id: "me" },
  writes: bases.map((base, at) => ({ node: `s:${String(at)}`, prop: "name", ...(base === undefined ? {} : { base }) })),
})
const next = (count: number): readonly NextEdit[] =>
  Array.from({ length: count }, (_, at) => ({ edit: edit(`o${String(at)}`, undefined), after: [null] }))

it("reads the edits that follow an edit, and refuses one more than the limit or any other shape", () => {
  const read = (more: unknown) => doomRoutes.edit.read({ deck, edit: edit("first"), next: more })
  expect(read(next(2))).toEqual({ ok: true, deck, edit: edit("first"), next: next(2) })
  expect(read(next(nextEditsLimit)).ok).toBe(true)
  for (const wrong of [
    next(nextEditsLimit + 1),
    [{ edit: edit("o") }],
    [{ edit: edit("o"), after: [1] }],
    [{ edit: edit("o"), after: ["x".repeat(201)] }],
    [{ edit: [], after: [] }],
    [{ edit: edit("o"), after: [], more: 1 }],
    "o",
  ])
    expect(read(wrong)).toEqual(field)
})

it("tells a tab that the server takes more edits only when the server said so", () => {
  expect(doomRoutes.edit.result({ ok: true, deck, rev: 4, next: true })).toEqual({ ok: true, deck, rev: 4, next: true })
  for (const other of [undefined, false, 1, "yes"])
    expect(doomRoutes.edit.result({ ok: true, deck, rev: 4, next: other })).toEqual({ ok: true, deck, rev: 4 })
})

function server(refused: readonly string[] = []) {
  const landed: unknown[] = []
  let rev = 10
  const land = async (one: Readonly<Record<string, unknown>>) => {
    if (refused.includes(one.once as string)) return { ok: false as const, refusal: "edit" }
    landed.push(one)
    return { ok: true as const, rev: (rev += 3) }
  }
  return { landed, land }
}

it("lands each edit in turn, and gives a write made on an earlier edit the revision that edit landed at", async () => {
  const { landed, land } = server()
  const more = [
    { edit: edit("b", undefined, 7), after: ["a", null] },
    { edit: edit("c", undefined, undefined), after: ["a", "b"] },
  ]
  expect(await landInTurn(edit("a", 5), more, land)).toEqual({ ok: true, rev: 19, next: true })
  expect(landed).toEqual([edit("a", 5), edit("b", 13, 7), edit("c", 13, 16)])
})

it("stops at the first refusal and answers for the edits before it", async () => {
  const { landed, land } = server(["b"])
  const more = ["b", "c"].map((once) => ({ edit: edit(once), after: [] }))
  expect(await landInTurn(edit("a"), more, land)).toEqual({ ok: true, rev: 13, next: true })
  expect(landed).toEqual([edit("a")])
})

it("answers the refusal of the first edit and lands nothing after it", async () => {
  const { landed, land } = server(["a"])
  expect(await landInTurn(edit("a"), next(3), land)).toEqual({ ok: false, refusal: "edit" })
  expect(landed).toEqual([])
})

it("stops at a write made on an edit the request does not hold", async () => {
  const { landed, land } = server()
  const more = [{ edit: edit("b", undefined), after: ["elsewhere"] }, ...next(1)]
  expect(await landInTurn(edit("a"), more, land)).toEqual({ ok: true, rev: 13, next: true })
  expect(landed).toEqual([edit("a")])
})
