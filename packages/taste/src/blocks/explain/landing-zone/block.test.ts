import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import {
  haldenAccounts,
  haldenGroups,
  haldenGuardrails,
  haldenPoster,
  haldenPosterTitle,
  haldenRoot,
} from "./sample.js"
import { lineProblems } from "../../../line-problems.js"
import { problemRules } from "../../../problem-rules.js"
import { styles } from "../../../variables/index.js"
import { formats } from "../../../variables/index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const measure = doom.measureWith({})
const wide = formats.find(({ name }) => name === "wide")!
const deck = { theme: styles.find(({ id }) => id === "consulting")!.theme, size: wide.size }

function laid(props: unknown, on: Parameters<typeof block>[2] = deck) {
  const tree = block("landing-zone", props, on)
  const grown = doom.doomFromTree({ ...on, slides: [{ children: [tree] }] })
  const slide = grown.slides[0]!
  const layers = doom.resolveSlide(grown.doom, slide, measure)
  const flat: doom.Resolved[] = []
  const walk = (layer: doom.Resolved) => {
    flat.push(layer)
    for (const child of layer.children ?? []) walk(child)
  }
  layers.forEach(walk)
  const nameOf = (layer: doom.Resolved) => doom.propOf(grown.doom.nodes.get(doom.readNodeId(layer.id)!), "name") ?? ""
  return {
    root: doom.childrenOf(grown.doom, slide)[0]!,
    problems: [
      ...doom.slideLayoutProblems(grown.doom, slide, layers, measure, problemRules),
      ...lineProblems(grown.doom, layers),
    ],
    names: flat.map(nameOf),
    texts: flat.flatMap(({ text }) => (text === null ? [] : [text.lines.flatMap(({ runs }) => runs)])),
  }
}

const sample = { groups: haldenGroups, accounts: haldenAccounts, guardrails: haldenGuardrails }

