import * as doom from "@airdesign/doom"
import { quote } from "@airdesign/taste"

type Json = doom.DeckDefinitions[string]
type Fault = { readonly field: string; readonly note: string }
type Kind = "text" | "icon" | "picture" | "color"
type Mark = { readonly slot: string; readonly kind: Kind; readonly field?: string }
type Rows = { readonly slot: string; readonly ids: readonly doom.NodeId[]; readonly key: string }
type Slot = Readonly<Record<string, unknown>>

const slug = /^[a-z][a-z0-9-]{0,62}$/
const most = 24
const dropped = new Set(["id", "rev", "type", "parent", "name", "origin", "motion"])

class Refused extends Error {
  readonly fault: Fault
  constructor(fault: Fault) {
    super(fault.note)
    this.fault = fault
  }
}

const refuse = (field: string, note: string): never => {
  throw new Refused({ field, note })
}

export const saveBudget = { layers: 1_000, text: 10_000 } as const

export function costOf(tree: doom.TreeNode): { readonly layers: number; readonly text: number } {
  const props = tree.props as { readonly text?: { readonly chars?: unknown } } | undefined
  const chars = props?.text?.chars
  let layers = 1
  let text = typeof chars === "string" ? doom.bytesOf(chars) : 0
  for (const child of tree.children ?? []) {
    const each = costOf(child)
    layers += each.layers
    text += each.text
  }
  return { layers, text }
}

export function deckOrder(view: doom.Doom, name: string): readonly doom.Node[] {
  return doom
    .slidesOf(view)
    .flatMap((slide) => doom.descendantsOf(view, slide.id))
    .filter((node) => doom.propOf(node, "origin")?.block === name)
}

