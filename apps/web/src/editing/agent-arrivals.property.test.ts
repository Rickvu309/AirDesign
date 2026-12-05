import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { expect, it } from "vitest"
import { agentArrivals } from "./agent-arrivals"
import { testTheme } from "@airdesign/doom/testing"

const grown = doom.doomFromTree({
  theme: testTheme,
  slides: [
    {
      children: [
        { type: "shape", name: "Title" },
        { type: "frame", name: "Card" },
      ],
    },
  ],
})
const slide = grown.slides[0]!
const [title, card] = grown.doom.children.get(slide)!

type Step = {
  readonly who: "person" | "c1" | "c2"
  readonly start: boolean
  readonly names: readonly ("title" | "card")[]
  readonly makes: number
}

const step: fc.Arbitrary<Step> = fc.record({
  who: fc.constantFrom("person" as const, "c1" as const, "c2" as const),
  start: fc.boolean(),
  names: fc.subarray(["title", "card"] as const),
  makes: fc.nat(2),
})

type Landed = { readonly fold: doom.Doom; readonly agent: boolean; readonly wrote: ReadonlySet<doom.NodeId> }

function history(steps: readonly Step[]): readonly Landed[] {
  const out: Landed[] = [{ fold: grown.doom, agent: false, wrote: new Set() }]
  const started = new Set<string>()
  let made = 0
  steps.forEach((each, at) => {
    const fold = out.at(-1)!.fold
    const agent = each.who !== "person"
    const opening = agent && (each.start || !started.has(each.who))
    const author: doom.Author = agent
      ? { kind: "agent", id: "claude", run: each.who, ...(opening ? { name: "Claude Code" } : {}) }
      : { kind: "person", id: "quan" }
    const writes: doom.Write[] = []
    for (const which of each.names)
      writes.push({ node: which === "title" ? title! : card!, prop: "name", value: `${which} ${String(at)}` })
    for (let count = 0; count < each.makes; count += 1) {
      const node = doom.nodeId(`m:${String((made += 1))}`)
      writes.push({ node, prop: "type", value: "shape" })
      writes.push({ node, prop: "parent", value: { id: slide, at: doom.orderKeyBetween(null, null) } })
    }
    if (writes.length === 0) writes.push({ node: title!, prop: "name", value: `again ${String(at)}` })
    const next = doom.applyEdit(fold, {
      once: `e${String(at)}`,
      author,
      ...(opening && !started.has(each.who) ? { phase: "start" as const } : {}),
      writes,
      rev: doom.rev(fold.rev + 1),
    })
    if (doom.isRefusal(next)) return
    if (agent) started.add(each.who)
    out.push({ fold: next, agent, wrote: new Set(writes.map((write) => write.node)) })
  })
  return out
}

it("traces only layers an agent wrote after both the view before and the edits caught up on open", () => {
  fc.assert(
    fc.property(
      fc.array(step, { minLength: 1, maxLength: 10 }),
      fc.nat(),
      fc.nat(),
      fc.nat(),
      (steps, beforeAt, afterAt, caughtAt) => {
        const landed = history(steps)
        const after = landed.length - 1 - (afterAt % landed.length)
        const before = beforeAt % (after + 1)
        const caught = doom.rev(grown.doom.rev + (caughtAt % (after + 1)))
        const from = Math.max(landed[before]!.fold.rev, caught)
        const arrivals = agentArrivals(landed[before]!.fold, landed[after]!.fold, caught)
        for (const [id, arrival] of arrivals) {
          const by = landed.filter(
            (each) => each.agent && each.fold.rev > from && each.fold.rev <= landed[after]!.fold.rev,
          )
          expect(by.some((each) => each.wrote.has(id))).toBe(true)
          if (arrival.kind === "made") expect(landed[before]!.fold.nodes.has(id)).toBe(false)
        }
      },
    ),
    { numRuns: 300 },
  )
})
