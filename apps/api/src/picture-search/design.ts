import { findDesigns } from "../design-set/design-set.js"
import type { PictureSource } from "./source.js"

export const designPictures =
  (kind: "3d" | "illustration" | "shape" | "pattern"): PictureSource =>
  async ({ query, count, colors }) => ({
    ok: true,
    photos: findDesigns(kind, query, count, colors).map(({ item }) => item),
  })
