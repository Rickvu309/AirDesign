import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { drawn as recipe, scriptsOf } from "./testing/recipes.js"

const host: DeckHost = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `archetypes${String((calls += 1))}`

const scriptOf = (name: string) => /\n```\n([\s\S]*?)\n```/.exec(guide(name, "deck")!.markdown)![1]!

type Part = {
  name: string
  material?: string
  repeat?: unknown
  shape: { kind: string; points?: number[][] }
  size?: number[]
  at?: number[]
}

async function drawn(script: string) {
  const session = { agent: "archetypes", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  const send = (code: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script: code }, { ...session, once: next() }, host)
  const made = await send(script)
  expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
  expect(made.fields.problems).toEqual([])
  const read = await send(`
    const figure = get({target:${JSON.stringify(made.fields.result)}});
    [figure.origin.props.parts.map(({name, material, repeat, shape, at}) => ({name, material, repeat, at, size:shape.size, shape:{kind:shape.kind, points:shape.points}})), figure.origin.props.pins.map(pin => pin.label).sort(), figure.nodes.map(node => node.text).filter(Boolean).sort()]
  `)
  const [parts, labels, texts] = read.fields.result as [Part[], string[], string[]]
  expect(texts.map((text) => text.replace(/\\(.)/g, "$1").replace(/ /g, " "))).toEqual(labels)
  return { parts, labels }
}

const pages = [
  ["archetype-process", ["studio", "mechanisms", "study", "studio-explain"]],
  ["archetype-landform", ["studio", "study", "studio-forms"]],
] as const

const flows = [
  ["archetype-layers", ["Water up", "Sugar down"]],
  ["archetype-branching", ["Saliva"]],
] as const

describe("the archetypes", () => {
  it.each(flows)("draws the flow the title of %s claims", { timeout: scriptLimits.ms }, async (page, names) => {
    const { problems, props } = await recipe(scriptsOf(page)[0]!)
    expect(problems).toEqual([])
    expect(props.parts.filter(({ shape }) => shape.kind === "arrow").map(({ name }) => name)).toEqual(names)
  })

  it.each(pages)("sends a reader to %s from the studio index and the pages that read it", (name, from) => {
    for (const page of from) expect(guide(page, "deck")?.markdown, page).toContain(`\`${name}\``)
    expect(guide(name, "deck")?.listed).toBe(false)
    expect(guide(name, "deck")?.markdown).toContain("Change these to make your subject:")
  })

  it(
    "runs one solid product through every station in order, changing as it goes, and labels each stage",
    { timeout: scriptLimits.ms },
    async () => {
      const { parts, labels } = await drawn(scriptOf("archetype-process"))
      expect(labels).toHaveLength(5)
      const flow = parts.find((part) => part.name === "Flow")!.shape.points!.map(([x]) => x!)
      const shells = parts.filter((part) => ["Wash bath", "Winder"].includes(part.name)).map((part) => part.at![0]!)
      expect(flow[0]).toBeLessThan(Math.min(...shells))
      expect(flow.at(-1)).toBeGreaterThan(Math.max(...shells))
      const sheet = parts.filter((part) => part.name.endsWith(" sheet"))
      expect(sheet.map((part) => part.name)).toEqual([
        "Wash bath sheet",
        "Dye bath sheet",
        "Squeeze rolls sheet",
        "Drying cans sheet",
        "Winder sheet",
      ])
      expect(new Set(sheet.map((part) => part.material)).size).toBe(3)
      const spans = sheet.map((part) => [part.at![0]! - part.size![0]! / 2, part.at![0]! + part.size![0]! / 2])
      spans.slice(1).forEach(([start], at) => expect(start).toBeCloseTo(spans[at]![1]!, 0))
      expect(parts.filter((part) => part.name.startsWith("Pipe"))).toEqual([])
    },
  )

  it("pipes a liquid through other stations when product is none", { timeout: scriptLimits.ms }, async () => {
    const script = scriptOf("archetype-process")
      .replace('const product = "sheet";', 'const product = "none";')
      .replace(
        /const stations = \[[\s\S]*?\n\];/,
        `const stations = [
  {name:"Hopper",form:"hopper",size:[26,26,40],fill:0.6,label:"Grain falls in"},
  {name:"Kiln",form:"drum",size:[44,20,20],fill:1,label:"The kiln dries it"},
  {name:"Store",form:"tank",size:[30,30,34],fill:0.5,label:"It waits here"},
  {name:"Tower",form:"tower",size:[40,40,56],fill:0.1,label:"Heat leaves here"}
];`,
      )
    expect(script).toContain('{name:"Kiln",form:"drum"')
    const { parts, labels } = await drawn(script)
    expect(labels).toEqual(["Grain falls in", "Heat leaves here", "It waits here", "The kiln dries it"])
    expect(parts.filter((part) => part.name.startsWith("Pipe"))).toHaveLength(3)
    expect(parts.filter((part) => part.name.endsWith(" none"))).toEqual([])
  })

  it("feeds a liquid into a line of separate parts", { timeout: scriptLimits.ms }, async () => {
    const script = scriptOf("archetype-process")
      .replace('const product = "sheet";', 'const product = "parts";')
      .replace(
        /const stations = \[[\s\S]*?\n\];/,
        `const stations = [
  {name:"Kettle",form:"tank",size:[26,26,36],fill:0.6,holds:"dye",label:"Wax melts here"},
  {name:"Moulds",form:"belt",size:[40,30,14],stage:"raw cloth",label:"Wax sets in moulds"},
  {name:"Packer",form:"box",size:[24,30,24],stage:"dry cloth",label:"Candles are boxed"}
];`,
      )
    const { parts, labels } = await drawn(script)
    expect(labels).toEqual(["Candles are boxed", "Wax melts here", "Wax sets in moulds"])
    expect(parts.filter((part) => part.name.startsWith("Pipe")).map((part) => part.name)).toEqual(["Pipe 1"])
    expect(parts.filter((part) => part.name.endsWith(" parts")).map((part) => part.repeat)).toEqual([
      { count: 2, step: [24, 0, 0] },
      { count: 1, step: [24, 0, 0] },
    ])
  })

  it("shows every rock bed as its own terrain and labels the features", { timeout: scriptLimits.ms }, async () => {
    const { parts, labels } = await drawn(scriptOf("archetype-landform"))
    expect(parts.filter((part) => part.shape.kind === "terrain").map((part) => part.name)).toEqual([
      "Soil",
      "Limestone",
      "Sandstone",
      "Shale",
    ])
    expect(parts.filter((part) => part.shape.kind === "arrow")).toHaveLength(2)
    expect(labels).toHaveLength(6)
  })

  it("draws a faulted landform from the same script", { timeout: scriptLimits.ms }, async () => {
    const script = scriptOf("archetype-landform").replace(
      "const bedTop = (bed,x,y) => bed.top+0.03*x;",
      "const bedTop = (bed,x,y) => bed.top+(x > 10 ? -6 : 0);",
    )
    expect(script).toContain("x > 10 ? -6 : 0")
    const { labels } = await drawn(script)
    expect(labels).toHaveLength(6)
  })
})
