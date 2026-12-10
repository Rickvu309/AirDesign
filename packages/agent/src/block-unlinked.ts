import * as doom from "@airdesign/doom"

export type BlockUnlinked = {
  readonly code: "block-unlinked"
  readonly node: doom.NodeId
  readonly block: string
  readonly layers: readonly doom.NodeId[]
  readonly parent?: doom.NodeId
  readonly box?: string
  readonly props?: doom.Props["origin"]["props"]
}

const propsShown = 2_000

export function unlinkedBlocks(before: doom.Doom, writes: readonly doom.Write[]): readonly BlockUnlinked[] {
  return writes.flatMap(({ node, prop, value }) => {
    const was = before.nodes.get(node)
    const origin = doom.propOf(was, "origin")
    if (prop !== "origin" || value !== null || origin === undefined) return []
    const inside = new Set([node, ...doom.descendantsOf(before, node).map(({ id }) => id)])
    const into = (write: doom.Write) => {
      const to = write.prop === "parent" ? (write.value as doom.Props["parent"] | null) : null
      return to !== null && inside.has(to.id)
    }
    const layers = writes.flatMap((write) =>
      write.prop !== "origin" && (inside.has(write.node) || into(write)) ? [write.node] : [],
    )
    const parent = doom.parentOf(was)?.id
    const box = doom.propOf(was, "box")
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
