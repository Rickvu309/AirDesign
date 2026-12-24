import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import unlisted from "../files/blocks/unlisted.json" with { type: "json" }
import { blockDefinitions } from "./catalog/index.js"
import { examplesOf, findIndex, findScored } from "./catalog/find.js"
import { needs } from "./variables/index.js"
import { jobEvidence } from "./families/kit/index.js"
import { block, blocks, formats, guide, guides, styles } from "./index.js"
import { layersOf, rebuilt, restyled, restyledTo } from "./saved-decks/saved-decks.js"

const hidden = new Set<string>(unlisted)
const offered = blocks()
  .map(({ name }) => name)
  .filter((name) => !hidden.has(name))
const { theme } = styles[0]!
const { size } = formats[0]!
const room = { w: 1720, h: 760 }
const drawIt = 'airdesign_read_skill({ name: "diagram" })'

const hiddenIn = (text: string) =>
  [...text.matchAll(/`(?:kit\/)?([a-z0-9-]+)`|"(?:kit\/)?([a-z0-9-]+)"/g)]
    .map(([, ticked, quoted]) => ticked ?? quoted!)
    .filter((name) => hidden.has(name))

const catalogPages = [
  "kit",
  "kit/architecture-diagrams",
  ...Object.keys(needs).map((need) => `kit/${need}`),
  ...Object.keys(jobEvidence).map((job) => `kit/jobs/${job}`),
]

const refusalOf = (name: string) => {
  try {
    block(name, {}, { theme, size })
  } catch (error) {
    return (error as Error).message
  }
  return ""
}

function savedWith(name: string) {
  const tree = block(name, {}, { theme, size, room }) as doom.TreeNode
  const props = tree.props as doom.Props
  const placed = { ...tree, props: { ...props, box: { ...props.box, x: 100, y: 200 } } } as doom.TreeNode
  const fold = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] }).doom
  return { fold, root: rootOf(fold) }
}

const rootOf = (fold: doom.Doom) => doom.childrenOf(fold, doom.slidesOf(fold)[0]!.id)[0]!
const wordsOf = (fold: doom.Doom) =>
  layersOf({ fold, root: rootOf(fold) }).flatMap(({ node }) => doom.propOf(node, "text")?.chars ?? [])

const headlines = ["title", "heading", "topic", "finding", "question", "description"]

function changedProps(name: string): object {
  const { props } = blockDefinitions.get(name)!
  const headline = headlines.find((key) => Object.hasOwn(props, key))
  if (headline !== undefined) return { [headline]: "New words" }
  const defaults = Object.fromEntries(Object.entries(props).map(([key, property]) => [key, property.default]))
  const [first] = (defaults.elements ?? defaults.items) as readonly { readonly name: string }[]
  return JSON.parse(JSON.stringify(defaults).replaceAll(`"${first!.name}"`, '"New words"')) as object
}

describe("the blocks no longer offered", () => {
  it("lists blocks that exist, each once and in order", () => {
    expect(unlisted.filter((name) => !blockDefinitions.has(name))).toEqual([])
    expect(unlisted).toEqual([...hidden].toSorted())
  })

  it.each([...catalogPages, ...guides("deck").map(({ name }) => name)])("are not named in %s", (page) => {
    expect(hiddenIn(guide(page, "deck")!.markdown)).toEqual([])
  })

  it.each(offered)("are not recommended by the page of %s", (name) => {
    expect(hiddenIn(guide(`kit/${name}`, "deck")!.markdown)).toEqual([])
  })

  it("are not found by find, even by name", () => {
    expect(
      findIndex("deck")
        .units.map(({ unit }) => unit.name)
        .filter((name) => hidden.has(name)),
    ).toEqual([])
    expect(findScored("sequence-diagram", "deck", "block").map(({ unit }) => unit.name)).not.toContain(
      "sequence-diagram",
    )
  })

  it.each(unlisted)("%s, typed as a person would, finds the diagram guide first", (name) => {
    const typed = name.replaceAll("-", " ")
    for (const query of [typed, `${typed} diagram`])
      expect(findScored(query, "deck")[0]?.unit.name, query).toBe("diagram")
  })

  it.each([
    ["SWOT", "swot"],
    ["pipeline stages", "pipeline"],
    ["hub and spoke", "hub-and-spoke"],
  ])("leave %s to %s", (query, name) => {
    expect(findScored(query, "deck")[0]?.unit.name).toBe(name)
  })

  it.each(offered)("never put the diagram guide before %s for its own asks", (name) => {
    const asks = [name.replaceAll("-", " "), blockDefinitions.get(name)!.purpose, ...examplesOf(name)]
    expect(asks.filter((query) => findScored(query, "deck")[0]?.unit.name === "diagram")).toEqual([])
  })

  it("are not the closest spelling: a near miss sends the agent to draw", () => {
    const near = refusalOf("sequence-diagrams")
    expect(near).toContain(drawIt)
    expect(near).not.toContain("closest spelling")
    expect(refusalOf("funel")).toContain("The closest spelling is funnel")
  })

  it("give way to drawing on the kit page and the process page", () => {
    expect(guide("kit", "deck")!.markdown).toContain("Draw it from layers, as `diagram` says.")
    expect(guide("kit/jobs/process", "deck")!.markdown).toContain(drawIt)
  })

  it.each(unlisted)("%s keeps its page, which says to draw a new one", (name) => {
    const page = guide(`kit/${name}`, "deck")!.markdown
    expect(page).toContain(drawIt)
    expect(page).toContain("## Properties")
  })

  it.each(unlisted)("%s in a saved deck takes new props, redraws and restyles", (name) => {
    const { fold, root } = savedWith(name)
    const after = rebuilt(fold, root, changedProps(name))
    if (typeof after === "string") throw new Error(after)
    expect(doom.propOf(rootOf(after), "origin")?.block).toBe(name)
    expect(wordsOf(after).join("\n")).toContain("New words")
    const other = restyled(after, restyledTo.theme)
    expect(doom.propOf(rootOf(other), "origin")?.block).toBe(name)
    expect(wordsOf(other).join("\n")).toContain("New words")
  })
})
