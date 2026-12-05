import { BlockPropertyError, focusIn, keysOf, names, type Series, series, text, counts } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { rampFill, type RampStep, rampSteps } from "../ramps.js"
import { chartFrame, digitsOf, noteMeaning, shown, subtitleMeaning, titleMeaning } from "./chart.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ waffles: 4, roomy: 3, colours: 4, side: 10 })
const cells = {
  large: "{sizing.waffle.large}",
  medium: "{sizing.waffle.medium}",
  regular: "{sizing.waffle}",
  small: "{sizing.waffle.small}",
} as const
type Form = keyof typeof cells
const minimumWidths = {
  large: ["{sizing.waffle.minimum.large2.w}", "{sizing.waffle.minimum.large3.w}"],
  medium: ["{sizing.waffle.minimum.medium2.w}", "{sizing.waffle.minimum.medium3.w}"],
  regular: ["{sizing.waffle.minimum.regular2.w}", "{sizing.waffle.minimum.regular3.w}"],
  small: ["{sizing.waffle.minimum.w}", "{sizing.waffle.minimum.small3.w}", "{sizing.waffle.minimum.small4.w}"],
} as const
const formFor = (count: number, form: Form): Form => (count > rules.roomy ? "small" : form)
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const strongest = rampSteps.at(-1)!
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
const percent = (value: number) => shown(value, digitsOf([value]), "%")
const rounding = "Shares are rounded to whole points."
const sentence = (said: string) =>
  said === "" || /[.!?]$/u.test(said.trimEnd()) ? said.trimEnd() : `${said.trimEnd()}.`

const stepsFor = (count: number): readonly RampStep[] => {
  if (count === 1) return [rampSteps[strongest - 2]!]
  const span = Math.max(2, count - 1)
  return Array.from({ length: count }, (_, at) => rampSteps[strongest - 1 - Math.round((at * span) / (count - 1))]!)
}

function wholePoints(shares: readonly number[]): readonly number[] {
  const floors = shares.map(Math.floor)
  const short = Math.round(sum(shares)) - sum(floors)
  const order = shares.map((_, k) => k).toSorted((a, b) => shares[b]! - floors[b]! - (shares[a]! - floors[a]!))
  return floors.map((floor, k) => floor + (order.indexOf(k) < short ? 1 : 0))
}

type Waffle = { readonly name: string; readonly shares: readonly number[] | null }

function checked(categories: readonly string[], given: readonly Series[], rest: string, note: string) {
  if (given.length > rules.waffles)
    throw new BlockPropertyError(
      "waffles",
      `waffle: set at most ${String(rules.waffles)} waffles side by side; more shares, or shares to compare closely, read better as a bar chart`,
    )
  const waffles: Waffle[] = given.map(([name, values]) => {
    if (values.length !== categories.length)
      throw new BlockPropertyError(
        "waffles",
        `waffle: give ${JSON.stringify(name)} one share per category, ${String(categories.length)} shares`,
      )
    if (values.every((value) => value === null)) return { name, shares: null }
    if (values.some((value) => value === null || value < 0))
      throw new BlockPropertyError(
        "waffles",
        `waffle: give shares from 0 to 100 for every category of ${JSON.stringify(name)}, or null for all when it has no data`,
      )
    const shares = values as readonly number[]
    const total = sum(shares)
    if (Math.round(total) > fixedFacts.percentPerWhole)
      throw new BlockPropertyError(
        "waffles",
        `waffle: ${JSON.stringify(name)} adds up to ${percent(total)}, more than one whole. A waffle shows whole-number percentages of one whole: show a share above 100% with a KPI or a bar, and give a count of items, such as 56 states, as a percent of its whole or with a pictogram`,
      )
    const sliver = shares.find((share) => share > 0 && Math.round(share) === 0)
    if (sliver !== undefined)
      throw new BlockPropertyError(
        "waffles",
        `waffle: ${JSON.stringify(name)} gives ${percent(sliver)}, less than one cell of a hundred. Show a precise share with a KPI or a bar`,
      )
    return { name, shares: wholePoints(shares) }
  })
  const remainder = waffles.some(({ shares }) => shares !== null && sum(shares) < fixedFacts.percentPerWhole)
  if (categories.length + (remainder ? 1 : 0) > rules.colours)
    throw new BlockPropertyError(
      "categories",
      `waffle: draw at most ${String(rules.colours)} colours counting the empty cells; group the smallest categories as Other`,
    )
  if (rest !== "" && !remainder)
    throw new BlockPropertyError(
      "rest",
      'waffle: rest names the empty cells, but no waffle has any. Set rest to "", or give shares that leave cells empty',
    )
  if (note === "" && waffles.some(({ shares }) => shares === null))
    throw new BlockPropertyError(
      "note",
      "waffle: say in note why a waffle has no data; its grid is drawn blank under No data",
    )
  const rounded = given.some(([, values]) => values.some((value) => value !== null && !Number.isInteger(value)))
  return {
    waffles,
    remainder: remainder && rest !== "",
    note: rounded ? [sentence(note), rounding].filter((each) => each !== "").join(" ") : note,
  }
}

