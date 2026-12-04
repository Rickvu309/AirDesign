import * as z from "zod/v4"

import { readDeckName } from "./deck-name.js"
import { slideFormats } from "./slide-format.js"
import { templateIdInput } from "./template-script-wire.js"
import { fieldRefusal, readInput } from "./wire.js"

const templateForm = "A template id that templates() answered or a /t/<id> link named."
const templateBringsItsLook = "A template brings its own style and slide size: send template without style or format."

const readFields = readInput(
  z.strictObject({
    name: z.string().exactOptional(),
    style: z.string().exactOptional(),
    format: z.enum(slideFormats).exactOptional(),
    template: templateIdInput.exactOptional(),
  }),
  (issues) => {
    const field = issues.find((issue) => issue.path.length === 1)?.path[0]
    if (field === "format") return { ...fieldRefusal, field, fault: "form" as const, form: slideFormats.join(", ") }
    if (field === "template") return { ...fieldRefusal, field, fault: "form" as const, form: templateForm }
    return fieldRefusal
  },
)

export const readCreateDeck = Object.assign(
  (raw: unknown) => {
    const fields = readFields(raw)
    if (!fields.ok) return fields
    const { style, format, template } = fields
    if (template !== undefined && (style !== undefined || format !== undefined))
      return { ...fieldRefusal, field: style === undefined ? "format" : "style", note: templateBringsItsLook }
    if (fields.name === undefined) return { ok: true as const, name: undefined, style, format, template }
    const name = readDeckName(fields.name)
    if (name === undefined) return { ...fieldRefusal, field: "name", fault: "form" as const }
    return { ok: true as const, name, style, format, template }
  },
  { input: readFields.input },
)
