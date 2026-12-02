import plan from "../../files/variables/by-need/plan.json" with { type: "json" }
import { BlockPropertyError, blockRules, filled, items, rows, text, counts } from "../block-props.js"
import type { LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { plotted, type Plotted } from "../plotted-property.js"
import { rampFill, rampSteps } from "../ramps.js"
import { defineBlock } from "./define-block.js"
import { flat, hug, mapExtent, mapFrame, mapPlot, regionMark, regionsOf } from "./map.js"

const rules = counts({ least: 3, areas: 12, sites: 1 })
const { base: sizes } = plan
const room = { w: sizes["sizing.rolloutMap.w"], h: sizes["sizing.rolloutMap.h"] }
const regionCodes = {
  TLC: { name: "North East", rail: "right", ...blockRules({ x: -1.72, y: 55.18, at: 55.5 }) },
  TLD: { name: "North West", rail: "left", ...blockRules({ x: -3.05, y: 54.18, at: 53.75 }) },
  TLE: { name: "Yorkshire & Humber", rail: "right", ...blockRules({ x: -0.87, y: 53.99, at: 54.48 }) },
  TLF: { name: "East Midlands", rail: "right", ...blockRules({ x: -0.63, y: 53.19, at: 53.46 }) },
  TLG: { name: "West Midlands", rail: "left", ...blockRules({ x: -2.22, y: 52.58, at: 52.77 }) },
  TLH: { name: "East of England", rail: "right", ...blockRules({ x: 0.73, y: 52.31, at: 52.44 }) },
  TLI: { name: "London", rail: "right", ...blockRules({ x: -0.12, y: 51.5, at: 51.42 }) },
  TLJ: { name: "South East", rail: "right", ...blockRules({ x: 0.15, y: 51.05, at: 50.4 }) },
  TLK: { name: "South West", rail: "left", ...blockRules({ x: -3.65, y: 50.7, at: 50.55 }) },
  TLL: { name: "Wales", rail: "left", ...blockRules({ x: -3.76, y: 52.35, at: 51.8 }) },
  TLM: { name: "Scotland", rail: "left", ...blockRules({ x: -4.55, y: 57.32, at: 57.32 }) },
  TLN: { name: "Northern Ireland", rail: "left", ...blockRules({ x: -6.62, y: 54.68, at: 54.8 }) },
} as const
type RegionCode = keyof typeof regionCodes
const atOrigin = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false } as const
const missing = "Date to confirm"
const unset = "–"
const advice = "Split the rollout by geography with a shared phase key, or use a launch table."

function regionLabel(code: RegionCode, phase: number | null, extent: ReturnType<typeof mapExtent>, kit: Kit) {
  const { name, x, y, rail, at } = regionCodes[code]
  const target = `Region anchor: ${code}`
  const label = `Region label: ${code}`
  const gap = sizes["sizing.rolloutMap.leaderGap"] / extent.scale
  const west = extent.west - gap
  const east = extent.east + gap
  return [
    {
      type: "frame",
      name: target,
      props: { box: atOrigin, sizing: { w: "fixed", h: "fixed" }, plot: { x, y } },
      children: [],
    } satisfies LayoutFrame,
    kit.part(
      "label",
      { name: label, text: `${name} · ${phase ?? unset}`, size: "caption", side: rail, fit: "hug" },
      { plot: { x: rail === "left" ? west : east, y: at } },
    ),
    kit.part("leader-line", {
      name: `Region leader: ${code}`,
      from: target,
      to: label,
      toSite: rail === "left" ? "r" : "l",
      start: "dot",
    }),
  ]
}

function sitePin(sites: readonly Plotted[], extent: ReturnType<typeof mapExtent>, kit: Kit) {
  return sites.map(([name, x, y]) => {
    if (x === null || y === null || x < extent.west || x > extent.east || y < extent.south || y > extent.north)
      throw new BlockPropertyError("sites", `Give ${name} a longitude and latitude within the UK map.`)
    return kit.part("map-pin", { name: `Launch site: ${name}`, label: "" }, { plot: { x, y } })
  })
}

function siteKey(name: string, kit: Kit): LayoutFrame {
  return {
    type: "frame",
    name: "Launch site key",
    props: {
      sizing: hug,
      layout: { mode: "row", gap: "{part.color-scale.near}", padding: flat, align: "center-left" },
    },
    children: [
      {
        type: "frame",
        name: "Pin swatch",
        props: {
          box: { ...atOrigin, w: "{part.color-scale.width.key}" },
          sizing: { w: "fixed", h: "hug" },
          layout: { mode: "row", gap: 0, padding: flat, align: "center-center" },
        },
        children: [kit.part("map-pin", { name: "Key pin", label: "" })],
      },
      kit.part("label", { name: "Launch site name", text: `Launch site · ${name}`, size: "caption", fit: "hug" }),
    ],
  }
}

