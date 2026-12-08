import type { Layer } from "../../../../testing/layers.js"
import { envelope } from "../../../../testing/measures/picture-envelope.js"

export const annotatedPicture = {
  "annotated-picture-exhibit-proportion": (layers: readonly Layer[]) =>
    envelope(
      layers.filter(({ name }) => name === "Photo" || /^Note: .+ (text|marker)$/.test(name) || name === "Photo credit"),
    ),
  "annotated-picture-leader-reach": (layers: readonly Layer[]) => {
    const photo = layers.find(({ name }) => name === "Photo")
    if (photo === undefined) return []
    return layers.flatMap(({ name, box }) => {
      if (!/^Feature: .+ target$/.test(name)) return []
      const marker = layers.find((layer) => layer.name === name.replace(/target$/, "marker"))
      if (marker === undefined) return []
      return [
        Math.hypot(marker.box.x + marker.box.w / 2 - box.x, marker.box.y + marker.box.h / 2 - box.y) /
          Math.min(photo.box.w, photo.box.h),
      ]
    })
  },
}
