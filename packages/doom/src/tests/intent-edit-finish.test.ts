import { describe, expect, it, vi } from "vitest"
import type { Intent } from "../intents/intent-read.js"
import { intentSession } from "../intents/intent-edit.js"
import { landCompiled } from "../history/land.js"
import { type Measure, measureWith } from "../layout/measure.js"
import { agent, ids } from "../testing/sample-deck.js"
import { agentDeck, minter, runName } from "../testing/agent-fixtures.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"

vi.mock("../history/land.js", async (original) => {
  const real = await original<typeof import("../history/land.js")>()
  return { ...real, landCompiled: vi.fn(real.landCompiled) }
})

const estimate = measureWith({})
const wide: Measure = (text, theme, width, fit) => {
  const measured = estimate(text, theme, width, fit)
  return { ...measured, w: measured.w * 1.6 }
}

function deleted(by: { readonly measure?: Measure } = {}) {
  const session = intentSession(agentDeck(), {
    author: agent(runName),
    once: "agent-1",
    mint: minter(),
    placement,
    starts,
    ...by,
  })
  const step = session.step({ op: "remove", targets: [ids.card] } as Intent, false)
  let next = step.next()
  while (!next.done) next = step.next(estimate)
  return session
}

describe("intentSession finish", () => {
  it("lands with the measure it is given, so freed line ends follow the fonts that painted them", () => {
    vi.mocked(landCompiled).mockClear()
    expect(deleted().finish(wide)).not.toHaveProperty("refused")
    expect(vi.mocked(landCompiled).mock.calls.at(-1)?.[2].measure).toBe(wide)
  })

  it("lands with the session's own measure when it is given none", () => {
    vi.mocked(landCompiled).mockClear()
    expect(deleted({ measure: wide }).finish()).not.toHaveProperty("refused")
    expect(vi.mocked(landCompiled).mock.calls.at(-1)?.[2].measure).toBe(wide)
  })
})
