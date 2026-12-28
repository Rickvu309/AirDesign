import { expect, test } from "vitest"
import type { Piece } from "../keep/pieces.js"
import { handsFor, shared } from "./hands.js"

const piecesNamed = (names: string) =>
  [...names].map((key, at): Piece => ({ key, at, from: 0, drawn: 1, frames: 1, shot: { id: key } as Piece["shot"] }))
const keysOf = (all: readonly (readonly Piece[])[]) => all.map((own) => own.map(({ key }) => key).join(""))

test.each([
  [{}, 1],
  [{ hardwareConcurrency: 2, deviceMemory: 8 }, 1],
  [{ hardwareConcurrency: 8, deviceMemory: 2 }, 1],
  [{ hardwareConcurrency: 8, deviceMemory: 4 }, 1],
  [{ hardwareConcurrency: 4 }, 2],
  [{ hardwareConcurrency: 8 }, 2],
  [{ hardwareConcurrency: 4, deviceMemory: 8 }, 2],
  [{ hardwareConcurrency: 8, deviceMemory: 8 }, 3],
])("a machine with %o draws %i shots at a time", (machine, hands) => {
  expect(handsFor(machine)).toBe(hands)
})

test("deals the nearest pieces out in turn, two to each", () => {
  expect(keysOf(shared(piecesNamed("abcdef"), [], 2, 2))).toEqual(["ac", "bd"])
})

test("leaves a worker the piece it is drawing, also when it has just finished the one before", () => {
  expect(keysOf(shared(piecesNamed("bcdef"), [["a", "c"], ["b"]], 2, 2))).toEqual(["cd", "be"])
})

test("leaves the piece that waits with the same worker, unless nearer ones have come", () => {
  expect(
    keysOf(
      shared(
        piecesNamed("bcde"),
        [
          ["b", "d"],
          ["a", "c"],
        ],
        2,
        2,
      ),
    ),
  ).toEqual(["bd", "ce"])
  expect(
    keysOf(
      shared(
        piecesNamed("cdef"),
        [
          ["c", "e"],
          ["d", "f"],
        ],
        2,
        2,
      ),
    ),
  ).toEqual(["ce", "df"])
  expect(
    keysOf(
      shared(
        piecesNamed("xyzabcd"),
        [
          ["a", "c"],
          ["b", "d"],
        ],
        2,
        2,
      ),
    ),
  ).toEqual(["ax", "by"])
})

test("gives the nearest piece to whoever is free, also when it waits behind another", () => {
  expect(
    keysOf(
      shared(
        piecesNamed("axyz"),
        [
          ["a", "x"],
          ["b", "q"],
        ],
        2,
        2,
      ),
    ),
  ).toEqual(["ay", "xz"])
  expect(keysOf(shared(piecesNamed("axyz"), [["a", "x"]], 2, 2))).toEqual(["ay", "xz"])
})

test("drops a piece that nobody wants any more and starts at the new place", () => {
  expect(keysOf(shared(piecesNamed("xyz"), [["a"], ["b"]], 2, 2))).toEqual(["xz", "y"])
})

test("gives nothing new to a worker beyond the number of hands", () => {
  expect(keysOf(shared(piecesNamed("abc"), [["a"], ["b"]], 1, 2))).toEqual(["ac", "b"])
})
