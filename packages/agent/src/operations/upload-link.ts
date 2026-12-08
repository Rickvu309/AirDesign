import { defineAccountOperation } from "../operation.js"
import { runUploadLink } from "../upload-link.js"

export const uploadLink = defineAccountOperation({
  name: "uploadLink",
  fields: [],
  deck: "needed",
  example: "uploadLink()",
  run: async (at, fields) => {
    const link = await runUploadLink(at.host, at.deck!, fields)
    return link.ok ? link.value : at.refuse(link.answer)
  },
})
