import * as doom from "@airdesign/doom"
import { iconXml, type SlideKit } from "@/export/pptx-slide"

type KindXml = {
  readonly xml: (node: doom.Resolved, alpha: number, kit: SlideKit) => string
  readonly svg: (page: Element, node: doom.Resolved) => string | undefined
}

function paintedSvg(page: Element, node: doom.Resolved): string | undefined {
  const art = page.querySelector(`[data-node="${CSS.escape(node.id)}"] svg`)
  if (art === null) return undefined
  const copy = art.cloneNode(true) as SVGElement
  copy.removeAttribute("style")
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg")
  return new XMLSerializer().serializeToString(copy)
}

const kindXmls: { readonly [K in doom.TableKind]: KindXml } = {
  icon: { xml: iconXml, svg: paintedSvg },
}

export const kindXml = (node: doom.Resolved): KindXml | undefined =>
  doom.inKindTable(node.geometry) ? kindXmls[node.geometry.kind] : undefined
