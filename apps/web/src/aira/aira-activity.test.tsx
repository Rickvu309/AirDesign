import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { airaActivityAfter, type Activity } from "@/aira/aira-activity"
import type { AiraEnd, AiraExchange, AiraStep } from "@/aira/aira-loop"
import { ExchangeView } from "@/aira/aira-reply"
import { airaCopy } from "@/copy/aira-copy"
import { productCopy } from "@/copy/product-copy"

function exchange(steps: readonly AiraStep[], end: AiraEnd = "done"): AiraExchange {
  return { asked: "Make the title shorter", steps, end, runs: [] }
}

function view(of: AiraExchange, phase?: Activity) {
  return renderToStaticMarkup(
    <ExchangeView exchange={of} resets={undefined} onUndo={undefined} onRetry={undefined} phase={phase} />,
  )
}

function marks(markup: string): string[] {
  return [...markup.matchAll(/data-step-mark="([a-z]+)"/gu)].map((found) => found[1] ?? "")
}

describe("Aira's reply activity", () => {
  const tool = { kind: "tool", id: "t1", name: "airdesign_execute", state: "working" } satisfies AiraStep
  const text = { kind: "text", text: "I will check the result." } satisfies AiraStep

  it("starts inside an Aira message before the first reply", () => {
    expect(view(exchange([], "working"))).toMatch(/data-role="assistant"[^>]*>.*data-aira-activity="waiting"/u)
    expect(view(exchange([], "working"))).not.toContain(`>${productCopy.agentName}</span>`)
  })

  it("leaves writing and running to the nib and the step, and thinks again after a result", () => {
    const delta = { type: "text", text: text.text } as const
    const writing = airaActivityAfter({ phase: "waiting" }, delta)
    expect(view(exchange([text], "working"), writing?.phase)).not.toContain("data-aira-activity")
    const announced = { type: "tool", id: tool.id, name: tool.name } as const
    expect(airaActivityAfter(writing, announced)).toBe(writing)
    const running = airaActivityAfter(writing, { ...announced, type: "running" })
    expect(airaActivityAfter(running, delta)).toEqual({ phase: "tool", tool: tool.id })
    expect(view(exchange([tool, text], "working"), running?.phase)).not.toContain("data-aira-activity")
    const finished = { ...tool, state: "done" } satisfies AiraStep
    const next = airaActivityAfter(running, {
      type: "answered",
      answer: { type: "tool_result", tool_use_id: tool.id, content: "OK" },
      state: "done",
      run: undefined,
    })
    expect(view(exchange([finished, text], "working"), next?.phase)).toContain(airaCopy.thinking)
    expect(airaActivityAfter(next, delta)).toEqual({ phase: "writing" })
  })

  it("starts a retry from waiting and gives an interrupted reply an ending", () => {
    expect(airaActivityAfter({ phase: "writing" }, { type: "retry" })).toEqual({ phase: "waiting" })
    expect(view(exchange([], "stopped"))).toContain(airaCopy.requestStopped)
    expect(view(exchange([text]))).not.toContain(airaCopy.writing)
  })
})

describe("step motion", () => {
  it("shows only the step that is executing while later steps wait", () => {
    const first = { kind: "tool", id: "first", name: "airdesign_execute", state: "working" } satisfies AiraStep
    const second = { ...first, id: "second" }
    const markup = renderToStaticMarkup(
      <ExchangeView
        exchange={exchange([first, second], "working")}
        resets={undefined}
        onUndo={undefined}
        onRetry={undefined}
        activeTool={first.id}
      />,
    )
    expect(marks(markup)).toEqual(["progress"])
  })
})

describe("a dropped reply", () => {
  const dropped = { type: "reply-dropped", steps: [] } as const

  it("says Aira is reconnecting while the automatic retry waits", () => {
    const waiting = airaActivityAfter({ phase: "writing" }, dropped)
    expect(waiting).toEqual({ phase: "reconnecting" })
    const markup = view(exchange([], "working"), waiting?.phase)
    expect(markup).toContain(airaCopy.reconnecting)
    expect(markup).toContain('data-aira-mark="unplugged"')
    expect(markup).toContain("data-aira-spark")
  })

  it("clears the reconnecting line as soon as the call answers again", () => {
    const waiting = airaActivityAfter({ phase: "writing" }, dropped)
    expect(airaActivityAfter(waiting, { type: "text", text: "Back." })).toEqual({ phase: "writing" })
    expect(airaActivityAfter(waiting, { type: "tool", id: "t1", name: "airdesign_execute" })).toEqual({
      phase: "waiting",
    })
    expect(airaActivityAfter(waiting, { type: "end", end: "connection-lost" })).toBeUndefined()
    expect(view(exchange([], "working"), "writing")).not.toContain(airaCopy.reconnecting)
  })
})

describe("the status mark", () => {
  it("sweeps the halo leg round the star while Aira thinks, with no circle drawn", () => {
    const markup = view(exchange([], "working"), "waiting")
    expect(markup).toContain('data-aira-mark="halo"')
    expect(markup).toContain("data-aira-halo-leg")
    expect(markup).not.toContain("<circle")
    expect(markup).not.toContain("data-compass")
  })

  it("rolls the phase words in", () => {
    expect(view(exchange([], "working"), "waiting")).toMatch(/class="aira-phase-roll[^"]*"[^>]*>.*Thinking/u)
  })
})
