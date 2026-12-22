import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object = {}) {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block("org-chart", props, { theme, size })] }] })
  const boxes = new Map<string, Box>()
  const nodes = new Map<string, doom.Node>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      boxes.set(doom.propOf(stored, "name") ?? "", box)
      nodes.set(doom.propOf(stored, "name") ?? "", stored)
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    box: (name: string) => boxes.get(name)!,
    centre: (name: string) => boxes.get(name)!.x + boxes.get(name)!.w / 2,
    has: (name: string) => boxes.has(name),
    words: (name: string) => doom.propOf(nodes.get(name), "text")?.chars ?? "",
    dash: (name: string) => doom.propOf(nodes.get(name), "stroke")?.dash,
    sites: (name: string) => {
      const geometry = doom.propOf(nodes.get(name), "geometry")
      return geometry?.kind === "line" && "site" in geometry.start && "site" in geometry.end
        ? `${geometry.start.site}${geometry.end.site}`
        : ""
    },
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const head = "Finance"
const directors = ["Treasury", "Tax", "Planning"]
const teams = ["Cash", "Risk", "Budget", "Forecast"]

const post = (role: string, reports: readonly object[] = [], more: object = {}) => ({ role, ...more, reports })

describe("org chart", () => {
  it("draws the comparison with current and proposed posts when none are supplied", () => {
    const chart = drawn({ variant: "comparison" })
    expect(chart.sites("Current: Finance to Current: Planning")).toBe("bt")
    expect(chart.sites("Proposed: Finance to Proposed: Budget")).toBe("bt")
    expect(chart.problems()).toEqual([])
  })

  it("places current and proposed reporting trees side by side with separate reporting lines", () => {
    const chart = drawn({
      variant: "comparison",
      posts: [post("Finance", [post("Planning")]), post("Finance", [post("Treasury")])],
    })
    expect(chart.words("Current structure")).toBe("Current structure")
    expect(chart.words("Proposed structure")).toBe("Proposed structure")
    const current = chart.box("Current: Finance")
    const proposed = chart.box("Proposed: Finance")
    expect(current.x + current.w).toBeLessThan(proposed.x)
    expect(current.y).toBeCloseTo(proposed.y)
    expect(chart.sites("Current: Finance to Current: Planning")).toBe("bt")
    expect(chart.sites("Proposed: Finance to Proposed: Treasury")).toBe("bt")
    expect(chart.problems()).toEqual([])
    expect(() => drawn({ variant: "comparison", posts: [post("Finance")] })).toThrow(/current.*proposed/i)
  })

  it("puts one head on top, each rank on one line, and every box of a rank the same width and height", () => {
    const chart = drawn()
    for (const rank of [directors, teams]) {
      const first = chart.box(rank[0]!)
      for (const role of rank) {
        expect(chart.box(role).y, role).toBeCloseTo(first.y)
        expect(chart.box(role).w, role).toBeCloseTo(first.w)
        expect(chart.box(role).h, role).toBeCloseTo(first.h)
      }
    }
    expect(chart.box(head).y + chart.box(head).h).toBeLessThan(chart.box(directors[0]!).y)
    expect(chart.box(directors[0]!).y + chart.box(directors[0]!).h).toBeLessThan(chart.box(teams[0]!).y)
    expect(chart.problems()).toEqual([])
  })

  it("centres each manager over its reports and joins them from above", () => {
    const chart = drawn()
    expect(chart.centre(head)).toBeCloseTo((chart.centre(directors[0]!) + chart.centre(directors[2]!)) / 2)
    expect(chart.centre("Treasury")).toBeCloseTo((chart.centre("Cash") + chart.centre("Risk")) / 2)
    expect(chart.sites(`${head} to Tax`)).toBe("bt")
    expect(chart.sites("Planning to Forecast")).toBe("bt")
  })

  it("draws a staff post beside its manager on the manager's rank, joined from the side", () => {
    const chart = drawn()
    const middle = (name: string) => chart.box(name).y + chart.box(name).h / 2
    expect(middle("Finance office")).toBeCloseTo(middle(head))
    expect(chart.box("Finance office").h).toBeLessThanOrEqual(chart.box(head).h)
    expect(chart.box("Finance office").x).toBeGreaterThan(chart.box(head).x + chart.box(head).w)
    expect(chart.sites(`${head} to Finance office`)).toBe("rl")
  })

  it("draws a vacant post with a dashed outline and says it is vacant", () => {
    const chart = drawn()
    expect(chart.words("Forecast")).toBe("Forecast\nVacant")
    expect(chart.dash("Forecast")).toBe("dash")
    expect(chart.words("Budget")).toBe("Budget\nHannah Price")
    expect(chart.dash("Budget")).toBe("solid")
  })

  it("names the organisation, the date and where the structure came from", () => {
    const chart = drawn({ source: "Source: HR system" })
    expect(chart.words("Organisation")).toBe("Halden Foods finance function, from 1 January 2027")
    expect(chart.words("Source")).toBe("Source: HR system")
  })

  it("draws a head and one report at the rank gap, with nothing added to balance them", () => {
    const chart = drawn({ posts: [post("Director", [post("Analyst")])] })
    expect(chart.box("Analyst").y - (chart.box("Director").y + chart.box("Director").h)).toBeCloseTo(48)
    expect(chart.has("Director and staff")).toBe(false)
    expect(chart.problems()).toEqual([])
  })

  const refused = (props: object) => () => block("org-chart", props, { theme, size })
  const named = (role: string, person = "Ann Lee") => post(role, [], { person })

  it.each([
    ["a second head", { posts: [post("Chair"), post("Chief executive")] }, /both head the chart/],
    [
      "a post with two managers",
      { posts: [post("Director", [post("Sales", [post("Analyst")]), post("Marketing", [post("Analyst")])])] },
      /Analyst reports to Sales and Marketing.*architecture block/,
    ],
    ["two posts with one name", { posts: [post("Director", [post("Analyst"), post("Analyst")])] }, /its own name/],
    [
      "a report named like the head",
      { posts: [post("Director", [post("Director")])] },
      /two posts are named "Director"/,
    ],
    [
      "a vacant post that names a person",
      {
        posts: [
          post(
            "Director",
            [named("Sales")].map((each) => ({ ...each, vacant: true })),
          ),
        ],
      },
      /names no person/,
    ],
    [
      "a staff post with reports",
      { posts: [post("Director", [post("Adviser", [post("Analyst")], { staff: true })])] },
      /manages no one/,
    ],
    [
      "two staff posts under one manager",
      { posts: [post("Director", [post("Adviser", [], { staff: true }), post("Assistant", [], { staff: true })])] },
      /one office/,
    ],
    ["a head drawn as staff", { posts: [post("Director", [], { staff: true })] }, /heads the chart/],
    [
      "a chart taller than the slide's body",
      {
        posts: [
          [
            "Chief executive officer",
            "Chief operating officer",
            "Regional operations director",
            "Area manager",
          ].reduceRight(
            (under: object, role) => post(role, [under], { person: "Alexandra Montgomery-Clarke" }),
            post("Store manager", [], { person: "Alexandra Montgomery-Clarke" }),
          ),
        ],
      },
      /px of height and a slide's body holds/,
    ],
    [
      "a rank wider than the slide",
      {
        posts: [
          post(
            "Director",
            Array.from({ length: 8 }, (_, at) => post(`Region ${String(at + 1)}`)),
          ),
        ],
      },
      /px of width.*states the count/,
    ],
  ])("refuses %s", (_, props, message) => {
    expect(refused(props)).toThrow(message)
  })
})

