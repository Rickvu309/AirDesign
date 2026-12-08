import type { IntentLook } from "./intent-look-types.js"
import type { Px } from "./paint.js"
import type { FieldFault, Reader } from "./read-kit.js"
import type { Expectation } from "./refusal.js"
import type { Box } from "./resolved.js"
import { iconKind } from "./kind-icon.js"

export type KindArea = { readonly x: Px; readonly y: Px; readonly w: Px; readonly h: Px }

export type KindInsert = {
  readonly look: IntentLook
  readonly area: () => KindArea
  readonly defaults: () => { readonly iconSide: Px; readonly strokeWeight: Px }
  readonly placement: { readonly iconStrokeDivisor: number }
  readonly box: (area: KindArea, h: number) => Box
  readonly refuse: (field: string, fault: FieldFault, expect: Expectation) => never
}

export type KindPlacement<G> = { readonly look: IntentLook; readonly box: Box; readonly geometry: G }

export type KindUpdate<G> = { readonly geometry?: G; readonly look?: Partial<IntentLook> }

export type KindRecord<G> = {
  readonly geometry: Reader<G>
  readonly fields: readonly (keyof IntentLook)[]
  readonly ownArt: boolean
  readonly insert: (kit: KindInsert) => KindPlacement<G>
  readonly update: (geometry: G, look: IntentLook) => KindUpdate<G>
}

export const kinds = { icon: iconKind }

export type ShapeIn<T, K extends keyof T> = K extends keyof T
  ? T[K] extends { readonly update: (geometry: infer G, look: IntentLook) => KindUpdate<unknown> }
    ? G
    : never
  : never
export type GeometryIn<T> = { [K in keyof T]: { readonly kind: K } & ShapeIn<T, K> }[keyof T]

export type TableKind = keyof typeof kinds
type Shape<K extends TableKind> = ShapeIn<typeof kinds, K>
export type TableGeometry = GeometryIn<typeof kinds>

export const tableKinds = Object.keys(kinds) as TableKind[]

export const perKind = <T>(make: (kind: TableKind) => T): Readonly<Record<TableKind, T>> =>
  Object.fromEntries(tableKinds.map((kind) => [kind, make(kind)])) as Record<TableKind, T>

export const kindRecord = <K extends TableKind>(kind: K): KindRecord<Shape<K>> =>
  kinds[kind] as unknown as KindRecord<Shape<K>>

export const kindGeometry = <K extends TableKind>(kind: K, shape: Shape<K>): TableGeometry | undefined =>
  Object.hasOwn(shape, "kind") ? undefined : ({ kind, ...shape } as TableGeometry)

export const inKindTable = (geometry: { readonly kind: string } | null | undefined): geometry is TableGeometry =>
  geometry != null && Object.hasOwn(kinds, geometry.kind)

export const ownsArt = (geometry: { readonly kind: string } | null | undefined): boolean =>
  inKindTable(geometry) && kinds[geometry.kind].ownArt
