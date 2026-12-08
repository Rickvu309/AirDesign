import { isText, type Layer } from "../../../../testing/layers.js"

const photos = (layers: readonly Layer[]) => layers.filter(({ name }) => /^Person: .+ photo$/.test(name))

const textOf = (layers: readonly Layer[], photo: Layer, part: string) => {
  const found = layers.find(({ name }) => name === photo.name.replace(/ photo$/, ` ${part}`))
  return found !== undefined && isText(found) ? found : undefined
}

const area = ({ box }: Layer) => box.w * box.h

export const teamGrid = {
  "team-grid-items": (layers: readonly Layer[]) => [photos(layers).length],
  "team-grid-photo-name-ratio": (layers: readonly Layer[]) =>
    photos(layers).flatMap((photo) => {
      const name = textOf(layers, photo, "name")
      return name === undefined ? [] : [photo.box.h / name.fontSize]
    }),
  "team-grid-name-size": (layers: readonly Layer[]) =>
    photos(layers).flatMap((photo) => {
      const name = textOf(layers, photo, "name")
      return name === undefined ? [] : [name.fontSize]
    }),
  "team-grid-role-ratio": (layers: readonly Layer[]) =>
    photos(layers).flatMap((photo) => {
      const name = textOf(layers, photo, "name")
      const role = textOf(layers, photo, "role")
      return name === undefined || role === undefined ? [] : [role.fontSize / name.fontSize]
    }),
  "team-grid-balance": (layers: readonly Layer[]) => {
    const areas = photos(layers).map(area)
    return areas.length === 0 ? [] : [(Math.min(...areas) / Math.max(...areas)) * 100]
  },
}
