import { advise, BlockPropertyError, type Item, items, keysOf, text, counts } from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, originBox } from "../../../tree/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

export const iconGridRules = counts({ fewest: 3, oneRow: 7, most: 16, words: 5, narrowColumns: 3, rowsWhenMany: 2 })
const iconName = /^([a-z0-9-]+\/)?[a-z0-9-]{1,60}$/
const forms = ["wide", "narrow"] as const
const roles = ["icon", "label", "detail"] as const
type Form = (typeof forms)[number]

type Feature = Item<"label", "detail" | "icon">

const refuse = (note: string): never => {
  throw new BlockPropertyError("items", `icon-grid: ${note}`)
}

const wordsIn = (said: string) =>
  said
    .trim()
    .split(/\s+/)
    .filter((word) => word !== "").length

function iconsOf(features: readonly Feature[]): readonly string[] {
  if (features.length < iconGridRules.fewest)
    advise(
      "items",
      "block-count",
      `${String(features.length)} ${features.length === 1 ? "item makes" : "items make"} a thin grid; it reads best with three or more. Set two side by side with comparison, or list them with list.`,
    )
  if (features.length > iconGridRules.most)
    advise(
      "items",
      "block-count",
      `${String(features.length)} items are more than the ${String(iconGridRules.most)} a grid scans well with. Group them, or keep those the point needs.`,
    )
  features.forEach(({ label }, at) => {
    if (label.trim() === "") refuse(`give item ${String(at + 1)} a label.`)
    if (wordsIn(label) > iconGridRules.words)
      advise(
        `items.${String(at)}.label`,
        "block-words",
        `item ${String(at + 1)}'s label has ${String(wordsIn(label))} words, and one reads best at ${String(iconGridRules.words)} or fewer. Move the rest into its detail.`,
      )
  })
  const icons = features.map(({ icon = "" }) => icon.trim())
  const given = icons.filter((icon) => icon !== "")
  if (given.length === 0) return icons
  if (given.length < icons.length)
    advise("items", "block-form", "some items have an icon and some do not. Give every item an icon, or none.")
  const wrong = given.find((icon) => !iconName.test(icon))
  if (wrong !== undefined) refuse(`the icon ${JSON.stringify(wrong)} must be a Lucide icon name, such as truck.`)
  const families = new Set(given.map((icon) => (icon.includes("/") ? icon.slice(0, icon.indexOf("/")) : "lucide")))
  if (families.size > 1)
    advise("items", "block-form", "the icons come from different icon families. Draw them all from one.")
  if (new Set(given).size < given.length)
    advise("items", "block-form", "two items share an icon, so it stands for neither. Give each item its own.")
  return icons
}

function columnsOf(count: number, form: Form) {
  if (form === "narrow") return Math.min(count, iconGridRules.narrowColumns)
  return count <= iconGridRules.oneRow ? count : Math.ceil(count / iconGridRules.rowsWhenMany)
}

export const iconGrid = defineBlock({
  name: "icon-grid",
  evidence: ["Products or features with names and short descriptions"],
  purpose: "List features or benefits as icons, each with a short label and an optional line.",
  guidance: `Give three to sixteen parallel items, none of them steps in order: a label of at most ${String(iconGridRules.words)} words, every label in the same grammatical form, and an optional detail of one or two short sentences. Give every item a Lucide icon that pictures it, each icon once, or give none; in a theme with no icons, such as House, give none, and each label leads its item in bold. Three to seven items sit in one row, eight to sixteen in two; a narrow box takes three a row. For steps in order use how-it-works or process-flow.`,
  layout: "grid",
  minimum: { w: "{sizing.iconGrid.minimum.w}" },
  props: {
    title: text("Drivers do six gate jobs in the app, not on the phone", titleMeaning),
    items: items(
      ["label"],
      [
        { label: "Book a gate slot", detail: "Pick a 30-minute window up to two days ahead.", icon: "" },
        { label: "See the live queue", detail: "Wait times refresh every minute at both gates.", icon: "" },
        { label: "Check box release", detail: "Know it is released before leaving the depot.", icon: "" },
        { label: "File customs papers", detail: "Upload them once; the gate reads them on arrival.", icon: "" },
        { label: "Find the pickup bay", detail: "The app shows the bay and the road to it.", icon: "" },
        { label: "Get delay alerts", detail: "A message arrives when a crane falls behind.", icon: "" },
      ],
      { min: 1, max: 24 },
      ["detail", "icon"],
      "Give three to sixteen items.",
    ),
  },
  variants: [],
  forms,
  build: ({ title, items: features }, kit, form) => {
    const icons = iconsOf(features)
    const pictured = icons.some((icon) => icon !== "")
    const columns = columnsOf(features.length, form)
    const keys = keysOf(features.map(({ label }) => label))
    const shown = pictured ? roles : roles.slice(1)
    const parts = shown.length
    const cellOf = (at: number, part: number, content: Child): Child =>
      kit.part(
        "tile",
        { name: `Item: ${keys[at]!} ${shown[part]!} cell`, surface: "clear" },
        {
          cell: { row: Math.floor(at / columns) * parts + part, col: at % columns },
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "column",
            gap: 0,
            padding: {
              t: part === 0 && at >= columns ? "{gap.section}" : 0,
              r: "{space.300}",
              b: pictured && part === 0 ? "{space.150}" : 0,
              l: 0,
            },
            align: "top-left",
          },
          children: [content],
        },
      )
    const cellsOf = ({ label, detail = "" }: Feature, at: number): readonly Child[] => {
      const name = `Item: ${keys[at]!}`
      return shown.flatMap((piece, part) => {
        if (piece === "detail" && detail.trim() === "") return []
        if (piece === "icon" && icons[at] === "") return []
        const content =
          piece === "icon"
            ? kit.part("icon-badge", { name: `${name} icon`, icon: icons[at]!, size: "large" })
            : piece === "label"
              ? kit.part("header", { name: `${name} label`, text: label, size: "smaller", align: "left" })
              : kit.part("caption", { name: `${name} detail`, text: detail, align: "left" })
        return [cellOf(at, part, content)]
      })
    }
    const rows = Math.ceil(features.length / columns) * parts
    return columnFrame(
      "Icon grid",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.section}" },
      [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        gridFrame(
          "Items",
          {
            sizing: { w: "fill", h: "hug" },
            columns: Array.from({ length: columns }, () => ({ fr: 1 })),
            rows: Array.from({ length: rows }, () => "hug" as const),
            gap: "{part.icon-with-text.near}",
          },
          features.flatMap(cellsOf),
        ),
      ],
    )
  },
  advice: "Use fewer items or shorter details, or a wider box.",
})
