import * as doom from "@airdesign/doom"
import { iconXml, type SlideKit } from "./pptx-slide.js"

type KindXml = {
  readonly xml: (node: doom.Resolved, alpha: number, kit: SlideKit) => string
}

const kindXmls: { readonly [K in doom.TableKind]: KindXml } = {
  icon: { xml: iconXml },
}

export const kindXml = (node: doom.Resolved): KindXml | undefined =>
  doom.inKindTable(node.geometry) ? kindXmls[node.geometry.kind] : undefined
