import { expect, it } from "vitest"

import {
  airaChatScreenshotBytes,
  airaNotePrefix,
  airaScreenshotCap,
  screenshotLeftOut,
  screenshotsIn,
  readTurn,
  sentWithoutScreenshots,
  type ModelMessage,
} from "./aira-turn.js"
import { screenshotBytes } from "./slide-screenshots-wire.js"

const deck = "airadeck"
const read = (id: string) => ({
  type: "tool_use",
  id,
  name: "airdesign_execute",
  input: { deck, script: 'screenshot({ target: "s:256" })' },
})
const image = (data = "/9j/4AAQSkZJRg==") => ({
  type: "image",
  source: { type: "base64", media_type: "image/jpeg", data },
})
const screenshotted = (id: string, images = [image()]) => ({
  type: "tool_result",
  tool_use_id: id,
  content: [{ type: "text", text: "Slide 1 (256) at revision 4:" }, ...images],
})
const asked = { role: "user", content: "Look at slide one." }
const reading = (id: string) => ({ role: "assistant", content: [read(id)] })

const chat = (shots: readonly (readonly ReturnType<typeof image>[])[]) => [
  asked,
  ...shots.flatMap((images, at) => [
    reading(`toolu_${String(at)}`),
    { role: "user", content: [screenshotted(`toolu_${String(at)}`, [...images])] },
  ]),
]
const pictures = (count: number, data?: string) => Array.from({ length: count }, () => image(data))

it("reads every screenshot a chat kept, and the words an older tab left in place of one", () => {
  const read = readTurn({ deck, messages: chat([[image()], [image()]]) })
  expect(read.ok && screenshotsIn(read.messages)).toEqual([image(), image()])
  const [first, call, answer, ...rest] = chat([[image()], [image()]])
  const older = [first, call, sentWithoutScreenshots(answer as unknown as ModelMessage), ...rest]
  const mixed = readTurn({ deck, messages: older })
  expect(mixed.ok && screenshotsIn(mixed.messages)).toEqual([image()])
  expect(JSON.stringify(older)).toContain(screenshotLeftOut)
})

it("refuses a chat past the screenshots or the screenshot bytes it may hold", () => {
  expect(readTurn({ deck, messages: chat([pictures(10), pictures(10)]) }).ok).toBe(true)
  expect(readTurn({ deck, messages: chat([pictures(10), pictures(10), pictures(1)]) })).toEqual({ ok: false })
  const large = "A".repeat(360_000)
  const most = Math.floor(airaChatScreenshotBytes / large.length)
  const shots = (count: number) => Array.from({ length: count }, () => pictures(1, large))
  expect(readTurn({ deck, messages: chat(shots(most)) }).ok).toBe(true)
  expect(readTurn({ deck, messages: chat(shots(most + 1)) })).toEqual({ ok: false })
})

it("reads a note from the app at the end of a person's message, and never as the whole message", () => {
  const note = { type: "text", text: `${airaNotePrefix}s1 is checked.` }
  const [first, call, answer] = chat([[image()]]) as [unknown, unknown, { content: unknown[] }]
  const more = { type: "text", text: "Make it shorter." }
  for (const added of [[note], [more, note]]) {
    const messages = [first, call, { role: "user", content: [...answer.content, ...added] }]
    expect(readTurn({ deck, messages })).toMatchObject({ ok: true, messages })
  }
  expect(
    readTurn({ deck, messages: [first, call, { role: "user", content: [...answer.content, note, more] }] }),
  ).toEqual({
    ok: false,
  })
  expect(readTurn({ deck, messages: [{ role: "user", content: [more, note] }] }).ok).toBe(true)
  for (const content of [[note], [more]]) {
    expect(readTurn({ deck, messages: [{ role: "user", content }] })).toEqual({ ok: false })
  }
})

it("refuses a screenshot that is not a JPEG, too large, not base64, or one past the cap", () => {
  const turn = (images: unknown[]) => [
    asked,
    reading("toolu_a"),
    { role: "user", content: [screenshotted("toolu_a", images as never)] },
  ]
  const png = { type: "image", source: { type: "base64", media_type: "image/png", data: "iVBORw0KGgo=" } }
  expect(readTurn({ deck, messages: turn([png]) })).toEqual({ ok: false })
  expect(readTurn({ deck, messages: turn([image("A".repeat(screenshotBytes + 4))]) })).toEqual({ ok: false })
  expect(readTurn({ deck, messages: turn([image("not base64!")]) })).toEqual({ ok: false })
  const url = { type: "image", source: { type: "url", url: "https://example.com/a.jpg" } }
  expect(readTurn({ deck, messages: turn([url]) })).toEqual({ ok: false })
  expect(readTurn({ deck, messages: turn(Array.from({ length: airaScreenshotCap }, () => image())) }).ok).toBe(true)
  expect(readTurn({ deck, messages: turn(Array.from({ length: airaScreenshotCap + 1 }, () => image())) })).toEqual({
    ok: false,
  })
})
