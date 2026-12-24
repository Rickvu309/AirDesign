import { fitWidth, slideRoom } from "./canvas-zoom"

export function pictureWidth(width: number, size: { readonly w: number; readonly h: number }): number {
  return fitWidth(slideRoom(width), { width: size.w, height: size.h })
}
