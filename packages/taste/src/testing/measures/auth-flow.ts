import type { Layer } from "../layers.js"
import { clearGap, nameInk } from "./step-route.js"

export const authFlow = {
  "auth-flow-name-ink": (layers: readonly Layer[], slide: { readonly h: number }) => nameInk(layers, "Cognito", slide),
  "auth-flow-adjacent-gap": (layers: readonly Layer[]) => clearGap(layers, "Cognito", "Web shop"),
}
