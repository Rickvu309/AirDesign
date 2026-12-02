import { BlockPropertyError, choice, filled, type Item, items, keysOf, records, text, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./define-block.js"

const rules = counts({ fewest: 3, most: 26, groups: 5, links: 12 })

const stances = { for: "For", against: "Against", neutral: "Neutral", unknown: "Unknown" } as const
const influences = { high: "high influence", medium: "medium influence", low: "low influence", "": "" } as const

type Link = Item<"from" | "to" | "says">

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `stakeholder-map: ${note}`)
}

export const stakeholderMap = defineBlock({
  name: "stakeholder-map",
  need: "explain",
  purpose: "Show who matters to a decision, where each stands and how they connect.",
  guidance:
    "Name the topic or decision. Give each stakeholder a group, a stance (for, against, neutral or unknown) and, where it matters, an influence. Groups stand side by side in the order first named; a link joins stakeholders in neighbouring groups and says what passes along it. To rank stakeholders by power and interest use a two-by-two; for reporting lines use an org chart.",
  layout: "graph",
  minimum: { w: "{sizing.stakeholderMap.minimum.w}" },
  props: {
    topic: text("Opening a distribution hub in Leeds"),
    stakeholders: records(
      {
        name: filled("Stakeholder"),
        group: filled("Group"),
        stance: choice(Object.keys(stances) as (keyof typeof stances)[], "unknown"),
        influence: choice(Object.keys(influences) as (keyof typeof influences)[], ""),
      },
      [
        { name: "Residents' association", group: "Community", stance: "against", influence: "medium" },
        { name: "Local businesses", group: "Community", stance: "for", influence: "low" },
        { name: "Chamber of commerce", group: "Community", stance: "for", influence: "medium" },
        { name: "Planning committee", group: "Council", stance: "neutral", influence: "high" },
        { name: "Council leader", group: "Council", stance: "for", influence: "high" },
        { name: "Highways team", group: "Council", stance: "unknown", influence: "medium" },
        { name: "Board", group: "Company", stance: "for", influence: "high" },
        { name: "Logistics team", group: "Company", stance: "for", influence: "medium" },
        { name: "Union branch", group: "Company", stance: "unknown", influence: "medium" },
      ],
      { min: rules.fewest, max: rules.most },
    ),
    links: items(
      ["from", "to", "says"],
      [
        { from: "Residents' association", to: "Planning committee", says: "Objections" },
        { from: "Chamber of commerce", to: "Council leader", says: "Jobs case" },
        { from: "Board", to: "Council leader", says: "Road funding" },
        { from: "Logistics team", to: "Highways team", says: "Traffic plan" },
      ],
      { min: 0, max: rules.links },
    ),
  },
  variants: [],
  build: ({ topic, stakeholders, links }, kit) => {
    if (topic.trim() === "") refuse("topic", "name the topic or decision the stakeholders gather around")
    const names = stakeholders.map(({ name = "" }) => name.trim())
    const twice = names.find((each, at) => names.indexOf(each) !== at)
    if (twice !== undefined) refuse("stakeholders", `"${twice}" is named twice; name each stakeholder once`)
    const groups = [...new Set(stakeholders.map(({ group = "" }) => group.trim()))]
    if (groups.length > rules.groups)
      refuse(
        "stakeholders",
        `the map has ${String(groups.length)} groups; keep ${String(rules.groups)} at most and show a group's stance once, or move the full list to a table`,
      )
    const rankOf = (name: string) => groups.indexOf(stakeholders[names.indexOf(name)]?.group?.trim() ?? "")
    const keys = keysOf(names)
    const keyOf = (name: string) => keys[names.indexOf(name)]!
    const joins = (links as readonly Link[]).map(({ from, to, says }) => {
      for (const end of [from, to])
        if (!names.includes(end.trim()))
          refuse("links", `"${end}" is not a stakeholder; a link joins two named stakeholders`)
      if (says.trim() === "") refuse("links", `say what passes from "${from}" to "${to}"`)
      const step = rankOf(to.trim()) - rankOf(from.trim())
      if (Math.abs(step) !== 1)
        refuse(
          "links",
          `"${from}" and "${to}" are not in neighbouring groups; order the groups so linked stakeholders sit side by side`,
        )
      return { from: from.trim(), to: to.trim(), says, step }
    })
    const groupKeys = keysOf(groups)
    return {
      type: "frame",
      name: "Stakeholder map",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
      },
      children: [
        kit.part("header", { name: "Topic", text: topic, size: "small" }),
        {
          type: "frame",
          name: "Stakeholders",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "graph",
              direction: "right",
              arrange: "ranks",
              ranks: groups.map(() => ({ fr: 1 })),
              rankGap: "{space.600}",
              gap: "{gap.related}",
              padding: { t: "{space.700}", r: 0, b: 0, l: 0 },
            },
          },
          children: [
            ...groups.map((group, rank): Child =>
              kit.part(
                "header",
                { name: `Group: ${groupKeys[rank]!}`, text: group, size: "smaller", emphasis: "muted" },
                { sizing: { w: "fill", h: "fill" }, graph: { rank, heading: true } },
              ),
            ),
            ...stakeholders.map(({ name = "", stance = "unknown", influence = "" }, at) =>
              kit.part(
                "node",
                {
                  name: keys[at]!,
                  text: name,
                  textPart: "label",
                  detailPart: "tag",
                  does: [stances[stance as keyof typeof stances], influences[influence as keyof typeof influences]]
                    .filter((each) => each !== "")
                    .join(", "),
                  size: "detail",
                },
                { sizing: { w: "fill", h: "hug" }, graph: { rank: rankOf(names[at]!) } },
              ),
            ),
            ...joins.map(({ from, to, says, step }) =>
              kit.part("connector", {
                route: "elbow",
                head: "triangle",
                name: `${keyOf(from)} to ${keyOf(to)}`,
                from: keyOf(from),
                to: keyOf(to),
                direction: step > 0 ? "right" : "left",
                label: says,
              }),
            ),
          ],
        },
      ],
    }
  },
})
