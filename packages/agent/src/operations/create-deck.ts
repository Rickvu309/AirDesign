import { readCreateDeck } from "@airdesign/catalog"
import { style, styles } from "@airdesign/taste"

import { hostRefused, refused, type Answer } from "../answer.js"
import { defineAccountOperation, type AccountHost, type Creation } from "../operation.js"
import { templateMissing, templatePublishFirst } from "../template-ops.js"

async function readCreation(fields: unknown, host: AccountHost): Promise<Creation | Answer> {
  const parsed = readCreateDeck(fields === undefined ? {} : fields)
  if (!parsed.ok) {
    const { ok: _ok, refusal, ...detail } = parsed
    return refused(refusal, detail)
  }
  if (parsed.template !== undefined) {
    const found = await host.template(parsed.template)
    if (found.ok && found.template.publishedRev === null)
      return refused("field", { field: "template", note: templatePublishFirst })
    if (found.ok) return { name: parsed.name, theme: undefined, format: undefined, template: parsed.template }
    return found.refusal === "missing"
      ? refused("field", { field: "template", note: templateMissing })
      : hostRefused(found)
  }
  const chosen = style(parsed.style)
  if (parsed.style !== undefined && chosen === undefined)
    return refused("field", { field: "style", fault: "form", form: styles.map(({ id }) => id).join(", ") })
  return { name: parsed.name, theme: chosen?.theme, format: parsed.format, template: undefined }
}

export const createDeck = defineAccountOperation({
  name: "createDeck",
  fields: Object.keys(readCreateDeck.input.shape),
  deck: "none",
  labels: false,
  guide: "execute",
  example: 'createDeck({ name: "Quarterly review", style: "consulting" })',
  run: async (at, fields) => {
    if (at.created) return at.refuse(refused("field", { note: "Call createDeck once per script." }))
    const read = await readCreation(fields, at.host)
    if ("fields" in read) return at.refuse(read)
    at.create(read)
    return undefined
  },
})
