import { advise, BlockPropertyError, icon, items, text, keysOf, counts } from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 2, most: 4, listed: 8 })

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `message-with-support: ${note}`)
}

const iconName = icon("lightbulb")

const setOf = (name: string) => (name.includes("/") ? name.slice(0, name.indexOf("/")) : "lucide")

const headingLines = counts({ "one line": 1, "two lines": 2, "three lines": 3 })

export const messageWithSupport = defineBlock({
  name: "message-with-support",
  evidence: ["Findings and what they mean"],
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
      { min: 1, max: rules.listed },
      [],
      `${String(rules.fewest)} to ${String(rules.most)} read best`,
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
      advise(
        "supports",
        "block-form",
        "some supports have a body and some do not, so the cards look uneven. Give every support a body, or none.",
      )
    const icons = supports.map(({ icon: name }) => name.trim()).filter((name) => name !== "")
    if (icons.length !== 0 && icons.length !== supports.length)
      advise(
        "supports",
        "block-form",
        "some supports have an icon and some do not, so the headings do not line up. Give every support an icon, or none.",
      )
    const unknown = icons.find((name) => !iconName.accepts(name))
    if (unknown !== undefined) refuse("supports", `${JSON.stringify(unknown)} is no icon name; ${iconName.type}`)
    if (new Set(icons.map(setOf)).size > 1)
      advise("supports", "block-form", "the icons come from more than one icon set. Take every icon from one set.")
    if (supports.length < rules.fewest)
      advise(
        "supports",
        "block-count",
        `one support is thin backing for a message; it reads best with ${String(rules.fewest)} to ${String(rules.most)}. Add another, or put the message and its support in a statement block.`,
      )
    if (supports.length > rules.most)
      advise(
        "supports",
        "block-count",
        `${String(supports.length)} supports are more than the ${String(rules.most)} a message reads well with. Group them, or use a list.`,
      )
    const columns = supports.length > rules.most ? Math.ceil(supports.length / 2) : supports.length
    const inset = "{inset.card}"
    const column = (gap: `{${string}}`, padding: `{${string}}` | 0) =>
      ({ mode: "column", gap, padding: { t: padding, r: padding, b: padding, l: padding }, align: "top-left" }) as const
    const keys = keysOf(supports.map(({ heading }) => heading))
    const children: Child[] = supports.map(({ heading, body, icon: symbol }, at) => {
      const title = kit.part("header", { name: "Heading", text: heading, size: "minor", lines: headingLines[form] })
      const top: Child =
        symbol.trim() === ""
          ? title
          : {
              type: "frame",
              name: "Header",
              props: { sizing: { w: "fill", h: "hug" }, layout: column("{gap.related}", 0) },
              children: [
                kit.part("icon-badge", { name: "Icon", icon: symbol.trim(), size: "small", emphasis: "emphasised" }),
                title,
              ],
            }
      return kit.part(
        "card",
        { name: `Support: ${keys[at]!}`, corners: "round" },
        {
          cell: { row: Math.floor(at / columns), col: at % columns },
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
    return columnFrame(
      "Message with support",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.section}" },
      [
        kit.part("header", { name: "Message", text: message }),
        gridFrame(
          "Supports",
          {
            sizing: { w: "fill", h: "hug" },
            columns: Array.from({ length: columns }, () => ({ fr: 1 })),
            rows: Array.from({ length: Math.ceil(supports.length / columns) }, () => "hug" as const),
            gap: "{space.400}",
          },
          children,
        ),
      ],
    )
  },
})
