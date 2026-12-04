import { textLayer } from "../parts/text-layer.js"
import { BlockPropertyError, type Item, items, keysOf } from "../block-props.js"
import { drawBlock, type Child, type LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

type Shortcut = Item<"group" | "action" | "keys">

function keycap(name: string, text: string) {
  const size = "{part.keycap.size}"
  const inset = "{part.keycap.inset}"
  const layer = textLayer({ name, text, emphasis: "default", align: "center" }, { style: "label", alignV: "center" })
  const { props } = layer
  const written = props?.text
  if (typeof written !== "object") throw new Error("keycap: its key name draws as text")
  return drawBlock({
    ...layer,
    props: {
      ...props,
      box: { x: 0, y: 0, w: size, h: size, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "hug", h: "fixed", minW: size },
      radius: "{part.keycap.radius}",
      fills: [{ kind: "solid", color: { var: "background2" } }],
      strokes: [{ kind: "solid", color: { var: "text2" } }],
      stroke: { weight: "{part.keycap.edge}", align: "inside", dash: "solid" },
      text: { ...written, resize: "fixed", wrap: "none", padding: { t: 0, r: inset, b: 0, l: inset } },
    },
  })
}

const keyNames: Readonly<Record<string, string>> = {
  ctrl: "Ctrl",
  control: "Control",
  alt: "Alt",
  option: "Option",
  opt: "Option",
  shift: "Shift",
  cmd: "Command",
  command: "Command",
  esc: "Esc",
  escape: "Esc",
  enter: "Enter",
  return: "Return",
  tab: "Tab",
  space: "Spacebar",
  spacebar: "Spacebar",
  home: "Home",
  end: "End",
  pgup: "Page up",
  "page up": "Page up",
  pgdn: "Page down",
  "page down": "Page down",
  del: "Del",
  delete: "Delete",
  insert: "Insert",
  ins: "Insert",
  backspace: "Backspace",
  up: "Up arrow",
  down: "Down arrow",
  left: "Left arrow",
  right: "Right arrow",
  "up arrow": "Up arrow",
  "down arrow": "Down arrow",
  "left arrow": "Left arrow",
  "right arrow": "Right arrow",
}

const modifierOrder = ["Ctrl", "Control", "Alt", "Option", "Shift", "Command"]

const nameOf = (key: string): string => {
  const lower = key.toLowerCase()
  const named = keyNames[lower]
  if (named !== undefined) return named
  if (/^f[0-9]{1,2}$/.test(lower)) return lower.toUpperCase()
  return key.length === 1 ? key.toUpperCase() : key
}

const rank = (key: string) => {
  const at = modifierOrder.indexOf(key)
  return at === -1 ? modifierOrder.length : Math.floor(at / 2)
}

export function stepsOf(keys: string): readonly (readonly string[])[] {
  return keys.split(",").map((step) => {
    const pressed = step.split("+").map((key) => key.trim())
    if (pressed.some((key) => key === ""))
      throw new BlockPropertyError(
        "shortcuts",
        `keyboard-shortcuts: "${keys}" has an empty key. Join keys pressed together with +, keys pressed in turn with a comma, and spell out the Plus sign and Comma keys.`,
      )
    return pressed.map(nameOf).sort((a, b) => rank(a) - rank(b))
  })
}

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

function chordOf(keys: string, kit: Kit): LayoutFrame {
  const steps = stepsOf(keys)
  let count = 0
  const children = steps.flatMap((step, at) => [
    ...(at === 0
      ? []
      : [kit.part("label", { name: `Then ${String(at)}`, text: "then", size: "small", emphasis: "muted" })]),
    ...step.map((key) => keycap(`Key ${String((count += 1))}`, key)),
  ])
  return {
    type: "frame",
    name: "Keys",
    props: {
      sizing: { w: "hug", h: "hug" },
      layout: { mode: "row", gap: "{space.100}", padding: flat, align: "center-left" },
    },
    children,
  }
}

function groupsOf(shortcuts: readonly Shortcut[]) {
  const groups: { name: string; shortcuts: Shortcut[] }[] = []
  for (const shortcut of shortcuts) {
    const last = groups.at(-1)
    if (last !== undefined && last.name === shortcut.group) last.shortcuts.push(shortcut)
    else groups.push({ name: shortcut.group, shortcuts: [shortcut] })
  }
  const names = groups.map(({ name }) => name)
  const repeated = names.find((name, at) => names.indexOf(name) !== at)
  if (repeated !== undefined)
    throw new BlockPropertyError(
      "shortcuts",
      `keyboard-shortcuts: list the shortcuts of the group "${repeated}" together, one group after another.`,
    )
  return groups
}

function columnsOf<T extends { readonly shortcuts: readonly unknown[] }>(groups: readonly T[]) {
  if (groups.length === 1) return [groups]
  const total = groups.reduce((sum, { shortcuts }) => sum + shortcuts.length, 0)
  let filled = 0
  const split = groups.findIndex(({ shortcuts }) => (filled += shortcuts.length) >= total / 2) + 1
  return [groups.slice(0, split), groups.slice(split)]
}

function groupFrame(
  { name, shortcuts }: { readonly name: string; readonly shortcuts: readonly Shortcut[] },
  key: string,
  actions: readonly string[],
  kit: Kit,
): LayoutFrame {
  return {
    type: "frame",
    name: `Group: ${key}`,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-left" },
    },
    children: [
      kit.part("header", { name: "Heading", text: name, size: "small" }),
      ...shortcuts.map(({ action, keys }, row) =>
        kit.part(
          "row",
          { name: `Shortcut: ${actions[row]!}` },
          {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "row",
              gap: "{gap.group}",
              padding: { t: "{space.050}", r: 0, b: "{space.050}", l: 0 },
              align: "center-left",
            },
            children: [kit.part("label", { name: "Action", text: action, size: "small" }), chordOf(keys, kit)],
          },
        ),
      ),
    ],
  }
}

