import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { airaActivityAfter, withStarting, type Activity } from "@/aira/aira-activity"
import type { AiraEnd, AiraExchange, AiraStep } from "@/aira/aira-loop"
import { ExchangeView } from "@/aira/aira-reply"
import { airaCopy } from "@/copy/aira-copy"
import { productCopy } from "@/copy/product-copy"
import { openedAs } from "@/lib/testing/opened-as"

function exchange(steps: readonly AiraStep[], end: AiraEnd = "done"): AiraExchange {
  return { asked: "Make the title shorter", steps, end, runs: [] }
}

function view(of: AiraExchange, phase?: Activity) {
  return renderToStaticMarkup(
    openedAs(
      "deck",
      <ExchangeView exchange={of} resets={undefined} onUndo={undefined} onRetry={undefined} phase={phase} />,
    ),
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

describe("a call Aira is still writing", () => {
  const start = { type: "tool-start", id: "t1", name: "airdesign_execute" } as const
  const replied = (ids: readonly string[]) =>
    ({
      type: "replied",
      messages: [],
      requestAt: 0,
      content: ids.map((id) => ({ type: "tool_use" as const, id, name: "airdesign_execute", input: {} })),
      usage: { used: 0, allowed: null, resets: "" },
    }) as const

  it("stays on its line from the first word to the call, and thinks again when another call goes first", () => {
    const writing = airaActivityAfter({ phase: "waiting" }, start)
    expect(writing).toMatchObject({ phase: "tool", tool: "t1" })
    expect(airaActivityAfter(writing, { ...start, id: "t2" })).toBe(writing)
    expect(airaActivityAfter(writing, replied(["t1", "t2"]))).toBe(writing)
    expect(airaActivityAfter(writing, replied(["t0", "t1"]))).toEqual({ phase: "next" })
    expect(airaActivityAfter(writing, replied([]))).toEqual({ phase: "next" })
  })

  it("says what the call is for as soon as Aira has said it, and moves on when the call lands early", () => {
    const writing = airaActivityAfter({ phase: "waiting" }, { ...start, said: "First, the orders." })
    const named = airaActivityAfter(writing, { ...start, summary: "The orders come in" })
    expect(withStarting(exchange([], "working"), named).steps.at(-1)).toMatchObject({ summary: "The orders come in" })
    const running = airaActivityAfter({ phase: "waiting" }, { type: "running", id: "t1", name: start.name })
    const next = airaActivityAfter(running, { ...start, id: "t2", summary: "The name" })
    expect(next).toMatchObject({ phase: "tool", tool: "t2" })
    const landed = { type: "landed", run: "run-1", deck: "deck" } as const
    expect(airaActivityAfter(next, { ...landed, id: "t1" })).toBe(next)
    expect(airaActivityAfter(running, { ...landed, id: "t1" })).toEqual({ phase: "next" })
  })

  it("says nothing of a step the reply never names", () => {
    const waiting = { phase: "waiting" } as const
    expect(airaActivityAfter(waiting, { ...start, name: "airdesign_stop_run" })).toBe(waiting)
  })

  it("draws words held back in a planned run above the step, and neither twice nor after the reply ends", () => {
    const writing = airaActivityAfter({ phase: "waiting" }, { ...start, said: "Next, pricing." })
    const drawn = withStarting(exchange([], "working"), writing).steps
    expect(drawn).toEqual([
      { kind: "text", text: "Next, pricing." },
      { kind: "tool", id: "t1", name: "airdesign_execute", state: "working" },
    ])
    expect(withStarting(exchange(drawn, "working"), writing).steps).toBe(drawn)
    expect(withStarting(exchange([], "stopped"), writing).steps).toEqual([])
  })

  it("draws the held words once when they join the chat before the call does", () => {
    const words = { kind: "text", text: "Let me look first." } as const
    const writing = airaActivityAfter({ phase: "waiting" }, { ...start, said: words.text })
    const joined = airaActivityAfter(writing, { type: "text", text: words.text, fresh: true })
    expect(withStarting(exchange([words], "working"), joined).steps).toEqual([
      words,
      { kind: "tool", id: "t1", name: "airdesign_execute", state: "working" },
    ])
  })
})

describe("step motion", () => {
  it("shows only the step that is executing while later steps wait", () => {
    const first = { kind: "tool", id: "first", name: "airdesign_execute", state: "working" } satisfies AiraStep
    const second = { ...first, id: "second" }
    const markup = renderToStaticMarkup(
      openedAs(
        "deck",
        <ExchangeView
          exchange={exchange([first, second], "working")}
          resets={undefined}
          onUndo={undefined}
          onRetry={undefined}
          activeTool={first.id}
        />,
      ),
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

describe("the status line", () => {
  const running = { kind: "tool", id: "t1", name: "airdesign_execute", state: "working" } satisfies AiraStep

  it("shows the moving tiles before its words while Aira works", () => {
    for (const phase of ["waiting", "next", "reconnecting"] as const)
      expect(view(exchange([], "working"), phase)).toMatch(
        /data-aira-activity="[a-z]+"><span[^>]*data-tiles=""[^>]*><i><\/i><i><\/i><i><\/i><\/span><span class="aira-phase-roll/u,
      )
  })

  it("keeps one busy signal: a running step's spinner takes the line's place", () => {
    expect(view(exchange([running], "working"), "tool")).not.toContain("data-aira-activity")
    const markup = renderToStaticMarkup(
      openedAs(
        "deck",
        <ExchangeView
          exchange={exchange([running], "working")}
          resets={undefined}
          onUndo={undefined}
          onRetry={undefined}
          phase="next"
          activeTool={undefined}
        />,
      ),
    )
    expect(markup).toContain('data-aira-activity="next"')
    expect(marks(markup)).not.toContain("progress")
  })

  it("fades the phase words in the first time, without a roll", () => {
    const markup = view(exchange([], "working"), "waiting")
    expect(markup).toMatch(/class="aira-phase-roll[^"]*"[^>]*>.*Thinking/u)
    expect(markup).toContain("aira-phase-first")
    expect(markup).not.toContain("aira-phase-in")
  })
})