export function deckName(raw: unknown): string | Fault {
  const name = typeof raw === "string" ? raw.replace(/^deck\//, "") : ""
  return slug.test(name)
    ? `deck/${name}`
    : {
        field: "name",
        note: 'Name it with lower-case letters, digits and dashes, starting with a letter, such as "feature-card".',
      }
}

export function usesOf(view: doom.Doom, name: string, moved: ReadonlySet<doom.NodeId> = new Set()) {
  const versions = new Set<number>()
  const slides = new Set<number>()
  const numbers = new Map(doom.slidesOf(view).map((slide, at) => [slide.id, at + 1]))
  let layers = 0
  for (const node of view.nodes.values()) {
    const origin = doom.propOf(node, "origin")
    if (origin?.block !== name || moved.has(node.id)) continue
    if (!doom.onDeck(view.nodes, node.id)) continue
    versions.add(origin.v ?? 1)
    layers += 1
    const slide = doom.slideOf(view, node.id)
    if (slide !== undefined) slides.add(numbers.get(slide) ?? 0)
  }
  return { versions, layers, slides: [...slides].toSorted((a, b) => a - b) }
}

export function removable(view: doom.Doom, name: string, moved: ReadonlySet<doom.NodeId> = new Set()) {
  const held = doom.propOf(doom.deckNode(view), "definitions") ?? {}
  const named = usesOf(view, name, moved).versions
  return versionsOf(view, name).filter((v) => Object.hasOwn(held, doom.definitionKey(name, v)) && !named.has(v))
}

export function unusedNames(view: doom.Doom): readonly string[] {
  const names = Object.keys(doom.propOf(doom.deckNode(view), "definitions") ?? {}).flatMap(
    (entry) => doom.readDefinitionKey(entry)?.name ?? [],
  )
  return [...new Set(names)].filter((name) => usesOf(view, name).versions.size === 0)
}

export function versionsOf(view: doom.Doom, name: string): readonly number[] {
  const deck = doom.deckNode(view)
  const written = [...(view.revs.get(deck?.id as doom.NodeId)?.keys() ?? [])].flatMap((key) => {
    const cell = doom.cellOf(key)
    return cell.kind === "definition" ? [cell.entry] : []
  })
  const keys = new Set([...Object.keys(doom.propOf(deck, "definitions") ?? {}), ...written])
  return [...keys]
    .map(doom.readDefinitionKey)
    .flatMap((key) => (key?.name === name ? [key.v] : []))
    .toSorted((a, b) => a - b)
}

const nameOf = (node: doom.Node) => doom.propOf(node, "name") || node.id

function labelOf(view: doom.Doom, node: doom.Node): string {
  const name = doom.propOf(node, "name")
  if (name) return name
  const kind = doom.layerKind(node)
  const word = `${kind.charAt(0).toUpperCase()}${kind.slice(1)}`
  const parent = doom.parentOf(node)?.id
  const same = (parent === undefined ? [node] : doom.childrenOf(view, parent)).filter(
    (each) => !doom.propOf(each, "name") && doom.layerKind(each) === kind,
  )
  const at = same.findIndex((each) => each.id === node.id)
  return at <= 0 ? word : `${word} ${String(at + 1)}`
}

function kindOf(node: doom.Node, color: boolean): Kind {
  if (color) return "color"
  if (doom.propOf(node, "geometry")?.kind === "icon") return "icon"
  if ((doom.propOf(node, "fills") ?? []).some((fill) => fill.kind === "image")) return "picture"
  if (doom.propOf(node, "text") !== undefined) return "text"
  return refuse(
    "slots",
    `${quote(nameOf(node))} holds no words, icon or picture. Mark its fill colour with { color: id }, or leave it out of the slots.`,
  )
}

function inside(view: doom.Doom, id: doom.NodeId, root: doom.NodeId): boolean {
  for (let at: doom.Node | undefined = view.nodes.get(id); at !== undefined;) {
    if (at.id === root) return true
    const up = doom.parentOf(at)?.id
    at = up === undefined ? undefined : view.nodes.get(up)
  }
  return false
}

function pathFrom(view: doom.Doom, id: doom.NodeId, root: doom.NodeId): readonly string[] {
  const names: string[] = []
  for (let at = view.nodes.get(id)!; at.id !== root; at = view.nodes.get(doom.parentOf(at)!.id)!)
    names.unshift(labelOf(view, at))
  return names
}

function follow(view: doom.Doom, root: doom.NodeId, path: readonly string[]): doom.Node | undefined {
  let at = view.nodes.get(root)
  for (const name of path) at = at && doom.childrenOf(view, at.id).find((child) => labelOf(view, child) === name)
  return at
}

function solid(node: doom.Node, field: string) {
  const fill = doom.propOf(node, "fills")?.[0]
  return fill?.kind === "solid" ? fill : refuse(field, `${quote(nameOf(node))} has no solid fill to mark as a colour.`)
}

const colorName = (color: doom.Color): string =>
  typeof color === "string" ? color : `${color.var}${color.tint === undefined ? "" : `@${String(color.tint)}`}`

function colorCases(node: doom.Node, field: string): Readonly<Record<string, unknown>> {
  const now = solid(node, field).color
  return Object.fromEntries([
    [colorName(now), now],
    ...doom.paletteColorVars.filter((name) => name !== colorName(now)).map((name) => [name, { var: name }]),
  ])
}

function valueAt(node: doom.Node, kind: Kind, field: string): string {
  if (kind === "text") {
    const text = doom.propOf(node, "text")!
    if (text.paras.length > 1)
      refuse(field, `${quote(nameOf(node))} holds ${String(text.paras.length)} paragraphs, and a slot holds one.`)
    if (new Set(text.spans.map(({ end: _end, ...style }) => JSON.stringify(style))).size > 1)
      refuse(field, `${quote(nameOf(node))} mixes styles in its words, and a slot's words share one style.`)
    return text.chars
  }
  if (kind === "icon") {
    const geometry = doom.propOf(node, "geometry")
    return geometry?.kind === "icon" ? geometry.name : ""
  }
  if (kind === "color") return colorName(solid(node, field).color)
  const image = doom.propOf(node, "fills")?.find((fill) => fill.kind === "image")
  return image?.kind === "image" ? image.asset : ""
}

function slotOf(node: doom.Node, kind: Kind, field: string, given: string): Slot {
  if (kind === "text") return { type: "text", default: given, lines: 1 }
  if (kind === "icon") return { type: "icon", default: given }
  if (kind === "picture") return { type: "picture" }
  const options = Object.keys(colorCases(node, field))
  return { type: "choice", options, default: given }
}

function marked(
  node: doom.Node,
  props: Record<string, unknown>,
  mark: Mark,
  cases?: Readonly<Record<string, unknown>>,
) {
  const given = mark.field === undefined ? { $slot: mark.slot } : { $item: mark.field }
  if (mark.kind === "text") {
    const text = doom.propOf(node, "text")!
    const style = text.spans[0]
    props.text = {
      ...text,
      chars: given,
      spans: style === undefined ? [] : [{ ...style, end: { $length: given } }],
    }
  } else if (mark.kind === "icon") props.geometry = { kind: "icon", name: given }
  else if (mark.kind === "picture")
    props.fills = (doom.propOf(node, "fills") ?? []).map((fill) =>
      fill.kind === "image" ? { ...fill, asset: { ...given, else: fill.asset } } : fill,
    )
  else {
    const [first, ...rest] = doom.propOf(node, "fills")!
    props.fills = [{ ...first, color: { $match: given, cases } }, ...rest]
  }
}

type Reading = {
  readonly view: doom.Doom
  readonly marks: ReadonlyMap<doom.NodeId, Mark>
  readonly rows: Rows | undefined
}

function propsOf(node: doom.Node, root: boolean): Record<string, unknown> {
  const props: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(node)) if (!dropped.has(key)) props[key] = value
  const box = doom.propOf(node, "box")
  if (root && box !== undefined) props.box = { ...box, x: 0, y: 0 }
  return props
}