export const rolloutMap = defineBlock({
  name: "rollout-map",
  need: "plan",
  purpose: "Show where successive launches happen by colouring and labelling regions in phase order.",
  guidance:
    "Map at least three and up to twelve UK ITL1 regions. The order of phases sets their numbers and colours. Leave a phase date empty when the date is unconfirmed. Give a region null or omit it when its phase is unconfirmed. Use a launch table when geography is only a label.",
  layout: "plot",
  minimum: blockRules({ w: 1245, h: 671 }),
  props: {
    heading: filled("London and the South East launch first", "one line stating the rollout’s geographic finding"),
    subtitle: text(
      "Digital outpatient letters by UK region, 2027",
      "the service, geographic scope and period, or empty",
    ),
    phases: items(
      ["id", "date"],
      [
        { id: "pilot", date: "Mar 2027" },
        { id: "central", date: "Jun 2027" },
        { id: "north", date: "Sep 2027" },
        { id: "west", date: "Dec 2027" },
      ],
      { min: 1, max: rampSteps.length },
      [],
      `Give one record per phase in launch order. Keep its id when editing its date. If you reorder phases, update the region phase numbers. Use an empty date when unconfirmed. ${advice}`,
    ),
    regions: {
      ...rows([
        ["TLC", 3],
        ["TLD", 3],
        ["TLE", 3],
        ["TLF", 2],
        ["TLG", 2],
        ["TLH", 2],
        ["TLI", 1],
        ["TLJ", 1],
        ["TLK", 4],
        ["TLL", 4],
        ["TLM", 4],
        ["TLN", null],
      ]),
      type: "a list of [ITL125CD UK region code, phase number] rows, with 1 for the first date in phases and null for a date to confirm",
    },
    sites: {
      ...plotted([], { min: 0, max: rules.sites }),
      type: "a list containing one [place, longitude, latitude] row in decimal degrees, or an empty list for no pin",
    },
    source: filled("Illustrative outpatient communications programme, 2027 plan", "the source of the rollout dates"),
  },
  variants: [],
  build: ({ heading, subtitle, phases, regions, sites, source }, kit) => {
    if (regions.length < rules.least)
      throw new BlockPropertyError("regions", "Use a launch table for fewer than three regions.")
    if (regions.length > rules.areas) throw new BlockPropertyError("regions", `Map up to twelve regions. ${advice}`)
    const phaseIds = phases.map(({ id }) => id.trim())
    if (phaseIds.some((id) => !/^[a-z0-9-]{1,40}$/u.test(id)) || new Set(phaseIds).size !== phases.length)
      throw new BlockPropertyError(
        "phases",
        "Give each phase a distinct id of up to 40 lowercase letters, digits or hyphens.",
      )
    const wrong = regions.find(
      ([, phase]) => phase !== null && (!Number.isInteger(phase) || phase < 1 || phase > phases.length),
    )
    if (wrong !== undefined)
      throw new BlockPropertyError(
        "regions",
        `Give ${wrong[0]} a phase number from 1 to ${String(phases.length)}, or null for a date to confirm.`,
      )
    if (!regions.some(([, phase]) => phase !== null))
      throw new BlockPropertyError("regions", "Give at least one region a planned phase, or use a launch table.")
    const outside = regions.find(([code]) => !Object.hasOwn(regionCodes, code))
    if (outside !== undefined)
      throw new BlockPropertyError(
        "regions",
        `No UK region matches ${outside[0]}. Use an ITL125CD code or a launch table for other geographies.`,
      )
    const geography = "uk"
    const areas = regionsOf(
      geography,
      regions.map(([code]) => code),
      "regions",
    )
    const extent = mapExtent(areas, room, sizes["sizing.rolloutMap.inset"], sizes["sizing.rolloutMap.rail"])
    const phaseOf = new Map(regions)
    const map = mapPlot(extent, [
      ...areas.map((region) => {
        const phase = phaseOf.get(region.code) ?? null
        return regionMark(region, phase === null ? "missing" : rampFill("sequential", rampSteps[phase - 1]!), kit)
      }),
      ...areas.flatMap(({ code }) => regionLabel(code as RegionCode, phaseOf.get(code) ?? null, extent, kit)),
      ...sitePin(sites, extent, kit),
    ])
    const key: LayoutFrame = {
      type: "frame",
      name: "Launch key",
      props: { sizing: hug, layout: { mode: "column", gap: "{space.150}", padding: flat, align: "top-left" } },
      children: [
        kit.part("header", { name: "Key heading", text: "Launch schedule", size: "smaller" }, { sizing: hug }),
        kit.part("color-scale", {
          name: "Phase key",
          direction: "key",
          rangeKeys: phaseIds,
          ranges: phases.map(({ date }, at) => `Phase ${String(at + 1)} · ${date.trim() || missing}`),
          coverage: areas.some(({ code }) => phaseOf.get(code) == null) ? "missing" : "complete",
          missingLabel: `${unset} ${missing}`,
        }),
        ...sites.map(([name]) => siteKey(name, kit)),
      ],
    }
    return mapFrame("Rollout map", { title: heading, subtitle }, map, key, geography, source, kit, "left")
  },
  advice,
})
