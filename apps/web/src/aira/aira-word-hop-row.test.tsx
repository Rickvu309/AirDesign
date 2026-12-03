import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import type { AiraEnd, AiraStep } from "@/aira/aira-loop"
import { ExchangeView } from "@/aira/aira-reply"
import type { RunSlides } from "@/aira/aira-run-views"
import { airaCopy } from "@/copy/aira-copy"

const steps: readonly AiraStep[] = [
  { kind: "tool", id: "a", name: "airdesign_execute", state: "done", lone: ["t:12"] },
  { kind: "tool", id: "b", name: "airdesign_execute", state: "done", cleared: ["t:12"] },
]

const slides = (text?: string): RunSlides => ({
  numberOf: () => 3,
  lineEnd: () => ({ slide: 3, ...(text === undefined ? {} : { text }) }),
  paint: () => null,
  select: () => undefined,
  changed: () => [],
})

const view = (end: AiraEnd, text?: string) =>
  renderToStaticMarkup(
    <ExchangeView
      exchange={{ asked: "Fix slide three", steps, end, runs: [] }}
      resets={undefined}
      onUndo={undefined}
      onRetry={undefined}
      runSlides={slides(text)}
    />,
  )

describe("the word hop", () => {
  it("plays the newest fix of a working run, with the word on its own line", () => {
    const shown = view("working", "No more missed pickup slots at the port")
    expect(shown).toContain('data-aira-word-hop="alone"')
    expect(shown).toContain(airaCopy.wordKept("port", 3))
    expect(shown).toContain(">port</span>")
  })

  it("keeps a finished run's fix in the steps chip, without the hop", () => {
    const shown = view("done", "No more missed pickup slots at the port")
    expect(shown).not.toContain("data-aira-word-hop")
    expect(shown).toContain(`>3</span></span><span>${airaCopy.stepsDone(3)}`)
  })

  it("says the fix without the hop when the word cannot be read", () => {
    const shown = view("working")
    expect(shown).toContain(airaCopy.wordKept(undefined, 3))
    expect(shown).not.toContain("aira-hop-text")
  })
})
