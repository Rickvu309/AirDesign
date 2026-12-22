import { advise, BlockPropertyError, type Item, items, keysOf, counts, quote } from "../../../tree/index.js"
import { type Child, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

type State = Item<"name", "limit">
type Work = Item<"state" | "name", "owner" | "tag">

const boardRules = counts({ fewest: 3, most: 5, cards: 5 })
const whole = /^\d+$/u

function headingOf(state: State, count: number): string {
  const limit = (state.limit ?? "").trim()
  if (limit === "") return state.name
  if (!whole.test(limit) || Number(limit) === 0)
    throw new BlockPropertyError(
      "states",
      `kanban: give the limit of ${quote(state.name)} as a whole number of cards, such as 3, or leave it out.`,
    )
  return `${state.name}: ${String(count)} of ${limit}`
}

function cardFrame(work: Work, key: string, kit: Kit): Child {
  const owner = (work.owner ?? "").trim()
  const tag = (work.tag ?? "").trim()
  const footer: readonly Child[] =
    owner === "" && tag === ""
      ? []
      : [
          rowFrame(
            "Details",
            {
              sizing: {
                w: "fill",
                h: "hug",
                minH: kit.labelSize("Ag", "label").h + 2 * kit.number("{part.tag.inset.y}"),
              },
              gap: "{space.150}",
              align: "center-left",
              wrap: true,
            },
            [
              ...(owner === ""
                ? []
                : [kit.part("label", { name: "Owner", text: owner, size: "caption", fit: "hug", emphasis: "muted" })]),
              ...(tag === "" ? [] : [kit.part("tag", { name: "Tag", text: tag, emphasis: "emphasised" })]),
            ],
          ),
        ]
  return kit.part(
    "card",
    { name: `Card: ${key}`, corners: "round" },
    {
      sizing: { w: "fill", h: "hug" },
      layout: {
        mode: "column",
        gap: "{space.150}",
        padding: { t: "{space.200}", r: "{space.200}", b: "{space.200}", l: "{space.200}" },
        align: "top-left",
      },
      children: [kit.part("label", { name: "Name", text: work.name, size: "minor" }), ...footer],
    },
  )
}

export const kanban = defineBlock({
  name: "kanban",
  evidence: ["Work items and their current status"],
  purpose: "Show where each piece of work stands.",
  guidance:
    'One column per state of the workflow, in the order work moves, from where it starts (To do) to where it is finished (Done): three to five states. Give a state a limit to print it in the heading, such as "In progress: 2 of 3". Each card is one work item of the same kind, named as a verb and a noun, in the state it is in now, with at most an owner and one tag; a column reads best with five cards or fewer. An empty state reads None. For outcomes by time horizon use now next later, for dates the roadmap, and for done and not done the checklist.',
  layout: "grid",
  minimum: { w: "{sizing.kanban.minimum.w}" },
  props: {
    states: items(
      ["name"],
      [{ name: "To do" }, { name: "In progress", limit: "3" }, { name: "In review" }, { name: "Done" }],
      { min: 1, max: 8 },
      ["limit"],
    ),
    cards: items(
      ["state", "name"],
      [
        { state: "To do", name: "Train the store crews", owner: "Lea" },
        { state: "To do", name: "Set up the help desk", owner: "Jonas" },
        { state: "In progress", name: "Choose the pilot stores", owner: "Ana" },
        { state: "In progress", name: "Lease the delivery vans", owner: "Jonas", tag: "Blocked" },
        { state: "In review", name: "Set the pilot budget", owner: "Ana" },
        { state: "Done", name: "Map the order flow", owner: "Jonas" },
        { state: "Done", name: "Size demand by city", owner: "Lea" },
      ],
      { min: 0, max: 40 },
      ["owner", "tag"],
    ),
  },
  variants: [],
  build: ({ states, cards }, kit) => {
    if (states.length < boardRules.fewest)
      advise(
        "states",
        "block-form",
        `${states.length === 1 ? "One state makes" : `${String(states.length)} states make`} a thin board; it reads best with ${String(boardRules.fewest)} to ${String(boardRules.most)}. Show done and not done in a checklist.`,
      )
    if (states.length > boardRules.most)
      advise(
        "states",
        "block-count",
        `${String(states.length)} states are more than the ${String(boardRules.most)} a board reads well with. Merge the states that need no separate decision.`,
      )
    const names = states.map(({ name }) => name.trim())
    const repeated = names.find((name, at) => name === "" || names.indexOf(name) !== at)
    if (repeated !== undefined) throw new BlockPropertyError("states", "kanban: name every state once.")
    const stray = cards.find(({ state }) => !names.includes(state.trim()))
    if (stray !== undefined)
      throw new BlockPropertyError(
        "cards",
        `kanban: ${quote(stray.name)} is in the state ${quote(stray.state)}; give one of ${names.map(quote).join(", ")}.`,
      )
    const unnamed = cards.find(({ name }) => name.trim() === "")
    if (unnamed !== undefined) throw new BlockPropertyError("cards", "kanban: name every card's work item.")
    const stateKeys = keysOf(names)
    const cardKeys = keysOf(cards.map(({ name }) => name))
    const columns = states.map((state, at): Child => {
      const held = cards.flatMap((work, index) =>
        work.state.trim() === names[at] ? [{ work, key: cardKeys[index]! }] : [],
      )
      if (held.length > boardRules.cards)
        advise(
          "cards",
          "block-count",
          `${quote(state.name)} holds ${String(held.length)} cards, more than the ${String(boardRules.cards)} a column reads well with. Keep the ones that need attention and count the rest in the heading.`,
        )
      return kit.part(
        "titled-box",
        { name: `State: ${stateKeys[at]!}`, title: headingOf(state, held.length), size: "small" },
        {
          sizing: { w: "fill", h: "fill" },
          children:
            held.length === 0
              ? [kit.part("note", { name: "Empty", text: "None", emphasis: "muted" })]
              : held.map(({ work, key }) => cardFrame(work, key, kit)),
        },
      )
    })
    return rowFrame(
      "Kanban",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.group}" },
      columns,
    )
  },
  advice: "Merge states that need no separate decision, or count the cards of the fullest state in its heading.",
})
