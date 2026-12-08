import type { Child, LayoutProps } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { Grid, Padding } from "./table-layout.js"

export function ruledHeading(
  kit: Kit,
  name: string,
  children: readonly Child[],
  layout: LayoutProps,
  side: "bottom" | "top" = "bottom",
): Child {
  return kit.part("header-row", { name, side }, { ...layout, children })
}

export function tableRow(
  kit: Kit,
  name: string,
  children: readonly Child[],
  layout: LayoutProps,
  separator: "rule" | "space" | "table-divider" = "rule",
): Child {
  const place = { ...layout, children }
  return separator === "table-divider"
    ? kit.part("rule", { name, treatment: separator }, place)
    : kit.part("row", { name, rule: separator === "space" ? "none" : "bottom" }, place)
}

type RowArrow = { readonly name: string; readonly from: string; readonly to: string }

export function ruledRows(
  kit: Kit,
  {
    header,
    body,
    rowNames,
    total,
    grid,
    heading,
    tableRules = false,
    separator = "rule",
    arrow,
  }: {
    readonly header: readonly Child[]
    readonly body: readonly (readonly Child[])[]
    readonly rowNames: readonly string[]
    readonly total: boolean
    readonly grid: Grid
    readonly heading?: (at: number) => boolean
    readonly tableRules?: boolean
    readonly separator?: "rule" | "space"
    readonly arrow?: (at: number) => RowArrow
  },
): readonly [Child, ...Child[]] {
  const headingOf = (
    name: string,
    children: readonly Child[],
    layout: LayoutProps,
    side: "bottom" | "top" = "bottom",
  ) => ruledHeading(kit, name, children, layout, side)
  const rowOf = (cells: readonly Child[], at: number): Child => {
    const name = rowNames[at] ?? ""
    const link = arrow?.(at)
    const children = link === undefined ? cells : [...cells, kit.part("arrow", { ...link, ends: "clear" })]
    const last = at === body.length - 1
    if (heading?.(at) === true) return headingOf(name, children, grid("body"))
    if (total && last)
      return tableRules
        ? kit.part("rule", { name, treatment: "table total" }, { ...grid("body"), children })
        : headingOf(name, children, grid("body"), "top")
    if (last || (total && at === body.length - 2)) return { type: "frame", name, props: grid("last"), children }
    return tableRow(kit, name, children, grid("body"), separator)
  }
  return [headingOf("Header", header, grid("head")), ...body.map(rowOf)]
}

export const underRule = (kind: Parameters<Grid>[0]): Padding => ({
  t: 0,
  r: 0,
  b: kind === "head" ? "{part.header-row.weight}" : kind === "body" ? "{part.row.weight}" : 0,
  l: 0,
})
