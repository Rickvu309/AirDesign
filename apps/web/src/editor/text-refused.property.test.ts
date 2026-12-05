import fc from "fast-check"
import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { refusedText } from "./text-refused"

const once = fc.constantFrom("o:1", "o:2", "o:3", "o:4", "o:5", "o:6")
const draft = doom.textFromMarkdown("Kept words", "body")
const node = doom.nodeId("t:1")

it("keeps the typed words in the box exactly when a refusal names one of their edits, whatever else was refused", () => {
  fc.assert(
    fc.property(
      fc.array(fc.record({ once }), { maxLength: 6 }),
      fc.option(fc.uniqueArray(once, { maxLength: 4 }), { nil: null }),
      (notices, onces) => {
        const sent = onces === null ? null : { node, draft, onces }
        const shown = refusedText(notices, sent)
        const mine = sent === null ? [] : notices.filter((notice) => sent.onces.includes(notice.once))
        expect(shown === null).toBe(mine.length === 0)
        if (shown === null) return
        expect(shown.node).toBe(node)
        expect(shown.draft).toBe(draft)
        expect(shown.only).toBe(mine.length === notices.length)
      },
    ),
    { numRuns: 300 },
  )
})
