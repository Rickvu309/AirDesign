import type { ZonePart } from "./zone-layout.js"

export function layerClash(clash: string, elements: readonly ZonePart[], taken: readonly string[]): string {
  const part = elements.find(({ name }) => name.trim() === clash)!
  const kind = part.type.trim()
  const renamed = [`${clash} ${kind}`, `${clash} part`].find(
    (each) => kind.toLowerCase() !== clash.toLowerCase() && !taken.includes(each),
  )
  return `"${clash}" names the part "${clash}", which sits in layer "${part.layer.trim()}", and the layer "${clash}". Rename the part in elements and in every link, hop and path that names it, for example to "${renamed ?? `${clash} node`}", or rename the layer`
}
