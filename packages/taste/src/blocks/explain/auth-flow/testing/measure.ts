import type { Layer } from "../../../../testing/layers.js"
import { clearGap, nameInk } from "../../../../testing/measures/step-route.js"

export const authFlow = {
  "auth-flow-name-ink": (layers: readonly Layer[], slide: { readonly h: number }) => nameInk(layers, "Cognito", slide),
  "auth-flow-adjacent-gap": (layers: readonly Layer[]) => clearGap(layers, "Cognito", "Web shop"),
}
