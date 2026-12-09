import * as doom from "@airdesign/doom"

import type { OperationContext } from "./operation.js"
import { pictureProblem, storedAssets } from "./named-image.js"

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

export function deckRedraw(view: doom.Doom, origin: Origin, given: unknown, to = origin.v): Redraw {
  const entry = entryOf(origin)
  const { definition, parts } = doom.deckParts(doom.propOf(doom.deckNode(view), "definitions"))
  const found = definition(entry)
  if (doom.isInstanceFault(found)) return { note: faultNote(entry, found) }
  const target = to === origin.v ? found : definition(`${origin.block}@${String(to)}`)
  if (doom.isInstanceFault(target)) return { note: faultNote(`${origin.block}@${String(to)}`, target) }
  const asked = typeof given === "object" && given !== null && !Array.isArray(given) ? given : {}
  const base = doom.expand(found, origin.props, parts)
  if (doom.isInstanceFault(base)) return { note: faultNote(entry, base) }
  const kept = Object.entries(base.props).filter(([name]) => Object.hasOwn(target.props, name))
  const next = doom.expand(target, { ...Object.fromEntries(kept), ...asked }, parts)
  if (doom.isInstanceFault(next)) return { note: faultNote(entry, next) }
  const pinned = (props: Readonly<Record<string, unknown>>): Origin => ({
    block: origin.block,
    ...(to === undefined ? {} : { v: to }),
    props: props as Origin["props"],
  })
  return { base: tree(base.layer, origin), next: tree(next.layer, pinned(next.props)) }
}

export function deckPlace(view: doom.Doom, block: string, given: unknown): Redraw {
  const versions = Object.keys(doom.propOf(doom.deckNode(view), "definitions") ?? {})
    .map(doom.readDefinitionKey)
    .flatMap((key) => (key?.name === block ? [key.v] : []))
  if (versions.length === 0)
    return { note: `${block} is not saved in this deck. get().definitions lists the blocks it holds.` }
  const v = Math.max(...versions)
  const { definition, parts } = doom.deckParts(doom.propOf(doom.deckNode(view), "definitions"))
  const entry = `${block}@${String(v)}`
  const found = definition(entry)
  if (doom.isInstanceFault(found)) return { note: faultNote(entry, found) }
  const drawn = doom.expand(found, given, parts)
  if (doom.isInstanceFault(drawn)) return { note: faultNote(entry, drawn) }
  const placed = tree(drawn.layer, { block, v, props: drawn.props as Origin["props"] })
  return { base: placed, next: { ...placed, props: { ...(placed.props as doom.Props), hand: { block: true } } } }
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

const fullIcon = (name: unknown) => (typeof name === "string" && !name.includes("/") ? `lucide/${name}` : name)

function heldDefinition(view: doom.Doom, block: string): doom.Definition | undefined {
  const versions = Object.keys(doom.propOf(doom.deckNode(view), "definitions") ?? {})
    .map(doom.readDefinitionKey)
    .flatMap((key) => (key?.name === block ? [key.v] : []))
  if (versions.length === 0) return undefined
  const found = doom
    .deckParts(doom.propOf(doom.deckNode(view), "definitions"))
    .definition(`${block}@${String(Math.max(...versions))}`)
  return doom.isInstanceFault(found) ? undefined : found
}

export async function deckPicturesAndIcons(at: OperationContext, block: string, asked: unknown): Promise<unknown> {
  const found = heldDefinition(at.view, block)
  if (found === undefined || typeof asked !== "object" || asked === null || Array.isArray(asked)) return asked
  const named: { readonly name: string; readonly field: string }[] = []
  const walk = (assets: ReadonlyMap<string, string>) => {
    const each = (slot: doom.Slot | undefined, raw: unknown, field: string): unknown => {
      if (slot?.type === "icon") return fullIcon(raw)
      if (slot?.type === "picture" && typeof raw === "string" && raw !== "") {
        named.push({ name: raw, field })
        return assets.get(raw) ?? raw
      }
      if (slot?.type !== "list" || !Array.isArray(raw) || typeof slot.of.type === "string") return raw
      const of = slot.of as Readonly<Record<string, doom.Slot>>
      return raw.map((item: unknown, row: number) =>
        typeof item === "object" && item !== null && !Array.isArray(item)
          ? Object.fromEntries(
              Object.entries(item).map(([key, value]) => [
                key,
                each(of[key], value, `${field}[${String(row)}].${key}`),
              ]),
            )
          : item,
      )
    }
    return Object.fromEntries(Object.entries(asked).map(([name, raw]) => [name, each(found.props[name], raw, name)]))
  }
  const props = walk(new Map())
  if (named.length === 0 || !at.fetches) return props
  const images = await at.images(
    named.map(({ name }) => name),
    named[0]!.field,
  )
  for (const { name, field } of named) {
    const problem = pictureProblem(name, field, images)
    if (problem !== undefined) at.refuse(problem)
  }
  return walk(storedAssets(images))
}
