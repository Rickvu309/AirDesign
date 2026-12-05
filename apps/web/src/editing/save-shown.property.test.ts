import type { DeckStatus } from "@airdesign/live"
import { expect, it } from "vitest"
import { saveShown } from "./save-shown"

const statuses: readonly DeckStatus[] = [
  { kind: "saved" },
  { kind: "saving" },
  { kind: "offline" },
  { kind: "failing" },
  { kind: "blocked" },
  { kind: "storage-failed" },
  ...[0, 1, 2, 7].flatMap((edits) =>
    [false, true].map((tooLarge) => ({ kind: "set-aside" as const, edits, tooLarge })),
  ),
]

it("shows Saved only when nothing waits and the device is online, for every status and network", () => {
  for (const status of statuses)
    for (const online of [true, false]) {
      const shown = saveShown({ status, online })
      expect(shown.save === "saved", JSON.stringify({ status, online })).toBe(status.kind === "saved" && online)
      if (shown.save === "offline") expect(online).toBe(false)
      if (!online && status.kind !== "set-aside" && status.kind !== "storage-failed")
        expect(["offline", "saving", "unreached"]).toContain(shown.save)
      expect(shown.notice !== null).toBe(status.kind === "set-aside" || status.kind === "storage-failed")
      if (status.kind === "set-aside") {
        expect(shown.save).toBe("unsaved")
        expect(shown.notice).toBe(
          status.tooLarge ? "set-aside-too-large" : status.edits === 1 ? "set-aside-one" : "set-aside",
        )
      }
    }
})
