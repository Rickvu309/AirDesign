import { isText, type Layer } from "../../../../testing/layers.js"
import { median } from "../../../../testing/measures/marks.js"

export const entityRelationship = {
  "entity-relationship-header-pitch": (layers: readonly Layer[]) => {
    const ratios = layers
      .filter(({ name }) => name.startsWith("Entity: ") && name.endsWith(" title"))
      .flatMap((header) => {
        const content = layers.find(({ parent, name }) => parent === header.parent && name.endsWith(" content"))
        if (content === undefined) return []
        const fields = layers.filter((layer) => layer.parent === content.id && isText(layer))
        const pitches = fields.slice(1).flatMap((field, at) => {
          const before = fields[at]
          return field.lines === 1 && before?.lines === 1 ? [field.box.y - before.box.y] : []
        })
        return pitches.length === 0 ? [] : [(header.box.h / median(pitches)) * 100]
      })
    return ratios.length === 0 ? [] : [median(ratios)]
  },
}
