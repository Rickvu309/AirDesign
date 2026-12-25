import { defineAccountOperation } from "../operation.js"
import { photoFields, runPhotoSearch } from "../photo-search.js"

export const photos = defineAccountOperation({
  name: "photos",
  fields: photoFields,
  deck: "optional",
  guide: "pictures",
  example: 'photos({ query: "warm oak living room", orientation: "landscape", count: 4 })',
  run: async (at, fields) => {
    const found = await runPhotoSearch(at.host, fields, at.show)
    return found.ok ? found.value : at.refuse(found.answer)
  },
})
