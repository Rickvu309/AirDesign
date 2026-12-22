import { exportFormats, isExportFormat } from "@airdesign/catalog"

import { refused } from "../answer.js"
import { defineOperation } from "../operation.js"

const formatForm = `One of ${exportFormats.join(", ")}.`
const slidesForm = "A list of one or more slide ids, as get().slides lists them."

export const exportDeck = defineOperation({
  name: "exportDeck",
  fields: ["format", "slides"],
  example: 'exportDeck({ format: "pdf" })',
  run: (at, { format, slides }) => {
    if (!isExportFormat(format))
      return at.refuse(
        refused("field", { field: "format", fault: format === undefined ? "missing" : "form", form: formatForm }),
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
