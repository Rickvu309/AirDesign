import { type ExportFormat, isExportFormat, productDefaults, productNouns } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { refused } from "../answer.js"
import { defineOperation } from "../operation.js"

const slidesForm = "A list of one or more slide ids, as get().slides lists them."

export const exportDeck = defineOperation({
  name: "exportDeck",
  fields: ["format", "slides"],
  example: 'exportDeck({ format: "pdf" })',
  run: (at, { format, slides }) => {
    const product = doom.deckProduct(at.view)
    const outputs: readonly ExportFormat[] = productDefaults[product].outputs
    const noun = productNouns[product].file.one
    if (outputs.length === 0)
      return at.refuse(refused("field", { field: "format", note: `A ${noun} has no export yet.` }))
    if (!isExportFormat(format))
      return at.refuse(
        refused("field", {
          field: "format",
          fault: format === undefined ? "missing" : "form",
          form: `One of ${outputs.join(", ")}.`,
        }),
      )
    if (!outputs.includes(format))
      return at.refuse(
        refused("field", {
          field: "format",
          note: `A ${noun} does not export as ${format.toUpperCase()}. It exports as ${outputs.map((each) => each.toUpperCase()).join(" or ")}.`,
        }),
      )
    if (slides !== undefined && (!Array.isArray(slides) || slides.length === 0))
      return at.refuse(refused("field", { field: "slides", fault: "form", form: slidesForm }))
    const ids = slides?.map((id: unknown) => {
      const node = at.node(id, "slides")
      if (node.type !== "slide")
        at.refuse(refused("field", { field: "slides", node: node.id, fault: "form", form: slidesForm }))
      return node.id
    })
    at.exportDeck(format, ids)
  },
})
