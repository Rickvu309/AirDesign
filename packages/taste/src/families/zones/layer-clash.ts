import type { ZonePart } from "./zone-layout.js"
import { quote } from "../../tree/index.js"

export function layerClash(clash: string, elements: readonly ZonePart[], taken: readonly string[]): string {
  const part = elements.find(({ name }) => name.trim() === clash)!
  const kind = part.type.trim()
  const renamed = [`${clash} ${kind}`, `${clash} part`].find(
    (each) => kind.toLowerCase() !== clash.toLowerCase() && !taken.includes(each),
  )
  return `${quote(clash)} names the part ${quote(clash)}, which sits in layer ${quote(part.layer.trim())}, and the layer ${quote(clash)}. Rename the part in elements and in every link, hop and path that names it, for example to "${renamed ?? `${clash} node`}", or rename the layer`
}