function cellsOf(kit: Kit, key: string, waffle: Waffle, steps: readonly RampStep[], cell: `{${string}}`) {
  const fills = waffle.shares?.flatMap((share, k) => Array<RampStep>(share).fill(steps[k]!)) ?? []
  const box = { x: 0, y: 0, w: cell, h: cell, rotation: 0, flipH: false, flipV: false }
  return Array.from({ length: fixedFacts.percentPerWhole }, (_, at) =>
    kit.part(
      "heat-cell",
      waffle.shares === null
        ? { name: `Cell: ${key} ${String(at + 1)}`, fill: "missing", missing: "blank" }
        : {
            name: `Cell: ${key} ${String(at + 1)}`,
            fill: at < fills.length ? rampFill("sequential", fills[at]!) : "empty",
          },
      { cell: { row: Math.floor(at / rules.side), col: at % rules.side }, box, sizing: { w: "fixed", h: "fixed" } },
    ),
  )
}

function under(kit: Kit, key: string, waffle: Waffle, categories: readonly string[], lit: boolean): LayoutFrame {
  const [first, ...others] = waffle.shares ?? []
  return {
    type: "frame",
    name: `Under: ${key}`,
    props: {
      cell: { row: rules.side, col: 0, colSpan: rules.side },
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: 0, padding: { ...flat, t: "{gap.related}" }, align: "top-left" },
    },
    children: [
      kit.part("value-label", {
        name: `Share: ${key}`,
        text: first === undefined ? "No data" : percent(first),
        size: "headline",
        side: "none",
        emphasis: first === undefined ? "muted" : lit ? "emphasised" : "default",
      }),
      kit.part("label", { name: `Name: ${key}`, text: lit ? `**${waffle.name}**` : waffle.name, size: "caption" }),
      ...(others.length === 0
        ? []
        : [
            kit.part("label", {
              name: `Others: ${key}`,
              text: others.map((share, k) => `${percent(share)} ${categories[k + 1]!}`).join(", "),
              size: "caption",
              emphasis: "muted",
            }),
          ]),
    ],
  }
}

