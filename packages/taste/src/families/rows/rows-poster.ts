import { choice } from "../../block-props.js"
import type { Kit } from "../../parts/define-part.js"

export const rowsSizes = ["auto", "slide", "poster"] as const
export type RowsSize = (typeof rowsSizes)[number]
export type RowsForm = "slide" | "poster"

export const rowsSize = () => choice(rowsSizes, "auto")

export const rowsFormOf = (size: RowsSize, fitsSlide: boolean): "poster" | undefined =>
  size === "poster" || (size === "auto" && !fitsSlide) ? "poster" : undefined

export function posterRoom(kit: Kit) {
  return { w: kit.number("{sizing.zonePoster.w}"), h: kit.number("{sizing.rowsPoster.h}") }
}

export function fitPoster(size: { readonly w: number; readonly h: number }, kit: Kit, split: (note: string) => never) {
  const room = posterRoom(kit)
  if (size.w > room.w || size.h > room.h)
    split(
      `this needs ${String(Math.ceil(size.w))} by ${String(Math.ceil(size.h))} px and the poster holds ${String(room.w)} by ${String(room.h)} px`,
    )
  return room
}
