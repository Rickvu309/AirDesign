import { expect, it } from "vitest"

import type { Recorded } from "./deck-host.js"
import { recordingTold } from "./recording-told.js"
import { recorded } from "./testing/recorded.js"
import { openFilm } from "./testing/open-film.js"
import { photoStandIn } from "./testing/photo-stand-in.js"

const told = recordingTold(recorded)

it("numbers every screen once, and says when the one that comes back is seen again", () => {
  expect(told.screens.map(({ screen, seen }) => [screen, ...seen])).toEqual([
    [1, "0 to 2.4 s"],
    [2, "2.9 to 5 s"],
    [3, "8.2 to 9.6 s"],
    [4, "13.1 to 15 s", "18.1 to 20 s"],
    [5, "15.1 to 18 s"],
    [6, "20.6 to 24 s"],
  ])
  expect(told.happened.map((each) => /Screen (\d)/.exec(each)?.[1])).toEqual(["2", "3", "4", "5", "4", "6"])
})

it("lists the words that are new on each screen, and keeps the doubtful ones apart", () => {
  expect(told.screens[0]).toMatchObject({ words: ["Potting", "Shelf plan", "Add plant"], unsure: ["Fiddle fig"] })
  expect(told.screens[2]!.words).toEqual(["Swiss cheese plant"])
})

it("says what was pressed or typed only when it was seen, and that it was not when it wasn't", () => {
  const [opened, typed, saved, wrong, back, scrolled] = told.happened
  expect(opened).toContain('pressed "Add plant" at [1707, 36, 159, 63]')
  expect(typed).toContain('The line then reads "Swiss cheese plant"')
  expect(saved).toContain('no press can be seen, the pointer stood on "Save"')
  expect(saved).toContain("waiting")
  expect(wrong).toContain('no press can be seen, the pointer stood on "Shelf plan"')
  expect(back).toContain("what was pressed is not known")
  expect(scrolled).toContain("scrolled down by 630")
})

it("never gives doubtful words as what was pressed or typed", () => {
  const screens = recorded.screens.map((screen) => ({
    ...screen,
    words: (screen.words ?? []).map((line) => ({ ...line, sure: false })),
  }))
  const [opened, typed] = recordingTold({ ...recorded, screens }).happened
  expect(opened).toContain('something that seems to say "Add plant", not read for sure')
  expect(typed).toContain('something that seems to say "Swiss cheese plant", not read for sure')
})

const withWords = (text: string) => {
  const line = { text, box: { x: 1, y: 2, w: 30, h: 4 }, sure: true }
  const [first, ...others] = recorded.screens
  const bare = others.map((screen) => ({ ...screen, words: [] }))
  return recordingTold({ ...recorded, screens: [{ ...first!, words: [line] }, ...bare] }).private
}

it.each([
  ["linh@potting.example", "an email address"],
  ["+84 912 345 678", "a phone number"],
  ["Call 0912.345.678", "a phone number"],
  ["4242 4242 4242 4242", "a long number"],
  ["Visa •••• 4242", "part of a card number"],
  ["sk-live-a1B2c3D4e5F6g7", "a key or token"],
])("names the private detail in %s", (text, kind) => {
  expect(withWords(text)).toEqual([expect.stringContaining(`screen 1: ${kind}`)])
})

it.each(["2026-12-26 14:05", "12.000.000 đ", "Order 48213", "3 of 1,240", "26/12/2026 09:30:12"])(
  "does not call %s private",
  (text) => {
    expect(withWords(text)).toBeUndefined()
  },
)

const file = `sha256: "${"0f".repeat(32)}", bytes: 5120000`

it("gives the way to send a file that has not arrived, and shows its screens once it has", async () => {
  const shown: number[] = []
  const photo = photoStandIn()
  const headers = { "content-length": "5120000", "if-none-match": "*" }
  const answers: Recorded[] = [{ ok: true, send: { url: "https://store.example/a?b=c&d=e", headers } }]
  const { landed, pictures } = await openFilm({
    photo: { ...photo, recording: async (...asked) => answers.shift() ?? photo.recording(...asked) },
    look: async (_deck, screens) => {
      shown.push(screens.length)
      return "a sheet"
    },
  })
  const first = await landed(`recording({ ${file} })`)
  expect(first.result.send).toBe(
    "curl -sS -f -X PUT -H 'if-none-match: *' --data-binary @recording.mp4 'https://store.example/a?b=c&d=e'",
  )
  const second = await landed(`recording({ ${file} })`)
  expect(second.result).toMatchObject({
    seconds: 24,
    size: { width: 1920, height: 1200 },
    private: [expect.any(String)],
  })
  const third = await landed(`recording({ ${file}, at: [3.5, 12] })`)
  expect(third.result.pictures).toMatchObject([{ at: 3.5 }, { at: 12 }])
  expect([shown, pictures]).toEqual([
    [6, 2],
    ["a sheet", "a sheet"],
  ])
})

it("refuses a file without its hash or size, and more moments than it can show", async () => {
  const { run } = await openFilm()
  for (const wrong of ['{ sha256: "shot.mp4", bytes: 5 }', `{ sha256: "${"0f".repeat(32)}" }`, `{ ${file}, at: [70] }`])
    expect(await run(`recording(${wrong})`)).toMatchObject({ ok: false, refusal: "field" })
})
