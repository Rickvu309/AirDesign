import type { TreeNode } from "@airdesign/doom"

const drawnFresh = { block: true } as const

export function fresh(drawn: TreeNode): TreeNode {
  const { props } = drawn
  return {
    ...drawn,
    props:
      typeof props === "function" ? (ids) => ({ ...props(ids), hand: drawnFresh }) : { ...props, hand: drawnFresh },
  }
}
