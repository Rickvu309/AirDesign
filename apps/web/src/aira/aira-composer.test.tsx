import { createRef } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { AiraComposer } from "@/aira/aira-composer"
import { airaCopy } from "@/copy/aira-copy"

function composer(working: boolean, answering = false, draft = "") {
  return renderToStaticMarkup(
    <AiraComposer
      plan={null}
      target={undefined}
      onRemoveTarget={() => undefined}
      answering={answering}
      draft={draft}
      working={working}
      blocked={undefined}
      field={createRef()}
      files={[]}
      reading={false}
      fileError={undefined}
      dropping={false}
      onFiles={() => undefined}
      onRemove={() => undefined}
      onDraft={() => undefined}
      onSend={() => undefined}
      onStop={() => undefined}
      onFocusChange={() => undefined}
    />,
  )
}

describe("the composer's send button", () => {
  it("is Stop with an orbit while Aira works, in the slot Send leaves", () => {
    const working = composer(true)
    expect(working).toContain('aria-label="Stop"')
    expect(working).toContain("data-aira-orbit")
    expect(working).not.toContain(`aria-label="${airaCopy.send}"`)
    expect(working).not.toContain('type="submit"')
    expect(working.match(/data-aira-send-slot/gu)).toHaveLength(1)
  })

  it("is Send with no orbit when Aira is idle", () => {
    const idle = composer(false)
    expect(idle).toContain(`aria-label="${airaCopy.send}"`)
    expect(idle).not.toContain("data-aira-orbit")
    expect(idle).toContain("data-aira-send-slot")
    expect(idle).toContain('enterKeyHint="send"')
  })

  it("keeps Answer beside Stop when Aira asks a question", () => {
    const asking = composer(true, true)
    expect(asking).toContain(`aria-label="${airaCopy.answer}"`)
    expect(asking).toContain('aria-label="Stop"')
  })

  it("shows a queue submit button beside Stop while Aira works and draft is non-empty", () => {
    const queueing = composer(true, false, "Add a summary slide")
    expect(queueing).toContain('type="submit"')
    expect(queueing).toContain(`aria-label="${airaCopy.addToRequest}"`)
    expect(queueing).toContain('aria-label="Stop"')
    expect(queueing).not.toContain(`title="${airaCopy.attachFiles}"`)

    const whitespaceOnly = composer(true, false, "   ")
    expect(whitespaceOnly).not.toContain('type="submit"')
    expect(whitespaceOnly).toContain('aria-label="Stop"')
  })
})
