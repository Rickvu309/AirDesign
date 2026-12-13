import { modelFormats, type ModelFormat, modelOf } from "@airdesign/taste"

import { told } from "../answer.js"
import { defineOperation } from "../operation.js"

const isFormat = (format: unknown): format is ModelFormat => (modelFormats as readonly unknown[]).includes(format)

const refused = (field: string, note: string) => told(false, { ok: false, refusal: "field", field, note })

function bytesOf(data: string): Uint8Array | undefined {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(data) || data.length % 4 === 1) return undefined
  try {
    const text = atob(data)
    return Uint8Array.from(text, (char) => char.charCodeAt(0))
  } catch {
    return undefined
  }
}

export const importModel = defineOperation({
  name: "importModel",
  readsNoDeck: true,
  fields: ["data", "format", "up", "bytes"],
  guide: "figure",
  example: 'importModel({ data: "diAwIDAgMAp2IDEgMCAwCnYgMCAxIDAKZiAxIDIgMw==" })',
  run: (at, { data, format, up, bytes }) => {
    const file = typeof data === "string" ? bytesOf(data) : undefined
    if (file === undefined) return at.refuse(refused("data", "field data. Give the model file as base64 text."))
    if (format !== undefined && !isFormat(format))
      return at.refuse(refused("format", `field format. Name ${modelFormats.join(", ")}, or leave format out.`))
    if (up !== undefined && up !== "y" && up !== "z")
      return at.refuse(refused("up", 'field up. Name "y" or "z", or leave up out.'))
    if (bytes !== undefined && typeof bytes !== "number")
      return at.refuse(refused("bytes", "field bytes. Give a whole number from 4,000 to 60,000."))
    const result = modelOf(file, {
      ...(format === undefined ? {} : { format }),
      ...(up === undefined ? {} : { up }),
      ...(bytes === undefined ? {} : { bytes }),
    })
    if (!result.ok) return at.refuse(refused("data", `field data. AirDesign could not import it: ${result.reason}.`))
    const { studio, parts, notes, triangles } = result
    return { studio, parts, notes, triangles }
  },
})
