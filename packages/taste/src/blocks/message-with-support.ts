import { BlockPropertyError, blockRules, icon, items, text, keysOf } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./definition.js"

const rules = blockRules({ most: 4 })

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `message-with-support: ${note}`)
}

const iconName = icon("lightbulb")

const setOf = (name: string) => (name.includes("/") ? name.slice(0, name.indexOf("/")) : "lucide")

export const messageWithSupport = defineBlock({
  name: "message-with-support",
  need: "state",
  purpose: "Back one claim with a few supports.",
  guidance:
    "Write the message as one sentence that states the conclusion. Give two to four supports in order of importance, each a heading of one to three words with a short body, or with no body at all. For five or more points, group them or use a list. Icons are optional: one name per support from one icon set, or none.",
  layout: "grid",
  minimum: blockRules({ w: 1200 }),
  props: {
    message: text("Benelux is the right market for our next 40 stores"),
    supports: items(
      ["heading", "body", "icon"],
      [
        {
          heading: "Strong demand",
          body: "Shoppers in our Antwerp pilot spend 18% more per visit than in the Nordics",
          icon: "",
        },
        { heading: "Similar costs", body: "Rents and wages come within 5% of what our Nordic stores pay", icon: "" },
        { heading: "Ready supply", body: "Our Hamburg depot can reach every Benelux store within one day", icon: "" },
      ],
      { min: 2, max: rules.most },
    ),
  },
  variants: [],
  build: ({ message, supports }, kit) => {
    if (message.trim() === "") refuse("message", "write the message: one sentence that states the conclusion")
    const unnamed = supports.findIndex(({ heading }) => heading.trim() === "")
    if (unnamed !== -1) refuse("supports", `give support ${String(unnamed + 1)} a heading of one to three words`)
    const bodies = supports.filter(({ body }) => body.trim() !== "").length
    if (bodies !== 0 && bodies !== supports.length)
      refuse("supports", "give every support a body, or leave every body empty, so the columns stay level")
    const icons = supports.map(({ icon: name }) => name.trim()).filter((name) => name !== "")
    if (icons.length !== 0 && icons.length !== supports.length)
      refuse("supports", "give every support an icon, or none, so the columns keep the same parts")
    const unknown = icons.find((name) => !iconName.accepts(name))
    if (unknown !== undefined) refuse("supports", `${JSON.stringify(unknown)} is no icon name; ${iconName.type}`)
    if (new Set(icons.map(setOf)).size > 1) refuse("supports", "take every icon from one icon set")
    const withBody = bodies !== 0
    const inset = "{inset.card}"
    const holder = (name: string, row: number, col: number, children: readonly Child[]): Child => ({
      type: "frame",
      name,
      props: {
        cell: { row, col },
        sizing: { w: "fill", h: "fill" },
        layout: {
          mode: "column",
          gap: "{gap.related}",
          padding: { t: row === 0 ? inset : 0, r: inset, b: row === 0 && withBody ? 0 : inset, l: inset },
          align: "top-left",
        },
      },
      children,
    })
    const keys = keysOf(supports.map(({ heading }) => heading))
    const children: Child[] = supports.flatMap(({ heading, body }, at) => [
      kit.part(
        "card",
        { name: `Support: ${keys[at]!}`, corners: "round" },
        { cell: { row: 0, col: at, ...(withBody ? { rowSpan: 2 } : {}) }, sizing: { w: "fill", h: "fill" } },
      ),
      holder(`Heading: ${keys[at]!}`, 0, at, [
        ...(icons.length === 0
          ? []
          : [kit.part("icon-badge", { name: "Icon", icon: icons[at]!, size: "small", emphasis: "emphasised" })]),
        kit.part("header", { name: "Heading", text: heading, size: "minor" }),
      ]),
      ...(withBody
        ? [
            holder(`Body: ${keys[at]!}`, 1, at, [
              kit.part("label", { name: "Body", text: body, size: "minor", emphasis: "muted" }),
            ]),
          ]
        : []),
    ])
    return {
      type: "frame",
      name: "Message with support",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.section}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
      },
      children: [
        kit.part("header", { name: "Message", text: message }),
        {
          type: "frame",
          name: "Supports",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "grid",
              columns: supports.map(() => ({ fr: 1 })),
              rows: withBody ? ["hug", "hug"] : ["hug"],
              gap: "{space.400}",
              padding: { t: 0, r: 0, b: 0, l: 0 },
            },
          },
          children,
        },
      ],
    }
  },
})
