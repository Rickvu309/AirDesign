import type * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { picturesInLine } from "./film-picture"

const at = (rev: number) => ({ rev }) as doom.Doom
const picture = (address: string, whole = true) => ({ address, width: 16, height: 9, whole })

it("draws one film at a time, and only the newest of the versions that wait", async () => {
  const drawn: string[] = []
  const pictures = picturesInLine(async (deck, { rev }) => {
    drawn.push(`${deck}:${String(rev)}`)
    await Promise.resolve()
    return picture(`${deck}:${String(rev)}`)
  })
  const first = pictures("a", at(1))
  await Promise.resolve()
  const waiting = [2, 3, 4].map((rev) => pictures("a", at(rev)))
  const other = pictures("b", at(1))
  expect((await first)?.address).toBe("a:1")
  expect((await Promise.all(waiting)).map((each) => each?.address)).toEqual([undefined, undefined, "a:4"])
  expect((await other)?.address).toBe("b:1")
  expect(drawn).toEqual(["a:1", "a:4", "b:1"])
  expect(await pictures("a", at(4))).toBe(await waiting[2])
})

it("tries again after a failure or a missing photo", async () => {
  const answers = [null, picture("half", false), picture("whole")]
  const pictures = picturesInLine(async () => answers.shift() ?? null)
  expect(await pictures("a", at(1))).toBeNull()
  expect((await pictures("a", at(1)))?.address).toBe("half")
  expect((await pictures("a", at(1)))?.address).toBe("whole")
  expect((await pictures("a", at(1)))?.address).toBe("whole")
})
