import { advise, BlockPropertyError, type Item, items, keysOf, counts } from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { answers } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

type Check = Item<"group" | "check" | "state">

const rules = counts({ mostPerGroup: 7 })
const quoted = (said: string) => JSON.stringify(said)
const wording = answers.map(quoted).join(", ")
const isAnswer = (state: string): state is (typeof answers)[number] => answers.some((each) => each === state)

function checkRow({ check, state }: Check, key: string, kit: Kit): LayoutFrame {
  const open = state === "to do"
  return rowFrame(`Check: ${key}`, { sizing: { w: "fill", h: "hug" }, gap: "{space.250}" }, [
    kit.part("tick-box", { name: "Mark", state }),
    columnFrame("Item", { sizing: { w: "fill", h: "hug" }, gap: "{space.050}" }, [
      kit.part("list-item", {
        name: "Check",
        text: check,
        presentation: "plain",
        emphasis: open ? "default" : "muted",
      }),
      ...(state === "not applicable"
        ? [kit.part("label", { name: "Answer", text: "Not applicable", size: "small", emphasis: "muted" })]
        : []),
    ]),
  ])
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
    advise(
      "items",
      "block-form",
      `the group ${quoted(repeated)} appears in more than one place, so its heading prints again each time. List its items together.`,
    )
  for (const { name, checks } of groups)
    if (checks.length > rules.mostPerGroup)
      advise(
        "items",
        "block-count",
        `${name === "" ? "the list" : `the group ${quoted(name)}`} holds ${String(checks.length)} items, more than the ${String(rules.mostPerGroup)} that read well together. Give the rest a stage of their own.`,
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
  evidence: ["Items to cover with completion status", "Work items and their current status"],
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
      return columnFrame(
        `Group: ${stageKeys[index]!}`,
        { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}" },
        group.name === "" ? rows : [kit.part("header", { name: "Stage", text: group.name, size: "small" }), ...rows],
      )
    })
    return columnFrame(
      "Checklist",
      { box: originBox("{layout.region.checklist.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{gap.section}" },
      groups,
    )
  },
  advice: "Keep the checks this slide is about and put the rest on a slide of their own, a stage to a slide.",
})
