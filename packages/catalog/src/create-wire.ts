import * as z from "zod/v4"

import { readDeckName } from "./deck-name.js"
import { slideFormats } from "./slide-format.js"
import { fieldRefusal, readInput } from "./wire.js"

const readFields = readInput(
  z.strictObject({
    name: z.string().exactOptional(),
    style: z.string().exactOptional(),
    format: z.enum(slideFormats).exactOptional(),
  }),
  (issues) =>
    issues.some((issue) => issue.path.length === 1 && issue.path[0] === "format")
      ? { ...fieldRefusal, field: "format", fault: "form" as const, form: slideFormats.join(", ") }
      : fieldRefusal,
)

export const readCreateDeck = Object.assign(
  (raw: unknown) => {
    const fields = readFields(raw)
    if (!fields.ok) return fields
    if (fields.name === undefined)
      return { ok: true as const, name: undefined, style: fields.style, format: fields.format }
    const name = readDeckName(fields.name)
    if (name === undefined) return { ...fieldRefusal, field: "name", fault: "form" as const }
    return { ok: true as const, name, style: fields.style, format: fields.format }
  },
  { input: readFields.input },
)
