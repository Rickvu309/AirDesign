import { isText, type Layer } from "../../../../testing/layers.js"

const capitalC = new Map([
  ["Source Sans 3", 676 / 1000],
  ["IBM Plex Sans", 722 / 1000],
  ["Inter", 1534 / 2048],
  ["Geist", 742 / 1000],
])

const cardOf = (layers: readonly Layer[], name: string) => layers.find((layer) => layer.name === `${name} card`)

export const authFlow = {
  "auth-flow-name-ink": (layers: readonly Layer[], slide: { readonly h: number }) =>
    layers
      .filter((layer) => layer.name === "Cognito name" && isText(layer) && layer.chars === "Cognito")
      .flatMap(({ fontFamily, fontSize }) => {
        const height = fontFamily === undefined ? undefined : capitalC.get(fontFamily)
        return height === undefined || fontSize === undefined ? [] : [(fontSize * height * 1080) / slide.h]
      }),
  "auth-flow-adjacent-gap": (layers: readonly Layer[]) => {
    const one = cardOf(layers, "Cognito")
    const two = cardOf(layers, "Web shop")
    return one === undefined || two === undefined ? [] : [two.box.x - (one.box.x + one.box.w)]
  },
}
