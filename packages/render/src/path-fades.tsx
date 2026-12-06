import * as doom from "@airdesign/doom"
import type { ReactNode } from "react"

export function paintPathFades(
  nodes: readonly doom.Resolved[],
  render: (node: doom.Resolved) => ReactNode,
): ReactNode[] {
  return doom.pathFadeSteps(nodes).flatMap((step) => {
    if (step.kind === "node") return [render(step.node)]
    const { x, y, w, h, rotation, flipH, flipV } = step.first.box
    return [
      <svg
        key={`partition-${step.first.id}`}
        aria-hidden
        width={w}
        height={h}
        style={{
          position: "absolute",
          left: x,
          top: y,
          overflow: "visible",
          pointerEvents: "none",
          transform: `rotate(${rotation}deg) scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1})`,
        }}
      >
        {step.levels.map((level, at) => (
          <g key={at} opacity={level.opacity}>
            {level.pieces.map(({ node, d, fill }) => (
              <path key={node.id} d={d} fill={fill} stroke={fill} strokeWidth={2} strokeLinejoin="round" />
            ))}
          </g>
        ))}
      </svg>,
      ...step.rest.map(render),
    ]
  })
}
