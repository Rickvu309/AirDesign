import { defineAccountOperation } from "../operation.js"
import { runPhotoSearch } from "../photo-search.js"

export const photos = defineAccountOperation({
  name: "photos",
  fields: ["query", "orientation", "count"],
  deck: "optional",
  guide: "kit",
  example: 'photos({ query: "warm oak living room", orientation: "landscape", count: 4 })',
  run: async (at, fields) => {
    const found = await runPhotoSearch(at.host, fields)
    return found.ok ? found.value : at.refuse(found.answer)
  },
})
