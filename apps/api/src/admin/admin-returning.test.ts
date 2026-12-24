import { expect, it } from "vitest"
import { returningOf, returningSince } from "./admin-returning.js"

const day = 86_400_000
const monday = Date.UTC(2026, 11, 21)
const now = monday + 3.5 * day
const person = (name: string, signedUp: number | null) => ({
  email: `${name.toLowerCase()}@example.com`,
  name,
  signedUp: signedUp === null ? null : new Date(signedUp),
})
const edit = (name: string, at: number) => ({ who: `${name}@example.com`, at })
const none: ReadonlySet<string> = new Set()

it("counts who edited in each week since the week they signed up, newest sign-ups first", () => {
  const { weeks } = returningOf({
    now,
    people: [person("Ana", monday - 7 * day), person("Bo", monday - 1), person("Cy", monday)],
    edits: [edit("ana", monday - 6 * day), edit("ana", monday), edit("ana", now), edit("bo", monday - 1)],
    connected: none,
  })
  expect(weeks).toEqual([
    { from: "2026-12-21", people: 1, back: [0], who: [{ email: "cy@example.com", name: "Cy", weeks: [] }] },
    {
      from: "2026-12-14",
      people: 2,
      back: [2, 1],
      who: [
        { email: "ana@example.com", name: "Ana", weeks: [0, 1] },
        { email: "bo@example.com", name: "Bo", weeks: [0] },
      ],
    },
  ])
})

it("leaves out people with no sign-up date and people from more than eight weeks ago, and counts both", () => {
  const { weeks, undated, earlier } = returningOf({
    now,
    people: [person("Ana", null), person("Bo", returningSince(now) - 1), person("Cy", returningSince(now))],
    edits: [edit("ana", now), edit("bo", now), edit("cy", now)],
    connected: none,
  })
  expect({ undated, earlier }).toEqual({ undated: 1, earlier: 1 })
  expect(weeks).toMatchObject([{ from: "2026-11-02", people: 1, back: [0, 0, 0, 0, 0, 0, 0, 1] }])
})

it("splits by their own agent over whole weeks only, so a week still running lowers no one", () => {
  const { agentSplit } = returningOf({
    now,
    people: [
      person("Ana", monday - 14 * day),
      person("Bo", monday - 7 * day),
      person("Cy", monday - 7 * day),
      person("Di", monday),
    ],
    edits: [edit("ana", monday - 14 * day), edit("ana", monday - 7 * day), edit("bo", monday - 7 * day)],
    connected: new Set(["ana@example.com", "bo@example.com"]),
  })
  expect(agentSplit).toEqual({
    connected: [
      { people: 2, back: 2 },
      { people: 1, back: 1 },
    ],
    none: [
      { people: 1, back: 0 },
      { people: 0, back: 0 },
    ],
  })
})

it("names at most 50 people of a week, those who came back most first, and still counts everyone", () => {
  const names = Array.from({ length: 60 }, (_, at) => `p${String(at).padStart(2, "0")}`)
  const { weeks } = returningOf({
    now,
    people: names.map((name) => person(name, monday)),
    edits: [edit("p59", now)],
    connected: none,
  })
  expect(weeks[0]).toMatchObject({ people: 60, back: [1] })
  expect(weeks[0]?.who).toHaveLength(50)
  expect(weeks[0]?.who[0]?.name).toBe("p59")
})

it("puts a sign-up stamped just ahead of the clock in this week", () => {
  const { weeks } = returningOf({ now, people: [person("Ana", now + 7 * day)], edits: [], connected: none })
  expect(weeks).toMatchObject([{ from: "2026-12-21", back: [0] }])
})
