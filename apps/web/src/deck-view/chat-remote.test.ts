import { deckFormat } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { chatDoomRemote } from "./chat-remote"
import { newestCopy } from "./newest-copy"

it("names this code's deck format on each read the chat deck view asks for", async () => {
  const asked: unknown[] = []
  const remote = chatDoomRemote(
    {
      callTool: async (name: string, body: unknown) => {
        asked.push([name, body])
        return { ok: false, refusal: "deck" }
      },
    } as never,
    newestCopy(),
  )
  await remote.open({ deck: "d1" })
  await remote.since({ deck: "d1", rev: 2, wait: true })
  await remote.screenshots?.({ deck: "d1", rev: 2, screenshots: {} as never })
  expect(asked).toEqual([
    ["airdesign_view_open", { deck: "d1", format: deckFormat }],
    ["airdesign_view_since", { deck: "d1", rev: 2, wait: true, format: deckFormat }],
    ["airdesign_view_screenshots", { deck: "d1", rev: 2, screenshots: {}, format: deckFormat }],
  ])
})
