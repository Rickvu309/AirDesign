import { fileURLToPath } from "node:url"
import fc from "fast-check"
import { propertyParameters } from "../shared/property-seed.mjs"
import { raceTitle, recordRace } from "./race-issue.mjs"
import { isOpenIssuesRead, openIssuesAnswer } from "./open-issues-fake.mjs"

const parameters = (test, index, numRuns) =>
  propertyParameters({ env: process.env, parameters: { numRuns }, file: fileURLToPath(import.meta.url), test, index })

const repository = "o/r"
const issueUrl = (number) => `https://github.com/${repository}/issues/${number}`
const test = { file: "tests/browser/move.spec.ts", line: 4, name: "moves a layer where it is dropped" }
const other = { ...test, name: "keeps a frame" }
const commit = "c".repeat(40)

const world = fc.record({
  open: fc.subarray([test, other]),
  closed: fc.array(
    fc.record({
      of: fc.constantFrom(test, other),
      pulls: fc.array(
        fc.record({
          merged: fc.boolean(),
          day: fc.integer({ min: 10, max: 28 }),
          holds: fc.constantFrom("ahead", "identical", "behind", "diverged"),
        }),
        { maxLength: 2 },
      ),
    }),
    { maxLength: 3 },
  ),
})

await fc.assert(
  fc.property(world, ({ open, closed }) => {
    const did = []
    const openIssues = open.map((each, at) => ({ number: 100 + at, title: raceTitle(each), url: issueUrl(100 + at) }))
    const closedIssues = closed.map(({ of, pulls }, at) => ({
      number: 200 + at,
      title: raceTitle(of),
      url: issueUrl(200 + at),
      closedByPullRequestsReferences: {
        nodes: pulls.map(({ merged, day }, index) => ({
          number: 300 + at * 10 + index,
          state: merged ? "MERGED" : "CLOSED",
          mergedAt: merged ? `2026-11-${String(day)}T00:00:0${String(index)}Z` : null,
          mergeCommit: merged ? { oid: `${String(at)}${String(index)}`.padEnd(40, "f") } : null,
        })),
      },
    }))
    const holds = new Map(
      closed.flatMap(({ pulls }, at) =>
        pulls.map(({ holds }, index) => [`${String(at)}${String(index)}`.padEnd(40, "f"), holds]),
      ),
    )
    const gh = (args) => {
      const [first, second] = args
      if (isOpenIssuesRead(args)) return { status: 0, stdout: openIssuesAnswer(openIssues), stderr: "" }
      if (first === "api" && second === "graphql")
        return { status: 0, stdout: JSON.stringify({ data: { search: { nodes: closedIssues } } }), stderr: "" }
      if (first === "api" && second.startsWith(`repos/${repository}/compare/`))
        return { status: 0, stdout: `${holds.get(second.split("/compare/")[1].split("...")[0])}\n`, stderr: "" }
      if (first === "issue" && ["comment", "reopen"].includes(second)) {
        did.push(`${second} ${args[2]}`)
        return { status: 0, stdout: `${issueUrl(args[2])}\n`, stderr: "" }
      }
      if (first === "issue" && second === "create") {
        did.push("create")
        return { status: 0, stdout: `${issueUrl(999)}\n`, stderr: "" }
      }
      return { status: 1, stdout: "", stderr: `unexpected gh ${args.join(" ")}` }
    }
    const result = recordRace({ gh, repository, test, excerpt: "Expected 1", commit, seen: "in ci" })
    const known = openIssues.find((issue) => issue.title === raceTitle(test))
    const fixes = closed
      .flatMap(({ of, pulls }, at) =>
        of === test
          ? pulls.flatMap((pull, index) =>
              pull.merged ? [{ issue: 200 + at, day: pull.day, index, holds: pull.holds }] : [],
            )
          : [],
      )
      .sort((a, b) => b.day - a.day || b.index - a.index)
    const newest = fixes[0]
    const expected =
      known !== undefined
        ? [`comment ${known.number}`]
        : newest === undefined
          ? ["create"]
          : ["ahead", "identical"].includes(newest.holds)
            ? [`reopen ${newest.issue}`, `comment ${newest.issue}`]
            : [`comment ${newest.issue}`]
    if (JSON.stringify(did) !== JSON.stringify(expected))
      throw new Error(`recorded the race by ${JSON.stringify(did)}, not ${JSON.stringify(expected)}`)
    if (typeof result.url !== "string")
      throw new Error(`a race was recorded without an issue: ${JSON.stringify(result)}`)
  }),
  parameters(
    "records every race on one issue: the open one, else the fixed one reopened or told it predates the fix, else a new one",
    0,
    300,
  ),
)
