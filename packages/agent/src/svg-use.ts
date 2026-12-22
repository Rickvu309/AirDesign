import { quote } from "@airdesign/taste"
import { multiply, svgLimits, type Element } from "./svg-read.js"
import { group, numberAttr, refuse, skip, type Layer, type Scope } from "./svg-layers.js"

function sizeOf(element: Element, inside: Element): { readonly size: number; readonly holds: boolean } {
  let size = 0
  let holds = false
  const walk = (each: Element) => {
    size += 1
    holds ||= each === inside
    for (const child of each.children) if (typeof child !== "string") walk(child)
  }
  walk(element)
  return { size, holds }
}

export function inlined(target: Element, by: Element, scope: Scope): Scope | undefined {
  const { size, holds } = sizeOf(target, by)
  if (holds || scope.doc.inlining.includes(target)) {
    skip(scope, `${quote(`#${target.attrs.id ?? ""}`)} refers back to itself, so this copy is left out.`)
    return undefined
  }
  scope.doc.inlined.size += size
  if (scope.doc.inlined.size > svgLimits.elements)
    refuse(
      `<use> and clip-path copies in this SVG add up to more than ${String(svgLimits.elements)} elements. Repeat fewer or simpler parts.`,
    )
  return { ...scope, doc: { ...scope.doc, inlining: [...scope.doc.inlining, target] } }
}

const viewports = new Set(["symbol", "svg"])

export function offset(element: Element, scope: Scope): Scope {
  const { w: vw, h: vh } = scope.doc.viewport
  const x = numberAttr(element, "x", vw) ?? 0
  const y = numberAttr(element, "y", vh) ?? 0
  return { ...scope, matrix: multiply(scope.matrix, [1, 0, 0, 1, x, y]) }
}

export function useLayers(element: Element, scope: Scope): readonly Layer[] {
  const href = element.attrs.href ?? element.attrs["xlink:href"] ?? ""
  const target = href.startsWith("#") ? scope.doc.ids.get(href.slice(1)) : undefined
  if (target === undefined) {
    skip(scope, `<use> href ${quote(href)} names no element in this SVG, so it is left out.`)
    return []
  }
  const inner = inlined(target, element, scope)
  if (inner === undefined) return []
  const placed = offset(element, inner)
  const copy: Element = viewports.has(target.name)
    ? {
        name: "svg",
        attrs: {
          ...target.attrs,
          width: element.attrs.width ?? target.attrs.width ?? "100%",
          height: element.attrs.height ?? target.attrs.height ?? "100%",
        },
        children: target.children,
      }
    : target
  const { sheet } = placed.doc
  return group(
    { name: "g", attrs: element.attrs, children: [copy] },
    { ...placed, doc: { ...placed.doc, sheet: (each) => sheet(each === copy ? target : each) } },
  )
}
