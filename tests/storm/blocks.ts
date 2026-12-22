import * as doom from "@airdesign/doom"
import { block, placementRules, rebuildOf, startRules, style } from "@airdesign/taste"
import { slide } from "./deck.js"

export const styleNames = ["neutral", "consulting", "midnight"] as const

export const themeOf = (name: (typeof styleNames)[number]): doom.Theme => style(name)!.theme

const rowSets = [
  [
    ["North", 337],
    ["South", 300],
    ["East", 294],
  ],
  [
    ["North", 120],
    ["South", 300],
    ["East", 294],
    ["West", 80],
  ],
  [
    ["South", 410],
    ["East", 120],
  ],
] as const

const figures = ["$96M", "1.9M", "4.6", "12%"]

const catalogue: Readonly<Record<string, (choice: number) => Readonly<Record<string, unknown>>>> = {
  bar: (choice) => {
    const rows = rowSets[choice % rowSets.length]!
    return {
      title: `Sales by region ${String(choice % 7)}`,
      rows,
      focus: rows[Math.floor(choice / 3) % rows.length]![0],
    }
  },
  kpi: (choice) => ({ value: `${String(choice % 90)}%`, label: choice % 2 === 0 ? "Gross margin" : "Net margin" }),
  "stat-strip": (choice) => ({
    figures: figures
      .slice(0, 1 + (choice % figures.length))
      .map((figure, at) => ({ figure, label: `Figure ${String(at + 1)} of set ${String(choice % 5)}` })),
    focus: choice % figures.length < 2 ? "No such figure" : "",
  }),
}

export const blockNames = Object.keys(catalogue)

export type Redraw = { readonly root: doom.NodeId; readonly next: doom.TreeNode }

const roomOf = (fold: doom.Doom, root: doom.NodeId) => {
  const box = doom.propOf(fold.nodes.get(root), "box")
  return box === undefined ? {} : { w: box.w, h: box.h }
}

const drawn = new Map<string, unknown>()

const themeKeys = new WeakMap<doom.Theme, string>()

const themeKey = (theme: doom.Theme) => {
  const known = themeKeys.get(theme)
  if (known !== undefined) return known
  const key = JSON.stringify(theme)
  themeKeys.set(theme, key)
  return key
}

function once<T>(theme: doom.Theme, key: unknown, draw: () => T): T | undefined {
  const name = `${themeKey(theme)}${JSON.stringify(key)}`
  if (!drawn.has(name))
    try {
      drawn.set(name, draw())
    } catch {
      drawn.set(name, undefined)
    }
  return drawn.get(name) as T | undefined
}

export function placedPiece(fold: doom.Doom, choice: number): doom.TreeNode | undefined {
  const name = blockNames[choice % blockNames.length]!
  const props = catalogue[name]!(Math.floor(choice / blockNames.length))
  const { theme, size } = doom.deckOf(fold)
  return once(theme, [name, props, size], () => block(name, props, { theme, size }))
}

export function rebuilt(fold: doom.Doom, root: doom.NodeId, choice: number): doom.Intent | undefined {
  const origin = doom.propOf(fold.nodes.get(root), "origin")
  const props = origin === undefined ? undefined : catalogue[origin.block]?.(choice)
  if (origin === undefined || props === undefined) return undefined
  const { theme, size } = doom.deckOf(fold)
  const room = roomOf(fold, root)
  const pair = once(theme, [origin, props, size, room], () => rebuildOf(origin, props, { theme, size, room }))
  return pair === undefined ? undefined : { op: "rebuild", target: root, ...pair }
}

export function released(fold: doom.Doom, root: doom.NodeId, node: doom.NodeId): doom.Intent | undefined {
  const origin = doom.propOf(fold.nodes.get(root), "origin")
  const fields = Object.keys(doom.handOf(fold.nodes.get(node))).filter((field) => field !== doom.blockMark)
  if (origin === undefined || fields.length === 0) return undefined
  const { theme, size } = doom.deckOf(fold)
  const pair = rebuildOf(origin, {}, { theme, size, room: roomOf(fold, root) })
  return { op: "rebuild", target: root, ...pair, release: { node, fields } }
}

export const restyle = (fold: doom.Doom, choice: number): doom.Intent => {
  const now = doom.deckOf(fold).theme
  const others = styleNames.filter((name) => !doom.sameValue(themeOf(name), now))
  return { op: "variables", theme: themeOf(others[choice % others.length] ?? "neutral") }
}

export function blockRoots(fold: doom.Doom): doom.NodeId[] {
  return doom
    .childrenOf(fold, slide)
    .filter((node) => doom.propOf(node, "origin") != null)
    .map((node) => node.id)
}

export function intentWrites(fold: doom.Doom, intent: doom.Intent, mint: () => doom.NodeId) {
  const made = doom.intentWrites(fold, [intent], { mint, placement: placementRules, starts: startRules })
  return "refused" in made ? undefined : made.writes
}

export const recolour = (choice: number): doom.Paint[] => [
  { kind: "solid", color: { var: `accent${String((choice % 6) + 1)}` as doom.ColorVar } },
]

export function nextAt(fold: doom.Doom, root: doom.NodeId, node: doom.NodeId, next: doom.TreeNode) {
  const names: string[] = []
  for (let at = node, hops = 0; at !== root; hops += 1) {
    const value = fold.nodes.get(at)
    const parent = doom.parentOf(value)?.id
    const name = doom.propOf(value, "name")
    if (parent === undefined || name === undefined || hops > fold.nodes.size) return undefined
    names.unshift(name)
    at = parent
  }
  let tree: doom.TreeNode | undefined = next
  for (const name of names) tree = tree?.children?.find((child) => child.name === name)
  return tree
}

export function skippedBlock(
  view: doom.Doom,
  switched: doom.Intent,
  writes: readonly doom.Write[],
): doom.NodeId | undefined {
  if (switched.op !== "variables" || switched.theme === undefined) return undefined
  const look = { theme: switched.theme, size: doom.deckOf(view).size }
  const touched = new Set(writes.map((write) => write.node))
  let minted = 0
  const mint = () => doom.nodeId(`probe:${String((minted += 1))}`)
  for (const rebuild of placementRules.restyle?.(view, look) ?? []) {
    const alone = intentWrites(view, rebuild, mint)
    if (alone === undefined || alone.length === 0) continue
    const inside = [rebuild.target, ...doom.descendantsOf(view, rebuild.target).map((node) => node.id)]
    if (!inside.some((node) => touched.has(node))) return rebuild.target
  }
  return undefined
}
