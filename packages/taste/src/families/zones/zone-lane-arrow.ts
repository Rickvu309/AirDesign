import { type Child, drawBlock, type PartNode } from "../../tree/index.js"
import type { Channel } from "./zone-links.js"

export function laneArrow(
  arrow: PartNode,
  channels: readonly Channel[],
  { from, to, labelAt }: { readonly from: number; readonly to: number; readonly labelAt: number | undefined },
): Child {
  const geometry = arrow.props?.geometry
  if (
    typeof geometry !== "object" ||
    geometry.kind !== "line" ||
    !("start" in geometry) ||
    typeof geometry.start !== "object" ||
    !("node" in geometry.start) ||
    typeof geometry.end !== "object" ||
    !("node" in geometry.end)
  )
    throw new Error("A zone link needs attached line geometry")
  return drawBlock({
    type: arrow.type,
    name: arrow.name,
    props: {
      ...arrow.props,
      geometry: {
        ...geometry,
        start: { ...geometry.start, along: from },
        end: { ...geometry.end, along: to },
        ...(labelAt === undefined ? {} : { labelAt }),
        ...(channels.length === 0 ? {} : { channels }),
      },
    },
  })
}
