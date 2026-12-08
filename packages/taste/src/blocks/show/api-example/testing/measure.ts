import type { Layer } from "../../../../testing/layers.js"

export const apiExample = {
  "api-example-code-width-balance": (layers: readonly Layer[]) => {
    const request = layers.find(({ name }) => name === "Request code")
    const response = layers.find(({ name }) => name === "Response code")
    if (request === undefined || response === undefined) return []
    return [(100 * Math.min(request.box.w, response.box.w)) / Math.max(request.box.w, response.box.w)]
  },
}
