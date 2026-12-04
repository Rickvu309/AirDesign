import { BlockPropertyError, type Item, items, keysOf, counts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

type State = Item<"name", "limit">
type Work = Item<"state" | "name", "owner" | "tag">

const boardRules = counts({ fewest: 3, most: 5, cards: 5 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const whole = /^\d+$/u
const quoted = (said: string) => JSON.stringify(said)

function headingOf(state: State, count: number): string {
  const limit = (state.limit ?? "").trim()
  if (limit === "") return state.name
  if (!whole.test(limit) || Number(limit) === 0)
    throw new BlockPropertyError(
      "states",
      `kanban: give the limit of ${quoted(state.name)} as a whole number of cards, such as 3, or leave it out.`,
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
          {
            type: "frame",
            name: "Details",
            props: {
              sizing: {
                w: "fill",
                h: "hug",
                minH: kit.labelSize("Ag", "label").h + 2 * kit.number("{part.tag.inset.y}"),
              },
              layout: { mode: "row", gap: "{space.150}", padding: flat, align: "center-left", wrap: true },
            },
            children: [
              ...(owner === ""
                ? []
                : [kit.part("label", { name: "Owner", text: owner, size: "caption", fit: "hug", emphasis: "muted" })]),
              ...(tag === "" ? [] : [kit.part("tag", { name: "Tag", text: tag, emphasis: "emphasised" })]),
            ],
          },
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
  need: "plan",
  purpose: "Show where each piece of work stands.",
  guidance:
    'One column per state of the workflow, in the order work moves, from where it starts (To do) to where it is finished (Done): three to five states. Give a state a limit to print it in the heading, such as "In progress: 2 of 3". Each card is one work item of the same kind, named as a verb and a noun, in the state it is in now, with at most an owner and one tag; five cards a column is the most. An empty state reads None. For outcomes by time horizon use now next later, for dates the roadmap, and for done and not done the checklist.',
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
      throw new BlockPropertyError("states", "kanban: give at least three states. Done and not done is a checklist.")
    if (states.length > boardRules.most)
      throw new BlockPropertyError(
        "states",
        "kanban: show at most five states. Merge the states that need no separate decision.",
      )
    const names = states.map(({ name }) => name.trim())
    const repeated = names.find((name, at) => name === "" || names.indexOf(name) !== at)
    if (repeated !== undefined) throw new BlockPropertyError("states", "kanban: name every state once.")
    const stray = cards.find(({ state }) => !names.includes(state.trim()))
    if (stray !== undefined)
      throw new BlockPropertyError(
        "cards",
        `kanban: ${quoted(stray.name)} is in the state ${quoted(stray.state)}; give one of ${names.map(quoted).join(", ")}.`,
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
        throw new BlockPropertyError(
          "cards",
          `kanban: ${quoted(state.name)} holds ${String(held.length)} cards; show at most five a state and count the rest in the heading.`,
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
    return {
      type: "frame",
      name: "Kanban",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "row", gap: "{gap.group}", padding: flat, align: "top-left" },
      },
      children: columns,
    }
  },
  advice: "Merge states that need no separate decision, or count the cards of the fullest state in its heading.",
})