function layerOf(reading: Reading, node: doom.Node, root: boolean, field: string): Readonly<Record<string, unknown>> {
  const props = propsOf(node, root)
  const mark = reading.marks.get(node.id)
  if (mark !== undefined)
    marked(node, props, mark, mark.kind === "color" ? colorCases(node, `slots.${mark.slot}`) : undefined)
  const children = doom.childrenOf(reading.view, node.id)
  const plain = children.filter((child) => !reading.rows?.ids.includes(child.id))
  const label = (each: doom.Node) => labelOf(reading.view, each)
  const twin = plain.find((child, at) => plain.findIndex((each) => label(each) === label(child)) !== at)
  const first = twin === undefined ? undefined : plain.find((each) => label(each) === label(twin))
  if (twin !== undefined && first !== undefined)
    refuse(
      field,
      `${quote(label(node))} holds two layers named ${quote(label(twin))}, ${first.id} and ${twin.id}. Rename one with update({ target: "${twin.id}", name }), or mark them as rows.`,
    )
  const kids = children.flatMap((child) => {
    if (reading.rows === undefined || !reading.rows.ids.includes(child.id))
      return [layerOf(reading, child, false, field)]
    if (child.id !== reading.rows.ids[0]) return []
    const base = labelOf(reading.view, child).replace(/(?:(?<!\s)\s+|(?<![\s\d]))\d+$/, "") || "Row"
    return [
      {
        $repeat: reading.rows.slot,
        key: ".",
        node: { ...layerOf(reading, child, false, field), name: { $format: `${base} {n}` } },
      },
    ]
  })
  return {
    type: node.type === "frame" ? "frame" : "shape",
    name: labelOf(reading.view, node),
    ...(Object.keys(props).length === 0 ? {} : { props }),
    ...(children.length === 0 ? {} : { children: kids }),
  }
}

type Saved = { readonly definition: Json; readonly props: Readonly<Record<string, unknown>> }

function readRows(view: doom.Doom, target: doom.Node, slot: string, raw: Readonly<Record<string, unknown>>): Rows {
  const field = `slots.${slot}`
  const ids = Array.isArray(raw.rows) ? raw.rows : []
  if (ids.length === 0 || ids.length > most || typeof raw.key !== "string")
    refuse(field, `Give rows, the ids of 1 to ${String(most)} layers that repeat, and key, the field each row names.`)
  const nodes = ids.map((id: unknown) => view.nodes.get(doom.readNodeId(id) ?? ("" as doom.NodeId)))
  const parent = doom.parentOf(nodes[0])?.id
  if (nodes.some((node) => node === undefined || doom.parentOf(node)?.id !== parent) || parent === undefined)
    refuse(field, "rows are layers side by side in one frame of the layers you save.")
  if (!inside(view, parent!, target.id)) refuse(field, "rows sit inside the layers you save.")
  return { slot, ids: nodes.map((node) => node!.id), key: raw.key as string }
}

function readMarks(view: doom.Doom, target: doom.Node, slots: unknown) {
  if (typeof slots !== "object" || slots === null || Array.isArray(slots))
    refuse("slots", "Give slots as { name: layer id }, such as { title: titleId, icon: iconId }.")
  const marks = new Map<doom.NodeId, Mark>()
  let rows: Rows | undefined
  for (const [slot, raw] of Object.entries(slots as Record<string, unknown>)) {
    const record = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : undefined
    if (record !== undefined && "rows" in record) {
      if (rows !== undefined) refuse(`slots.${slot}`, "One saved block repeats one list of rows.")
      rows = readRows(view, target, slot, record)
      continue
    }
    const id = doom.readNodeId(record === undefined ? raw : record.color)
    const node = id === undefined ? undefined : view.nodes.get(id)
    if (node === undefined || !inside(view, node.id, target.id))
      refuse(`slots.${slot}`, `${slot} names no layer inside the layers you save.`)
    if (marks.has(node!.id)) refuse(`slots.${slot}`, `${slot} marks a layer another slot marks.`)
    marks.set(node!.id, { slot, kind: kindOf(node!, record !== undefined && "color" in record) })
  }
  return { marks, rows }
}

