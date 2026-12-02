import { BlockPropertyError, type Item, items, keysOf, text, counts } from "../block-props.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ causes: 5, listed: 9 })

type Cause = Item<"name" | "evidence" | "role">

const roles: readonly string[] = ["main", "contributing"]
const flat = { t: 0, r: 0, b: 0, l: 0 } as const

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `cause-and-effect: ${note}`)
}

const assumed = ({ evidence }: Cause) => evidence.trim() === ""
const askedOf = (name: string) => (name.endsWith("?") ? name : `${name}?`)

function checkCauses(causes: readonly Cause[], effect: string): void {
  if (effect.trim() === "") refuse("effect", "state the one effect: what happened and when, with its number")
  const names = causes.map(({ name }) => name.trim())
  if (names.includes("")) refuse("causes", "name every cause")
  const twice = names.find((name, at) => names.indexOf(name) !== at)
  if (twice !== undefined) refuse("causes", `two causes are named "${twice}"; give each cause its own name`)
  const odd = causes.find(({ role }) => !roles.includes(role))
  if (odd !== undefined) refuse("causes", `${odd.name} must be a main or a contributing cause, not "${odd.role}"`)
  if (!causes.some(({ role }) => role === "main")) refuse("causes", "name at least one main cause")
}

function ordered(causes: readonly Cause[]): readonly Cause[] {
  const main = causes.filter(({ role }) => role === "main")
  const contributing = causes.filter(({ role }) => role === "contributing")
  const above = Math.ceil(contributing.length / 2)
  return [...contributing.slice(0, above), ...main, ...contributing.slice(above)]
}

const causeOf = (kit: Kit, cause: Cause, key: string) => {
  const name = cause.name.trim()
  const guess = assumed(cause)
  return kit.part(
    "node",
    {
      name: key,
      text: guess ? askedOf(name) : name,
      does: guess ? "Assumed: not yet shown" : cause.evidence.trim(),
      textPart: "label",
      detailPart: guess ? "tag" : "text",
      size: "detail",
      emphasis: cause.role === "main" ? "default" : "muted",
      outline: guess ? "dashed" : "solid",
    },
    { sizing: { w: "fill", h: "hug" } },
  )
}

export const causeAndEffect = defineBlock({
  name: "cause-and-effect",
  need: "explain",
  purpose: "Argue which causes produced one effect.",
  guidance:
    "State the effect as what happened and when, with its number. Give each cause the evidence that shows it; leave evidence empty for a cause you only assume, and it is drawn dashed with a question mark. Mark background factors as contributing; they sit above and below the main causes and are drawn lighter.",
  layout: "sequence",
  minimum: { w: "{sizing.causeAndEffect.minimum.w}" },
  props: {
    effect: text("Late deliveries rose from 4% to 11% in Q3 2026"),
    causes: items(
      ["name", "evidence", "role"],
      [
        {
          name: "Driver turnover rose",
          evidence: "HR records: 31% of drivers left in Q3, against 22% a year before",
          role: "contributing",
        },
        {
          name: "Two carriers left the north",
          evidence: "Contract register: both carrier contracts ended on 30 June",
          role: "main",
        },
        {
          name: "Orders outgrew the depots",
          evidence: "Order logs: 14,200 orders a day in August for 11,000 of capacity",
          role: "main",
        },
        {
          name: "Leeds scanners kept failing",
          evidence: "Scanner logs: nine hours of downtime a week from July",
          role: "main",
        },
        {
          name: "Storms closed roads",
          evidence: "Highways agency: main routes shut on 12 days in September",
          role: "contributing",
        },
      ],
      { min: 2, max: rules.listed },
    ),
  },
  variants: [],
  build: ({ effect, causes }, kit) => {
    if (causes.length > rules.causes)
      refuse(
        "causes",
        `${String(causes.length)} causes are too many to argue at once: group them under ${String(rules.causes)} named causes at most and give each its evidence, or split the argument across two slides`,
      )
    checkCauses(causes, effect)
    const shown = ordered(causes)
    const result = effect.trim()
    const keys = keysOf(
      shown.map(({ name }) => name.trim()),
      (at) => `Cause ${String(at + 1)}`,
      ["Effect", "Causes"],
    )
    const links = shown.map((cause, at) =>
      kit.part("arrow", {
        name: `${keys[at]!} to effect`,
        from: keys[at]!,
        to: "Effect",
        emphasis: cause.role === "main" ? "default" : "muted",
      }),
    )
    return {
      type: "frame",
      name: "Cause and effect",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "row", gap: "{space.1600}", padding: flat, align: "center-left" },
      },
      children: [
        {
          type: "frame",
          name: "Causes",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" },
          },
          children: shown.map((cause, at) => causeOf(kit, cause, keys[at]!)),
        },
        kit.part(
          "node",
          { name: "Effect", textPart: "label", text: result, tone: "light", emphasis: "emphasised", align: "center" },
          { sizing: { w: "fill", h: "hug", minH: "{sizing.step}" } },
        ),
        ...links,
      ],
    }
  },
})
