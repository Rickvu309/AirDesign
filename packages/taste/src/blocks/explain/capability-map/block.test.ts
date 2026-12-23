import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import { bankDomains, bankPoster } from "./sample.js"
import { lineProblems } from "../../../line-problems.js"
import { problemRules } from "../../../problem-rules.js"
import { styles } from "../../../variables/index.js"
import { formats } from "../../../variables/index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const measure = doom.measureWith({})
const wide = formats.find(({ name }) => name === "wide")!
const deck = { theme: styles.find(({ id }) => id === "consulting")!.theme, size: wide.size }

function laid(props: unknown, on = deck) {
  const tree = block("capability-map", props, on)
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
    grown,
    root: doom.childrenOf(grown.doom, slide)[0]!,
    problems: [
      ...doom.slideLayoutProblems(grown.doom, slide, layers, measure, problemRules),
      ...lineProblems(grown.doom, layers),
    ],
    named: (prefix: string) => flat.filter((layer) => nameOf(layer).startsWith(prefix)),
    names: flat.map(nameOf),
    texts: flat.flatMap(({ text }) => (text === null ? [] : [text.lines.flatMap(({ runs }) => runs)])),
  }
}

describe("capability-map", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws the bank sample in ${id} at ${format.name} without a problem`, () => {
        const { problems, named, names } = laid({}, { theme, size: format.size })
        expect(problems).toEqual([])
        expect(names.filter((name) => /^Domain: \w+$/u.test(name))).toEqual([
          "Domain: Customer",
          "Domain: Products",
          "Domain: Risk",
          "Domain: Operations",
        ])
        const tiles = named("Subcapability: ")
        expect(tiles).toHaveLength(16)
        expect(new Set(tiles.map(({ box }) => Math.round(box.h))).size).toBe(1)
      })

  const outlinedOf = (props: object) => {
    const { grown, named } = laid(props)
    return named("Capability group: ")
      .filter(({ id }) => (doom.propOf(grown.doom.nodes.get(doom.readNodeId(id)!), "strokes") ?? []).length > 0)
      .map(({ id }) => doom.propOf(grown.doom.nodes.get(doom.readNodeId(id)!), "name"))
  }

  it("names each status in place, outlines the positive category by default and draws no key or status list", () => {
    const { named } = laid({})
    expect(named("Status: ")).toHaveLength(8)
    expect(named("Key")).toEqual([])
    expect(named("Status scale")).toEqual([])
    expect(outlinedOf({})).toEqual([
      "Capability group: Lend money",
      "Capability group: Manage capital",
      "Capability group: Fight fraud",
    ])
  })

  it("outlines the capabilities named in focus, whatever the title, and none for an empty list", () => {
    expect(outlinedOf({ title: "Operations needs attention", focus: ["Run branches"] })).toEqual([
      "Capability group: Run branches",
    ])
    expect(outlinedOf({ focus: [] })).toEqual([])
    expect(() => laid({ focus: ["Sell insurance"] })).toThrow(/no capability is named Sell insurance/)
  })

  it("draws the hierarchy alone without a status", () => {
    const domains = bankDomains.map(({ capabilities, ...domain }) => ({
      ...domain,
      capabilities: capabilities.map(({ status: _status, ...capability }) => capability),
    }))
    const { named, problems } = laid({ domains, status: null })
    expect(problems).toEqual([])
    expect(named("Status: ")).toEqual([])
    expect(named("Key")).toEqual([])
  })

  it.each([
    [{ capabilities: ["Onboard customers", "Assess borrowers"] }, "a flat list has no domain level"],
    [{ domains: [{ name: "Customer", capabilities: [] }] }, "Customer has no capability level"],
    [{ domains: [{ name: "Customer", capabilities: ["Win customers"] }] }, "Win customers has no subcapability level"],
    [{ rows: ["Customer"], columns: ["2025"] }, "a rectangular two-axis score grid: use heat-map"],
    [{ levels: ["Initial", "Managed"] }, "maturity steps: use maturity-assessment"],
    [{ systems: ["Core banking"] }, "systems rather than abilities: draw them as a diagram"],
  ])("refuses %j", (props, note) => {
    expect(() => block("capability-map", props, deck)).toThrow(note)
  })

  it("asks for one named status for every capability once any carries one", () => {
    const [first, ...rest] = bankDomains
    const unmarked = [{ ...first!, capabilities: [{ name: "Win customers", subcapabilities: ["Verify identity"] }] }]
    expect(() => block("capability-map", { domains: [...unmarked, ...rest], status: null }, deck)).toThrow(
      "give status",
    )
    expect(() => block("capability-map", { domains: [...unmarked, ...rest], status: bankPoster.status }, deck)).toThrow(
      'named "Unassessed" category',
    )
    const misnamed = [{ ...first!, capabilities: [{ name: "Win", subcapabilities: ["Grow"], status: "Hold" }] }]
    expect(() => block("capability-map", { domains: misnamed, status: bankPoster.status }, deck)).toThrow(
      "name it in status.categories",
    )
  })

  it("gives each subcapability one parent", () => {
    const [first, ...rest] = bankDomains
    const twice = [
      { ...first!, capabilities: [...first!.capabilities, { ...first!.capabilities[0]!, name: "Grow customers" }] },
    ]
    expect(() => block("capability-map", { domains: [...twice, ...rest], status: bankPoster.status }, deck)).toThrow(
      "one parent",
    )
  })

  it("moves a map beyond the slide limits to the poster with every text at 24 px or more", () => {
    const { size: _size, ...map } = bankPoster
    const { grown, root, problems, named, texts } = laid(map)
    expect(doom.propOf(root, "origin")?.form).toBe("poster")
    expect(doom.propOf(root, "box")).toMatchObject({ w: 1760, h: 880 })
    expect(problems).toEqual([])
    expect(named("Subcapability: ")).toHaveLength(24)
    expect(Math.min(...texts.flat().map(({ size }) => size))).toBe(24)
    expect(grown.slides).toHaveLength(1)
  })

  it("moves a domain too deep for the slide to the poster", () => {
    const [first, ...rest] = bankDomains
    const deep = {
      ...first!,
      capabilities: [
        ...first!.capabilities,
        { name: "Keep customers", subcapabilities: ["Reward loyalty"], status: "Maintain" },
      ],
    }
    const { root, problems } = laid({ domains: [deep, ...rest] })
    expect(doom.propOf(root, "origin")?.form).toBe("poster")
    expect(problems).toEqual([])
  })

  it("notes the slide size for a poster map and a map beyond the poster, and refuses each in px", () => {
    expect(notedDraw("capability-map", {}).notes).toEqual([])
    const small = notedDraw("capability-map", { ...bankPoster, size: "slide" })
    expect(small.notes).toContainEqual(expect.objectContaining({ note: expect.stringContaining("auto or poster") }))
    expect(small.refused).toMatch(/^box: .*px of height/)
    const domains = bankPoster.domains.map((domain) => ({
      ...domain,
      capabilities: [
        ...domain.capabilities,
        { name: `Plan ${domain.name}`, subcapabilities: [`Budget ${domain.name}`], status: "Maintain" },
      ],
    }))
    const big = notedDraw("capability-map", { ...bankPoster, domains })
    expect(big.notes).toContainEqual(
      expect.objectContaining({ code: "block-count", note: expect.stringContaining("Split the map by domain") }),
    )
    expect(big.refused).toMatch(/^box: .*px of height/)
  })

  it("draws a bare capability, a long name, one category and a maturity status with a note each", () => {
    const [first] = bankDomains
    const drawn = notedDraw("capability-map", {
      domains: [
        {
          ...first!,
          capabilities: [
            { name: "Win customers", subcapabilities: [], status: "Now" },
            {
              name: "Assess risk",
              subcapabilities: [Array.from({ length: 30 }, () => "credit risk").join(" ")],
              status: "Now",
            },
          ],
        },
      ],
      status: { dimension: "Maturity", categories: [{ name: "Now", tone: "positive" }] },
    })
    expect(drawn).toMatchObject({ refused: undefined, problems: [] })
    for (const [field, code, note] of [
      ["domains", "block-form", '"Win customers" has no subcapabilities'],
      ["domains", "block-words", "lines"],
      ["status", "block-form", "one status category"],
      ["status", "block-form", "maturity-assessment"],
    ])
      expect(drawn.notes).toContainEqual({ field, code, note: expect.stringContaining(note!) })
  })
})