export function savedFrom(view: doom.Doom, name: string, v: number, target: doom.Node, slots: unknown): Saved | Fault {
  try {
    if (target.type !== "frame")
      refuse(
        "target",
        `A saved block's root is a frame, and ${quote(nameOf(target))} is not. Put it in a frame and save the frame.`,
      )
    const { marks: read, rows } = readMarks(view, target, slots)
    const inRow = (id: doom.NodeId) => rows !== undefined && inside(view, id, rows.ids[0]!)
    const marks = new Map([...read].map(([id, mark]) => [id, inRow(id) ? { ...mark, field: mark.slot } : mark]))
    const props: Record<string, Slot> = {}
    const given: Record<string, unknown> = {}
    const fields: Record<string, Slot> = {}
    const listed: Record<string, Mark> = {}
    for (const [id, mark] of marks) {
      const node = view.nodes.get(id)!
      const field = `slots.${mark.slot}`
      if (rows !== undefined && !inRow(id) && rows.ids.some((row) => inside(view, id, row)))
        refuse(field, `Mark the fields of a row in its first row, ${quote(nameOf(view.nodes.get(rows.ids[0]!)!))}.`)
      const value = valueAt(node, mark.kind, field)
      if (rows !== undefined && inRow(id)) {
        fields[mark.slot] = slotOf(node, mark.kind, field, mark.slot === rows.key ? "" : value)
        listed[mark.slot] = mark
      } else {
        props[mark.slot] = slotOf(node, mark.kind, field, value)
        given[mark.slot] = value
      }
    }
    if (rows !== undefined) {
      if (listed[rows.key]?.kind !== "text")
        refuse(
          `slots.${rows.slot}`,
          `key names a text field marked inside the first row, such as ${Object.keys(listed)[0] ?? "title"}.`,
        )
      const records = rows.ids.map((row, at) =>
        Object.fromEntries(
          Object.entries(listed).map(([field, mark]) => {
            const [id] = [...marks].find(([, each]) => each.slot === field)!
            const found = follow(view, row, pathFrom(view, id, rows.ids[0]!))
            if (found === undefined)
              refuse(
                `slots.${rows.slot}`,
                `Row ${String(at + 1)} has no ${pathFrom(view, id, rows.ids[0]!).join(" / ")}. Rows hold the same layers.`,
              )
            return [field, valueAt(found!, mark.kind, `slots.${rows.slot}`)]
          }),
        ),
      )
      props[rows.slot] = { type: "list", of: fields, key: rows.key, default: records, least: 1, most }
      given[rows.slot] = records
    }
    const root = layerOf({ view, marks, rows }, target, true, "target")
    const definition = { definition: name, kind: "block", v, props, root } as unknown as Json
    return { definition, props: given }
  } catch (error) {
    if (error instanceof Refused) return error.fault
    throw error
  }
}

export function slotWords(definition: doom.Definition): Readonly<Record<string, string>> {
  const word = (slot: doom.Slot): string => {
    if (slot.type === "choice") return slot.options.join(" | ")
    if (slot.type !== "list") return slot.type
    const of = slot.of as Readonly<Record<string, doom.Slot>>
    return "key" in slot
      ? `list of { ${Object.keys(of).join(", ")} }, each with its own ${String(slot.key)}`
      : "list of text"
  }
  return Object.fromEntries(Object.entries(definition.props).map(([name, slot]) => [name, word(slot)]))
}

export function definitionRefused(
  fold: doom.Doom,
  writes: readonly { readonly prop: string; readonly value?: unknown }[],
): Fault | undefined {
  const added = writes.flatMap(({ prop, value }) => {
    const cell = doom.cellOf(prop)
    return cell?.kind === "definition" && value != null ? [{ prop, entry: cell.entry, value }] : []
  })
  if (added.length === 0) return undefined
  const map: Record<string, Json> = { ...doom.propOf(doom.deckNode(fold), "definitions") }
  for (const { entry, value } of added) map[entry] = value as Json
  const { definition, parts } = doom.deckParts(map)
  for (const { prop, entry } of added) {
    const found = definition(entry)
    const drawn = doom.isInstanceFault(found) ? found : doom.expand(found, undefined, parts)
    if (doom.isInstanceFault(drawn))
      return {
        field: prop,
        note: `${entry} is refused: ${drawn.field === "" ? "definition" : drawn.field} (${drawn.expect.code}).`,
      }
  }
  return undefined
}
