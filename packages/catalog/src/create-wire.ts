import { readIntent } from "@airdesign/doom"
import * as z from "zod/v4"

import { readDeckName } from "./deck-name.js"
import { pageFormats } from "./page-format.js"
import { type FileFormat, offeredProducts, productDefaults } from "./products.js"
import { refusalCopy } from "./refusal-words.js"
import { templateIdInput } from "./template-script-wire.js"
import { deckInput, fieldRefusal, readInput } from "./wire.js"

const forms: Readonly<Record<string, string>> = {
  product: offeredProducts.join(", "),
  template: "A template id that templates() answered or a /t/<id> link named.",
  from: "A file id that airdesign_get_app_state lists.",
}
const templateBringsItsLook =
  "A template brings its own product, style and size: send template without product, style, format or size."
const copyKeepsItsLook =
  "A copy keeps the file's own product, style and size: send from without product, style, format, size or template."
const createFields = "createDeck takes name, product, style, format, size, template and from."
const formatOrSize = "Send format or size, not both."
const sizeForm = "{ w, h } in whole pixels."

const isPageFormat = (asked: unknown) => pageFormats.some((format) => format === asked)

function sizeFault(size: unknown): string | undefined {
  const read = readIntent({ op: "variables", size })
  if ("refused" in read) return [sizeForm, refusalCopy(read).form ?? ""].join(" ").trim()
  const { w, h } = size as { readonly w: number; readonly h: number }
  return Number.isInteger(w) && Number.isInteger(h) ? undefined : sizeForm
}

const readFields = readInput(
  z.strictObject({
    name: z.string().exactOptional(),
    product: z.enum(offeredProducts).exactOptional(),
    style: z.string().exactOptional(),
    format: z.unknown().exactOptional(),
    size: z.unknown().exactOptional(),
    template: templateIdInput.exactOptional(),
    from: deckInput.exactOptional(),
  }),
  (issues) => {
    const unknown = issues.find((issue) => issue.code === "unrecognized_keys")?.keys[0]
    if (unknown !== undefined) return { ...fieldRefusal, field: unknown, note: createFields }
    const field = issues.find((issue) => issue.path.length === 1)?.path[0]
    const form = typeof field === "string" && Object.hasOwn(forms, field) ? forms[field] : undefined
    return form === undefined ? fieldRefusal : { ...fieldRefusal, field: String(field), fault: "form" as const, form }
  },
)

export const readCreateDeck = Object.assign(
  (raw: unknown) => {
    const fields = readFields(raw)
    if (!fields.ok) return fields
    const { product, style, format: asked, template, from } = fields
    const own: readonly FileFormat[] = productDefaults[product ?? "deck"].formats
    const wrong = (field: string, form: string) => ({ ...fieldRefusal, field, fault: "form" as const, form })
    if (from !== undefined) {
      const beside = (["product", "style", "format", "size", "template"] as const).find((field) =>
        Object.hasOwn(fields, field),
      )
      if (beside !== undefined) return { ...fieldRefusal, field: beside, note: copyKeepsItsLook }
    }
    if (template !== undefined) {
      const beside = (["product", "style", "format", "size"] as const).find((field) => Object.hasOwn(fields, field))
      if (beside !== undefined) return { ...fieldRefusal, field: beside, note: templateBringsItsLook }
    }
    if (Object.hasOwn(fields, "size")) {
      if (asked !== undefined) return { ...fieldRefusal, field: "size", note: formatOrSize }
      const fault = sizeFault(fields.size)
      if (fault !== undefined) return wrong("size", fault)
    }
    const size = fields.size as { readonly w: number; readonly h: number } | undefined
    const format = own.find((known) => known === asked)
    if (asked !== undefined && format === undefined) {
      const hint =
        product === undefined && isPageFormat(asked)
          ? ` for a deck. ${String(asked)} is a page: add product: "page".`
          : ""
      return wrong("format", `${own.join(", ")}${hint}`)
    }
    const name = fields.name === undefined ? undefined : readDeckName(fields.name)
    if (fields.name !== undefined && name === undefined)
      return { ...fieldRefusal, field: "name", fault: "form" as const }
    return { ok: true as const, name, product, style, format, size, template, from }
  },
  { input: readFields.input },
)
