import { describe, expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import { drawnBlock as drawn } from "../../../testing/drawn-block.js"

const name = "process-flow"
const deck = { theme: styles.find(({ id }) => id === "consulting")!.theme, size: formats[0]!.size }
const looks = formats.flatMap(({ name: format, size }) =>
  styles.map(({ id, theme }) => [`${format}/${id}`, theme, size] as const),
)
const wide = looks.filter(([look]) => look.startsWith("wide/"))

const step = (how: string, phase: string, more: object = {}) => ({ name: "Step", how, phase, ...more })
const thoughts = {
  steps: [
    step("Detect issue signals (tour time, NPS, social, call)", "Detect"),
    step("Pull context (tours, contact history, prior issues)", "Diagnose"),
    step("Draft remedy options with policy guardrails", "Diagnose", { parallel: "drafts" }),
    step("Draft remedy options with policy guardrails", "Diagnose", { parallel: "drafts" }),
    step("Draft remedy options with policy guardrails", "Diagnose", { parallel: "drafts" }),
    step("Route for approval (if needed)", "Diagnose"),
    { name: "Thought", how: "Judgment on exception, gesture, discretion", phase: "Diagnose" },
    step("Execute remedy and notify stakeholders", "Resolve"),
    step("Confirm resolution with client", "Close the loop"),
    step("Log and learn (root cause, prevention)", "Close the loop"),
  ],
  focus: "Thought",
}

describe("process-flow with phases and a parallel set", () => {
  it.each(wide)("draws the ten-step brief without a problem on %s", (_, theme, size) => {
    expect(drawn(name, thoughts, theme, size).problems).toEqual([])
  })

  it.each(looks)("draws a short phased flow with its own descriptions in parallel boxes on %s", (_, theme, size) => {
    const short = {
      steps: [
        step("Collect the claim", "Intake"),
        step("Check the receipts", "Review", { parallel: "checks" }),
        step("Check the policy", "Review", { parallel: "checks" }),
        step("Pay the claim", "Settle"),
      ],
      focus: "",
    }
    const { problems, named } = drawn(name, short, theme, size)
    expect(problems).toEqual([])
    expect(named("Step 2").x).toBe(named("Step 3").x)
    expect(named("Step 2 how")).toBeUndefined()
  })

  it.each(wide)("draws seven plain steps in one row with no phases on %s", (_, theme, size) => {
    const seven = {
      steps: ["Plan", "Source", "Make", "Check", "Ship", "Bill", "Support"].map((name) => ({
        name,
        how: `${name} the order`,
      })),
      focus: "Check",
    }
    const { problems, named } = drawn(name, seven, theme, size)
    expect(problems).toEqual([])
    expect(named("Plan").y).toBe(named("Support").y)
    expect(named("Plan").x).toBeLessThan(named("Support").x)
  })

  it("fits ten steps on a wide slide when each parallel step says its own how", () => {
    const own = {
      ...thoughts,
      steps: thoughts.steps.map((each, at) =>
        at >= 2 && at <= 4 ? { ...each, how: `Draft remedy option ${"ABC"[at - 2]!} with policy guardrails` } : each,
      ),
    }
    const { problems, named } = drawn(name, own, deck.theme, deck.size)
    expect(problems).toEqual([])
    expect(named("Step 3").w).toBeGreaterThan(named("Step 2").w)
    expect(named("Step 2 how")).toBeDefined()
    expect(named("Step 3 how")).toBeUndefined()
  })

  it.each(wide.flatMap((look) => [1100, 1218].map((w) => [...look, w] as const)))(
    "stacks each phase as a column beside a definition panel on %s at %s px",
    (_, theme, size, w) => {
      const { problems, named } = drawn(name, thoughts, theme, size, { w })
      expect(problems).toEqual([])
      const diagnose = named("Phase column: Diagnose")
      const [pull, draft, route] = [named("Step 2"), named("Step 3"), named("Step 6")]
      expect(draft.y).toBeGreaterThan(pull.y + pull.h)
      expect(route.y).toBeGreaterThan(draft.y + draft.h)
      expect(named("Step 3").y).toBe(named("Step 5").y)
      expect(diagnose.x).toBeLessThanOrEqual(pull.x)
      expect(named("Step 2 to Step 3")).toBeDefined()
      expect(named("Thought to Step 7")).toBeDefined()
    },
  )

  it("keeps the row when the flow fits it, and names a width that fits when nothing readable does", () => {
    expect(drawn(name, thoughts, deck.theme, deck.size).named("Phase column: Diagnose")).toBeUndefined()
    expect(() => block(name, thoughts, { ...deck, room: { w: 1064 } })).toThrow(/at least \d+ px wide/)
  })

  it("stacks the parallel steps in one column between the step that fans out and the step they join", () => {
    const { named } = drawn(name, thoughts, deck.theme, deck.size)
    const [pull, a, b, c, route] = ["Step 2", "Step 3", "Step 4", "Step 5", "Step 6"].map(named)
    expect(a!.x).toBe(b!.x)
    expect(b!.x).toBe(c!.x)
    expect(a!.y + a!.h).toBeLessThanOrEqual(b!.y)
    expect(b!.y + b!.h).toBeLessThanOrEqual(c!.y)
    expect(pull!.x + pull!.w).toBeLessThan(a!.x)
    expect(a!.x + a!.w).toBeLessThan(route!.x)
    for (const draft of ["Step 3", "Step 4", "Step 5"]) {
      expect(named(`Step 2 to ${draft}`)).toBeDefined()
      expect(named(`${draft} to Step 6`)).toBeDefined()
    }
  })

  it("heads each phase over the steps it holds and nothing else", () => {
    const { named } = drawn(name, thoughts, deck.theme, deck.size)
    const diagnose = named("Phase: Diagnose")
    const [pull, route, thought, detect, execute] = ["Step 2", "Step 6", "Thought", "Step", "Step 7"].map(named)
    expect(diagnose.x).toBeLessThanOrEqual(pull!.x)
    expect(diagnose.x + diagnose.w).toBeGreaterThanOrEqual(thought!.x + thought!.w)
    expect(diagnose.x).toBeGreaterThan(detect!.x + detect!.w)
    expect(diagnose.x + diagnose.w).toBeLessThan(execute!.x)
    expect(diagnose.y + diagnose.h).toBeLessThanOrEqual(route!.y)
  })

  it("keeps every single step on the line of the step before it", () => {
    const { named } = drawn(name, thoughts, deck.theme, deck.size)
    const middles = ["Step", "Step 2", "Step 6", "Thought", "Step 7", "Step 8", "Step 9"]
      .map(named)
      .map((box) => box.y + box.h / 2)
    for (const middle of middles) expect(middle).toBeCloseTo(middles[0]!, 0)
  })

  const refused = (props: object) => () => block(name, props, deck)
  it.each([
    [
      "a phase that comes back",
      { steps: [step("A", "One"), step("B", "Two"), step("C", "One")] },
      /next to each other/,
    ],
    [
      "phase on some steps only",
      { steps: [step("A", "One"), step("B", ""), step("C", "One")] },
      /every step its phase/,
    ],
    [
      "two parallel sets in a row",
      {
        steps: [
          step("A", "", { parallel: "x" }),
          step("B", "", { parallel: "x" }),
          step("C", "", { parallel: "y" }),
          step("D", "", { parallel: "y" }),
        ],
      },
      /put the step where they join/,
    ],
    [
      "a parallel set across two phases",
      { steps: [step("A", "One"), step("B", "One", { parallel: "x" }), step("C", "Two", { parallel: "x" })] },
      /keep a parallel set in one phase/,
    ],
    [
      "a focus that names two steps",
      { steps: [step("A", "One"), step("B", "One"), step("C", "Two")], focus: "Step" },
      /its own name/,
    ],
    [
      "chevrons with phases",
      { steps: [step("A", "One"), step("B", "One"), step("C", "Two")], variant: "chevron" },
      /set variant to arrows/,
    ],
  ])("refuses %s, naming the fix", (_, props, note) => {
    expect(refused({ focus: "", ...props })).toThrow(note)
  })
})