describe("landing-zone", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws the Halden Foods sample in ${id} at ${format.name} without a problem`, () => {
        const { problems, names } = laid({}, { theme, size: format.size })
        expect(problems).toEqual([])
        expect(names.filter((name) => /^Group: [\w-]+$/u.test(name))).toEqual([
          "Group: Security",
          "Group: Infrastructure",
          "Group: Workloads",
        ])
        expect(names.filter((name) => name.startsWith("Control strip: "))).toEqual([])
      })

  for (const { id, theme } of styles)
    it(`draws the poster sample in ${id} without a problem`, () => {
      const { problems, texts } = laid({ ...haldenPoster, title: haldenPosterTitle }, { theme, size: wide.size })
      expect(problems).toEqual([])
      expect(Math.min(...texts.flat().map(({ size }) => size))).toBeGreaterThanOrEqual(24)
    })

  it("numbers each guardrail once, where it is assigned on the tree", () => {
    const { names } = laid({})
    expect(names.filter((name) => name.startsWith("Guardrail mark: "))).toHaveLength(4)
    expect(names.filter((name) => /^Control \d+: /u.test(name))).toEqual([])
  })

  it("keeps a guardrail with an unconfirmed scope out of the inherited lists", () => {
    const guardrails = haldenGuardrails.map((guardrail) =>
      guardrail.scope === "Security" ? { ...guardrail, confirmed: false } : guardrail,
    )
    const { names, texts, problems } = laid({ ...sample, guardrails })
    expect(problems).toEqual([])
    expect(
      texts.some((runs) => runs.map(({ text }) => text).join("") === "Keep AWS CloudTrail on (scope unconfirmed)"),
    ).toBe(true)
    expect(names.filter((name) => /^Control \d+: /u.test(name))).toEqual([])
  })

  it("draws the smallest landing zone, one shared and one workload account", () => {
    const { problems, root } = laid(
      {
        groups: [{ name: "Platform" }, { name: "Workloads" }],
        accounts: [
          { name: "Shared Network Services", group: "Platform", kind: "shared", controls: [] },
          { name: "Payments", group: "Workloads", kind: "workload", controls: [] },
        ],
        guardrails: [{ name: "Deny leaving the organization", scope: haldenRoot }],
      },
      { ...deck, room: { w: 1000 } },
    )
    expect(problems).toEqual([])
    expect(doom.propOf(root, "sizing")?.minW).toBe(1000)
  })

  it.each([
    [{ posts: [{ role: "Chief executive" }] }, "people reporting lines: use org-chart"],
    [{ tenants: ["Acme", "Globex"] }, "tenants sharing resources: use tenancy-model"],
    [{ groups: haldenGroups, accounts: haldenAccounts }, "give the guardrails"],
    [{ ...sample, guardrails: [{ name: "Deny everything", scope: "Marketing" }] }, "which names nothing"],
    [{ ...sample, guardrails: [{ name: "Deny everything", scope: "" }] }, "which names nothing"],
    [{ ...sample, groups: [] }, "give the management groups"],
    [
      { ...sample, accounts: [...haldenAccounts, { name: "Stray", group: "Finance", kind: "workload", controls: [] }] },
      "which names no group",
    ],
  ])("refuses %j", (props, note) => {
    expect(() => block("landing-zone", props, deck)).toThrow(note)
  })

  it("refuses a group that holds both groups and accounts", () => {
    const groups = [...haldenGroups, { name: "Production", parent: "Workloads" }]
    expect(() => block("landing-zone", { ...sample, groups }, deck)).toThrow("holds both groups and accounts")
  })

  it("moves two group ranks to the poster with every text at 24 px or more", () => {
    const { root, problems, names, texts } = laid(haldenPoster)
    expect(doom.propOf(root, "origin")?.form).toBe("poster")
    expect(doom.propOf(root, "box")).toMatchObject({ w: 1760, h: 880 })
    expect(problems).toEqual([])
    expect(names.filter((name) => name.startsWith("Control strip: "))).toEqual([])
    expect(Math.min(...texts.flat().map(({ size }) => size))).toBe(24)
  })

  it("notes the slide size for a poster zone and a zone beyond the poster, and refuses each when it cannot fit", () => {
    expect(notedDraw("landing-zone", {}).notes).toEqual([])
    const small = notedDraw("landing-zone", { ...haldenPoster, size: "slide" })
    expect(small.notes).toContainEqual(expect.objectContaining({ note: expect.stringContaining("auto or poster") }))
    expect(small.refused).toMatch(/^box: .*px of width/)
    const extra = [1, 2, 3].map((at) => ({
      name: `Analytics ${String(at)}`,
      group: "Non-production",
      kind: "workload",
      controls: [],
    }))
    const big = notedDraw("landing-zone", { ...haldenPoster, accounts: [...haldenPoster.accounts, ...extra] })
    expect(big.notes).toContainEqual(
      expect.objectContaining({ code: "block-count", note: expect.stringContaining("Split it into two diagrams") }),
    )
    expect(big.refused).toMatch(/^box: /)
  })

  it("draws no guardrail, an empty group and a third rank with a note each", () => {
    const account = { name: "Shop", group: "Deep", kind: "workload", controls: [] }
    const drawn = notedDraw("landing-zone", {
      groups: [
        { name: "Top" },
        { name: "Middle", parent: "Top" },
        { name: "Deep", parent: "Middle" },
        { name: "Spare", parent: "Top" },
      ],
      accounts: [account],
      guardrails: [],
    })
    expect(drawn).toMatchObject({ refused: undefined, problems: [] })
    for (const [field, code, note] of [
      ["groups", "block-count", '"Deep" sits 3 ranks'],
      ["groups", "block-form", '"Spare" holds nothing'],
      ["guardrails", "block-form", "without guardrails"],
    ])
      expect(drawn.notes).toContainEqual({ field, code, note: expect.stringContaining(note!) })
  })
})

it("draws no key and no second list of guardrail numbers", () => {
  const theme = styles[0]!.theme
  const size = formats[0]!.size
  const tree = block("landing-zone", {}, { theme, size })
  const { doom: drawn } = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  const names = [...drawn.nodes.values()].map((node) => doom.propOf(node, "name") ?? "")
  expect(names.filter((name) => /^(Key|Line key|Mark key)$/u.test(name))).toEqual([])
  expect(names.filter((name) => name.startsWith("Applies: "))).toEqual([])
})

const litReach = (props: object) => {
  const theme = styles[0]!.theme
  const size = formats[0]!.size
  const tree = block("landing-zone", props, { theme, size })
  const { doom: drawn } = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  return [...drawn.nodes.values()]
    .filter((node) => String(JSON.stringify(doom.propOf(node, "strokes"))).includes("accent1"))
    .map((node) => doom.propOf(node, "name") ?? "")
    .filter((name) => name.startsWith("Reach: ") || name.startsWith("Hierarchy: "))
    .sort()
}

it("forks the lit guardrail from Workloads to both shops, whatever the heading says", () => {
  const forked = [
    "Reach: Region allow-list: eu-west-1, eu-central-1 to Live shop",
    "Reach: Region allow-list: eu-west-1, eu-central-1 to Test shop",
  ]
  expect(litReach({})).toEqual(forked)
  expect(litReach({ title: "Both shops can deploy in the same two locations" })).toEqual(forked)
  expect(litReach({ focus: [] })).toEqual([])
  expect(litReach({ focus: ["Keep AWS CloudTrail on"] })).toEqual([
    "Reach: Keep AWS CloudTrail on to Audit",
    "Reach: Keep AWS CloudTrail on to Log Archive",
  ])
})
