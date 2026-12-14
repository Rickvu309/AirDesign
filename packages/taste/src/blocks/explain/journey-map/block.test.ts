import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"

const context = { theme: styles[0]!.theme, size: formats[0]!.size }

it("draws one unbroken feeling line and tags only the low point", () => {
  const result = JSON.stringify(block("journey-map", {}, context))
  expect(result).toContain("Small-business owner applying for a grant")
  expect(result.match(/"chars":"Low point"/g)).toHaveLength(1)
  expect(result).toContain('"chars":"File list is unclear"')
  expect(result.match(/"d":"M[^"]+"/g)?.find((path) => /M.*M/.test(path))).toBeUndefined()
})

it("breaks the feeling line at a phase with no researched feeling", () => {
  const phases = [
    { phase: "Find grants", feeling: "high", reason: "Deadline is clear" },
    { phase: "Qualify", feeling: "neutral", reason: "Threshold is unclear" },
    { phase: "Get files", feeling: "low", reason: "File list is unclear" },
    { phase: "Apply online", thought: "Did they get my form?" },
    { phase: "See award", feeling: "high", reason: "Grant awarded" },
  ]
  const result = JSON.stringify(block("journey-map", { phases }, context))
  expect(result).not.toContain("Not yet researched")
  expect(result).not.toContain("Point: Apply online")
  expect(result.match(/"d":"M[^"]+"/g)?.find((path) => /M.*M/.test(path))).toBeDefined()
})

it("refuses a sixth phase with advice to split the map", () => {
  const phases = Array.from({ length: 6 }, (_, at) => ({ phase: `Phase ${String(at + 1)}` }))
  expect(() => block("journey-map", { phases }, context)).toThrow(
    expect.objectContaining({ field: "phases", message: expect.stringContaining("overview") }),
  )
})

it("draws two phases with an unknown action and an isolated feeling marker", () => {
  const tree = block(
    "journey-map",
    {
      phases: [
        { phase: "Check eligibility", thought: "Do I qualify?" },
        {
          phase: "Gather supporting documents",
          actions: "Finds the lease",
          feeling: "low",
          reason: "File list is unclear",
        },
      ],
    },
    context,
  )
  const result = JSON.stringify(tree)
  expect(result.match(/"name":"Phase: /g)).toHaveLength(2)
  expect(result).not.toContain("Unknown actions")
  expect(result).not.toContain("Unknown feeling")
  expect(result).toContain("Point: Gather supporting documents")
  expect(result).not.toContain("Feeling line")
})

it("fits five phases with three actions each and a two-line phase heading", () => {
  const phases = ["Find the grant", "Check eligibility", "Gather documents", "Submit the form", "Get a decision"].map(
    (phase) => ({
      phase,
      actions: "Reads the guide\nChecks the dates\nOpens the site",
      thought: "What comes next?",
      feeling: "neutral",
      reason: "Steps are clear",
      opportunity: "Show the next step",
    }),
  )
  for (const w of [1104, 1680]) {
    const tree = block("journey-map", { phases }, { ...context, room: { w, h: 668 } })
    expect(JSON.stringify(tree).match(/"name":"Action: /g)).toHaveLength(15)
  }
})

it("labels the direction of the feeling scale and names the reasons row", () => {
  const result = JSON.stringify(block("journey-map", {}, context))
  for (const words of ["Better", "Worse", "Why"]) expect(result).toContain(`"chars":"${words}"`)
})
