import { readTurn } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { savedChat } from "./aira-history"
import { airaChat } from "./aira-loop"
import { asking, call, deck, edit, ended, read, scripted } from "./testing/aira-loop-script"

const data = "/9j/4AAQSkZJRgABAQ=="
const label = "Slide 1 (256) at revision 4:"
const seen = {
  structuredContent: { ok: true, revision: 4 },
  content: [
    { type: "text", text: "Read revision 4." },
    { type: "text", text: '{"ok":true,"revision":4}' },
    { type: "text", text: label },
    { type: "image", data, mimeType: "image/jpeg" },
  ],
}

it("keeps the screenshot Aira saw in the chat, sending every later turn the exact messages of the one before", async () => {
  const look = call("call_1", edit, { deck, script: 'screenshot({ target: "s:256" })' })
  const again = call("call_2", read, {})
  const link = scripted(
    [{ lines: [ended([look])] }, { lines: [ended([again])] }, { lines: [ended([{ type: "text", text: "Done" }])] }],
    [seen, { structuredContent: { ok: true, revision: 4 } }],
  )
  const { done } = await asking(airaChat(deck), "Look at slide one", link)
  const [, second, third] = link.turnsSent()
  const answered = second?.at(-1) as { content: { content: unknown }[] }
  expect(answered.content[0]?.content).toEqual([
    { type: "text", text: "Read revision 4." },
    { type: "text", text: '{"ok":true,"revision":4}' },
    { type: "text", text: label },
    { type: "image", source: { type: "base64", media_type: "image/jpeg", data } },
  ])
  expect(readTurn({ deck, messages: second }).ok).toBe(true)
  expect(third?.slice(0, second?.length)).toEqual(second)
  expect(readTurn({ deck, messages: third }).ok).toBe(true)
  const saved = savedChat(done, { id: "chat", started: 1, updated: 2 })
  expect(JSON.stringify(saved)).not.toContain(data)
  expect(JSON.stringify(saved)).toContain(label)
})
