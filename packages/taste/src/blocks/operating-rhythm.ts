import { BlockPropertyError, type Item, items, keysOf, counts } from "../block-props.js"
import { type Child, columnFrame, originBox, rowFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

type Forum = Item<"cadence" | "forum" | "chair" | "decides">

const rhythmRules = counts({ fewest: 2, most: 4, forums: 3 })
const quoted = (said: string) => JSON.stringify(said)

function forumCard(forum: Forum, key: string, kit: Kit): Child {
  return kit.part(
    "card",
    { name: `Forum: ${key}`, corners: "round" },
    {
      sizing: { w: "fill", h: "fill" },
      layout: {
        mode: "column",
        gap: "{space.100}",
        padding: { t: "{space.150}", r: "{space.200}", b: "{space.150}", l: "{space.200}" },
        align: "top-left",
      },
      children: [
        kit.part("label", { name: `Name: ${key}`, text: forum.forum.trim(), size: "subheading" }),
        kit.part("key-value", {
          name: `Decides: ${key}`,
          key: "Decides",
          value: forum.decides.trim(),
          treatment: "identifier",
        }),
        kit.part("label", {
          name: `Chair: ${key}`,
          text: `Chair: ${forum.chair.trim()}`,
          size: "caption",
          emphasis: "muted",
        }),
      ],
    },
  )
}

export const operatingRhythm = defineBlock({
  name: "operating-rhythm",
  need: "plan",
  purpose: "Show which forums meet how often, who chairs each and what it decides.",
  guidance:
    'One row per cadence, two to four, from the forum that meets least often at the top (Quarterly) to the one that meets most often at the bottom (Weekly), so the rows read from strategy down to operations. Each forum is a card in the row of how often it meets, at most three a row, with the role that chairs it and the decisions it owns, worded as what it decides, such as "Budget shifts above €2m". Name every forum, chair and decision; a forum with no decision to own is a status meeting and stays off. For who does, approves and advises on each task use the letters matrix, for actions with owners and dates the plan table, and for dates the Gantt.',
  layout: "grid",
  minimum: { w: "{sizing.operatingRhythm.minimum.w}" },
  props: {
    forums: items(
      ["cadence", "forum", "chair", "decides"],
      [
        {
          cadence: "Quarterly",
          forum: "Board review",
          chair: "Board chair",
          decides: "Strategy, capital plan and CEO pay",
        },
        {
          cadence: "Monthly",
          forum: "Executive committee",
          chair: "CEO",
          decides: "Budget shifts above €2m",
        },
        {
          cadence: "Monthly",
          forum: "Investment committee",
          chair: "CFO",
          decides: "Projects above €500k",
        },
        {
          cadence: "Weekly",
          forum: "Operations review",
          chair: "COO",
          decides: "Store staffing and supply",
        },
        {
          cadence: "Weekly",
          forum: "Commercial huddle",
          chair: "CCO",
          decides: "Prices and promotions",
        },
        {
          cadence: "Weekly",
          forum: "Programme office",
          chair: "Programme lead",
          decides: "Escalated risks",
        },
      ],
      { min: 2, max: 12 },
    ),
  },
  variants: [],
  build: ({ forums }, kit) => {
    const blank = forums.find(
      ({ cadence, forum, chair, decides }) =>
        cadence.trim() === "" || forum.trim() === "" || chair.trim() === "" || decides.trim() === "",
    )
    if (blank !== undefined)
      throw new BlockPropertyError(
        "forums",
        `operating-rhythm: give ${blank.forum.trim() === "" ? "every forum" : quoted(blank.forum)} its cadence, name, chair and the decisions it owns.`,
      )
    const cadences = [...new Set(forums.map(({ cadence }) => cadence.trim()))]
    if (cadences.length < rhythmRules.fewest)
      throw new BlockPropertyError(
        "forums",
        "operating-rhythm: give at least two cadences. Forums that all meet as often are a list of meetings.",
      )
    if (cadences.length > rhythmRules.most)
      throw new BlockPropertyError(
        "forums",
        `operating-rhythm: the forums name ${String(cadences.length)} cadences and the block holds at most four; merge the cadences that decide the same things.`,
      )
    const names = forums.map(({ forum }) => forum.trim())
    const repeated = names.find((name, at) => names.indexOf(name) !== at)
    if (repeated !== undefined)
      throw new BlockPropertyError("forums", `operating-rhythm: name the forum ${quoted(repeated)} once.`)
    const rows = cadences.map((cadence) => forums.filter((forum) => forum.cadence.trim() === cadence))
    const crowded = rows.findIndex((row) => row.length > rhythmRules.forums)
    if (crowded >= 0)
      throw new BlockPropertyError(
        "forums",
        `operating-rhythm: ${quoted(cadences[crowded]!)} holds ${String(rows[crowded]!.length)} forums; show at most three a cadence and fold the rest into the forum that owns their decisions.`,
      )
    const slots = Math.max(...rows.map((row) => row.length))
    const cadenceKeys = keysOf(cadences)
    const forumKeys = keysOf(names)
    const lanes = cadences.map((cadence, at) => {
      const key = cadenceKeys[at]!
      const cards = rows[at]!.map((forum) => forumCard(forum, forumKeys[names.indexOf(forum.forum.trim())]!, kit))
      const empty = Array.from({ length: slots - cards.length }, (_, index) =>
        columnFrame(`Open ${String(index + 1)}: ${key}`, { sizing: { w: "fill", h: "fill" } }, []),
      )
      return kit.part(
        "swimlane",
        { name: `Cadence: ${key}`, owner: cadence, band: "regular-solid" },
        {
          children: [
            rowFrame(`Forums: ${key}`, { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}" }, [...cards, ...empty]),
          ],
        },
      )
    })
    return columnFrame(
      "Operating rhythm",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" } },
      lanes,
    )
  },
  advice: "Merge the cadences that decide the same things, or fold a forum into the one that owns its decisions.",
})
