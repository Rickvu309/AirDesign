import { type TreeNode, type Variables, numberVariable } from "@airdesign/doom"

type Layout = { readonly mode?: string; readonly gap?: unknown; readonly padding?: Readonly<Record<string, unknown>> }
type Spreadable = {
  readonly layout?: Layout
  readonly bound?: Readonly<Record<string, string>>
  readonly text?: { readonly style?: string }
}

const spaceName = /^space\.\d+$/u

function spaceScale(variables: Variables) {
  return Object.keys(variables)
    .filter((key) => spaceName.test(key))
    .map((key) => ({ key, value: Number(variables[key]) }))
}

function spreadTree(tree: TreeNode, variables: Variables, spread: number): TreeNode {
  const scale = spaceScale(variables)
  const nearest = (value: number) =>
    scale.reduce((best, each) => (Math.abs(each.value - value) < Math.abs(best.value - value) ? each : best))
  const walk = (node: TreeNode): TreeNode => {
    const props = node.props as Spreadable | undefined
    const layout = props?.layout
    const bound: Record<string, string> = { ...props?.bound }
    const grown = (path: string, value: unknown) => {
      if (typeof value !== "number" || value <= 0) return value
      const token = nearest(value * spread)
      if (bound[path] !== undefined) bound[path] = token.key
      return token.value
    }
    const nextLayout =
      layout === undefined
        ? undefined
        : {
            ...layout,
            ...(layout.mode === "column" ? { gap: grown("layout.gap", layout.gap) } : {}),
            ...(layout.padding === undefined
              ? {}
              : {
                  padding: {
                    ...layout.padding,
                    t: grown("layout.padding.t", layout.padding.t),
                    b: grown("layout.padding.b", layout.padding.b),
                  },
                }),
          }
    const children = "children" in node && Array.isArray(node.children) ? node.children.map(walk) : undefined
    return {
      ...node,
      ...(nextLayout === undefined
        ? {}
        : { props: { ...node.props, layout: nextLayout, ...(props?.bound === undefined ? {} : { bound }) } }),
      ...(children === undefined ? {} : { children }),
    } as TreeNode
  }
  return spread <= 1 ? tree : walk(tree)
}

type Fit = { readonly tree: TreeNode; readonly height: number }
type Laid = { readonly drawn: { readonly box: { readonly h: number } }; readonly variables: Variables }
type Measure = (tree: TreeNode) => Laid & { readonly fault: string | undefined }

function spreadInto(
  target: number,
  height: number,
  variables: Variables,
  drawAt: (spread: number) => Fit | undefined,
): TreeNode | undefined {
  if (height >= target * numberVariable(variables, "sizing.blockFit.spreadFrom")) return undefined
  const most = numberVariable(variables, "sizing.blockFit.spreadMost")
  const widest = drawAt(most)
  if (widest !== undefined && widest.height <= target) return widest.tree
  let [low, high] = [1, most]
  let best: Fit | undefined
  for (let left = numberVariable(variables, "sizing.blockFit.halvings") + 2; left > 0; left -= 1) {
    const middle = (low + high) / 2
    const fit = drawAt(middle)
    if (fit !== undefined && fit.height <= target) [low, best] = [middle, fit]
    else high = middle
  }
  return best?.tree
}

const stepUp: Readonly<Record<string, string>> = { caption: "body2", body2: "body" }

function typedUp(node: TreeNode): TreeNode {
  const props = node.props as Spreadable | undefined
  const style = props?.text?.style
  const text = style !== undefined && stepUp[style] !== undefined ? { ...props!.text, style: stepUp[style] } : undefined
  const children = "children" in node && Array.isArray(node.children) ? node.children.map(typedUp) : undefined
  return {
    ...node,
    ...(text === undefined ? {} : { props: { ...node.props, text } }),
    ...(children === undefined ? {} : { children }),
  } as TreeNode
}

export function grownTo(
  { tree, laid }: { readonly tree: TreeNode; readonly laid?: Laid },
  target: number,
  measure: Measure,
): TreeNode {
  const sizing = (tree.props as { readonly sizing?: { readonly h?: string } } | undefined)?.sizing
  if (laid === undefined || sizing?.h !== "hug") return tree
  const fit = (typed: boolean) => (at: number) => {
    const next = spreadTree(typed ? typedUp(tree) : tree, laid.variables, at)
    const { drawn, fault } = measure(next)
    return fault === undefined ? { tree: next, height: drawn.box.h } : undefined
  }
  const height = laid.drawn.box.h
  return (
    spreadInto(target, height, laid.variables, fit(true)) ??
    spreadInto(target, height, laid.variables, fit(false)) ??
    tree
  )
}

export function wasGrown(base: TreeNode, height: number | undefined, measure: Measure): boolean {
  if (height === undefined) return false
  const drawn = (base.props as { readonly box?: { readonly h?: number } } | undefined)?.box?.h
  return height !== drawn && height > measure(base).drawn.box.h + 1
}
