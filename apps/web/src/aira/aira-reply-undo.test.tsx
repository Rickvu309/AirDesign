import { limits } from "@airdesign/doom"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import type { AiraEnd, AiraExchange } from "@/aira/aira-loop"
import { ExchangeView } from "@/aira/aira-reply"
import { agentRunsCopy } from "@/copy/agent-runs-copy"
import { airaCopy } from "@/copy/aira-copy"
import { productCopy } from "@/copy/product-copy"
import { openedAs } from "@/lib/testing/opened-as"

function offered(end: AiraEnd, undoFailed: AiraExchange["undoFailed"]) {
  const exchange: AiraExchange = {
    asked: "Make the title shorter",
    steps: [{ kind: "tool", id: "t1", name: "airdesign_execute", state: "done" }],
    end,
    runs: ["r1"],
    ...(undoFailed === undefined ? {} : { undoFailed }),
  }
  return renderToStaticMarkup(
    openedAs(
      "deck",
      <ExchangeView exchange={exchange} resets={undefined} onUndo={() => undefined} onRetry={undefined} />,
    ),
  )
}

describe("a reply whose undo was refused for a reason retrying cannot change", () => {
  it("says undo reaches back 7 days and offers Undo no more", () => {
    const markup = offered("done", "expired")
    expect(markup).toContain(agentRunsCopy.undoTooOld(limits.undoDays))
    expect(markup).not.toContain(`>${productCopy.undo}<`)
  })

  it("says the run made too many changes and offers Undo no more", () => {
    const markup = offered("done", "size")
    expect(markup).toContain(agentRunsCopy.undoTooLarge)
    expect(markup).not.toContain(`>${productCopy.undo}<`)
  })

  it("leaves Undo off a failed reply's card too", () => {
    const markup = offered("failed", "expired")
    expect(markup).toContain(airaCopy.failedTitle)
    expect(markup).not.toContain(`>${productCopy.undo}<`)
  })

  it("keeps Undo after a connection failure, which a retry can get past", () => {
    expect(offered("done", true)).toContain(`>${productCopy.undo}<`)
  })
})

it("says after Undo that another file Aira changed keeps its changes", () => {
  const other = { deck: "german", run: "r2", rev: 4 }
  const view = (others: AiraExchange["others"]) =>
    renderToStaticMarkup(
      openedAs(
        "motion",
        <ExchangeView
          exchange={{ asked: "Rename it", steps: [], end: "undone", runs: ["r1"], ...(others ? { others } : {}) }}
          resets={undefined}
          onUndo={undefined}
          onRetry={undefined}
        />,
      ),
    )
  expect(view([other, { ...other, run: "r3" }])).toContain(airaCopy.othersNotUndone(1))
  expect(view(undefined)).not.toContain(airaCopy.othersNotUndone(1))
})
