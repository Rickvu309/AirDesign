import * as doom from "@airdesign/doom"

export type BlockUnlinked = {
  readonly code: "block-unlinked"
  readonly node: doom.NodeId
  readonly block: string
  readonly layers: readonly doom.NodeId[]
  readonly parent?: doom.NodeId
  readonly box?: string
  readonly props?: Origin["props"]
}

const propsShown = 2_000

type Origin = doom.Props["origin"]

export function unlinkedBlocks(
  before: doom.Doom,
  after: doom.Doom,
  writes: readonly doom.Write[],
): readonly BlockUnlinked[] {
  const origins = new Map<doom.NodeId, Origin | null>()
  const set = new Map<doom.NodeId, Origin>()
  for (const { node, prop, value } of writes) {
    if (prop !== "origin") continue
    origins.set(node, value as Origin | null)
    if (value !== null) set.set(node, value as Origin)
  }
  return [...origins].flatMap(([node, last]) => {
    const was = before.nodes.get(node)
    const origin = doom.propOf(was, "origin") ?? set.get(node)
    const now = after.nodes.get(node)
    if (last !== null || origin === undefined || !doom.isLive(now)) return []
    const inside = new Set([node, ...doom.descendantsOf(before, node).map(({ id }) => id)])
    const cuts = ({ node: layer, prop, value }: doom.Write) =>
      prop === "parent"
        ? layer !== node && (inside.has(layer) || inside.has((value as doom.Props["parent"] | null)?.id ?? layer))
        : inside.has(layer) &&
          !["origin", "type", "bound"].includes(prop) &&
          !prop.startsWith("hand.") &&
          !doom.keptByHand(prop, layer === node)
    const layers = writes.flatMap((write) => (cuts(write) ? [write.node] : []))
    const parent = doom.parentOf(was ?? now)?.id
    const box = doom.propOf(was ?? now, "box")
    const sides = (["x", "y", "w", "h"] as const).map((side) => `${side}: ${String(Math.round(box?.[side] ?? 0))}`)
    return [
      {
        code: "block-unlinked" as const,
        node,
        block: origin.block,
        layers: [...new Set(layers)],
        ...(parent === undefined ? {} : { parent }),
        ...(box === undefined ? {} : { box: `{ ${sides.join(", ")} }` }),
        ...(JSON.stringify(origin.props).length <= propsShown ? { props: origin.props } : {}),
      },
    ]
  })
}

export function unlinkedNote(fold: doom.Doom, { node, block, layers, parent, box, props }: BlockUnlinked): string {
  const named = layers.slice(0, 3).map((id) => `${doom.propOf(fold.nodes.get(id), "name") ?? "layer"} (${id})`)
  const more = layers.length > named.length ? ` and ${String(layers.length - named.length)} more` : ""
  const place = [parent === undefined ? "" : `parent: "${parent}", `, box === undefined ? "" : `box: ${box}, `].join("")
  const kit = block.startsWith("deck/") ? "its props" : `its props from airdesign_read_skill({ name: "kit/${block}" })`
  return `The ${block} block ${node} is now plain layers: this edit changed ${named.join(", ") || "layers"}${more} inside it, so it no longer redraws from its props or a style switch, and its block checks stop. Change a block through update({ target: "${node}", props }) instead. To make it a block again, remove({ target: "${node}" }), then insert({ kind: "block", block: "${block}", ${place}...props }) with ${props === undefined ? kit : "the props given here"}. If you wanted plain layers, leave it.`
}
