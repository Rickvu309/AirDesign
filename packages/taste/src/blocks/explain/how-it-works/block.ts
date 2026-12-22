import { pastMost, advise, BlockPropertyError, type Item, items, keysOf, counts } from "../../../tree/index.js"
import {
  type Child,
  type LayoutFrame,
  columnFrame,
  gridFrame,
  noPadding,
  originBox,
  rowFrame,
} from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 3, most: 5 })
const iconName = /^([a-z0-9-]+\/)?[a-z0-9-]{1,60}$/

type Step = Item<"label" | "caption", "icon">
type Form = "across" | "down"
type Places = {
  readonly root: (children: readonly Child[]) => LayoutFrame
  readonly step: (name: string, at: number, row: number, children: readonly Child[]) => LayoutFrame
  readonly note: (at: number, row: number) => Parameters<typeof columnFrame<Child>>[1]
  readonly direction: "right" | "down"
}

const framePlace = { box: originBox("{layout.region.body.w}" as const, 0), sizing: { w: "fixed", h: "hug" } } as const
const columnSize = { w: "fill", h: "hug" } as const
const acrossPadding = { ...noPadding, r: "{space.400}" } as const

const refuse = (note: string): never => {
  throw new BlockPropertyError("steps", `how-it-works: ${note}`)
}

function iconsOf(steps: readonly Step[]): readonly string[] {
  if (steps.length < rules.fewest)
    advise(
      "steps",
      "block-count",
      "two steps are fewer than the three or more this reads well with. Show two states as before-and-after, or write one sentence with an arrow.",
    )
  pastMost("steps", steps.length, rules.most, {
    things: "steps",
    reads: "an explanation",
    fix: "Use process-flow for a longer run, or group them into three to five phases.",
  })
  steps.forEach(({ label }, at) => {
    if (label.trim() === "") refuse(`give step ${String(at + 1)} a label`)
  })
  const icons = steps.map(({ icon = "" }) => icon.trim())
  const given = icons.filter((icon) => icon !== "")
  if (given.length === 0) return []
  if (given.length < icons.length)
    advise("steps", "block-form", "some steps have an icon and some do not. Give every step an icon, or none.")
  const wrong = given.find((icon) => !iconName.test(icon))
  if (wrong !== undefined) refuse(`the icon ${JSON.stringify(wrong)} must be a Lucide icon name, such as credit-card`)
  const families = new Set(given.map((icon) => (icon.includes("/") ? icon.slice(0, icon.indexOf("/")) : "lucide")))
  if (families.size > 1)
    advise("steps", "block-form", "the icons come from more than one icon family. Draw every icon from one.")
  return icons
}

function placesOf(form: Form, count: number): Places {
  if (form === "across")
    return {
      root: (children) =>
        gridFrame(
          "How it works",
          {
            ...framePlace,
            columns: Array.from({ length: count }, () => ({ fr: 1 })),
            rows: ["hug", "hug"],
            gap: "{gap.related}",
            padding: { ...noPadding, t: "{space.500}" },
          },
          children,
        ),
      step: (name, at, _, children) =>
        columnFrame(
          name,
          { cell: { row: 0, col: at }, sizing: columnSize, gap: "{space.400}", padding: acrossPadding },
          children,
        ),
      note: (at) => ({
        cell: { row: 1, col: at },
        padding: acrossPadding,
      }),
      direction: "right",
    }
  return {
    root: (children) =>
      gridFrame("How it works", { ...framePlace, columns: [{ fr: 1 }], rows: ["hug"], gap: "{gap.related}" }, children),
    step: (name, at, row, children) =>
      rowFrame(
        name,
        {
          cell: { row, col: 0 },
          sizing: columnSize,
          gap: "{space.250}",
          padding: { ...noPadding, t: at === 0 ? 0 : "{gap.group}" },
          align: "center-left",
        },
        children,
      ),
    note: (_, row) => ({
      cell: { row, col: 0 },
      padding: { ...noPadding, l: "{space.800}" },
    }),
    direction: "down",
  }
}

function titleOf(kit: Kit, n: string, label: string, icon: string): Child {
  const named = kit.part("label", { name: `Label: ${n}`, text: label, size: "subheading" })
  if (icon === "") return named
  return rowFrame(`Title: ${n}`, { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}", align: "center-left" }, [
    kit.part("icon-badge", { name: `Icon: ${n}`, icon, size: "small" }),
    named,
  ])
}

export const howItWorks = defineBlock({
  name: "how-it-works",
  evidence: ["Steps in order or repeated in a loop"],
  purpose: "Explain how something works in a few numbered steps.",
  guidance:
    "Give three to five steps in the order they happen: a short label in the same grammatical form, and a caption of one or two lines saying what happens. Icons are optional: give every step one or none. For two states use before-and-after; for six or more steps use process-flow; for work with owners and dates use next-steps. A narrow box runs the steps top to bottom without icons.",
  layout: "sequence",
  minimum: { across: { w: "{sizing.howItWorks.minimum.across.w}" }, down: { w: "{sizing.howItWorks.minimum.down.w}" } },
  props: {
    steps: items(
      ["label", "caption"],
      [
        { label: "Pay by card", caption: "Anywhere that takes Visa" },
        { label: "Earn cashback", caption: "2% back on every purchase" },
        { label: "Watch it add up", caption: "See it in the app the next day" },
        { label: "Get paid monthly", caption: "Sent to your bank on the 1st" },
      ],
      { min: rules.fewest, max: rules.most, deferMax: true, least: 2 },
      ["icon"],
    ),
  },
  variants: [],
  forms: ["across", "down"],
  build: ({ steps }, kit, form) => {
    const given = iconsOf(steps)
    const icons = form === "across" ? given : []
    const places = placesOf(form, steps.length)
    const told = steps.map(({ caption }) => caption.trim() !== "")
    const keys = keysOf(steps.map(({ label }) => label))
    const laid = steps.flatMap(({ label, caption }, at) => {
      const n = keys[at]!
      const row = at + told.slice(0, at).filter(Boolean).length
      const step = places.step(`Step: ${n}`, at, row, [
        kit.part("marker-number", { name: `Marker: ${n}`, number: at + 1, size: "large" }),
        titleOf(kit, n, label, icons[at] ?? ""),
      ])
      if (!told[at]) return [step]
      const note = columnFrame(`Note: ${n}`, { sizing: columnSize, ...places.note(at, row + 1) }, [
        kit.part("caption", { name: `Caption: ${n}`, text: caption }),
      ])
      return [step, note]
    })
    const joins = keys.slice(1).map((key, at) =>
      kit.part("arrow", {
        heads: "none",
        name: `Join: ${keys[at]!} to ${key}`,
        from: `Marker: ${keys[at]!}`,
        to: `Marker: ${key}`,
        direction: places.direction,
      }),
    )
    return places.root([...laid, ...joins])
  },
})
