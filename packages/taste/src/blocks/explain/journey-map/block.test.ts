import { doomFromTree, propOf } from "@airdesign/doom"
import { expect, it } from "vitest"
import { block, formats, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const context = { theme: styles[0]!.theme, size: formats[0]!.size }

function feelingLine(props: object) {
  const tree = block("journey-map", props, context)
  const { doom } = doomFromTree({ ...context, slides: [{ children: [tree] }] })
  const line = [...doom.nodes.values()].find((node) => propOf(node, "name") === "Feeling line")
  const geometry = line && propOf(line, "geometry")
  if (geometry?.kind !== "path") throw new Error("Expected a path for the feeling line")
  return geometry.d
}

it("draws one unbroken feeling line and tags only the low point", () => {
  const result = JSON.stringify(block("journey-map", {}, context))
  expect(result).toContain("Small-business owner applying for a grant")
  expect(result.match(/"chars":"Low point"/g)).toHaveLength(1)
  expect(result).toContain('"chars":"File list is unclear"')
  expect(feelingLine({}).match(/M/g)).toHaveLength(1)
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
  expect(feelingLine({ phases }).match(/M/g)).toHaveLength(2)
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

it("numbers actions across phase boundaries and leaves a missing feeling unconnected", () => {
  const result = JSON.stringify(
    block(
      "journey-map",
      {
        phases: [
          { phase: "Start", actions: "Picks a book\nSelects a branch", feeling: "high", reason: "Available nearby" },
          { phase: "Wait" },
          { phase: "Collect", actions: "Checks out the book", feeling: "neutral", reason: "No queue" },
        ],
      },
      context,
    ),
  )
  expect(result.match(/"name":"Step number /g)).toHaveLength(3)
  expect(result).toContain('"name":"Step number 3"')
  expect(result).not.toContain("Feeling line")
})

it("can attach a goal to the map and an owner to an opportunity", () => {
  const result = JSON.stringify(
    block(
      "journey-map",
      {
        goal: "Collect the book today",
        phases: [
          { phase: "Start", actions: "Searches the catalogue" },
          { phase: "Wait", opportunity: "Show pickup time", owner: "Branch staff" },
        ],
      },
      context,
    ),
  )
  expect(result).toContain('"chars":"Collect the book today"')
  expect(result).toContain('"chars":"Branch staff"')
})

it("does not label a neutral phase as a low point when the other feeling is unknown", () => {
  const result = JSON.stringify(
    block(
      "journey-map",
      { phases: [{ phase: "Start", feeling: "neutral", reason: "No change" }, { phase: "Wait" }] },
      context,
    ),
  )
  expect(result).not.toContain("Low point")
})

it("keeps older unnumbered actions available and rejects an owner without an opportunity", () => {
  const plain = JSON.stringify(block("journey-map", { numbering: "none" }, context))
  expect(plain).not.toContain("Step number")
  expect(plain).toContain("Searches city site")
  expect(() =>
    block("journey-map", { phases: [{ phase: "Start" }, { phase: "Queue", owner: "Staff" }] }, context),
  ).toThrow(expect.objectContaining({ field: "phases" }))
})

it("shows only the rows a researcher can fill when feelings are unknown throughout", () => {
  const result = JSON.stringify(
    block(
      "journey-map",
      {
        phases: [
          { phase: "Reserve", actions: "Chooses a branch" },
          { phase: "Collect", actions: "Shows the receipt" },
        ],
      },
      context,
    ),
  )
  expect(result).not.toContain("Feeling plot")
  expect(result).not.toContain("Feeling scale")
  expect(result).not.toContain('"chars":"Thoughts"')
  expect(result).toContain('"chars":"Shows the receipt"')
})

it.each([
  [
    "one phase",
    { phases: Array.from({ length: 1 }, (_, at) => ({ phase: `Phase ${String(at + 1)}` })) },
    { field: "phases", code: "block-count", note: /shows no journey/ },
  ],
  [
    "a sixth phase",
    {
      phases: Array.from({ length: 6 }, (_, at) => ({
        phase: `Phase ${String(at + 1)}`,
        actions: "Opens it",
        feeling: "low",
        reason: "It is slow",
      })),
    },
    { field: "phases", code: "block-count", note: /6 phases are more than the 5 .* overview/ },
  ],
  [
    "a fourth action",
    {
      phases: Array.from({ length: 2 }, (_, at) => ({
        phase: `Phase ${String(at + 1)}`,
        actions: "Opens\nReads\nSigns\nSends",
      })),
    },
    { field: "phases", code: "block-count", note: /4 actions in "Phase 1" are more than the 3/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("journey-map", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("journey-map", {}).notes).toEqual([])
  expect(
    notedDraw("journey-map", {
      phases: Array.from({ length: 3 }, (_, at) => ({
        phase: `Phase ${String(at + 1)}`,
        actions:
          "Opens the page\nOpens the page\nOpens the page\nOpens the page\nOpens the page\nOpens the page\nOpens the page\nOpens the page\nOpens the page\nOpens the page\nOpens the page\nOpens the page\nOpens the page\nOpens the page",
      })),
    }).refused,
  ).toMatch(/^box: .*px/)
})
