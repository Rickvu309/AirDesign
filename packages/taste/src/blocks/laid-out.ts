import { doomFromTree, measureWith, type Resolved, resolveSlide, type Theme, type TreeNode } from "@airdesign/doom"

const estimate = measureWith({})

export function laidOut(tree: TreeNode, theme: Theme, h: number): Resolved | undefined {
  const props = typeof tree.props === "object" ? tree.props : {}
  const placed: TreeNode = {
    ...tree,
    props: { ...props, ...(props.box === undefined ? {} : { box: { ...props.box, x: 0, y: 0 } }) },
  }
  const grown = doomFromTree({ theme, size: { w: props.box?.w ?? 0, h }, slides: [{ children: [placed] }] })
  return resolveSlide(grown.doom, grown.slides[0]!, estimate)[0]
}
