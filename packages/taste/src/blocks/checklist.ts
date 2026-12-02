import { BlockPropertyError, type Item, items, keysOf, counts } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { answers } from "../parts/tick-box.js"
import { defineBlock } from "./define-block.js"

type Check = Item<"group" | "check" | "state">

const rules = counts({ mostPerGroup: 7 })
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const quoted = (said: string) => JSON.stringify(said)
const wording = answers.map(quoted).join(", ")
const isAnswer = (state: string): state is (typeof answers)[number] => answers.some((each) => each === state)

function checkRow({ check, state }: Check, key: string, kit: Kit): LayoutFrame {
  const open = state === "to do"
  return {
    type: "frame",
    name: `Check: ${key}`,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: "{space.250}", padding: flat, align: "top-left" },
    },
    children: [
      kit.part("status-mark", { name: "Mark", treatment: "checkbox", answer: state }),
      {
        type: "frame",
        name: "Item",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "column", gap: "{space.050}", padding: flat, align: "top-left" },
        },
        children: [
          kit.part("list-item", {
            name: "Check",
            text: check,
            presentation: "plain",
            emphasis: open ? "default" : "muted",
          }),
          ...(state === "not applicable"
            ? [kit.part("label", { name: "Answer", text: "Not applicable", size: "small", emphasis: "muted" })]
            : []),
        ],
      },
    ],
  }
}

function groupsOf(given: readonly Check[]) {
  const groups: { name: string; checks: Check[] }[] = []
  for (const item of given) {
    const last = groups.at(-1)
    if (last !== undefined && last.name === item.group) last.checks.push(item)
    else groups.push({ name: item.group, checks: [item] })
  }
  const names = groups.map(({ name }) => name)
  const repeated = names.find((name, at) => names.indexOf(name) !== at)
  if (repeated !== undefined)
    throw new BlockPropertyError(
      "items",
      `checklist: list the items of the group ${quoted(repeated)} together, one group after another.`,
    )
  const full = groups.find(({ checks }) => checks.length > rules.mostPerGroup)
  if (full !== undefined)
    throw new BlockPropertyError(
      "items",
      `checklist: the group ${quoted(full.name)} holds ${String(full.checks.length)} items; keep a group to at most seven and give the rest a stage of their own.`,
    )
  return groups
}

function read(given: readonly Check[]) {
  const empty = given.find(({ check }) => check.trim() === "")
  if (empty !== undefined) throw new BlockPropertyError("items", "checklist: write every item, not an empty one.")
  const odd = given.find(({ state }) => !isAnswer(state))
  if (odd !== undefined)
    throw new BlockPropertyError(
      "items",
      `checklist: ${quoted(odd.check)} answers ${quoted(odd.state)}; give one of ${wording}.`,
    )
  return groupsOf(given)
}

export const checklist = defineBlock({
  name: "checklist",
  need: "plan",
  purpose: "Show what is done and what is still to do.",
  guidance:
    "Write each item as an action starting with a verb, or each as a question, the same way throughout. Answer each one to do, done or not applicable; an item that does not apply answers not applicable rather than staying unticked. Group the items under short stage headings of at most seven, in the order they are done, and leave the group empty for one ungrouped list.",
  layout: "sequence",
  minimum: { w: "{sizing.checklist.minimum.w}" },
  props: {
    items: items(
      ["group", "check", "state"],
      [
        { group: "Before opening", check: "Sign two staffing agencies", state: "done" },
        { group: "Before opening", check: "Agree the opening range", state: "done" },
        { group: "Before opening", check: "Train the store managers", state: "to do" },
        { group: "Before opening", check: "Fit out the first ten stores", state: "to do" },
        { group: "During opening week", check: "Staff every till at peak", state: "to do" },
        { group: "During opening week", check: "Check stock every morning", state: "to do" },
        { group: "During opening week", check: "Book the regional TV spots", state: "not applicable" },
      ],
      { min: 1, max: 20 },
    ),
  },
  variants: [],
  build: ({ items: given }, kit) => {
    const keys = keysOf(given.map(({ check }) => check))
    let at = 0
    const stages = read(given)
    const stageKeys = keysOf(stages.map(({ name }) => name))
    const groups = stages.map((group, index): Child => {
      const rows = group.checks.map((check) => checkRow(check, keys[at++]!, kit))
      return {
        type: "frame",
        name: `Group: ${stageKeys[index]!}`,
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" },
        },
        children:
          group.name === "" ? rows : [kit.part("header", { name: "Stage", text: group.name, size: "small" }), ...rows],
      }
    })
    return {
      type: "frame",
      name: "Checklist",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.checklist.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.section}", padding: flat, align: "top-left" },
      },
      children: groups,
    }
  },
  advice: "Keep the checks this slide is about and put the rest on a slide of their own, a stage to a slide.",
})
