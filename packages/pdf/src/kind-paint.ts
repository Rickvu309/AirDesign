import * as doom from "@airdesign/doom"
import type { Content, Matrix } from "./content.js"
import { iconTint, paintIcon } from "./icons.js"

type Shape<K extends doom.TableKind> = Extract<doom.TableGeometry, { readonly kind: K }>

type IconNeed = readonly [name: string, tint: doom.Hex | undefined]

type KindPaint<K extends doom.TableKind> = {
  readonly paint: (content: Content, node: doom.Resolved, geometry: Shape<K>, matrix: Matrix) => void
  readonly icons: (node: doom.Resolved, geometry: Shape<K>) => readonly IconNeed[]
}

const kindPaints: { readonly [K in doom.TableKind]: KindPaint<K> } = {
  icon: {
    paint: paintIcon,
    icons: (node, geometry) => [[geometry.name, iconTint(node)]],
  },
}

const paintOf = (kind: doom.TableKind) => kindPaints[kind] as KindPaint<doom.TableKind>

export function paintKind(content: Content, node: doom.Resolved, matrix: Matrix): void {
  if (doom.inKindTable(node.geometry)) paintOf(node.geometry.kind).paint(content, node, node.geometry, matrix)
}

export function kindIcons(node: doom.Resolved): readonly IconNeed[] {
  return doom.inKindTable(node.geometry) ? paintOf(node.geometry.kind).icons(node, node.geometry) : []
}
