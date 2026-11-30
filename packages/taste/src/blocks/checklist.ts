import type { Theme, TreeNode, Variables } from "@airdesign/doom"
import { BlockPropertyError, blockRules, type Item, items, keysOf } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/definition.js"
import { answers } from "../parts/tick-box.js"
import { defineBlock, type Room } from "./definition.js"
import { laidOut } from "./laid-out.js"

type Check = Item<"group" | "check" | "state">

const rules = blockRules({ mostPerGroup: 7 })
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
      kit.part("tick-box", { name: "Mark", state }),
      {
        type: "frame",
        name: "Item",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "column", gap: "{space.050}", padding: flat, align: "top-left" },
        },
        children: [
          kit.part("label", { name: "Check", text: check, emphasis: open ? "default" : "muted" }),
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
  minimum: blockRules({ w: 624 }),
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
  fit: (tree: TreeNode, theme: Theme, variables: Variables, room: Room) => {
    const h = Number(variables["layout.region.body.h"])
    const drawn = laidOut(tree, theme, h, room)
    if (drawn !== undefined && drawn.box.h > h)
      throw new BlockPropertyError(
        "items",
        `checklist: these items need ${String(Math.ceil(drawn.box.h))} px and a slide's body holds ${String(Math.floor(h))} px. Keep the checks this slide is about and put the rest on a slide of their own, a stage to a slide.`,
      )
  },
})
