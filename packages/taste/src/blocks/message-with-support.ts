import { BlockPropertyError, icon, items, text, keysOf, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ most: 4 })

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `message-with-support: ${note}`)
}

const iconName = icon("lightbulb")

const setOf = (name: string) => (name.includes("/") ? name.slice(0, name.indexOf("/")) : "lucide")

const headingLines = counts({ "one line": 1, "two lines": 2, "three lines": 3 })

export const messageWithSupport = defineBlock({
  name: "message-with-support",
  need: "state",
  purpose: "Back one claim with a few supports.",
  guidance:
    "Write the message as one sentence that states the conclusion. Give two to four supports in order of importance, each a heading of one to three words with a short body, or with no body at all. For five or more points, group them or use a list. Icons are optional: one name per support from one icon set, or none.",
  layout: "grid",
  minimum: { w: "{sizing.messageWithSupport.minimum.w}" },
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
  forms: ["one line", "two lines", "three lines"],
  build: ({ message, supports }, kit, form) => {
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
    const inset = "{inset.card}"
    const column = (gap: `{${string}}`, padding: `{${string}}` | 0) =>
      ({ mode: "column", gap, padding: { t: padding, r: padding, b: padding, l: padding }, align: "top-left" }) as const
    const keys = keysOf(supports.map(({ heading }) => heading))
    const children: Child[] = supports.map(({ heading, body }, at) => {
      const title = kit.part("header", { name: "Heading", text: heading, size: "minor", lines: headingLines[form] })
      const top: Child =
        icons.length === 0
          ? title
          : {
              type: "frame",
              name: "Header",
              props: { sizing: { w: "fill", h: "hug" }, layout: column("{gap.related}", 0) },
              children: [
                kit.part("icon-badge", { name: "Icon", icon: icons[at]!, size: "small", emphasis: "emphasised" }),
                title,
              ],
            }
      return kit.part(
        "card",
        { name: `Support: ${keys[at]!}`, corners: "round" },
        {
          cell: { row: 0, col: at },
          sizing: { w: "fill", h: "fill" },
          layout: column("{space.400}", inset),
          children: [
            top,
            ...(body.trim() === ""
              ? []
              : [kit.part("label", { name: "Body", text: body, size: "minor", emphasis: "muted" })]),
          ],
        },
      )
    })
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
              rows: ["hug"],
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
