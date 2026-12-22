import {
  pastMost,
  advise,
  BlockPropertyError,
  choice,
  filled,
  type Item,
  items,
  keysOf,
  records,
  text,
  counts,
  quote,
} from "../../../tree/index.js"
import { type Child, columnFrame, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 3, most: 26, groups: 5, links: 12 })

const stances = { for: "For", against: "Against", neutral: "Neutral", unknown: "Unknown" } as const
const influences = { high: "high influence", medium: "medium influence", low: "low influence", "": "" } as const

type Link = Item<"from" | "to" | "says">

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `stakeholder-map: ${note}`)
}

export const stakeholderMap = defineBlock({
  name: "stakeholder-map",
  evidence: ["Stakeholder influence or a representative user's needs"],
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
        { name: "Chamber of commerce", group: "Community", stance: "for", influence: "medium" },
        { name: "Local businesses", group: "Community", stance: "for", influence: "low" },
        { name: "Planning committee", group: "Council", stance: "neutral", influence: "high" },
        { name: "Council leader", group: "Council", stance: "for", influence: "high" },
        { name: "Highways team", group: "Council", stance: "unknown", influence: "medium" },
        { name: "Union branch", group: "Company", stance: "unknown", influence: "medium" },
        { name: "Board", group: "Company", stance: "for", influence: "high" },
        { name: "Logistics team", group: "Company", stance: "for", influence: "medium" },
      ],
      { min: rules.fewest, max: rules.most, deferMax: true, least: 1 },
    ),
    links: items(
      ["from", "to", "says"],
      [
        { from: "Residents' association", to: "Planning committee", says: "Objections" },
        { from: "Union branch", to: "Planning committee", says: "Travel needs" },
        { from: "Chamber of commerce", to: "Council leader", says: "Jobs case" },
        { from: "Board", to: "Council leader", says: "Road funding" },
        { from: "Local businesses", to: "Highways team", says: "Access" },
        { from: "Logistics team", to: "Highways team", says: "Traffic plan" },
      ],
      { min: 0, max: rules.links, deferMax: true },
    ),
  },
  variants: [],
  build: ({ topic, stakeholders, links }, kit) => {
    if (topic.trim() === "") refuse("topic", "name the topic or decision the stakeholders gather around")
    const names = stakeholders.map(({ name = "" }) => name.trim())
    const twice = names.find((each, at) => names.indexOf(each) !== at)
    if (twice !== undefined) refuse("stakeholders", `${quote(twice)} is named twice; name each stakeholder once`)
    const groups = [...new Set(stakeholders.map(({ group = "" }) => group.trim()))]
    if (names.length < rules.fewest)
      advise(
        "stakeholders",
        "block-count",
        `a map reads best with ${String(rules.fewest)} or more stakeholders; this gives ${String(names.length)}. Add the others who matter to the decision, or state where they stand in a sentence.`,
      )
    const fix = "Show a group's stance once, or move the full list to a table."
    pastMost("stakeholders", names.length, rules.most, { things: "stakeholders", reads: "a map", fix })
    pastMost("stakeholders", groups.length, rules.groups, { things: "groups", reads: "a map", fix })
    pastMost("links", links.length, rules.links, {
      things: "links",
      reads: "a map",
      fix: "Keep the links that bear on the decision.",
    })
    const ranks = stakeholders.map(({ group = "" }) => groups.indexOf(group.trim()))
    const rows = ranks.map((rank, at) => ranks.slice(0, at).filter((earlier) => earlier === rank).length)
    const keys = keysOf(names)
    const joins = (links as readonly Link[]).map(({ from, to, says }) => {
      const start = names.indexOf(from.trim())
      const end = names.indexOf(to.trim())
      if (start < 0) refuse("links", `${quote(from)} is not a stakeholder; a link joins two named stakeholders`)
      if (end < 0) refuse("links", `${quote(to)} is not a stakeholder; a link joins two named stakeholders`)
      if (says.trim() === "") refuse("links", `say what passes from ${quote(from)} to ${quote(to)}`)
      const step = ranks[end]! - ranks[start]!
      if (Math.abs(step) !== 1)
        refuse(
          "links",
          `${quote(from)} and ${quote(to)} are not in neighbouring groups; order the groups so linked stakeholders sit side by side`,
        )
      return { from: keys[start]!, to: keys[end]!, says, step, sameRow: rows[start] === rows[end] }
    })
    const pairs = joins.map(({ from, to }) => `${from} to ${to}`)
    const again = (links as readonly Link[]).find((_, at) => pairs.indexOf(pairs[at]!) !== at)
    if (again !== undefined) refuse("links", `${again.from} to ${again.to} is linked twice: say both in one label`)
    const groupKeys = keysOf(groups)
    return columnFrame(
      "Stakeholder map",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      [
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
              rankGap: "{space.800}",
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
                { sizing: { w: "fill", h: "hug" }, graph: { rank: ranks[at]! } },
              ),
            ),
            ...joins.map(({ from, to, says, step, sameRow }) =>
              kit.part("connector", {
                route: sameRow ? "straight" : "elbow",
                head: "triangle",
                name: `${from} to ${to}`,
                from,
                to,
                direction: step > 0 ? "right" : "left",
                label: says,
              }),
            ),
          ],
        },
      ],
    )
  },
})