const line = (ranks: number, rank = 1): object => ({
  role: `Rank ${String(rank)}`,
  ...(rank < ranks ? { reports: [line(ranks, rank + 1)] } : {}),
})

it.each([
  ["a sixth rank", { posts: [line(6)] }, { field: "posts", code: "block-count", note: /6 ranks are more than the 5/ }],
  [
    "a person on some posts of a rank",
    { posts: [{ role: "Director", reports: [{ role: "Sales", person: "Ann Lee" }, { role: "Marketing" }] }] },
    { field: "posts", code: "block-form", note: /"Marketing" shows no person while "Sales"/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("org-chart", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes", () => {
  expect(notedDraw("org-chart", {}).notes).toEqual([])
})

it("notes a thirty-first post, and refuses by width or depth what the slide cannot hold", () => {
  const reports = Array.from({ length: 30 }, (_, at) => ({ role: `Region ${String(at)}` }))
  const many = notedDraw("org-chart", { posts: [{ role: "Director", reports }] })
  expect(many.notes[0]).toMatchObject({
    code: "block-count",
    note: expect.stringMatching(/31 posts .* states the count/),
  })
  expect(many.refused).toMatch(/^box: .*px of width/)
  expect(notedDraw("org-chart", { posts: [line(8)] }).refused).toMatch(/8 ranks deep/)
})
