import type * as doom from "@airdesign/doom"
import type { ReactNode } from "react"
import { IconArt } from "./icon-art.js"
import { iconNodes } from "./icon-nodes.js"

type Shape<K extends doom.TableKind> = Extract<doom.TableGeometry, { readonly kind: K }>

type KindPaint<K extends doom.TableKind> = {
  readonly art: (node: doom.Resolved, geometry: Shape<K>) => ReactNode
  readonly icons: (geometry: Shape<K>) => readonly string[]
}

const kindPaints: { readonly [K in doom.TableKind]: KindPaint<K> } = {
  icon: {
    art: (node, geometry) => {
      const artwork = iconNodes(geometry.name)
      return artwork === undefined ? null : <IconArt node={node} artwork={artwork} />
    },
    icons: (geometry) => [geometry.name],
  },
}

const paintOf = (kind: doom.TableKind) => kindPaints[kind] as KindPaint<doom.TableKind>

export const kindArt = (node: doom.Resolved, geometry: doom.TableGeometry): ReactNode =>
  paintOf(geometry.kind).art(node, geometry)

export const kindIcons = (geometry: doom.TableGeometry): readonly string[] => paintOf(geometry.kind).icons(geometry)