export const waffle = defineBlock({
  name: "waffle",
  need: "prove",
  purpose: "Make one whole-number percentage easy to feel.",
  guidance:
    "Keep it for the key figure the title names. Give one to four waffles of the same whole, each with one share per category in percent; the cells fill from the top left, the first category darkest. Use one category with its rest named in rest, or up to three that run in the same order in every waffle. Shares that are not whole numbers are rounded and the note says so; a waffle with no data takes null for every share and a note. More shares, precise shares and counts of items go to a bar or KPI block.",
  layout: "grid",
  minimum: ({ waffles }, form) => {
    const count = waffles.length
    return { w: minimumWidths[formFor(count, form)][count - 2] ?? "{sizing.waffle.minimum.w}" }
  },

  props: {
    title: text("Fewer than a third of rural homes can get full-fibre broadband", titleMeaning),
    subtitle: text("UK homes that can get full-fibre broadband, by type of area, 2026, % of homes", subtitleMeaning),
    categories: names(
      ["Full fibre"],
      { min: 1, max: rules.colours },
      "category names in fill order, the one the title is about first",
    ),
    rest: text("", 'text naming the empty cells in the key, such as "Not vaccinated", or "" to leave them out'),
    waffles: {
      ...series(
        [
          ["Cities", [72]],
          ["Towns", [58]],
          ["Rural areas", [31]],
        ],
        { min: 1, max: rules.side },
      ),
      type: "a list of 1 to 4 [name, shares] waffles with different names: name is written under the grid, shares one percentage from 0 to 100 per category in the categories' order, or null for every share when there is no data",
    },
    focus: text(
      "Rural areas",
      'text matching the waffle the title is about, its share drawn in the accent and its name in bold, or "" for none',
    ),
    note: text("", noteMeaning),
  },
  variants: [],
  forms: ["large", "medium", "regular", "small"],
  build: ({ title, subtitle, categories, rest, waffles: given, focus, note: said }, kit, form) => {
    const { waffles, remainder, note } = checked(categories, given, rest, said)
    focusIn(
      "waffle",
      focus,
      waffles.map(({ name }) => name),
    )
    const steps = stepsFor(categories.length)
    const cell = cells[formFor(waffles.length, form)]
    const keys = keysOf(waffles.map(({ name }) => name))
    const kinds = keysOf([...categories, ...(remainder ? [rest] : [])])
    const entries = kinds.map((key, k) => ({
      key,
      label: `Category: ${key}`,
      ...(k < categories.length
        ? { part: "segment" as const, words: categories[k]!, props: { ramp: rampFill("sequential", steps[k]!) } }
        : { part: "heat-cell" as const, words: rest, props: { fill: "empty" } }),
    }))
    const comparable = (text: string) => text.toLowerCase().replace(/[-‐‑–—]/g, " ")
    const named = categories.length === 1 && comparable(title).includes(comparable(categories[0]!))
    if (named && rest !== "")
      throw new BlockPropertyError(
        "rest",
        'waffle: the title names the only category, so no key is drawn to hold rest. Set rest to "", or retitle without the category name to draw the key',
      )
    const { key } = kit.legendNames(entries, named ? "named" : [])
    const frame = chartFrame(
      "Waffle",
      "{layout.region.body.w}",
      { title, subtitle },
      {
        type: "frame",
        name: "Waffles",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "grid",
            columns: waffles.flatMap((_, w) => (w === 0 ? ["hug" as const] : [{ fr: 1 }, "hug" as const])),
            rows: ["hug"],
            gap: "{gap.group}",
            padding: flat,
          },
        },
        children: waffles.map((waffle, w): Child => ({
          type: "frame",
          name: `Waffle: ${keys[w]!}`,
          props: {
            cell: { row: 0, col: w * 2 },
            sizing: { w: "hug", h: "hug" },
            layout: {
              mode: "grid",
              columns: Array.from({ length: rules.side }, () => "hug" as const),
              rows: Array.from({ length: rules.side + 1 }, () => "hug" as const),
              gap: "{space.025}",
              padding: flat,
            },
          },
          children: [
            ...cellsOf(kit, keys[w]!, waffle, steps, cell),
            under(kit, keys[w]!, waffle, categories, waffle.name === focus),
          ],
        })),
      },
      kit,
      note,
      key,
    )
    return { ...frame, props: { ...frame.props, sizing: { w: "fixed", h: "hug" } } }
  },
  advice: "Keep the waffles the title is about, or show the shares in a bar chart.",
})