export const keyboardShortcuts = defineBlock({
  name: "keyboard-shortcuts",
  need: "explain",
  purpose: "Teach keyboard shortcuts.",
  guidance:
    "Group the few shortcuts people use most by task, three to seven per group. Name each action with a verb. Write keys as on the keyboard: + joins keys pressed together, a comma separates keys pressed in turn (Alt+H, A, C). Use one platform's keys.",
  layout: "grid",
  minimum: { w: "{sizing.keyboardShortcuts.minimum.w}" },
  props: {
    shortcuts: items(
      ["group", "action", "keys"],
      [
        { group: "Edit", action: "Edit the active cell", keys: "F2" },
        { group: "Edit", action: "Fill down", keys: "Ctrl+D" },
        { group: "Edit", action: "Open Paste Special", keys: "Ctrl+Alt+V" },
        { group: "Format", action: "Open Format Cells", keys: "Ctrl+1" },
        { group: "Format", action: "Apply the number format", keys: "Ctrl+Shift+!" },
        { group: "Format", action: "Center the contents", keys: "Alt+H, A, C" },
        { group: "Move and select", action: "Select the column", keys: "Ctrl+Spacebar" },
        { group: "Move and select", action: "Go to the last cell", keys: "Ctrl+End" },
        { group: "Move and select", action: "Go to the next sheet", keys: "Ctrl+Page down" },
        { group: "Formulas", action: "Insert a sum", keys: "Alt+=" },
        { group: "Formulas", action: "Cycle reference types", keys: "F4" },
        { group: "Formulas", action: "Recalculate all workbooks", keys: "F9" },
      ],
      { min: 1, max: 16 },
    ),
  },
  variants: [],
  build: ({ shortcuts }, kit) => {
    const groups = groupsOf(shortcuts)
    const groupKeys = keysOf(groups.map(({ name }) => name))
    const actionKeys = keysOf(shortcuts.map(({ action }) => action))
    let at = 0
    let done = 0
    const columns = columnsOf(groups).map((column, index): Child => ({
      type: "frame",
      name: `Column ${String(index + 1)}`,
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "column", gap: "{gap.section}", padding: flat, align: "top-left" },
      },
      children: column.map((group) =>
        groupFrame(group, groupKeys[at++]!, actionKeys.slice(done, (done += group.shortcuts.length)), kit),
      ),
    }))
    return {
      type: "frame",
      name: "Keyboard shortcuts",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "row", gap: "{space.1200}", padding: flat, align: "top-left" },
      },
      children: columns,
    }
  },
})
