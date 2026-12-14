import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `recipe-arrows${String((calls += 1))}`

type Part = { name: string; shape: { kind: string; points?: number[][] } }

async function arrowsOf(page: string, from = "", to = "") {
  const script = /\n```\n([\s\S]*?)\n```/.exec(guide(page)!.markdown)![1]!.replace(from, to)
  const session = { agent: "recipe-arrows", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  const send = (code: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script: code }, { ...session, once: next() }, host)
  const made = await send(script)
  expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
  expect(made.fields.problems).toEqual([])
  const props = await send(
    `get({target:${JSON.stringify(made.fields.result)}}).origin.props.parts.filter(part => part.shape.kind === "arrow")`,
  )
  return props.fields.result as Part[]
}

const claims: readonly (readonly [string, readonly string[]])[] = [
  ["archetype-layers", ["Water up", "Sugar down"]],
  ["archetype-branching", ["Saliva"]],
  ["archetype-organelle", ["Protein path"]],
  ["study-heart", ["Oxygen-poor blood", "Oxygen-rich blood"]],
  ["study-flower", ["Pollen path"]],
  ["study-volcano", ["Rising magma", "Eruption 0", "Eruption 1", "Eruption 2"]],
  ["study-eye", ["Light ray -14", "Light ray 0", "Light ray 14"]],
  ["study-motor", ["Current in", "Current out"]],
  ["study-leaf", ["Sunlight", "Carbon dioxide in", "Oxygen and water out"]],
  ["study-neuron", ["Impulse", "Neurotransmitter"]],
  ["study-dna", ["Strand 1 direction", "Strand 2 direction"]],
  [
    "study-nephron",
    [
      "Filtrate path",
      "Down the loop",
      "Up the loop",
      "Urine out",
      "Water reabsorbed",
      "Water out low",
      "Salt pumped out",
    ],
  ],
  ["study-subduction", ["Plate motion", "Continent motion", "Slab sinks", "Magma rises"]],
  ["study-earth-layers", ["Convection"]],
  ["study-atom", ["Outer electron leaves"]],
  ["study-lens", ["Object", "Image", "Parallel ray", "Central ray", "Focal ray"]],
  ["study-circuit", ["Current out", "Current through switch", "Current back"]],
  [
    "study-sarcomere",
    [
      "A band relaxed",
      "A band contracted",
      "I band relaxed -1",
      "I band relaxed 1",
      "H zone relaxed",
      "Pull -1",
      "Pull 1",
    ],
  ],
  ["study-chloroplast", ["Calvin cycle", "Sunlight", "ATP and NADPH", "Carbon dioxide in", "Sugar to starch"]],
  [
    "study-water-cycle",
    [
      "Evaporation",
      "Condensation",
      "Precipitation",
      "Surface runoff",
      "Infiltration",
      "Groundwater flow",
      "Transpiration",
    ],
  ],
  ["study-meander", ["Fastest flow", "Cut through"]],
  ["study-sound", ["Wave travels", "Particles vibrate"]],
  ["study-digestion", ["Swallowing", "Up the colon", "Across the colon", "Down the colon", "Out"]],
  ["mechanism-differential", ["Inner wheel speed", "Outer wheel speed"]],
  ["mechanism-gearbox", ["Power path"]],
  ["mechanism-centrifugal-pump", ["Water in", "Water out"]],
  ["mechanism-brake", ["Inner squeeze", "Outer squeeze", "Fluid in"]],
  ["mechanism-bearing", ["Shaft turn"]],
  ["mechanism-door-lock", ["Plug turn"]],
  ["mechanism-escapement", ["Wheel steps", "Pendulum swings"]],
  ["mechanism-steering", ["Wheel turns", "Rack slides"]],
  ["mechanism-refrigerator", ["Heat out", "Heat in", "Flow up", "Flow down", "Flow back"]],
  ["mechanism-scissor-jack", ["Screw turns", "Saddle lifts"]],
  ["mechanism-piston-pump", ["Water drawn in", "Crank turns"]],
  ["mechanism-cam", ["Camshaft turns"]],
  ["mechanism-universal-joint", ["Input spin", "Output spin"]],
]

it.each(claims)("draws the flow the %s recipe's title claims", { timeout: scriptLimits.ms }, async (page, names) => {
  expect((await arrowsOf(page)).map(({ name }) => name)).toEqual(names)
})

it("runs the gearbox power path through the chosen gear pair", { timeout: 2 * scriptLimits.ms }, async () => {
  const across = async (gear: number) =>
    (await arrowsOf("mechanism-gearbox", "const gear = 2;", `const gear = ${String(gear)};`))[0]!.shape.points!.map(
      ([x]) => x,
    )
  expect(await across(1)).toContain(70)
  expect(await across(3)).toContain(-40)
  expect(await across(1)).not.toContain(-40)
})
