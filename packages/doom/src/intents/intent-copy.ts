import type { Intent } from "./intent-read.js"
import { type Draft, living, put, stop } from "./intent-draft.js"
import { duplicateWrites, pasteWrites } from "../history/index.js"
import { childrenOf, deckNode, definitionWriteKey, propOf } from "../model/index.js"
import { type Grown, type TreeNode, doomFromTree } from "../history/index.js"
import type { Write } from "../model/index.js"
import type { Bound } from "../model/index.js"
import type { NodeId } from "../model/index.js"
import { deckOf as deckLookOf } from "../model/index.js"
import { sameValue, valueWriteKey, withDeckValue } from "../model/index.js"
import { compileRebuild } from "./intent-rebuild.js"
import { refitBox } from "../layout/index.js"

export function compileCopy(draft: Draft, intent: Extract<Intent, { op: "copy" }>): void {
  for (const id of intent.targets) {
    const node = living(draft, id, "targets")
    if (node.type !== "slide" && node.type !== "frame" && node.type !== "shape")
      stop("shape", id, "targets", "form", { code: "copyable-node" })
  }
  draft.writes.push(...duplicateWrites(draft.doom, intent.targets, draft.mint).writes)
}

export function grownPiece(draft: Draft, piece: TreeNode, field: string): Grown {
  try {
    return doomFromTree({ theme: deckLookOf(draft.doom).theme, slides: [{ children: [piece] }] })
  } catch {
    return stop("shape", undefined, field, "form", { code: "valid-piece" })
  }
}

export function compilePaste(draft: Draft, intent: Extract<Intent, { op: "paste" }>): void {
  const into = living(draft, intent.parent, "parent")
  if (into.type !== "slide" && into.type !== "frame")
    stop("shape", into.id, "parent", "form", { code: "slide-or-frame" })
  const grown = grownPiece(draft, intent.piece, "piece")
  const root = childrenOf(grown.doom, grown.slides[0]!)[0]!
  const copies = pasteWrites({ view: grown.doom, roots: [root.id] }, draft.doom, into.id, draft.mint)
  const copy = copies.made.get(root.id)
  const held = propOf(root, "box")
  const placedBy = Object.keys(intent.box ?? {}).map((side) => `box.${side}`)
  const placed = (write: Write): readonly Write[] => {
    if (write.node !== copy || intent.box === undefined) return [write]
    if (write.prop === "box" && held !== undefined) return [{ ...write, value: { ...held, ...intent.box } }]
    if (write.prop !== "bound") return [write]
    const kept = Object.entries(write.value as Bound).filter(([field]) => !placedBy.includes(field))
    return kept.length === 0 ? [] : [{ ...write, value: Object.fromEntries(kept) }]
  }
  draft.writes.push(...copies.writes.flatMap(placed))
}

export function compileDefine(draft: Draft, intent: Extract<Intent, { op: "define" }>): void {
  const deck = deckNode(draft.doom) ?? stop("missing")
  for (const [entry, value] of Object.entries(intent.entries))
    draft.writes.push({ node: deck.id, prop: definitionWriteKey(entry), value })
  for (const each of intent.follow ?? []) compileRebuild(draft, { op: "rebuild", ...each })
}

export function compileVariables(draft: Draft, intent: Extract<Intent, { op: "variables" }>): void {
  const deck = deckNode(draft.doom) ?? stop("missing")
  const { name, nameFollows, language, size, theme: newTheme, colors, fonts, values } = intent
  if (
    name === undefined &&
    nameFollows === undefined &&
    language === undefined &&
    size === undefined &&
    newTheme === undefined &&
    colors === undefined &&
    fonts === undefined &&
    values === undefined
  )
    stop("shape", deck.id, "deck", "missing", { code: "deck-look" })
  const before = deckLookOf(draft.doom)
  const theme = newTheme ?? before.theme
  const next =
    newTheme === undefined && colors === undefined && fonts === undefined
      ? undefined
      : { ...theme, colors: { ...theme.colors, ...colors }, fonts: { ...theme.fonts, ...fonts } }
  put(draft, deck.id, {
    ...(name === undefined ? {} : { name }),
    ...(language === undefined ? {} : { language }),
    ...(nameFollows === undefined ? {} : { nameFollows }),
    ...(size === undefined ? {} : { size }),
    ...(next === undefined ? {} : { theme: next }),
  })
  let own = before.values
  for (const [key, value] of Object.entries(values ?? {})) {
    if (sameValue(own?.[key] ?? null, value)) continue
    draft.writes.push({ node: deck.id, prop: valueWriteKey(key), value })
    own = withDeckValue(own, key, value)
  }
  const look = { theme: next ?? before.theme, size: size ?? before.size, ...(own === undefined ? {} : { values: own }) }
  const resized = !sameValue(before.size, look.size)
  if (!resized && sameValue(before.theme, look.theme) && sameValue(before.values, own)) return
  const rebuilt = new Set<NodeId>()
  for (const rebuild of draft.placement.restyle?.(draft.doom, look) ?? []) {
    compileRebuild(draft, rebuild)
    rebuilt.add(rebuild.target)
  }
  if (!resized) return
  const variables = draft.placement.variables(look.theme, look.size, look.values)
  for (const row of childrenOf(draft.doom, deck.id)) {
    for (const slide of childrenOf(draft.doom, row.id)) {
      for (const layer of childrenOf(draft.doom, slide.id)) {
        if ((layer.type !== "shape" && layer.type !== "frame") || rebuilt.has(layer.id) || layer.box === undefined)
          continue
        const fitted = refitBox(layer, variables, before.size, look.size)
        if (fitted === undefined) continue
        const box = { ...layer.box }
        for (const side of ["x", "y", "w", "h"] as const)
          if (layer.bound?.[`box.${side}`] === undefined) box[side] = fitted[side]
        if (!sameValue(box, layer.box)) put(draft, layer.id, { box })
      }
    }
  }
}
