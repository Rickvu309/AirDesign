import * as doom from "@airdesign/doom"

type Origin = doom.Props["origin"]
type Redraw = { readonly base: doom.TreeNode; readonly next: doom.TreeNode } | { readonly note: string }

const entryOf = (origin: Origin): string => `${origin.block}@${String(origin.v ?? 1)}`

export const drawnFromDeck = (origin: Origin): boolean => origin.block.startsWith("deck/")

function said({ expect }: doom.InstanceFault): string {
  switch (expect.code) {
    case "token":
      return "holds a token such as {space.350}, which a deck definition cannot use; write the value itself"
    case "key-in-name":
      return "names every row alike; put the key in the name, such as Card {key}"
    case "same-name":
      return `gives a layer the name ${expect.same} already has; layers side by side need different names`
    case "stored":
      return `makes the block's props ${String(expect.size)} bytes, and a block holds at most ${String(expect.most)}`
    case "safe-text":
      return "holds a control character or a lone surrogate"
    default:
      return `is refused (${expect.code})`
  }
}

const faultNote = (entry: string, fault: doom.InstanceFault): string =>
  fault.expect.code === "known-part" && fault.field === entry
    ? `${entry} is not in this deck, so the block keeps its layers and cannot be redrawn.`
    : `${entry} cannot redraw: ${fault.field === "" ? (fault.refused === "props" ? "props" : "the definition") : fault.field} ${said(fault)}.`

function tree(layer: doom.Layer, root?: Origin): doom.TreeNode {
  const props = { ...layer.props, ...(root === undefined ? {} : { origin: root }) }
  return {
    type: layer.type,
    name: layer.name,
    ...(layer.key === undefined ? {} : { key: layer.key }),
    ...(Object.keys(props).length === 0 ? {} : { props: props as never }),
    ...(layer.children === undefined ? {} : { children: layer.children.map((child) => tree(child)) }),
  }
}

export function deckRedraw(view: doom.Doom, origin: Origin, given: unknown): Redraw {
  const entry = entryOf(origin)
  const { definition, parts } = doom.deckParts(doom.propOf(doom.deckNode(view), "definitions"))
  const found = definition(entry)
  if (doom.isInstanceFault(found)) return { note: faultNote(entry, found) }
  const asked = typeof given === "object" && given !== null && !Array.isArray(given) ? given : {}
  const base = doom.expand(found, origin.props, parts)
  if (doom.isInstanceFault(base)) return { note: faultNote(entry, base) }
  const next = doom.expand(found, { ...base.props, ...asked }, parts)
  if (doom.isInstanceFault(next)) return { note: faultNote(entry, next) }
  const pinned = (props: Readonly<Record<string, unknown>>): Origin => ({
    block: origin.block,
    ...(origin.v === undefined ? {} : { v: origin.v }),
    props: props as Origin["props"],
  })
  return { base: tree(base.layer, origin), next: tree(next.layer, pinned(next.props)) }
}

export function deckDefinitions(view: doom.Doom) {
  const held = doom.propOf(doom.deckNode(view), "definitions")
  if (held === undefined) return undefined
  const { definition } = doom.deckParts(held)
  return Object.keys(held).map((entry) => {
    const [block, v] = [entry.slice(0, entry.lastIndexOf("@")), Number(entry.slice(entry.lastIndexOf("@") + 1))]
    const found = definition(entry)
    return doom.isInstanceFault(found)
      ? { block, v, refused: `${found.field === "" ? "definition" : found.field} (${found.expect.code})` }
      : { block, v, kind: found.kind, props: Object.keys(found.props) }
  })
}
